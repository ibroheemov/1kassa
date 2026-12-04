// Store isolation check: fails if one store can see or change another store's data through any way in that doesn't
// need its own login (storefront, public order APIs, Telegram webhook) or through sign-in and the admin APIs.
//
//   npx tsx scripts/check-store-isolation.ts            needs the dev server running (BASE_URL, default localhost:3000)
//
// It creates two throwaway stores A and B with createStore() (the same way real stores are created), gives each a
// product, a Telegram customer, a fake bot token with a webhook secret and an online order, then tries to reach B's
// things from A and the other way round. Both stores and everything in them are deleted at the end.
// Run it together with check-branch-isolation.ts before deploying.
import assert from "node:assert/strict";
import { createHmac, randomInt } from "node:crypto";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

/** Telegram Mini App initData for `userId`, signed with `botToken` the way Telegram does. */
function signInitData(userId: number, botToken: string) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id: userId, first_name: "Iso" }),
  });
  const dataCheckString = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  params.set("hash", createHmac("sha256", secret).update(dataCheckString).digest("hex"));
  return params.toString();
}

async function http(path: string, init: RequestInit & { cookie?: string; json?: unknown } = {}) {
  const res = await fetch(BASE_URL + path, {
    ...init,
    redirect: "manual",
    body: init.json === undefined ? init.body : JSON.stringify(init.json),
    headers: { "Content-Type": "application/json", ...(init.cookie ? { Cookie: init.cookie } : {}), ...init.headers },
  });
  const text = await res.text();
  return { status: res.status, text, cookie: res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
}

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { createStore, CreateStoreError } = await import("../src/lib/createStore");
  const { setStock } = await import("../src/lib/stock");
  const { wipeStoreData } = await import("../src/lib/storeWipe");

  try {
    await fetch(BASE_URL + "/login");
  } catch {
    console.error(`No server at ${BASE_URL}. Start the dev server (npm run dev) or set BASE_URL.`);
    process.exit(2);
  }

  const tag = Date.now().toString(36);
  const phoneOf = () => `+99899${String(randomInt(10_000_000)).padStart(7, "0")}`;
  const made: { id: string }[] = [];
  let failures = 0;
  const check = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn();
      console.log(`  ok    ${label}`);
    } catch (error) {
      failures++;
      console.log(`  FAIL  ${label}\n        ${error instanceof Error ? error.message.split("\n")[0] : error}`);
    }
  };

  try {
    // Two stores, each with a product, a Telegram customer, a bot and an online order. Same owner login "admin".
    const setup = async (letter: "a" | "b", chatId: number) => {
      const created = await createStore({
        name: `ISO ${letter.toUpperCase()} ${tag}`,
        slug: `iso-${letter}-${tag}`,
        ownerName: `Owner ${letter}`,
        ownerPhone: phoneOf(),
        ownerPassword: `pass-${letter}-${tag}`,
      });
      made.push(created.store);
      const store = await prisma.store.update({
        where: { id: created.store.id },
        data: { telegramBotToken: `${chatId}:FAKE-${letter}-${tag}`, telegramWebhookSecret: `secret-${letter}-${tag}` },
      });
      const product = await prisma.product.create({
        data: { storeId: store.id, name: `ISO${letter.toUpperCase()}${tag} mahsulot`, sku: `ISO-${letter}-${tag}`, price: 1000 },
      });
      await setStock(prisma, { productId: product.id, branchId: created.branch.id, qty: 5 });
      const customer = await prisma.customer.create({
        data: { storeId: store.id, name: `ISO${letter.toUpperCase()}${tag} mijoz`, telegramChatId: String(chatId) },
      });
      const order = await prisma.onlineOrder.create({
        data: {
          storeId: store.id, branchId: created.branch.id, customerName: `ISO${letter.toUpperCase()}${tag} buyurtma`,
          customerPhone: "+998900000001", items: [], total: 0,
        },
      });
      const drawer = await prisma.drawer.findFirstOrThrow({ where: { storeId: store.id, isMain: true } });
      return { ...created, store, product, customer, order, chatId, drawer };
    };
    const A = await setup("a", 7_000_000_001);
    const B = await setup("b", 7_000_000_002);

    // ---------------------------------------------------------------- creating stores
    console.log("Creating stores");
    await check("a taken slug or phone is refused", async () => {
      await assert.rejects(
        createStore({ name: "x", slug: A.store.slug, ownerName: "x", ownerPhone: phoneOf() }),
        CreateStoreError
      );
      await assert.rejects(
        createStore({ name: "x", slug: `iso-c-${tag}`, ownerName: "x", ownerPhone: A.owner.phone }),
        CreateStoreError
      );
      assert.equal(await prisma.store.count({ where: { slug: `iso-c-${tag}` } }), 0);
    });

    // ---------------------------------------------------------------- storefront and public APIs
    console.log("Storefront and public APIs");
    await check("each storefront shows only its own products", async () => {
      const a = await http(`/${A.store.slug}`);
      const b = await http(`/${B.store.slug}`);
      assert.equal(a.status, 200);
      assert.ok(a.text.includes(A.product.name) && !a.text.includes(B.product.name), "A shows B's product");
      assert.ok(b.text.includes(B.product.name) && !b.text.includes(A.product.name), "B shows A's product");
    });
    await check("an unknown store is not found", async () => {
      assert.equal((await http(`/iso-none-${tag}`)).status, 404);
      assert.equal((await http(`/api/public/iso-none-${tag}/orders`, { method: "POST", json: {} })).status, 404);
    });
    const order = (slug: string, productId: string) =>
      http(`/api/public/${slug}/orders`, {
        method: "POST",
        json: { customerName: `ISO${tag} xaridor`, customerPhone: "+998900000002", items: [{ productId, name: "x", qty: 1, price: 1 }] },
      });
    await check("a store can't take orders for another store's product", async () => {
      const res = await order(A.store.slug, B.product.id);
      assert.equal(res.status, 400, `status ${res.status}`);
    });
    await check("an order lands in its own store at the store's price", async () => {
      const res = await order(A.store.slug, A.product.id);
      assert.equal(res.status, 201, `status ${res.status}: ${res.text.slice(0, 120)}`);
      const saved = JSON.parse(res.text).order as { storeId: string; total: number };
      assert.equal(saved.storeId, A.store.id);
      assert.equal(saved.total, 1000);
    });
    const tgName = (slug: string, initData: string) =>
      http(`/api/public/${slug}/telegram-customer`, { method: "POST", json: { initData } }).then((r) => JSON.parse(r.text).name);
    await check("a Mini App customer's name: only their own store, only with that store's bot signature", async () => {
      assert.equal(await tgName(A.store.slug, signInitData(A.chatId, A.store.telegramBotToken!)), A.customer.name);
      assert.equal(await tgName(A.store.slug, signInitData(B.chatId, B.store.telegramBotToken!)), null);
      assert.equal(await tgName(A.store.slug, signInitData(B.chatId, A.store.telegramBotToken!)), null);
    });

    // ---------------------------------------------------------------- Telegram webhook
    console.log("Telegram webhook");
    const webhook = (storeId: string, secret?: string) =>
      http(`/api/telegram/webhook/${storeId}`, {
        method: "POST",
        json: { update_id: 1 },
        headers: secret ? { "X-Telegram-Bot-Api-Secret-Token": secret } : {},
      });
    await check("a store's webhook takes only its own secret", async () => {
      assert.equal((await webhook(A.store.id, A.store.telegramWebhookSecret!)).status, 200);
      assert.equal((await webhook(A.store.id, B.store.telegramWebhookSecret!)).status, 401);
      assert.equal((await webhook(A.store.id)).status, 401);
    });

    // ---------------------------------------------------------------- sign-in
    console.log("Sign-in");
    const signIn = (body: unknown) => http("/api/auth/login", { method: "POST", json: body });
    await check("the same login in two stores opens only its own store", async () => {
      assert.equal(A.owner.login, B.owner.login);
      assert.equal((await signIn({ store: B.store.slug, login: "admin", password: `pass-a-${tag}` })).status, 401);
      assert.equal((await signIn({ store: A.store.slug, login: "admin", password: `pass-a-${tag}` })).status, 200);
    });
    const sessionA = (await signIn({ phone: A.owner.phone, password: `pass-a-${tag}` })).cookie;
    await check("a phone signs in to its own store", async () => {
      assert.ok(sessionA.includes("savdo_session="), "no session cookie");
      const store = JSON.parse((await http("/api/store", { cookie: sessionA })).text);
      assert.equal((store.store ?? store).id, A.store.id);
    });

    // ---------------------------------------------------------------- admin APIs
    console.log("Admin APIs (signed in to A)");
    for (const [path, marker] of [
      ["/api/products", B.product.name],
      ["/api/orders?period=all", B.order.customerName],
    ] as const) {
      await check(`GET ${path} shows nothing of B`, async () => {
        const res = await http(path, { cookie: sessionA });
        assert.equal(res.status, 200, `status ${res.status}`);
        assert.ok(!res.text.includes(marker), "B's record is visible");
      });
    }
    for (const [method, path, body] of [
      ["PATCH", `/api/products/${B.product.id}`, { name: "changed" }],
      ["DELETE", `/api/products/${B.product.id}`, undefined],
      ["GET", `/api/customers/${B.customer.id}/sales`, undefined],
      ["PATCH", `/api/customers/${B.customer.id}`, { name: "changed" }],
      ["PATCH", `/api/orders/${B.order.id}`, { status: "CONFIRMED" }],
      ["PATCH", `/api/drawers/${B.drawer.id}`, { name: "changed" }],
    ] as const) {
      await check(`${method} ${path.replace(/[a-z0-9]{20,}/g, "<B>")}: not found`, async () => {
        const res = await http(path, { method, cookie: sessionA, json: body });
        assert.equal(res.status, 404, `status ${res.status}: ${res.text.slice(0, 120)}`);
      });
    }
    await check("B's records are unchanged", async () => {
      assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: B.product.id } })).name, B.product.name);
      assert.equal((await prisma.customer.findUniqueOrThrow({ where: { id: B.customer.id } })).name, B.customer.name);
      assert.equal((await prisma.onlineOrder.findUniqueOrThrow({ where: { id: B.order.id } })).status, B.order.status);
      assert.equal((await prisma.drawer.findUniqueOrThrow({ where: { id: B.drawer.id } })).name, B.drawer.name);
    });
  } finally {
    // Children first: several relations have no ON DELETE CASCADE.
    for (const s of made) {
      await wipeStoreData(s.id);
      await prisma.stockTransfer.deleteMany({ where: { storeId: s.id } });
      await prisma.saleDraft.deleteMany({ where: { storeId: s.id } });
      await prisma.store.delete({ where: { id: s.id } });
    }
    await prisma.$disconnect();
  }

  console.log(failures ? `\nStore isolation: ${failures} check(s) FAILED` : "\nStore isolation: all checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
