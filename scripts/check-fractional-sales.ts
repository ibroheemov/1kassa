// Decimal sales check: with the “Kasr miqdorlar” switch on, 2.5 kg can be sold, on debt, by instalments, from a draft or
// after an outage, and 2.5 pieces can't; with it off, nothing sells in decimals. Also what goods in different units are
// said to add up to.
//
//   npx tsx scripts/check-fractional-sales.ts            the wording only
//   npx tsx scripts/check-fractional-sales.ts --api      also the server's answers, against a running server (BASE_URL)
//
// It works in a throwaway store, which is deleted at the end.
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { toRussian } from "../src/lib/i18n/translate";
import { newSaleId } from "../src/lib/saleRequest";
import { orderPercent, orderProgress, orderTotals, qtyText, sellableQty, timesText, totalCells, totalOf, totalText } from "../src/lib/units";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

function wording() {
  const text = (...lines: [number, string?, string?][]) => totalText(totalOf(lines.map(([qty, unit, key]) => ({ qty, unit, key }))));
  assert.equal(text([2], [3, "dona"]), "5 dona");
  assert.equal(text([0.1, "kg"], [0.2, "Кг."]), "0.3 kg");
  assert.equal(text([2.5, "kg"], [3, "dona"]), "2 xil");
  assert.equal(text([2.5, "kg", "a"], [1, "kg", "a"], [3, "dona", "b"]), "2 xil");
  assert.equal(text(), "0 dona");
  assert.equal(text([1500, "pachka"]), "1,500 pachka");
  assert.deepEqual(totalCells(totalOf([{ qty: 1500, unit: "kg" }])), [1500, "kg"]);
  assert.deepEqual([qtyText(2.5, "kg"), qtyText(3), qtyText(3, "")], ["2.5 kg", "3 dona", "3 dona"]);
  assert.deepEqual([timesText(3, "dona"), timesText(3), timesText(2.5, "kg")], ["3", "3", "2.5 kg"]);
  const line = (unit: string, orderedQty: number, receivedQty: number) => ({ unit, orderedQty, receivedQty });
  assert.equal(orderProgress([line("kg", 2.5, 1.2), line("kg", 1, 0)]), "1.2 / 3.5 kg");
  assert.equal(orderProgress([line("kg", 2.5, 2.5), line("dona", 10, 9)]), "1 / 2 xil");
  assert.deepEqual(orderTotals([line("kg", 2.5, 2.5), line("dona", 10, 9)]), { ordered: 2, received: 1, unit: "xil" });
  assert.equal(orderPercent([line("kg", 4, 1), line("kg", 6, 4)]), 50);
  // Not swayed by the unit with the biggest numbers.
  assert.equal(orderPercent([line("kg", 2, 1), line("dona", 1000, 1000)]), 75);
  assert.equal(orderPercent([line("dona", 1000, 999), line("dona", 1, 1)]), 99);
  assert.equal(orderPercent([line("kg", 2.5, 2.5), line("dona", 10, 10)]), 100);
  assert.equal(orderPercent([]), 0);
  assert.deepEqual([sellableQty({ stock: 2.5, unit: "kg" }, true), sellableQty({ stock: 2.5, unit: "kg" }, false), sellableQty({ stock: 2.5, unit: "dona" }, true)], [2.5, 2, 2]);
  for (const [uz, ru] of [
    ["2.5 kg", "2.5 кг"], ["5 dona", "5 шт"], ["· 1,234.5 m²", "· 1,234.5 м²"], ["1.2 / 3.5 kg", "1.2 / 3.5 кг"], ["Omborda: 2.5 kg", "На складе: 2.5 кг"], ["Savat: 2.5 kg", "Корзина: 2.5 кг"],
    ["2 pozitsiya · 5.5 kg", "2 поз. · 5.5 кг"], ["Mix: omborda boshqa yo‘q (2.5 kg bor)", "Mix: на складе больше нет (есть 2.5 кг)"], ["Oq rulon", "Oq rulon"], ["Boshqa xizmat", "Boshqa xizmat"],
  ] as const) assert.equal(toRussian(uz), ru);
}

