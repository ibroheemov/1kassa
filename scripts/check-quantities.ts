// Quantity check: decimals must add up without leaving a trace, a line must cost the same wherever it is counted, and
// until the screens can take decimals the server must refuse them.
//
//   npx tsx scripts/check-quantities.ts            database and arithmetic only
//   npx tsx scripts/check-quantities.ts --api      also the server's answers, against a running dev server (BASE_URL)
//
// It works in a throwaway store, which is deleted at the end.
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { formatQty, isWholeQty, lineTotal, parseQty, roundQty, sumQty } from "../src/lib/qty";
import { newSaleId } from "../src/lib/saleRequest";
import { allowsFractions } from "../src/lib/units";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

function arithmetic() {
  assert.equal(roundQty(0.1 + 0.2), 0.3);
  assert.equal(roundQty(-0.0001), 0);
  assert.equal(sumQty(Array.from({ length: 10 }, () => ({ qty: 0.1 }))), 1);
  // Exactly half a so'm goes up, though 1150 * 0.35 falls just short of it.
  assert.equal(lineTotal(1150, 0.35), 403);
  assert.equal(lineTotal(12_500, 2.5), 31_250);
  // Whole quantities cost what plain multiplication gives.
  for (let i = 0; i < 20_000; i++) {
    const price = Math.floor(Math.random() * 50_000_000);
    const qty = Math.floor(Math.random() * 5000) - 1000;
    assert.equal(lineTotal(price, qty), price * qty + 0);
  }
  // Against exact arithmetic, for every kind of decimal.
  for (let i = 0; i < 20_000; i++) {
    const price = Math.floor(Math.random() * 5_000_000);
    const thousandths = Math.floor(Math.random() * 1_000_000);
    const exact = Number((BigInt(price) * BigInt(thousandths) + BigInt(500)) / BigInt(1000));
    assert.equal(lineTotal(price, thousandths / 1000), exact, `${price} x ${thousandths / 1000}`);
  }
  for (const [text, qty] of [["2.5", 2.5], ["2,5", 2.5], [".5", 0.5], ["3.", 3], ["1 200", 1200], ["0.0004", 0], ["7", 7]] as const) {
    assert.equal(parseQty(text), qty, text);
  }
  for (const text of ["", ".", "abc", "-1", "1,000.5", "1.2.3", "1e5", "4780012345678"]) assert.equal(parseQty(text), null, text);
  assert.equal(formatQty(1234.5), "1,234.5");
  assert.equal(formatQty(-0.25), "-0.25");
  assert.equal(formatQty(1_000_000), "1,000,000");
  assert.ok(isWholeQty(3) && !isWholeQty(2.5) && !isWholeQty("3") && !isWholeQty(NaN) && !isWholeQty(4780012345678));
  assert.ok(allowsFractions("Kg") && !allowsFractions("dona") && !allowsFractions("pachka"));
}

async function main() {
  arithmetic();
  const { prisma } = await import("../src/lib/prisma");
  const { createStore } = await import("../src/lib/createStore");
  const { branchStockQty, changeStock, setStock } = await import("../src/lib/stock");
  const { wipeStoreData } = await import("../src/lib/storeWipe");
  const tag = Date.now().toString(36);
  const { store, owner, branch } = await createStore({ name: `Miqdor ${tag}`, slug: `miqdor-${tag}`, ownerName: "Ega", ownerPhone: `+99890${String(Date.now()).slice(-7)}` });
  const storeId = store.id;
  const branchId = branch.id;
  try {
    const newProduct = (sku: string, unit: string) =>
      prisma.product.create({ data: { storeId, name: `${sku} ${tag}`, sku: `${sku}${tag}`, price: 1150, costPrice: 700, unit } });
    const nails = await newProduct("MIX", "kg");
    const at = { productId: nails.id, branchId };
    const counts = async () => [
      await branchStockQty(prisma, nails.id, branchId),
      (await prisma.product.findUniqueOrThrow({ where: { id: nails.id } })).stock,
    ];

    await setStock(prisma, { ...at, qty: 1 });
    for (let i = 0; i < 10; i++) await prisma.$transaction((tx) => changeStock(tx, { ...at, delta: -0.1 }));
    assert.deepEqual(await counts(), [0, 0], "ten sales of 0.1 kg empty 1 kg");

    await setStock(prisma, { ...at, qty: 5 });
    await Promise.all(Array.from({ length: 8 }, () => prisma.$transaction((tx) => changeStock(tx, { ...at, delta: -0.3 }), { maxWait: 20_000, timeout: 20_000 })));
    assert.deepEqual(await counts(), [2.6, 2.6], "sales at the same moment");

    // A barcode typed as a quantity, and what isn't a number.
    await assert.rejects(setStock(prisma, { ...at, qty: 4780012345678 }));
    await assert.rejects(prisma.$executeRaw`UPDATE "BranchStock" SET "qty" = 'NaN' WHERE "productId" = ${nails.id}`);
    assert.deepEqual(await counts(), [2.6, 2.6]);

    if (process.argv.includes("--api")) {
      const secret = new TextEncoder().encode(process.env.SESSION_SECRET ?? "dev-secret-change-me");
      const token = await new SignJWT({ storeId, userId: owner.id, role: "ADMIN" }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(secret);
      const send = async (path: string, body: unknown, method = "POST") => {
        const res = await fetch(`${BASE_URL}${path}`, { method, headers: { "Content-Type": "application/json", Cookie: `savdo_session=${token}` }, body: JSON.stringify(body) });
        return { status: res.status, body: await res.json().catch(() => ({})) };
      };
      await setStock(prisma, { ...at, qty: 100 });
      const sale = (qty: number, cashAmount: number) => ({ id: newSaleId(), items: [{ productId: nails.id, qty }], paymentMethod: "CASH", cashAmount });
      for (const qty of [2.5, 0, -1]) assert.equal((await send("/api/sales", sale(qty, Math.round(1150 * qty)))).status, 400, `sale of ${qty}`);
      const supplier = await prisma.supplier.create({ data: { storeId, name: "S" } });
      const receipt = (qty: number) => ({ supplierId: supplier.id, productId: nails.id, productName: "x", qty, totalCost: 1000, paymentMethod: "CREDIT" });
      assert.equal((await send("/api/goods-receipts", receipt(2.5))).status, 400, "goods receipt of 2.5");
      const product = { name: nails.name, sku: nails.sku, price: 1150, costPrice: 700, unit: "kg" };
      assert.equal((await send(`/api/products/${nails.id}`, { ...product, stock: 2.5 }, "PATCH")).status, 400, "stock edited to 2.5");
      assert.equal((await send("/api/products", { ...product, sku: `N${tag}`, stock: 2.5 })).status, 400, "new product with 2.5");
      assert.deepEqual(await counts(), [100, 100], "nothing refused has moved stock");

      const sold = sale(3, 3450);
      const answer = await send("/api/sales", sold);
      assert.equal(answer.status, 200, JSON.stringify(answer.body));
      const saved = await prisma.sale.findUniqueOrThrow({ where: { id: sold.id }, include: { items: true } });
      assert.deepEqual([saved.total, saved.profit, saved.items[0].qty, saved.items[0].unit], [3450, 1350, 3, "kg"]);
      assert.equal((await send("/api/goods-receipts", receipt(3))).status, 201);
      assert.deepEqual(await counts(), [100, 100]);
    }
    console.log("Quantities: OK");
  } finally {
    await wipeStoreData(storeId);
    await prisma.store.delete({ where: { id: storeId } });
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
