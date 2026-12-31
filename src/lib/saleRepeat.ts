import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import { formatNumber } from "./format";
import { receiptNumber } from "./receipt";

// The till names each sale with an id of its own (lib/saleRequest.ts), so a request sent again after a lost answer
// finds the sale it already made instead of making a second one.

/** Lower case, since the sales list looks a receipt number up in lower case. */
const SALE_ID = /^[a-z][a-z0-9]{19,31}$/;

export const isSaleId = (id: unknown): id is string => typeof id === "string" && SALE_ID.test(id);

/** Tells a true repeat from a changed cart sent under the same id. */
export function saleRequestHash(body: Record<string, unknown>) {
  return createHash("sha256").update(JSON.stringify({ ...body, id: undefined })).digest("hex");
}

/**
 * The answer to a sale request whose id is already taken, or null when it is free. `saved` tells the till that the
 * id is used up, so what is in the cart now can only be sold as another sale.
 */
export async function repeatedSale(id: string, storeId: string, requestHash: string) {
  const sale = await prisma.sale.findUnique({
    where: { id },
    select: {
      storeId: true,
      requestHash: true,
      canceled: true,
      total: true,
      creditDebt: { select: { id: true } },
      items: { select: { name: true, qty: true, unit: true, price: true }, orderBy: { id: "asc" } },
    },
  });
  if (!sale) return null;
  if (sale.storeId !== storeId) return NextResponse.json({ error: "Savdo raqami noto'g'ri" }, { status: 409 });
  const refuse = (error: string) => NextResponse.json({ error, saved: true }, { status: 409 });
  if (sale.canceled) return refuse(`Bu savdo saqlangan va keyin bekor qilingan (chek ${receiptNumber(id)})`);
  if (sale.requestHash !== requestHash) {
    return refuse(
      `Bu savdo avval saqlangan: chek ${receiptNumber(id)}, ${formatNumber(sale.total)} so'm. Keyingi o'zgarishlar unga kirmadi. Sotuvlarda tekshiring; yana bossangiz, yangi savdo saqlanadi`,
    );
  }
  return NextResponse.json({
    ok: true,
    saleId: id,
    ...(sale.creditDebt ? { total: sale.total, items: sale.items } : {}),
  });
}

/** Saves a sale unless `repeated` finds it saved already, also when the same request is running at this very moment. */
export async function saveOnce(repeated: () => Promise<NextResponse | null>, save: () => Promise<NextResponse>) {
  const before = await repeated();
  if (before) return before;
  // When this one fails, the other may have saved the sale (and taken the last item this one missed), so look again
  // before answering.
  try {
    const answer = await save();
    return answer.ok ? answer : ((await repeated()) ?? answer);
  } catch (error) {
    const saved = await repeated();
    if (saved) return saved;
    throw error;
  }
}
