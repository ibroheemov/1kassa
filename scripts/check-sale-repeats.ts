// Repeated sale check: fails if sending the same sale again can save it twice.
//
//   npx tsx scripts/check-sale-repeats.ts            needs the dev server running (BASE_URL, default localhost:3000)
//
// It works in two throwaway stores, which are deleted at the end.
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { newSaleId } from "../src/lib/saleRequest";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { setStock } = await import("../src/lib/stock");
  const { wipeStoreData } = await import("../src/lib/storeWipe");
  const secret = new TextEncoder().encode(process.env.SESSION_SECRET ?? "dev-secret-change-me");
  const tag = Date.now().toString(36);
  const stores: string[] = [];
  let failures = 0;

  async function makeStore(name: string) {
    const store = await prisma.store.create({
      data: { name, slug: `${name}-${tag}`, features: { installments: true, debtBook: true } },
    });
    stores.push(store.id);
    const branch = await prisma.branch.create({ data: { storeId: store.id, name: "A", isMain: true } });
    const user = await prisma.user.create({
      data: { storeId: store.id, name, login: `${name}_${tag}`, password: "-", role: "ADMIN" },
    });
    const customer = await prisma.customer.create({ data: { storeId: store.id, name } });
    const token = await new SignJWT({ userId: user.id, storeId: store.id, role: "ADMIN" })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(secret);
    const send = async (body: unknown) => {
      const res = await fetch(`${BASE_URL}/api/sales`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: `savdo_session=${token}` },
        body: JSON.stringify(body),
      });
      return { status: res.status, data: await res.json().catch(() => ({})) };
    };
    const product = async (qty: number) => {
      const row = await prisma.product.create({
        data: { storeId: store.id, name: "P", sku: newSaleId(), price: 1000, costPrice: 400 },
      });
      await setStock(prisma, { productId: row.id, branchId: branch.id, qty });
      return row.id;
    };
    return { store, customer, send, product };
  }

  const check = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn();
      console.log(`  ok    ${label}`);
    } catch (error) {
      failures++;
      console.log(`  FAIL  ${label}\n        ${error instanceof Error ? error.message : error}`);
    }
  };
  /** One sale, `qty` taken from stock once, and one cash row. */
  const savedOnce = async (productId: string, stock: number, cash = 1000) => {
    const items = await prisma.saleItem.findMany({ where: { productId }, select: { saleId: true } });
    assert.equal(items.length, 1, `${items.length} sales saved`);
    assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock, stock);
    const rows = await prisma.ledgerEntry.findMany({ where: { saleId: items[0].saleId } });
    assert.deepEqual(rows.map((r) => r.amount), cash ? [cash] : []);
  };
  const cashSale = (productId: string) => ({
    items: [{ productId, qty: 1, unitPrice: 1000 }],
    paymentMethod: "CASH",
    cashAmount: 1000,
  });

  try {
    const one = await makeStore("rep-one");
    const two = await makeStore("rep-two");

    await check("a repeat returns the same sale", async () => {
      const p = await one.product(5);
      const body = { ...cashSale(p), id: newSaleId() };
      const first = await one.send(body);
      const again = await one.send(body);
      assert.equal(first.status, 200);
      assert.equal(first.data.saleId, body.id);
      assert.deepEqual(again, first);
      await savedOnce(p, 4);
    });
    for (const stock of [5, 1]) {
      await check(`eight at the same moment save one (stock ${stock})`, async () => {
        const p = await one.product(stock);
        const body = { ...cashSale(p), id: newSaleId() };
        const answers = await Promise.all(Array.from({ length: 8 }, () => one.send(body)));
        for (const answer of answers) assert.deepEqual(answer, { status: 200, data: { ok: true, saleId: body.id } });
        await savedOnce(p, stock - 1);
      });
    }
    await check("a changed cart under a used id is refused, not swallowed", async () => {
      const p = await one.product(5);
      const body = { ...cashSale(p), id: newSaleId() };
      await one.send(body);
      const changed = await one.send({ ...body, items: [{ productId: p, qty: 2, unitPrice: 1000 }], cashAmount: 2000 });
      assert.equal(changed.status, 409);
      assert.equal(changed.data.saved, true);
      await savedOnce(p, 4);
    });
    await check("a refused sale can be corrected under the same id", async () => {
      const p = await one.product(5);
      const body = { ...cashSale(p), id: newSaleId() };
      assert.equal((await one.send({ ...body, cashAmount: 1 })).status, 400);
      assert.equal((await one.send(body)).status, 200);
      await savedOnce(p, 4);
    });
    await check("a cancelled sale is not reported as sold", async () => {
      const p = await one.product(5);
      const body = { ...cashSale(p), id: newSaleId() };
      await one.send(body);
      await prisma.sale.update({ where: { id: body.id }, data: { canceled: true } });
      const again = await one.send(body);
      assert.deepEqual([again.status, again.data.saved], [409, true]);
    });
    await check("an installment repeat returns its prices and one contract", async () => {
      const p = await one.product(5);
      const now = new Date();
      const due = new Date(now.getTime() + 20 * 86400000).toISOString().slice(0, 10);
      const body = {
        ...cashSale(p),
        id: newSaleId(),
        paymentMethod: "CREDIT",
        cashAmount: 100,
        customerId: one.customer.id,
        installment: { months: 3, firstDueDate: due, markupPercent: 10 },
      };
      const first = await one.send(body);
      assert.equal(first.status, 200, JSON.stringify(first.data));
      assert.equal(first.data.total, 1100);
      assert.deepEqual(await one.send(body), first);
      assert.equal(await prisma.creditLedger.count({ where: { saleId: body.id } }), 1);
      await savedOnce(p, 4, 100);
    });
    await check("another store learns nothing from an id", async () => {
      const p = await one.product(5);
      const body = { ...cashSale(p), id: newSaleId() };
      await one.send(body);
      const other = await two.send({ ...cashSale(await two.product(5)), id: body.id });
      assert.equal(other.status, 409);
      assert.deepEqual(Object.keys(other.data), ["error"]);
    });
    await check("a malformed id is refused, and no id still sells", async () => {
      const p = await one.product(5);
      for (const id of ["", "x", "A".repeat(25), 7, null]) assert.equal((await one.send({ ...cashSale(p), id })).status, 400);
      assert.equal((await one.send(cashSale(p))).status, 200);
      await savedOnce(p, 4);
    });
  } finally {
    for (const id of stores) {
      await wipeStoreData(id);
      await prisma.store.delete({ where: { id } });
    }
    await prisma.$disconnect();
  }
  console.log(failures ? `\nRepeated sales: ${failures} check(s) FAILED` : "\nRepeated sales: all checks passed");
  process.exit(failures ? 1 : 0);
}

void main();
