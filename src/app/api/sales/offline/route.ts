import { NextRequest, NextResponse } from "next/server";
import { getScope } from "@/lib/scope";
import { lateSaleInput, repeatedLateSale, saveLateSale } from "@/lib/lateSale";
import { saveOnce } from "@/lib/saleRepeat";

/**
 * Takes one sale that was made while the till was offline. The goods and the money have already changed hands, so
 * what the till at the counter would refuse (no stock left, a closed shift) is saved here and flagged instead.
 */
export async function POST(req: NextRequest) {
  const scope = await getScope();
  if (!scope) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const parsed = lateSaleInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Oflayn savdo ma'lumotlari noto'g'ri" }, { status: 400 });
  const input = parsed.data;
  return saveOnce(
    () => repeatedLateSale(scope.storeId, input),
    () => saveLateSale(scope, input),
  );
}
