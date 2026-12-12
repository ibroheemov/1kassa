import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { actingDrawerId } from "@/lib/shift";
import { branchWhere, getScope } from "@/lib/scope";
import { BONUS_CATEGORY, SALARY_CATEGORY } from "@/lib/stats";
import { canSeePay, parseMonth } from "@/lib/payroll";
import { ShortOfMoney, assertPayout, payoutMethod } from "@/lib/payout";

export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  // Only those who may see pay hand it out (see canSeePay).
  if (!canSeePay(scope)) return NextResponse.json({ error: "Ruxsat yo'q" }, { status: 403 });

  const body = await req.json();
  // The month the pay is for (this month unless the page was showing an earlier one).
  const forMonth = parseMonth(typeof body.month === "string" ? body.month : null);
  const amount = Math.round(Number(body.amount));
  // Naqd and Karta come out of the till / card balance; "Boshqa manba" (EXTERNAL) is the owner's own money.
  const method = payoutMethod(body.method);
  const kind = body.kind === "BONUS" ? "BONUS" : "SALARY";
  const note: string | null = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;

  if (!(amount > 0)) return NextResponse.json({ error: "Summani kiriting" }, { status: 400 });
  if (kind === "BONUS" && (!note || note.length < 3)) {
    return NextResponse.json({ error: "Mukofot sababini yozing" }, { status: 400 });
  }

  const employee = await prisma.employee.findFirst({
    where: { id: String(body.employeeId ?? ""), storeId: session.storeId, ...branchWhere(scope) },
  });
  if (!employee) return NextResponse.json({ error: "Xodim topilmadi" }, { status: 404 });
  // Pay comes out of the cash book of the employee's own branch.
  const branchId = employee.branchId ?? scope.branchId ?? scope.mainBranchId;

  const drawerId = await actingDrawerId(session, branchId);
  const payment = await prisma
    .$transaction(async (tx) => {
    await assertPayout(tx, { storeId: session.storeId, branchId, drawerId, method, amount, otherSource: true });
    const entry = await tx.ledgerEntry.create({
      data: {
        storeId: session.storeId,
        branchId,
        drawerId,
        direction: "OUT",
        amount,
        method,
        category: kind === "BONUS" ? BONUS_CATEGORY : SALARY_CATEGORY,
        note: `${kind === "BONUS" ? "Mukofot" : "Oylik"}: ${employee.name}${note ? ` · ${note}` : ""}`,
      },
    });
    return tx.salaryPayment.create({
      data: {
        storeId: session.storeId,
        branchId,
        employeeId: employee.id,
        amount,
        kind,
        method,
        note,
        forMonth,
        ledgerEntryId: entry.id,
      },
    });
    })
    .catch((error) => {
      if (error instanceof ShortOfMoney) return error;
      throw error;
    });
  if (payment instanceof ShortOfMoney) return NextResponse.json({ error: payment.message }, { status: 400 });

  return NextResponse.json({ payment }, { status: 201 });
}
