import { prisma } from "./prisma";
import { branchWhere, type Scope } from "./scope";
import { startOfDay } from "./stats";
import { isoWeekday } from "./workDays";
import { monthBounds } from "./month";

export { monthBounds, monthKey, parseMonth } from "./month";

// Xodimlar payroll for one calendar month: attendance and the pay it earns, per employee.
//
// Pay rules (unchanged from the old rolling 30-day view):
// - Monthly salary: a day is worth salary / 30; daily salary: the day rate. Pay = day rate × days worked, minus the
//   part of a day missed by arriving late / leaving early (only for employees with that switch on and a schedule).
// - Hourly: rate × hours between check-in and check-out.
// - Absent days earn nothing; they are counted only on the employee's working days.
// - A bonus is extra pay on top and never reduces what is still owed.

const MONTHLY_DIVISOR = 30;

/** Who sees and hands out pay: the owner and managers (cashiers). Employee logins never do. */
export const canSeePay = (scope: Scope) => scope.session.role !== "EMPLOYEE";

function parseTimeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

// How much of the scheduled shift an attendance record covers, in [0, 1]. Missing clock-out data or no schedule
// counts as a full day: pay is only docked when we can see the employee arrived late or left early.
function shiftFraction(checkIn: Date | null, checkOut: Date | null, startTime: string | null, endTime: string | null) {
  if (!startTime || !endTime || !checkIn || !checkOut) return 1;
  const schedStart = parseTimeToMinutes(startTime);
  const schedEnd = parseTimeToMinutes(endTime);
  if (schedStart == null || schedEnd == null || schedEnd <= schedStart) return 1;
  const inMin = checkIn.getHours() * 60 + checkIn.getMinutes();
  const outMin = checkOut.getHours() * 60 + checkOut.getMinutes();
  const overlap = Math.max(0, Math.min(outMin, schedEnd) - Math.max(inMin, schedStart));
  return Math.min(1, overlap / (schedEnd - schedStart));
}

export type AttendanceSummary = {
  id: string;
  name: string;
  /** Working days so far in the month (from the day the employee was added, up to today). */
  workDays: number;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  totalHours?: number;
};

export type PayrollRow = AttendanceSummary & {
  salaryType: "MONTHLY" | "DAILY" | "HOURLY";
  salary: number;
  /** What one day is worth (monthly salary / 30, or the day rate); 0 for hourly pay. */
  dailyRate: number;
  /** Days worked × day rate, before the late / early deduction (hourly: the pay itself). */
  gross: number;
  /** What the absent days would have earned: shown, never subtracted (they simply earn nothing). */
  deduction: number;
  partialDays: number;
  partialDeduction: number;
  pay: number;
  paid: number;
  remaining: number;
  bonus: number;
  salesCount: number;
  salesTotal: number;
  salesProfit: number;
};

export type SalaryPaymentRow = {
  id: string;
  amount: number;
  kind: "SALARY" | "BONUS";
  method: string;
  note: string | null;
  createdAt: string;
};

/**
 * The month's payroll for the scope's employees (one, with `employeeId`). Payments count for the month they are for;
 * ones made before that was recorded count for the month they were paid in.
 */
