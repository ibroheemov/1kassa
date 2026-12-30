// Device copy check: what a till saves to sell offline must match its own branch, hold nothing private, be refused to
// anyone else, and be searched the same way as on the server.
//
//   npx tsx scripts/check-device-copy.ts            needs the dev server running (BASE_URL, default localhost:3000)
//
// It works in two throwaway stores, which are deleted at the end.
import assert from "node:assert/strict";
import { SignJWT } from "jose";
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
    await check("an unchanged copy is not sent again, a changed one is", async () => {
      const same = await get(`${PATH}?known=${copy.hash}`, one.admin);
      assert.deepEqual(Object.keys(same.data).sort(), ["takenAt", "unchanged"]);
      const p = copy.products.find((x) => x.sku === "Code2")!;
      await prisma.product.update({ where: { id: p.id }, data: { price: 9999 } });
      const changed = await get(`${PATH}?known=${copy.hash}`, one.admin);
      assert.equal(changed.data.copy.products.find((x: { id: string }) => x.id === p.id).price, 9999);
      await prisma.product.update({ where: { id: p.id }, data: { price: p.price } });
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
