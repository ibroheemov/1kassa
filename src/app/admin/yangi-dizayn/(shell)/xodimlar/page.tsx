import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { startOfDay } from "@/lib/stats";
import { autoCloseOpenShifts, findUnclosedShifts } from "@/lib/attendance";
import type { EmployeeRow } from "@/components/employees/EmployeeTable";
import { ensureMainBranch } from "@/lib/branches";
import { XodimlarView } from "@/components/refine/XodimlarView";

// Same data as the Old Xodimlar page: each employee with today's attendance and any shift left open.
export default async function NewDesignXodimlarPage() {
  const session = await getSession();
  if (!session) return null;

  await autoCloseOpenShifts(session.storeId);
  const unclosed = await findUnclosedShifts(session.storeId);
  const unclosedByEmployee = new Map<string, Date>();
  for (const u of unclosed) if (!unclosedByEmployee.has(u.employeeId)) unclosedByEmployee.set(u.employeeId, u.date);

  const today = startOfDay(new Date());
  await ensureMainBranch(session.storeId);
  const branches = await prisma.branch.findMany({
    where: { storeId: session.storeId },
    select: { id: true, name: true, isMain: true, lat: true, lng: true, radius: true },
    orderBy: [{ isMain: "desc" }, { name: "asc" }],
  });
  const employees = await prisma.employee.findMany({
    where: { storeId: session.storeId },
    orderBy: { name: "asc" },
    include: { attendance: { where: { date: today } } },
  });

  const rows: EmployeeRow[] = employees.map((e) => ({
    ...e,
    presentToday: e.attendance.some((a) => a.status === "PRESENT"),
    onShift: e.attendance.some((a) => a.status === "PRESENT" && a.checkIn && !a.checkOut),
    unclosedDate: unclosedByEmployee.get(e.id)?.toISOString() ?? null,
  }));

  return <XodimlarView employees={rows} branches={branches} />;
}
