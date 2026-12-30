// Flagged sale check: sales made offline that don't fit the stock or the drawer must be listed to the store's admins,
// each branch its own, until they are marked as dealt with.
//
//   npx tsx scripts/check-sale-issues.ts            needs the dev server running (BASE_URL, default localhost:3000)
//
// It works in two throwaway stores, which are deleted at the end.
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { newSaleId } from "../src/lib/saleRequest";
import type { FlaggedSales } from "../src/lib/saleIssues";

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
  const check = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn();
      console.log(`  ok    ${label}`);
    } catch (error) {
      failures++;
      console.log(`  FAIL  ${label}\n        ${error instanceof Error ? error.message : error}`);
    }
  };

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
    const user = async (role: "ADMIN" | "CASHIER") => {
      const row = await prisma.user.create({ data: { storeId, name: `N-${role}`, login: `${name}_${role}_${tag}`, password: "-", role } });
      return { userId: row.id, role };
    };
    const admin: Who = await user("ADMIN");
    const cashier: Who = await user("CASHIER");
    const row = await prisma.employee.create({ data: { storeId, branchId: a.id, name: "E" } });
    const employee: Who = { userId: row.id, employeeId: row.id, role: "EMPLOYEE" };
    const call = async (who: Who | null, method: string, path: string, body?: unknown, branchId?: string) => {
      const token = who && (await new SignJWT({ ...who, storeId }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(secret));
      const res = await fetch(BASE_URL + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Cookie: `savdo_session=${token}${branchId ? `; savdo_branch=${branchId}` : ""}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: res.status, data: await res.json().catch(() => ({})) };
    };
    /** A sale of `sold` made offline an hour ago, when the branch has `has`. */
    const lateSale = async (at: typeof a, has: number, sold: number) => {
      const product = await prisma.product.create({ data: { storeId, name: `Tovar ${has}-${sold}`, sku: newSaleId(), price: 1000, costPrice: 400 } });
      await setStock(prisma, { productId: product.id, branchId: at.id, qty: has });
      const id = newSaleId();
      const res = await call(admin, "POST", "/api/sales/offline", {
        id, soldAt: new Date(Date.now() - 3_600_000).toISOString(), userId: admin.userId, branchId: at.id, drawerId: at.drawers[0].id,
        items: [{ productId: product.id, qty: sold, unitPrice: 1000 }], cashAmount: sold * 1000, cardAmount: 0,
      });
      assert.equal(res.status, 200, JSON.stringify(res.data));
      return id;
    };
    const list = async (branchId?: string) => (await call(admin, "GET", "/api/sale-issues", undefined, branchId)).data as FlaggedSales;
    return { storeId, a, b, admin, cashier, employee, call, lateSale, list };
  }

  try {
    const one = await makeStore("flags-one");
    const two = await makeStore("flags-two");
    const { a, b, admin, call } = one;
    const short = await one.lateSale(a, 1, 3);
    const fine = await one.lateSale(a, 5, 2);
    const inB = await one.lateSale(b, 0, 1);
    const ids = (answer: FlaggedSales) => answer.sales.map((s) => s.sale.id).sort();
    const settle = (id: string, resolved = true, who: Who | null = admin, branchId?: string) =>
      call(who, "PATCH", `/api/sale-issues/${id}`, { resolved }, branchId);

    await check("an oversold sale is listed with what was missing and the stock now; a fitting one is not", async () => {
      const answer = await one.list();
      assert.deepEqual(ids(answer), [short]);
      assert.equal(answer.total, 1);
      assert.ok(!ids(answer).includes(fine));
      const [{ sale, branchName, drawerName, cashAmount, issues }] = answer.sales;
      assert.deepEqual([sale.total, cashAmount, branchName, drawerName], [3000, 3000, "A", "Main"]);
      assert.ok(sale.syncedAt && sale.syncedAt > sale.createdAt);
      assert.deepEqual(issues.map((i) => [i.kind, i.productName, i.qty, i.stockNow]), [["OVERSOLD", "Tovar 1-3", 2, -2]]);
    });
    await check("each branch shows its own; all branches show both", async () => {
      assert.deepEqual(ids(await one.list(b.id)), [inB]);
      assert.deepEqual(ids(await one.list("all")), [short, inB].sort());
    });
    await check("only admins see or settle them", async () => {
      for (const [who, status] of [[one.cashier, 403], [one.employee, 403], [null, 401]] as const) {
        assert.equal((await call(who, "GET", "/api/sale-issues")).status, status);
        assert.equal((await settle(short, true, who)).status, status);
      }
      assert.equal((await one.list()).total, 1);
    });
    await check("another store or branch can't be touched", async () => {
      assert.equal((await two.call(two.admin, "PATCH", `/api/sale-issues/${short}`, { resolved: true })).status, 404);
      assert.equal((await settle(inB)).status, 404);
      assert.equal((await settle(fine)).status, 404);
      assert.equal((await two.list("all")).total, 0);
      assert.equal((await one.list("all")).total, 2);
    });
    await check("a wrong request changes nothing", async () => {
      assert.equal((await call(admin, "PATCH", `/api/sale-issues/${short}`, { resolved: "yes" })).status, 400);
      assert.equal((await call(admin, "PATCH", `/api/sale-issues/${short}`)).status, 400);
      assert.equal((await one.list()).total, 1);
    });
    const flag = () => prisma.saleIssue.findFirstOrThrow({ where: { saleId: short } });
    await check("settling takes it off the list, says who did it, and leaves the stock alone", async () => {
      assert.equal((await settle(short)).status, 200);
      assert.equal((await one.list()).total, 0);
      const row = await flag();
      assert.equal(row.resolvedByName, "N-ADMIN");
      assert.equal((await prisma.branchStock.findFirstOrThrow({ where: { productId: row.productId!, branchId: a.id } })).qty, -2);
      await settle(short);
      assert.deepEqual((await flag()).resolvedAt, row.resolvedAt, "settled twice: the first time stays");
    });
    await check("it can be taken back", async () => {
      assert.equal((await settle(short, false)).status, 200);
      assert.equal((await one.list()).total, 1);
      assert.equal((await flag()).resolvedByName, null);
    });
    await check("cancelling the sale settles it for good", async () => {
      assert.equal((await call(admin, "POST", `/api/sales/${short}/cancel`, {})).status, 200);
      assert.equal((await one.list()).total, 0);
      assert.equal((await settle(short, false)).status, 404);
      assert.equal((await one.list()).total, 0);
    });
    await check("the sales list marks sales made offline", async () => {
      const { data } = await call(admin, "GET", "/api/sales?period=today");
      const row = (data.rows as { id: string; syncedAt: string | null }[]).find((r) => r.id === fine);
      // Just after midnight an hour ago was yesterday.
      if (new Date(Date.now() - 3_600_000).getDate() === new Date().getDate()) assert.ok(row?.syncedAt);
    });
  } finally {
    for (const storeId of stores) {
      await wipeStoreData(storeId);
      await prisma.store.delete({ where: { id: storeId } });
    }
    await prisma.$disconnect();
  }
  if (failures) {
    console.log(`Flagged sales: ${failures} failed`);
    process.exit(1);
  }
  console.log("Flagged sales: all checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
