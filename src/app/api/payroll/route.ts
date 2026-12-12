import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { autoCloseOpenShifts } from "@/lib/attendance";
import { attendanceOnly, canSeePay, monthPayroll, parseMonth } from "@/lib/payroll";

// Xodimlar: attendance and pay for one calendar month (?month=YYYY-MM, this month by default). Pay goes only to
// those allowed to see it (see canSeePay); anyone else gets the attendance.
export async function GET(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (scope.session.role === "EMPLOYEE") return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });

  await autoCloseOpenShifts(scope.storeId);

  const { searchParams } = new URL(req.url);
  const month = parseMonth(searchParams.get("month"));
  const employeeId = searchParams.get("employeeId") ?? undefined;
  const { rows, payments } = await monthPayroll(scope, month, employeeId);

  if (!canSeePay(scope)) {
    return NextResponse.json({ month, canSeePay: false, rows: rows.map(attendanceOnly) });
  }
  return NextResponse.json({
    month,
    canSeePay: true,
    rows,
    payments,
    totals: {
      totalPay: rows.reduce((sum, r) => sum + r.pay, 0),
      totalPaid: rows.reduce((sum, r) => sum + r.paid, 0),
      totalBonus: rows.reduce((sum, r) => sum + r.bonus, 0),
    },
  });
}
