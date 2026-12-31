import { prisma } from "./prisma";
import { todayYmd, ymd } from "./debtBook";
import { addMonths, scheduleRows, type DueRow } from "./installmentPlan";
import { receiptNumber } from "./receipt";

export type ContractStatus = "OVERDUE" | "TODAY" | "ACTIVE" | "CLOSED";

export type Contract = {
  id: string;
  saleId: string | null;
  number: string;
  customerName: string;
  customerPhone: string | null;
  items: { name: string; qty: number; unit?: string; price: number }[];
  months: number;
  baseTotal: number;
  /** The whole price of the contract: the down payment and what was financed. */
  total: number;
  downPayment: number;
  financed: number;
  paid: number;
  remaining: number;
  overdue: number;
  status: ContractStatus;
  /** The first month not yet paid in full; null once closed. */
  next: DueRow | null;
  schedule: DueRow[];
  payments: { id: string; amount: number; date: string; note: string | null }[];
  createdBy: string;
  /** YYYY-MM-DD */
  date: string;
};

export type InstallmentSummary = { outstanding: number; dueThisWeek: number; overdue: number; collectedThisMonth: number };

/** The store's installment contracts (customers and their debts are shared by its branches) and the page's totals. */
export async function listContracts(storeId: string) {
  const ledgers = await prisma.creditLedger.findMany({
    where: { storeId, plan: { isNot: null } },
    include: {
      customer: { select: { name: true, phone: true } },
      sale: { include: { items: true } },
      plan: { include: { dues: true } },
      payments: { orderBy: { createdAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
  });
  const today = todayYmd();
  const weekEnd = ymd(new Date(Date.now() + 7 * 86400000));
  const month = today.slice(0, 7);
  const summary: InstallmentSummary = { outstanding: 0, dueThisWeek: 0, overdue: 0, collectedThisMonth: 0 };

  const contracts: Contract[] = ledgers.map((ledger) => {
    const plan = ledger.plan!;
    const schedule = scheduleRows(
      plan.dues.map((d) => ({ seq: d.seq, date: ymd(d.dueDate), amount: d.amount })),
      ledger.paidAmount,
      today,
    );
    const open = schedule.filter((row) => row.state !== "PAID");
    const overdue = open.filter((row) => row.state === "OVERDUE").reduce((s, row) => s + row.amount - row.paid, 0);
    const remaining = ledger.totalAmount - ledger.paidAmount;
    summary.outstanding += remaining;
    summary.overdue += overdue;
    summary.dueThisWeek += open
      .filter((row) => row.date >= today && row.date < weekEnd)
      .reduce((s, row) => s + row.amount - row.paid, 0);
    summary.collectedThisMonth += ledger.payments
      .filter((p) => ymd(p.createdAt).startsWith(month))
      .reduce((s, p) => s + p.amount, 0);
    return {
      id: ledger.id,
      saleId: ledger.saleId,
      number: receiptNumber(ledger.saleId ?? ledger.id),
      customerName: ledger.customer.name,
      customerPhone: ledger.customer.phone,
      items: ledger.sale?.items.map((i) => ({ name: i.name, qty: i.qty, unit: i.unit, price: i.price })) ?? [],
      months: plan.months,
      baseTotal: plan.baseTotal,
      total: plan.downPayment + ledger.totalAmount,
      downPayment: plan.downPayment,
      financed: ledger.totalAmount,
      paid: ledger.paidAmount,
      remaining,
      overdue,
      status: remaining <= 0 ? "CLOSED" : overdue > 0 ? "OVERDUE" : open[0]?.state === "TODAY" ? "TODAY" : "ACTIVE",
      next: open[0] ?? null,
      schedule,
      payments: ledger.payments.map((p) => ({ id: p.id, amount: p.amount, date: ymd(p.createdAt), note: p.note })),
      createdBy: plan.createdByName,
      date: ymd(ledger.createdAt),
    };
  });
  // The most urgent first: by the date of the next unpaid month; closed ones last.
  contracts.sort((a, b) => (a.next?.date ?? addMonths(today, 1200)).localeCompare(b.next?.date ?? addMonths(today, 1200)));
  return { contracts, summary };
}
