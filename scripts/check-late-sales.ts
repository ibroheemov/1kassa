// Late sale check: sales made while a till was offline must be saved once, at their real time, and flagged when the
// stock or the drawer no longer fits them.
//
//   npx tsx scripts/check-late-sales.ts            needs the dev server running (BASE_URL, default localhost:3000)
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
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { setStock } = await import("../src/lib/stock");
  const { wipeStoreData } = await import("../src/lib/storeWipe");
  const secret = new TextEncoder().encode(process.env.SESSION_SECRET ?? "dev-secret-change-me");
  const tag = Date.now().toString(36);
  const stores: string[] = [];
  let failures = 0;

  type Who = { userId: string; role: "ADMIN" | "CASHIER" | "EMPLOYEE"; employeeId?: string };

  async function makeStore(name: string) {
    const store = await prisma.store.create({ data: { name, slug: `${name}-${tag}` } });
    const storeId = store.id;
    stores.push(storeId);
    const branch = (n: string, isMain: boolean) =>
      prisma.branch.create({
        data: { storeId, name: n, isMain, drawers: { create: { storeId, name: "Main", isMain: true } } },
        include: { drawers: true },
      });
    const a = await branch("A", true);
    const b = await branch("B", false);
    const user = await prisma.user.create({
      data: { storeId, name: "Boss", login: `${name}_${tag}`, password: "-", role: "ADMIN" },
    });
    const employee = async (n: string) => {
      const row = await prisma.employee.create({ data: { storeId, branchId: a.id, name: n } });
      return { userId: row.id, employeeId: row.id, role: "EMPLOYEE" as const };
    };
    const call = async (who: Who, path: string, body: unknown) => {
      const token = await new SignJWT({ ...who, storeId }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(secret);
      const res = await fetch(BASE_URL + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: `savdo_session=${token}` },
        body: JSON.stringify(body),
      });
      return { status: res.status, data: await res.json().catch(() => ({})) };
    };
    const product = async (qty: number, branchId = a.id) => {
      const row = await prisma.product.create({ data: { storeId, name: "P", sku: newSaleId(), price: 1000, costPrice: 400 } });
      await setStock(prisma, { productId: row.id, branchId, qty });
      return row.id;
    };
    const admin: Who = { userId: user.id, role: "ADMIN" };
    return { storeId, a, b, admin, employee, call, product };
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

  try {
    const one = await makeStore("late-one");
    const two = await makeStore("late-two");
    const { a, b, admin } = one;
    const PATH = "/api/sales/offline";
    const sale = (productId: string, more: Record<string, unknown> = {}) => ({
      id: newSaleId(),
      soldAt: ago(60).toISOString(),
      userId: admin.userId,
      branchId: a.id,
      drawerId: a.drawers[0].id,
      items: [{ productId, qty: 1, unitPrice: 900 }],
      cashAmount: 900,
      cardAmount: 0,
      ...more,
    });
    const send = (body: unknown, who: Who = admin) => one.call(who, PATH, body);
    const stockOf = async (productId: string) => (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock;
    const kinds = (answer: { data: { issues?: { kind: string }[] } }) => (answer.data.issues ?? []).map((i) => i.kind);
    const shift = (drawerId: string, branchId: string, who: Who, more = {}) =>
      prisma.shift.create({
        data: {
          storeId: one.storeId, branchId, drawerId, openedById: who.userId, openedByName: "S",
          openedAt: ago(120), openingExpected: 0, openingCounted: 0, ...more,
        },
      });

    await check("saved at its real time, price and split payment", async () => {
      const p = await one.product(5);
      const body = sale(p, { soldAt: ago(3 * 1440).toISOString(), cashAmount: 500, cardAmount: 300, discountAmount: 100 });
      const answer = await send(body);
      assert.deepEqual(answer, { status: 200, data: { ok: true, saleId: body.id, issues: [] } });
      const row = await prisma.sale.findUniqueOrThrow({ where: { id: body.id }, include: { ledgerEntries: true, items: true } });
      assert.equal(row.createdAt.toISOString(), body.soldAt);
      assert.ok(row.syncedAt && Date.now() - row.syncedAt.getTime() < 60_000);
      assert.deepEqual([row.total, row.profit, row.paymentMethod, row.items[0].price], [800, 400, "MIXED", 900]);
      assert.deepEqual(row.ledgerEntries.map((l) => `${l.method} ${l.amount}`).sort(), ["CARD 300", "CASH 500"]);
      for (const l of row.ledgerEntries) assert.equal(l.createdAt.toISOString(), body.soldAt);
      assert.equal(await stockOf(p), 4);
    });
    await check("eight copies at the same moment save one", async () => {
      const p = await one.product(0);
      const body = sale(p);
      const answers = await Promise.all(Array.from({ length: 8 }, () => send(body)));
      for (const answer of answers) {
        assert.equal(answer.status, 200);
        assert.deepEqual(answer.data.issues, [{ kind: "OVERSOLD", productId: p, qty: 1 }]);
      }
      assert.equal(await stockOf(p), -1);
      assert.equal(await prisma.saleIssue.count({ where: { saleId: body.id } }), 1);
      assert.equal(await prisma.ledgerEntry.count({ where: { saleId: body.id } }), 1);
    });
    await check("two tills selling the last item: both saved, one flagged", async () => {
      const p = await one.product(1);
      const answers = await Promise.all([send(sale(p)), send(sale(p))]);
      assert.deepEqual(answers.map((x) => x.status), [200, 200]);
      assert.deepEqual(answers.flatMap(kinds), ["OVERSOLD"]);
      assert.equal(await stockOf(p), -1);
    });
    await check("the shortage is only what was missing, over repeated lines too", async () => {
      const p = await one.product(2);
      const line = { productId: p, qty: 3, unitPrice: 100 };
      const answer = await send(sale(p, { items: [line, line], cashAmount: 600 }));
      assert.deepEqual(answer.data.issues, [{ kind: "OVERSOLD", productId: p, qty: 4 }]);
    });
    await check("tried the ordinary way first: found, not saved again", async () => {
      const p = await one.product(5);
      const body = sale(p);
      const { items, cashAmount, id } = body;
      assert.equal((await one.call(admin, "/api/sales", { id, items, cashAmount, paymentMethod: "CASH" })).status, 200);
      assert.equal((await send(body)).status, 200);
      assert.equal(await stockOf(p), 4);
      const other = await send({ ...body, items: [{ productId: p, qty: 2, unitPrice: 900 }], cashAmount: 1800 });
      assert.deepEqual([other.status, other.data.saved], [409, true]);
    });
    await check("ordinary checkout still refuses what is not in stock", async () => {
      const p = await one.product(0);
      const { items, cashAmount, id } = sale(p);
      assert.equal((await one.call(admin, "/api/sales", { id, items, cashAmount, paymentMethod: "CASH" })).status, 400);
      assert.equal(await stockOf(p), 0);
    });
    await check("a stock count after the sale is flagged, one before it is not", async () => {
      const p = await one.product(5);
      const audit = (finishedAt: Date) =>
        prisma.inventoryAudit.create({
          data: {
            storeId: one.storeId, branchId: a.id, name: "count", status: "FINISHED", appliedToStock: true, finishedAt,
            createdById: admin.userId, createdByName: "Boss",
            items: { create: { productId: p, productName: "P", sku: "P", expectedQty: 5, countedQty: 5 } },
          },
        });
      await audit(ago(90));
      assert.deepEqual(kinds(await send(sale(p))), []);
      await audit(ago(30));
      assert.deepEqual(kinds(await send(sale(p))), ["STOCK_COUNTED"]);
    });
    await check("cancelling returns the goods and settles the flags", async () => {
      const p = await one.product(0);
      const body = sale(p);
      await send(body);
      assert.equal((await one.call(admin, `/api/sales/${body.id}/cancel`, {})).status, 200);
      const issue = await prisma.saleIssue.findFirstOrThrow({ where: { saleId: body.id } });
      assert.ok(issue.resolvedAt);
      assert.equal(issue.resolvedByName, "Boss");
      assert.equal(await stockOf(p), 0);
      assert.equal((await send(body)).status, 200, "a repeat after cancelling must still settle the till's queue");
      assert.equal(await stockOf(p), 0);
    });
    await check("impossible times are refused, a slightly fast clock is not", async () => {
      const p = await one.product(5);
      assert.equal((await send(sale(p, { soldAt: ago(-60).toISOString() }))).status, 400);
      assert.equal((await send(sale(p, { soldAt: ago(31 * 1440).toISOString() }))).status, 400);
      const body = sale(p, { soldAt: ago(-2).toISOString() });
      assert.equal((await send(body)).status, 200);
      assert.ok((await prisma.sale.findUniqueOrThrow({ where: { id: body.id } })).createdAt <= new Date());
    });
    await check("only cash and card, whole numbers, and sums that add up", async () => {
      const p = await one.product(5);
      const line = (qty: number, unitPrice = 900) => ({ items: [{ productId: p, qty, unitPrice }] });
      for (const more of [
        { cashAmount: 1 }, line(0), line(-1), line(1.5), line(1, -900), { items: [] }, { discountAmount: 901, cashAmount: 0 },
        { installment: { months: 3 } }, { debt: {} }, { customAmounts: { Click: 900 } }, { needsDelivery: true },
        { id: "x" }, { soldAt: "yesterday" },
      ]) {
        assert.equal((await send(sale(p, more))).status, 400, JSON.stringify(more));
      }
      assert.equal(await stockOf(p), 5);
    });

    const seller = await one.employee("Seller");
    const colleague = await one.employee("Colleague");
    const mainDrawer = a.drawers[0].id;
    await check("a seller's own open shift: saved under their name, no flag", async () => {
      const p = await one.product(5);
      const s = await shift(mainDrawer, a.id, seller);
      const body = sale(p, { userId: seller.userId, shiftId: s.id, employeeId: colleague.employeeId });
      assert.deepEqual(kinds(await send(body, seller)), []);
      assert.equal((await prisma.sale.findUniqueOrThrow({ where: { id: body.id } })).soldById, seller.employeeId);
      await prisma.shift.update({ where: { id: s.id }, data: { status: "CLOSED", closedAt: ago(10) } });
      const late = await send(sale(p, { userId: seller.userId, shiftId: s.id }), seller);
      assert.deepEqual([late.status, kinds(late)], [200, ["SHIFT"]]);
    });
    await check("closing a shift while its sale arrives never loses the cash unnoticed", async () => {
      for (let i = 0; i < 8; i++) {
        const p = await one.product(5);
        const drawer = await prisma.drawer.create({ data: { storeId: one.storeId, branchId: a.id, name: `R${i}` } });
        const s = await shift(drawer.id, a.id, admin);
        const [late, close] = await Promise.all([
          send(sale(p, { drawerId: drawer.id, shiftId: s.id })),
          one.call(admin, `/api/shifts/${s.id}/close`, { countedCash: 900 }),
        ]);
        assert.equal(late.status, 200);
        const after = await prisma.shift.findUniqueOrThrow({ where: { id: s.id } });
        // Closed without the sale: flagged. Closed with it, or told to try again: not flagged.
        const missed = close.status === 200 && after.closingExpected === 0;
        assert.deepEqual(kinds(late), missed ? ["SHIFT"] : [], `close ${close.status}, expected ${after.closingExpected}`);
        await prisma.shift.updateMany({ where: { id: s.id }, data: { status: "CLOSED", closedAt: new Date() } });
        await prisma.drawer.update({ where: { id: drawer.id }, data: { active: false } });
      }
    });
    await check("a drawer switched off since: the cash goes to the main one, flagged", async () => {
      const p = await one.product(5);
      const off = await prisma.drawer.create({ data: { storeId: one.storeId, branchId: a.id, name: "Off", active: false } });
      const body = sale(p, { drawerId: off.id });
      assert.ok(kinds(await send(body)).includes("DRAWER_CLOSED"));
      const row = await prisma.ledgerEntry.findFirstOrThrow({ where: { saleId: body.id } });
      assert.equal(row.drawerId, mainDrawer);
    });
    await check("who may send: the seller or an admin, in the right branch", async () => {
      const p = await one.product(5);
      const own = sale(p, { userId: seller.userId, employeeId: seller.employeeId });
      assert.equal((await send(own, colleague)).status, 403);
      assert.equal((await send({ ...own, userId: colleague.userId, branchId: b.id, drawerId: b.drawers[0].id }, colleague)).status, 403);
      assert.equal((await send({ ...own, drawerId: b.drawers[0].id })).status, 404);
      await prisma.employee.update({ where: { id: seller.employeeId }, data: { active: false } });
      assert.equal((await send(own, seller)).status, 401);
      assert.equal((await send(own)).status, 200);
      assert.equal((await prisma.sale.findUniqueOrThrow({ where: { id: own.id } })).soldById, seller.employeeId);
    });
    await check("another store's ids are refused", async () => {
      const p = await one.product(5);
      const theirs = await two.product(5);
      assert.equal((await send(sale(theirs))).status, 409);
      assert.equal((await send(sale(p, { branchId: two.a.id, drawerId: two.a.drawers[0].id }))).status, 404);
      const body = sale(p);
      await send(body);
      const answer = await two.call(two.admin, PATH, body);
      assert.deepEqual([answer.status, Object.keys(answer.data)], [409, ["error"]]);
      assert.equal(await stockOf(theirs), 5);
    });
    await check("signed out: refused", async () => {
      const res = await fetch(BASE_URL + PATH, { method: "POST", body: "{}" });
      assert.equal(res.status, 401);
    });
  } finally {
    for (const id of stores) {
      await prisma.inventoryAudit.deleteMany({ where: { storeId: id } });
      await wipeStoreData(id);
      await prisma.store.delete({ where: { id } });
    }
    await prisma.$disconnect();
  }
  console.log(failures ? `\nLate sales: ${failures} check(s) FAILED` : "\nLate sales: all checks passed");
  process.exit(failures ? 1 : 0);
}

void main();
