import { serializable } from "./cashHandover";
import { todayYmd, ymd } from "./debtBook";
import { scheduleRows } from "./installmentPlan";

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

/**
 * Takes a payment toward a nasiya, an installment contract included. Serializable, so two payments made at the same
 * moment can't both fit into what is left.
 */
export function payCredit(p: {
  storeId: string;
  branchId: string;
  drawerId: string;
  ledgerId: string;
  amount: number;
  method: "CASH" | "CARD";
  employeeId?: string;
  note?: string;
}) {
  return serializable(async (tx) => {
    const ledger = await tx.creditLedger.findFirst({
      where: { id: p.ledgerId, storeId: p.storeId },
      include: { plan: { include: { dues: true } } },
    });
    if (!ledger) return fail(404, "Topilmadi");
    const remaining = ledger.totalAmount - ledger.paidAmount;
    if (!Number.isSafeInteger(p.amount) || p.amount <= 0 || p.amount > remaining) {
      return fail(400, `To'lov summasi 1 dan ${remaining} gacha bo'lishi kerak`);
    }

    // An installment is next due on the first month this payment doesn't cover in full.
    const dues = ledger.plan?.dues.map((d) => ({ seq: d.seq, date: ymd(d.dueDate), amount: d.amount }));
    const next = dues && scheduleRows(dues, ledger.paidAmount + p.amount, todayYmd()).find((row) => row.state !== "PAID");

    await tx.creditPayment.create({ data: { ledgerId: ledger.id, amount: p.amount, employeeId: p.employeeId, note: p.note } });
    await tx.creditLedger.update({
      where: { id: ledger.id },
      data: { paidAmount: { increment: p.amount }, ...(next ? { dueDate: new Date(next.date) } : {}) },
    });
    const label = ledger.plan ? "Bo‘lib to‘lash to‘lovi" : "Nasiya to'lovi";
    await tx.ledgerEntry.create({
      data: {
        storeId: p.storeId,
        branchId: p.branchId,
        drawerId: p.drawerId,
        direction: "IN",
        amount: p.amount,
        method: p.method,
        note: p.note ? `${label}: ${p.note}` : label,
      },
    });
    return { ok: true as const, handover: null };
  });
}