async function server() {
  const { prisma } = await import("../src/lib/prisma");
  const { createStore } = await import("../src/lib/createStore");
  const { branchStockQty, setStock } = await import("../src/lib/stock");
  const { wipeStoreData } = await import("../src/lib/storeWipe");
  const tag = Date.now().toString(36);
  const { store, owner, branch } = await createStore({ name: `Sotuv ${tag}`, slug: `sotuv-${tag}`, ownerName: "Ega", ownerPhone: `+99893${String(Date.now()).slice(-7)}` });
  const storeId = store.id;
  try {
    const drawer = await prisma.drawer.findFirstOrThrow({ where: { storeId, branchId: branch.id } });
    const customer = await prisma.customer.create({ data: { storeId, name: "M", phone: "+998900000000" } });
    const make = (sku: string, unit: string) => prisma.product.create({ data: { storeId, name: sku, sku: `${sku}${tag}`, price: 1150, costPrice: 700, unit } });
    const [nails, bricks] = [await make("MIX", "kg"), await make("GISHT", "dona")];
    const secret = new TextEncoder().encode(process.env.SESSION_SECRET ?? "dev-secret-change-me");
    const token = await new SignJWT({ storeId, userId: owner.id, role: "ADMIN" }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(secret);
    const send = async (path: string, body?: unknown, method = "POST") => {
      const res = await fetch(`${BASE_URL}${path}`, { method, headers: { "Content-Type": "application/json", Cookie: `savdo_session=${token}; savdo_branch=${branch.id}` }, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, body: await res.json().catch(() => ({})) };
    };
    const ok = async (path: string, body?: unknown, method = "POST") => {
      const answer = await send(path, body, method);
      assert.ok(answer.status < 300, `${path}: ${answer.status} ${JSON.stringify(answer.body)}`);
      return answer.body;
    };
    const refused = async (path: string, body: unknown, words?: RegExp) => {
      const answer = await send(path, body);
      assert.equal(answer.status, 400, `${path} ${JSON.stringify(body)}`);
      if (words) assert.match(answer.body.error, words);
    };
    const have = (p: { id: string }) => branchStockQty(prisma, p.id, branch.id);
    const start = () => Promise.all([nails, bricks].map((p) => setStock(prisma, { productId: p.id, branchId: branch.id, qty: 100 })));
    const line = (p: { id: string }, qty: number) => ({ productId: p.id, qty, unitPrice: 1150 });
    const cash = (items: object[], cashAmount: number, more: object = {}) => ({ id: newSaleId(), items, paymentMethod: "CASH", cashAmount, cardAmount: 0, ...more });
    const soon = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);

    for (const on of [false, true]) {
      await prisma.store.update({ where: { id: storeId }, data: { features: { fractionalQty: on, debtBook: true, installments: true, offlineSales: true } } });
      await start();
      await refused("/api/sales", cash([line(bricks, 2.5)], 2875));
      for (const qty of [0, -1, -2.5, "2", null]) await refused("/api/sales", { ...cash([], 0), items: [{ ...line(nails, 1), qty }] });
      await ok("/api/sales", cash([line(nails, 2), line(bricks, 3)], 5750));
      assert.deepEqual([await have(nails), await have(bricks)], [98, 97]);

      const draft = { items: [{ productId: nails.id, qty: 0.25 }, { productId: bricks.id, qty: 2 }], total: 2588, discountValue: 0, discountUnit: "percent" };
      await ok("/api/sale-drafts", draft);
      const { drafts } = await ok("/api/sale-drafts", undefined, "GET");
      assert.deepEqual([drafts[0].positions, drafts[0].lines.map((l: { qty: number }) => l.qty)], [2, [0.25, 2]]);

      if (!on) {
        await refused("/api/sales", cash([line(nails, 2.5)], 2875), /butun/);
        continue;
      }
      await start();
      // Cash, and back again when cancelled.
      const body = cash([line(nails, 2.5), line(bricks, 1)], 4025);
      const sold = await ok("/api/sales", body);
      assert.equal(await have(nails), 97.5);
      assert.equal((await ok("/api/sales", body)).saleId, sold.saleId);
      assert.equal(await have(nails), 97.5, "sent twice, sold once");
      const saved = await prisma.sale.findUniqueOrThrow({ where: { id: sold.saleId }, include: { items: true } });
      assert.deepEqual([saved.total, saved.profit], [4025, 4025 - 1750 - 700]);
      assert.deepEqual(saved.items.map((i) => `${i.qty} ${i.unit}`).sort(), ["1 dona", "2.5 kg"]);
      await ok(`/api/sales/${sold.saleId}/cancel`, {});
      assert.deepEqual([await have(nails), await have(bricks)], [100, 100]);

      // Ten times 0.1 kg leaves no crumbs, and the last of it can be sold.
      await setStock(prisma, { productId: nails.id, branchId: branch.id, qty: 1.05 });
      for (let i = 0; i < 10; i++) await ok("/api/sales", cash([line(nails, 0.1)], 115));
      assert.equal(await have(nails), 0.05);
      await refused("/api/sales", cash([line(nails, 0.1)], 115), /0\.05 kg/);
      await ok("/api/sales", cash([line(nails, 0.05)], 58));
      assert.equal(await have(nails), 0);
      await start();
      await refused("/api/sales", cash([line(nails, 2.5004)], 2875), /kasr/);
      await refused("/api/sales", cash([line(nails, 2.5)], 2876));

      // On debt, and by instalments.
      const owed = await ok("/api/sales", { ...cash([line(nails, 0.5)], 0), paymentMethod: "CREDIT", customerId: customer.id, debt: { dueDate: soon } });
      const debt = await prisma.debtEntry.findFirstOrThrow({ where: { saleId: owed.saleId } });
      assert.deepEqual([debt.item, debt.totalAmount], ["MIX × 0.5 kg", 575]);
      const contract = await ok("/api/sales", { ...cash([line(nails, 2.5)], 0), paymentMethod: "CREDIT", customerId: customer.id, installment: { months: 3, firstDueDate: soon, markupPercent: 0 } });
      assert.deepEqual([contract.total, contract.items], [2875, [{ name: "MIX", qty: 2.5, unit: "kg", price: 1150 }]]);
      assert.equal(await have(nails), 97);

      // Sold during an outage. It is taken even if the switch was turned off before it arrived: the goods are gone.
      const late = (qty: number, cashAmount: number) => ({ id: newSaleId(), soldAt: new Date(Date.now() - 60_000).toISOString(), userId: owner.id, branchId: branch.id, drawerId: drawer.id, items: [line(nails, qty)], cashAmount, cardAmount: 0 });
      const outage = late(1.25, 1438);
      await ok("/api/sales/offline", outage);
      await ok("/api/sales/offline", outage);
      assert.equal(await have(nails), 95.75);
      for (const qty of [0, -1, 0.0004, 1.2504]) await refused("/api/sales/offline", late(qty, 0));
      await prisma.store.update({ where: { id: storeId }, data: { features: { offlineSales: true } } });
      const short = await ok("/api/sales/offline", late(96.5, 110975));
      assert.deepEqual(short.issues.map((i: { kind: string; qty: number }) => [i.kind, i.qty]), [["OVERSOLD", 0.75]]);
      const flagged = await ok("/api/sale-issues", undefined, "GET");
      assert.deepEqual(flagged.sales[0].issues.map((i: { qty: number; unit: string; stockNow: number }) => [i.qty, i.unit, i.stockNow]), [[0.75, "kg", -0.75]]);
    }

    // What the sales page says was sold: kilos and pieces together are counted as products.
    const { summary, rows } = await ok("/api/sales?period=today", undefined, "GET");
    assert.deepEqual([summary.itemsSold.unit, summary.itemsSold.kinds], [null, 2]);
    assert.ok(rows.every((r: { items: { unit: string }[] }) => r.items.every((i) => i.unit)));
    await prisma.sale.updateMany({ where: { storeId, items: { some: { productId: bricks.id } } }, data: { canceled: true } });
    const only = (await ok("/api/sales?period=today", undefined, "GET")).summary.itemsSold;
    const active = await prisma.saleItem.aggregate({ where: { sale: { storeId, canceled: false } }, _sum: { qty: true } });
    assert.deepEqual([only.unit, only.qty], ["kg", Math.round(active._sum.qty! * 1000) / 1000]);
    const sellers = await ok("/api/finance/sellers?period=month", undefined, "GET");
    assert.equal(sellers.rows[0].sold.unit, "kg");
  } catch (error) {
    // Printed here, in case cleaning up fails too.
    console.error(error);
    throw error;
  } finally {
    await wipeStoreData(storeId);
    // Drafts aren't part of the wipe yet; they go with the store.
    await prisma.store.delete({ where: { id: storeId } });
    await prisma.$disconnect();
  }
}

async function main() {
  wording();
  if (process.argv.includes("--api")) await server();
  console.log("Fractional sales: OK");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
