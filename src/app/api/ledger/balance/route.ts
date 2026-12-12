import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getScope } from "@/lib/scope";
import { availableDrawer, cardBalance, wholeSom } from "@/lib/cashHandover";
import { formatSom } from "@/lib/format";
import { ShortOfMoney, orShort } from "@/lib/payout";
import { BALANCE_FIX_CATEGORY } from "@/lib/stats";

/** The branch's Naqd balance as Moliya shows it: cash in − cash out − cash handed over ± approved count differences. */
async function branchCash(storeId: string, branchId: string) {
  const where = { storeId, branchId, method: "CASH" as const };
  const [cashIn, cashOut, handed] = await Promise.all([
    prisma.ledgerEntry.aggregate({ where: { ...where, direction: "IN" }, _sum: { amount: true } }),
    prisma.ledgerEntry.aggregate({ where: { ...where, direction: "OUT" }, _sum: { amount: true } }),
    prisma.cashHandover.aggregate({ where: { storeId, branchId, status: "APPROVED" }, _sum: { cashAmount: true, difference: true } }),
  ]);
  return (
    (cashIn._sum.amount ?? 0) -
    (cashOut._sum.amount ?? 0) -
    (handed._sum.cashAmount ?? 0) +
    (handed._sum.difference ?? 0)
  );
}

// Moliya -> Kirim/Chiqim: the owner sets the Naqd or Karta balance to what is really there (money counted in the till,
// the bank card's real balance). The difference is written as one "Qoldiq tuzatish" entry: it moves the balance but
// is never income, expense or profit, and it stays in the history.
export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const { session } = scope;
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Qoldiqni faqat do‘kon egasi o‘zgartira oladi" }, { status: 403 });
  if (!scope.branchId) return NextResponse.json({ error: "Avval filialni tanlang" }, { status: 400 });
  const branchId = scope.branchId;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const method = body.method === "CARD" ? "CARD" : "CASH";
  // The balance can't be below zero, so the new amount can't either.
  const target = wholeSom(body.amount);
  if (target === null) return NextResponse.json({ error: "Summani kiriting" }, { status: 400 });
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;

  const current = method === "CARD" ? await cardBalance(prisma, session.storeId, branchId) : await branchCash(session.storeId, branchId);
  const diff = target - current;
  if (diff === 0) return NextResponse.json({ ok: true, balance: target });

  // Cash is corrected in the branch's main till.
  const drawer = await prisma.drawer.findFirst({ where: { branchId, isMain: true }, select: { id: true } });
  if (!drawer) return NextResponse.json({ error: "Kassa topilmadi" }, { status: 400 });

  const label = method === "CARD" ? "Karta" : "Naqd";
  const result = await orShort(
    prisma.$transaction(async (tx) => {
      const entry = await tx.ledgerEntry.create({
        data: {
          storeId: session.storeId,
          branchId,
          drawerId: drawer.id,
          direction: diff > 0 ? "IN" : "OUT",
          amount: Math.abs(diff),
          method,
          category: BALANCE_FIX_CATEGORY,
          note: `${label}: ${formatSom(current)} → ${formatSom(target)}${note ? ` · ${note}` : ""}`,
        },
      });
      // With several tills the other ones keep their cash, so lowering the total may need more than the main one has.
      if (method === "CASH" && diff < 0 && (await availableDrawer(tx, session.storeId, branchId, drawer.id)) < 0) {
        throw new ShortOfMoney(
          "Asosiy kassada buncha naqd pul yo‘q: qolgani boshqa kassalarda. Avval ularni asosiy kassaga o‘tkazing.",
        );
      }
      return entry;
    }),
  );
  if (result instanceof ShortOfMoney) return NextResponse.json({ error: result.message }, { status: 400 });

  return NextResponse.json({ ok: true, balance: target, entry: result });
}
