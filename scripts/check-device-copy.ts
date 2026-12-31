// Device copy check: what a till saves to sell offline must match its own branch, hold nothing private, be refused to
// anyone else, and be searched the same way as on the server.
//
//   npx tsx scripts/check-device-copy.ts            needs the dev server running (BASE_URL, default localhost:3000)
//
// It works in two throwaway stores, which are deleted at the end.
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { SignJWT } from "jose";
import { joinParts, writeKnown, type PartsAnswer } from "../src/lib/copyParts";
import { copyCatalog, copyProductByCode } from "../src/lib/deviceCatalog";
import type { DeviceCopy } from "../src/lib/deviceCopy";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { setStock } = await import("../src/lib/stock");
  const { getCustomerRows } = await import("../src/lib/customerRows");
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
  const get = async (path: string, who?: Record<string, unknown>, cookie = "") => {
    const token = who && (await new SignJWT(who).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(secret));
    const res = await fetch(BASE_URL + path, { headers: token ? { Cookie: `savdo_session=${token}${cookie}` } : {} });
    const text = await res.text();
    return { status: res.status, cache: res.headers.get("cache-control"), text, data: JSON.parse(text) };
  };
  const PATH = "/api/pos/snapshot";

  try {
    const make = async (name: string, offlineSales: boolean) => {
      const store = await prisma.store.create({ data: { name, slug: `${name}-${tag}`, features: { offlineSales } } });
      stores.push(store.id);
      const user = await prisma.user.create({
        data: { storeId: store.id, name: "Boss", login: `${name}_${tag}`, password: "-", role: "ADMIN" },
      });
      const branch = (n: string, isMain: boolean) =>
        prisma.branch.create({ data: { storeId: store.id, name: n, isMain, drawers: { create: { storeId: store.id, name: "Main", isMain: true } } }, include: { drawers: true } });
      return { storeId: store.id, a: await branch("A", true), b: await branch("B", false), admin: { userId: user.id, storeId: store.id, role: "ADMIN" } };
    };
    const one = await make("copy-one", true);
    const two = await make("copy-two", false);

    const tools = await prisma.category.create({ data: { storeId: one.storeId, name: "Asboblar" } });
    const names = ["Krayshteyin 17-32", "Kronshteyn 20", "Drell Pollwon 550", "Choynak", "Чайник Витек", "Blender Shisha"];
    for (const [i, name] of names.entries()) {
      const p = await prisma.product.create({
        data: { storeId: one.storeId, name, sku: `Code${i}`, price: 1000 + i, costPrice: 777123, categoryId: i % 2 ? tools.id : null, imageUrl: "data:SECRETPHOTO" },
      });
      await setStock(prisma, { productId: p.id, branchId: one.a.id, qty: i % 3 });
      await setStock(prisma, { productId: p.id, branchId: one.b.id, qty: 50 + i });
    }
    // More than one page.
    await prisma.product.createMany({ data: Array.from({ length: 40 }, (_, i) => ({ storeId: one.storeId, name: `Mix ${String(i).padStart(2, "0")}`, sku: `mix${i}`, price: 5 })) });
    await prisma.product.create({ data: { storeId: one.storeId, name: "HIDDENONE", sku: "hid", price: 1, hidden: true } });
    await prisma.customer.create({ data: { storeId: one.storeId, name: "Ali", phone: "+998901112233", address: "SECRETADDRESS", note: "SECRETNOTE", telegramChatId: "SECRETCHAT" } });
    const worker = await prisma.employee.create({ data: { storeId: one.storeId, branchId: one.b.id, name: "Seller" } });
    const seller = { userId: worker.id, employeeId: worker.id, storeId: one.storeId, role: "EMPLOYEE" };

    const first = await get(PATH, one.admin);
    const copy = first.data.copy as DeviceCopy;

    await check("holds the branch's products and stock, the customers and the drawer", async () => {
      assert.equal(first.status, 200);
      assert.equal(copy.products.length, 46);
      assert.equal(copy.products.find((p) => p.sku === "Code2")?.stock, 2);
      assert.deepEqual(copy.customers.map((c) => [c.name, c.phone]), [["Ali", "+998901112233"]]);
      assert.deepEqual(copy.categories.map((c) => c.name), ["Asboblar"]);
      assert.equal(copy.drawerId, one.a.drawers[0].id);
      assert.deepEqual(copy.owner, { storeId: one.storeId, branchId: one.a.id, userId: one.admin.userId, role: "ADMIN" });
    });
    await check("leaves out cost prices, photos, hidden products and customer details", async () => {
      for (const secretText of ["777123", "costPrice", "SECRET", "HIDDENONE"]) assert.ok(!first.text.includes(secretText), secretText);
      assert.equal(first.cache, "no-store");
    });
    await check("a store that never touched the switch sells offline too", async () => {
      for (const features of [Prisma.DbNull, { debtBook: true }]) {
        await prisma.store.update({ where: { id: two.storeId }, data: { features } });
        assert.ok((await get(PATH, two.admin)).data.copy);
      }
      await prisma.store.update({ where: { id: two.storeId }, data: { features: { offlineSales: false } } });
    });
    await check("an unchanged copy is not sent again, a changed one is", async () => {
      const same = await get(`${PATH}?known=${copy.hash}`, one.admin);
      assert.deepEqual(Object.keys(same.data).sort(), ["takenAt", "unchanged"]);
      const p = copy.products.find((x) => x.sku === "Code2")!;
      await prisma.product.update({ where: { id: p.id }, data: { price: 9999 } });
      const changed = await get(`${PATH}?known=${copy.hash}`, one.admin);
      assert.equal(changed.data.copy.products.find((x: { id: string }) => x.id === p.id).price, 9999);
      await prisma.product.update({ where: { id: p.id }, data: { price: p.price } });
    });
    const ask = async (have: DeviceCopy | null, who = one.admin, cookie = "") => {
      const { data, text } = await get(`${PATH}?parts=${writeKnown(have?.parts)}`, who, cookie);
      const sent = data.parts ? Object.entries((data as PartsAnswer).parts).filter(([, p]) => p.data).map(([name]) => name).sort() : null;
      return { sent, text, data, copy: data.parts ? joinParts(data, have) : null };
    };
    const untimed = (c: DeviceCopy | null) => ({ ...c, takenAt: "" });
    await check("in parts: a new till gets all of them, and they make up the same copy", async () => {
      const got = await ask(null);
      assert.deepEqual(got.sent, ["customers", "products", "till"]);
      assert.deepEqual(untimed(got.copy), untimed((await get(PATH, one.admin)).data.copy));
      for (const secretText of ["777123", "costPrice", "SECRET", "HIDDENONE"]) assert.ok(!got.text.includes(secretText), secretText);
    });
    await check("in parts: only what changed is sent, and the copy stays whole", async () => {
      const start = (await ask(null)).copy!;
      const same = await ask(start);
      assert.deepEqual(same.sent, []);
      assert.ok(same.copy!.takenAt > start.takenAt);
      assert.deepEqual(untimed(same.copy), untimed(start));
      const p = start.products.find((x) => x.sku === "Code2")!;
      const ali = start.customers[0];
      const whole = async () => untimed((await get(PATH, one.admin)).data.copy);

      await setStock(prisma, { productId: p.id, branchId: one.a.id, qty: 77 });
      const sold = await ask(start);
      assert.deepEqual(sold.sent, ["products"]);
      assert.equal(sold.copy!.products.find((x) => x.id === p.id)!.stock, 77);
      assert.deepEqual(untimed(sold.copy), await whole());

      await prisma.customer.update({ where: { id: ali.id }, data: { phone: "+998900000000" } });
      const called = await ask(sold.copy);
      assert.deepEqual(called.sent, ["customers"]);
      assert.deepEqual(untimed(called.copy), await whole());

      await prisma.store.update({ where: { id: one.storeId }, data: { primaryColor: "#123456" } });
      const painted = await ask(called.copy);
      assert.deepEqual(painted.sent, ["till"]);
      assert.deepEqual(untimed(painted.copy), await whole());

      await setStock(prisma, { productId: p.id, branchId: one.a.id, qty: p.stock });
      await prisma.customer.update({ where: { id: ali.id }, data: { phone: ali.phone } });
      await prisma.store.update({ where: { id: one.storeId }, data: { primaryColor: null } });
    });
    await check("in parts: another branch brings its own stock and owner, but not the customers again", async () => {
      const start = (await ask(null)).copy;
      const other = await ask(start, one.admin, `; savdo_branch=${one.b.id}`);
      assert.deepEqual(other.sent, ["products", "till"]);
      assert.equal(other.copy!.owner.branchId, one.b.id);
      assert.equal(other.copy!.products.find((x) => x.sku === "Code2")!.stock, 52);
    });
    await check("in parts: a copy from the version before them is taken anew, a missing part is never made up", async () => {
      const old: DeviceCopy = { ...copy, parts: undefined };
      assert.deepEqual((await ask(old)).sent, ["customers", "products", "till"]);
      const unchanged = (await ask((await ask(null)).copy)).data as PartsAnswer;
      assert.equal(joinParts(unchanged, null), null);
      assert.equal(joinParts(unchanged, old), null);
      assert.deepEqual((await ask(null, two.admin)).data, { copy: null });
    });
    await check("what customers owe: nasiya and debts of every branch, without paid, cancelled or nameless ones", async () => {
      const ali = copy.customers[0].id;
      const day = (d: string) => new Date(`${d}T00:00:00Z`);
      const paid = await prisma.customer.create({ data: { storeId: one.storeId, name: "Vali" } });
      const owe = (customerId: string | null, branchId: string, totalAmount: number, paidAmount: number, dueDate: string, canceledAt?: Date) =>
        prisma.debtEntry.create({ data: { storeId: one.storeId, branchId, customerId, debtorName: "D", item: "Dazmol", note: "SECRETNOTE", totalAmount, paidAmount, dueDate: day(dueDate), canceledAt } });
      await prisma.creditLedger.create({ data: { storeId: one.storeId, branchId: one.a.id, customerId: ali, totalAmount: 900, paidAmount: 200, dueDate: day("2026-11-20") } });
      await owe(ali, one.b.id, 500, 100, "2026-10-05");
      await owe(ali, one.a.id, 5000, 0, "2026-01-01", new Date());
      await owe(null, one.a.id, 7000, 0, "2026-01-01");
      await owe(paid.id, one.a.id, 300, 300, "2026-01-01");

      const first = await ask(null);
      const debts = (first.data as PartsAnswer).records!.debts!;
      assert.deepEqual(debts.data, [{ id: ali, debt: 1100, due: "2026-10-05" }]);
      assert.ok(!first.text.includes("SECRET"));
      const again = (await get(`${PATH}?parts=debts.${debts.hash}`, one.admin)).data as PartsAnswer;
      assert.deepEqual(again.records!.debts, { hash: debts.hash });
      const page = await getCustomerRows(one.storeId);
      assert.equal(page.find((c) => c.id === ali)!.debt, 1100, "the same sum as on the Mijozlar page");
    });
    const records = async (known: Record<string, string> = {}, cookie = "") =>
      ((await get(`${PATH}?parts=${writeKnown(known)}`, one.admin, cookie)).data as PartsAnswer).records!;
    const DAY = 86_400_000;
    await check("nasiya contracts of every branch: open ones and those paid off lately", async () => {
      const contract = (name: string, paidAmount: number, paidDaysAgo: number) =>
        prisma.creditLedger.create({
          data: {
            storeId: one.storeId, branchId: one.b.id, customerId: copy.customers[0].id, totalAmount: 1000, paidAmount, dueDate: new Date(),
            plan: { create: { months: 2, baseTotal: 888555, downPayment: 100, createdByName: name, dues: { create: [{ seq: 1, dueDate: new Date("2026-11-01T00:00:00Z"), amount: 400 }, { seq: 2, dueDate: new Date("2026-12-01T00:00:00Z"), amount: 600 }] } } },
            payments: { create: { amount: paidAmount, note: "SECRETNOTE", createdAt: new Date(Date.now() - paidDaysAgo * DAY) } },
          },
        });
      const open = await contract("x", 400, 90);
      const lately = await contract("y", 1000, 5);
      await contract("z", 1000, 40);
      const { contracts } = await records();
      assert.deepEqual(contracts!.data!.map((c) => c.id).sort(), [open.id, lately.id].sort());
      const row = contracts!.data!.find((c) => c.id === open.id)!;
      assert.deepEqual([row.customer, row.total, row.downPayment, row.financed, row.paid, row.dues.length, row.payments.length], ["Ali", 1100, 100, 1000, 400, 2, 1]);
      assert.deepEqual(row.dues[0], { seq: 1, date: "2026-11-01", amount: 400 });
      assert.ok(!JSON.stringify(contracts).includes("SECRET") && !JSON.stringify(contracts).includes("888555"));
    });
    await check("Qarz daftari: the branch's own, without cancelled ones; nothing while it is switched off", async () => {
      const inA = (await records()).debtBook!.data!;
      const inB = (await records({}, `; savdo_branch=${one.b.id}`)).debtBook!.data!;
      assert.deepEqual(inA.map((d) => [d.total, d.paid]), [[7000, 0]]);
      assert.deepEqual(inB.map((d) => [d.total, d.paid]), [[500, 100]]);
      await prisma.store.update({ where: { id: one.storeId }, data: { features: { offlineSales: true, debtBook: false } } });
      assert.ok(!("debtBook" in (await records())));
      await prisma.store.update({ where: { id: one.storeId }, data: { features: { offlineSales: true } } });
    });
    await check("sales: today's and the 29 days before, of this branch, without profit; earlier ones again only when changed", async () => {
      const sell = (branchId: string, daysAgo: number, total: number) =>
        prisma.sale.create({
          data: { storeId: one.storeId, branchId, total, profit: 654987, paymentMethod: "CASH", cashAmount: total, createdAt: new Date(Date.now() - daysAgo * DAY), items: { create: { productId: copy.products[0].id, name: "Tovar", qty: 1, price: total, costPrice: 777123 } } },
        });
      await sell(one.a.id, 0, 10);
      const before = await sell(one.a.id, 20, 20);
      await sell(one.a.id, 31, 30);
      await sell(one.b.id, 0, 40);
      const first = await records();
      assert.deepEqual(first.salesToday!.data!.map((x) => x.total), [10]);
      assert.deepEqual(first.salesBefore!.data!.map((x) => x.total), [20]);
      const text = JSON.stringify([first.salesToday, first.salesBefore]);
      assert.ok(!text.includes("654987") && !text.includes("777123") && !text.includes("profit"));

      const known = Object.fromEntries(Object.entries(first).map(([name, r]) => [name, r!.hash]));
      assert.ok(Object.values(await records(known)).every((r) => !r.data), "nothing changed, nothing sent");
      await sell(one.a.id, 0, 50);
      const sent = async () => Object.entries(await records(known)).filter(([, r]) => r.data).map(([name]) => name);
      assert.deepEqual(await sent(), ["salesToday"]);
      await prisma.sale.update({ where: { id: before.id }, data: { canceled: true, canceledAt: new Date() } });
      // Its rows in the cash book are marked too.
      assert.deepEqual(await sent(), ["salesToday", "salesBefore", "bookBefore"]);
      assert.equal((await records(known)).salesBefore!.data![0].canceled, true);
    });
    await check("the tills' cash, shifts and cash book: this branch's, matching the usual pages, edited rows sent again", async () => {
      const drawer = one.a.drawers[0].id;
      const row = (amount: number, direction: "IN" | "OUT", method: "CASH" | "CARD", daysAgo: number, branchId = one.a.id) =>
        prisma.ledgerEntry.create({ data: { storeId: one.storeId, branchId, drawerId: branchId === one.a.id ? drawer : null, amount, direction, method, category: "Ijara", note: "yanvar", createdAt: new Date(Date.now() - daysAgo * DAY) } });
      await row(1000, "IN", "CASH", 0);
      const rent = await row(300, "OUT", "CASH", 10);
      await row(5000, "IN", "CARD", 40);
      await row(777, "IN", "CASH", 0, one.b.id);
      await prisma.shift.create({
        data: { storeId: one.storeId, branchId: one.a.id, drawerId: drawer, openedById: "x", openedByName: "Zafar", openingExpected: 100, openingCounted: 90, status: "CLOSED", closedAt: new Date(), closedByName: "Zafar", closingExpected: 700, closingCounted: 700 },
      });
      const { cash, bookToday, bookBefore } = await records();
      const page = (await get("/api/ledger?period=month", one.admin)).data.balances;
      assert.deepEqual([cash!.data!.cash, cash!.data!.card], [page.cash, page.card]);
      assert.deepEqual([cash!.data!.cash, cash!.data!.card], [700, 5000]);
      const tills = (await get("/api/drawers", one.admin)).data.drawers;
      assert.deepEqual(cash!.data!.drawers.map((d) => [d.name, d.expected]), tills.map((d: { name: string; cash: number }) => [d.name, d.cash]));
      assert.deepEqual(cash!.data!.shifts.map((x) => [x.openedBy, x.openingDifference, x.closingDifference]), [["Zafar", -10, 0]]);
      assert.deepEqual(bookToday!.data!.map((e) => [e.in, e.amount, e.method]), [[true, 1000, "Naqd"]]);
      assert.deepEqual(bookBefore!.data!.map((e) => [e.in, e.amount, e.title, e.note]), [[false, 300, "Ijara", "yanvar"]]);

      assert.ok(!(await records({ bookBefore: bookBefore!.hash })).bookBefore!.data);
      await prisma.ledgerEntry.update({ where: { id: rent.id }, data: { note: "fevral" } });
      assert.equal((await records({ bookBefore: bookBefore!.hash })).bookBefore!.data![0].note, "fevral");
    });
    await check("an employee's device gets no debts, nor does a till on the version before the parts", async () => {
      assert.deepEqual((await get(`${PATH}?parts=`, seller)).data.records, {});
      const old = await get(PATH, one.admin);
      assert.deepEqual(Object.keys(old.data), ["copy"]);
      assert.ok(!("debts" in old.data.copy) && !old.text.includes('"due"'), "debts in the old answer");
    });
    await check("a seller gets their own branch, with the shift they opened", async () => {
      const { data } = await get(PATH, seller);
      assert.equal(data.copy.owner.branchId, one.b.id);
      assert.equal(data.copy.products.find((p: { sku: string }) => p.sku === "Code2").stock, 52);
      assert.deepEqual(data.copy.settings.employees, []);
      const shift = await prisma.shift.create({
        data: { storeId: one.storeId, branchId: one.b.id, drawerId: one.b.drawers[0].id, openedById: worker.id, openedByName: "Seller", openingExpected: 0, openingCounted: 0 },
      });
      const open = (await get(PATH, seller)).data.copy;
      assert.deepEqual([open.shift.shift.id, open.drawerId], [shift.id, one.b.drawers[0].id]);
    });
    await check("no copy when switched off, or for all branches at once; refused when signed out", async () => {
      assert.deepEqual((await get(PATH, two.admin)).data, { copy: null });
      assert.deepEqual((await get(PATH, one.admin, "; savdo_branch=all")).data, { copy: null });
      assert.equal((await get(PATH)).status, 401);
    });
    for (const q of ["", "kra 17", "KRON", "1732", "chaynik", "drel", "krayshtein", "Code3", "code", "mix", "zzz"]) {
      await check(`finds the same as the server: "${q}"`, async () => {
        for (const offset of q === "" || q === "mix" ? [0, 24] : [0]) {
          const server = (await get(`/api/products/catalog?q=${encodeURIComponent(q)}&offset=${offset}`, one.admin)).data;
          const local = copyCatalog(copy, { q, offset });
          assert.deepEqual(local.products.map((p) => p.id), server.products.map((p: { id: string }) => p.id));
          assert.equal(local.more, server.more);
          if (!offset) assert.equal(local.exact, server.exact);
        }
      });
    }
    await check("a category and a scanned code", async () => {
      const server = (await get(`/api/products/catalog?categoryId=${tools.id}`, one.admin)).data;
      assert.deepEqual(copyCatalog(copy, { categoryId: tools.id }).products.map((p) => p.id), server.products.map((p: { id: string }) => p.id));
      assert.equal(copyProductByCode(copy, " cODE4 ")?.name, "Чайник Витек");
      assert.equal(copyProductByCode(copy, "Code"), null);
    });
  } finally {
    for (const id of stores) {
      await wipeStoreData(id);
      await prisma.store.delete({ where: { id } });
    }
    await prisma.$disconnect();
  }
  console.log(failures ? `\nDevice copy: ${failures} check(s) FAILED` : "\nDevice copy: all checks passed");
  process.exit(failures ? 1 : 0);
}

void main();