export async function monthPayroll(scope: Scope, month: string, employeeId?: string) {
  const { start, end } = monthBounds(month);
  const today = startOfDay(new Date());
  const lastDay = startOfDay(end) < today ? startOfDay(end) : today;

  const employees = await prisma.employee.findMany({
    where: { storeId: scope.storeId, ...branchWhere(scope), ...(employeeId ? { id: employeeId } : {}) },
    orderBy: { name: "asc" },
    include: {
      attendance: { where: { date: { gte: start, lte: end }, status: { in: ["PRESENT", "LATE"] } } },
    },
  });
  const ids = employees.map((e) => e.id);

  const paymentWhere = {
    storeId: scope.storeId,
    employeeId: { in: ids },
    OR: [{ forMonth: month }, { forMonth: null, createdAt: { gte: start, lte: end } }],
  };
  const [paidAgg, salesAgg] = await Promise.all([
    prisma.salaryPayment.groupBy({ by: ["employeeId", "kind"], where: paymentWhere, _sum: { amount: true } }),
    // Sales rung up in the month (canceled ones excluded): context when deciding a bonus.
    prisma.sale.groupBy({
      by: ["soldById"],
      where: { storeId: scope.storeId, soldById: { in: ids }, canceled: false, createdAt: { gte: start, lte: end } },
      _count: { _all: true },
      _sum: { total: true, profit: true },
    }),
  ]);
  const paidMap = new Map<string, number>();
  const bonusMap = new Map<string, number>();
  for (const a of paidAgg) (a.kind === "BONUS" ? bonusMap : paidMap).set(a.employeeId, a._sum.amount ?? 0);
  const salesMap = new Map(salesAgg.map((a) => [a.soldById, a]));

  const rows: PayrollRow[] = employees.map((e) => {
    const added = startOfDay(e.createdAt);
    const firstDay = added > start ? added : start;
    let workDays = 0;
    for (const day = new Date(firstDay); day <= lastDay; day.setDate(day.getDate() + 1)) {
      if (e.workDays.includes(isoWeekday(day))) workDays += 1;
    }
    const worked = e.attendance.filter((a) => a.date <= lastDay);
    const presentDays = worked.length;
    const lateDays = worked.filter((a) => a.status === "LATE").length;
    // A missed working day; attendance on a day off doesn't cover one.
    const presentOnWorkDays = worked.filter((a) => e.workDays.includes(isoWeekday(a.date))).length;
    const absentDays = Math.max(0, workDays - presentOnWorkDays);

    let dailyRate = 0;
    let gross: number;
    let deduction = 0;
    let partialDays = 0;
    let partialDeduction = 0;
    let totalHours: number | undefined;
    if (e.salaryType === "HOURLY") {
      totalHours = worked.reduce((sum, a) => {
        if (!a.checkIn || !a.checkOut) return sum;
        return sum + Math.max(0, (a.checkOut.getTime() - a.checkIn.getTime()) / 3_600_000);
      }, 0);
      gross = Math.round(e.salary * totalHours);
    } else {
      dailyRate = e.salaryType === "DAILY" ? e.salary : Math.round(e.salary / MONTHLY_DIVISOR);
      deduction = absentDays * dailyRate;
      for (const a of worked) {
        const fraction = e.deductLateEarly ? shiftFraction(a.checkIn, a.checkOut, e.workStartTime, e.workEndTime) : 1;
        if (fraction < 1) {
          partialDays += 1;
          partialDeduction += Math.round(dailyRate * (1 - fraction));
        }
      }
      gross = dailyRate * presentDays;
    }
    const pay = gross - partialDeduction;
    const paid = paidMap.get(e.id) ?? 0;
    const sales = salesMap.get(e.id);
    return {
      id: e.id,
      name: e.name,
      workDays,
      presentDays,
      lateDays,
      absentDays,
      ...(totalHours != null ? { totalHours: Math.round(totalHours * 100) / 100 } : {}),
      salaryType: e.salaryType,
      salary: e.salary,
      dailyRate,
      gross,
      deduction,
      partialDays,
      partialDeduction,
      pay,
      paid,
      remaining: Math.max(0, pay - paid),
      bonus: bonusMap.get(e.id) ?? 0,
      salesCount: sales?._count._all ?? 0,
      salesTotal: sales?._sum.total ?? 0,
      salesProfit: sales?._sum.profit ?? 0,
    };
  });

  const payments: SalaryPaymentRow[] = employeeId
    ? (
        await prisma.salaryPayment.findMany({
          where: paymentWhere,
          orderBy: { createdAt: "desc" },
          select: { id: true, amount: true, kind: true, method: true, note: true, createdAt: true },
        })
      ).map((p) => ({ ...p, createdAt: p.createdAt.toISOString() }))
    : [];

  return { rows, payments };
}

/** Only the attendance part of a payroll row, for anyone who may not see pay. */
export function attendanceOnly(row: PayrollRow): AttendanceSummary {
  const { id, name, workDays, presentDays, lateDays, absentDays, totalHours } = row;
  return { id, name, workDays, presentDays, lateDays, absentDays, ...(totalHours != null ? { totalHours } : {}) };
}
