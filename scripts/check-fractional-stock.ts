// Decimal stock check: with the “Kasr miqdorlar” switch on, every stock document must take 2.5 kg and refuse or round
// 2.5 pieces; with it off, nothing may take a decimal. Also how units and numbers from a spreadsheet are read.
//
//   npx tsx scripts/check-fractional-stock.ts            reading units and numbers only
//   npx tsx scripts/check-fractional-stock.ts --api      also the server's answers, against a running server (BASE_URL)
//
// It works in a throwaway store, which is deleted at the end.
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import * as XLSX from "xlsx";
import { cleanQty } from "../src/lib/qty";
import { SHEET_OPTIONS, sheetNumber } from "../src/lib/sheetNumber";
import { UNITS, allowsFractions, fitsUnit, lineQty, normalizeUnit, roundToUnit } from "../src/lib/units";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

function reading() {
  for (const [cell, n] of [
    ["3,7", 3.7], ["3.7", 3.7], [3.7, 3.7], ["0,250", 0.25], ["1,200", 1200], ["12 500 so'm", 12500], ["12\u00a0500", 12500], ["12 500 сум.", 12500],
    ["1,234.50", 1234.5], ["1.234,50", 1234.5], ["1,234,567", 1234567], ["1.234.567", 1234567], ["1.250", 1.25], ["-2,5", -2.5], ["", 0], ["yo'q", 0], [null, 0], [NaN, 0], ["1,5E+05", 150000],
  ] as const) assert.equal(sheetNumber(cell), n, String(cell));
  // The same cells out of files: text in a CSV, numbers in a workbook.
  const firstRow = (file: Uint8Array) => {
    const book = XLSX.read(file, SHEET_OPTIONS);
    return XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]], { defval: "" })[0];
  };
  const csv = firstRow(new TextEncoder().encode("kod;soni;narx\n0123;3,7;65 000\n"));
  assert.deepEqual([csv.kod, sheetNumber(csv.soni), sheetNumber(csv.narx)], ["0123", 3.7, 65000]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{ soni: 3.7, narx: "65 000,50" }]), "A");
  const xlsx = firstRow(new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" })));
  assert.deepEqual([sheetNumber(xlsx.soni), sheetNumber(xlsx.narx)], [3.7, 65000.5]);

  for (const [text, unit] of [
    ["кг", "kg"], ["Кг.", "kg"], ["KG", "kg"], ["шт", "dona"], ["Шт.", "dona"], ["кв. м", "m²"], ["м2", "m²"], ["куб.м", "m³"], ["т", "tonna"], ["пог. м", "metr"],
    ["to'plam", "to‘plam"], ["Toʻplam", "to‘plam"], ["мешок", "qop"], [" pachka ", "pachka"], ["constructor", "constructor"], ["", ""],
  ] as const) assert.equal(normalizeUnit(text), unit, text);
  for (const { value, label } of UNITS) assert.deepEqual([normalizeUnit(value), normalizeUnit(label)], [value, value]);
  assert.ok(allowsFractions("кг") && allowsFractions("m²") && !allowsFractions("шт") && !allowsFractions("qop"));

  assert.ok(fitsUnit(2.5, "kg", true) && !fitsUnit(2.5, "kg", false) && !fitsUnit(2.5, "dona", true) && fitsUnit(2.5, null, true));
  assert.ok(!fitsUnit(2.5004, "kg", true) && !fitsUnit("2.5", "kg", true) && !fitsUnit(NaN, "kg", true) && !fitsUnit(1e12 + 0.5, "kg", true));
  assert.deepEqual([roundToUnit("2.5", "kg", true), roundToUnit(2.5, "dona", true), roundToUnit("x", "kg", true)], [2.5, 3, 0]);
  // Typed one key at a time, as a field does it.
  const typed = (keys: string, decimals: boolean) => [...keys].reduce((text, key) => cleanQty(text + key, decimals), "");
  assert.deepEqual(["2,5", "2.5", ",5", "12,1259", "1..5", "7", "a1b"].map((keys) => typed(keys, true)), ["2.5", "2.5", "0.5", "12.125", "1.5", "7", "1"]);
  // A part of a brick is not ten times as many bricks.
  assert.deepEqual(["3,5", "3.5", ",5", "35"].map((keys) => Number(typed(keys, false))), [3, 3, 0, 35]);
  // Without the switch a line rounds as it always did.
  for (const raw of [0, -3, 0.4, 2.4, 2.5, 7, "", "9", undefined]) assert.equal(lineQty(raw, "kg", false), Math.max(1, Math.round(Number(raw) || 0)), String(raw));
}

async function server() {
  const { prisma } = await import("../src/lib/prisma");
  const { createStore } = await import("../src/lib/createStore");
  const { branchStockQty, setStock } = await import("../src/lib/stock");
  const { wipeStoreData } = await import("../src/lib/storeWipe");
  const tag = Date.now().toString(36);
  const { store, owner, branch } = await createStore({ name: `Kasr ${tag}`, slug: `kasr-${tag}`, ownerName: "Ega", ownerPhone: `+99891${String(Date.now()).slice(-7)}` });
  const storeId = store.id;
  try {
    const other = await prisma.branch.create({ data: { storeId, name: "Ikkinchi" } });
    const supplier = await prisma.supplier.create({ data: { storeId, name: "S" } });
    const customer = await prisma.customer.create({ data: { storeId, name: "M", phone: "+998900000000" } });
    const make = (sku: string, unit: string) => prisma.product.create({ data: { storeId, name: sku, sku: `${sku}${tag}`, price: 1150, costPrice: 700, unit } });
    const [nails, bricks] = [await make("MIX", "kg"), await make("GISHT", "dona")];

    const secret = new TextEncoder().encode(process.env.SESSION_SECRET ?? "dev-secret-change-me");
    const token = await new SignJWT({ storeId, userId: owner.id, role: "ADMIN" }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(secret);
    const send = async (path: string, body: unknown, method = "POST") => {
      const res = await fetch(`${BASE_URL}${path}`, { method, headers: { "Content-Type": "application/json", Cookie: `savdo_session=${token}; savdo_branch=${branch.id}` }, body: JSON.stringify(body) });
      return { status: res.status, body: await res.json().catch(() => ({})) };
    };
    const ok = async (path: string, body: unknown, method = "POST") => {
      const answer = await send(path, body, method);
      assert.ok(answer.status < 300, `${path}: ${answer.status} ${JSON.stringify(answer.body)}`);
      return answer.body;
    };
    const refused = async (path: string, body: unknown, method = "POST") => assert.equal((await send(path, body, method)).status, 400, `${path} ${JSON.stringify(body)}`);
    const have = (productId: string, branchId = branch.id) => branchStockQty(prisma, productId, branchId);
    const start = async () => {
      for (const p of [nails, bricks]) {
        await setStock(prisma, { productId: p.id, branchId: branch.id, qty: 100 });
        await setStock(prisma, { productId: p.id, branchId: other.id, qty: 0 });
      }
    };
    const both = (qty: number) => [{ productId: nails.id, qty }, { productId: bricks.id, qty }];
    const form = (p: typeof nails, over: object) => ({ name: p.name, sku: p.sku, price: 1150, costPrice: 700, unit: p.unit, lowStockAt: 3, ...over });
    const receipt = (p: typeof nails | null, qty: number) => ({ supplierId: supplier.id, productId: p?.id, productName: "x", qty, totalCost: 1000, paymentMethod: "CREDIT" });
    const layaway = (p: typeof nails | null, qty: number) => ({ customerId: customer.id, productId: p?.id, productName: "x", qty, totalCost: 1150 });

    for (const on of [false, true]) {
      const label = on ? "on" : "off";
      await prisma.store.update({ where: { id: storeId }, data: { features: { fractionalQty: on } } });
      await start();
      // What a document makes of 2.5 of each.
      const kg = on ? 2.5 : 3;

      // Goods intake and layaway take the exact number or refuse it.
      await refused("/api/goods-receipts", receipt(bricks, 2.5));
      await refused("/api/layaway", layaway(bricks, 2.5));
      if (on) {
        await ok("/api/goods-receipts", receipt(nails, 0.5));
        assert.equal(await have(nails.id), 100.5);
        await ok("/api/goods-receipts", receipt(null, 2.5));
        const { order } = await ok("/api/layaway", layaway(nails, 0.5));
        assert.deepEqual([order.qty, await have(nails.id)], [0.5, 100]);
        await refused("/api/goods-receipts", receipt(nails, 2.5004));
      } else {
        await refused("/api/goods-receipts", receipt(nails, 2.5));
        await refused("/api/goods-receipts", receipt(null, 2.5));
        await refused("/api/layaway", layaway(nails, 2.5));
        await refused("/api/layaway", layaway(null, 2.5));
      }

      // One-step transfer.
      const move = (items: object[]) => ({ toBranchId: other.id, items });
      await refused("/api/stock-transfers", move([{ productId: bricks.id, qty: 2.5 }]));
      if (on) await ok("/api/stock-transfers", move([{ productId: nails.id, qty: 2.5 }]));
      else await refused("/api/stock-transfers", move([{ productId: nails.id, qty: 2.5 }]));
      assert.deepEqual([await have(nails.id), await have(nails.id, other.id)], on ? [97.5, 2.5] : [100, 0]);

      // Transfer document: written, edited, sent, and partly received.
      await start();
      const { id: transferId } = await ok("/api/stock-transfers", { draft: true, fromBranchId: branch.id, toBranchId: other.id, items: both(2.5) });
      const edited = await ok(`/api/stock-transfers/${transferId}`, { items: both(2.5) }, "PATCH");
      const lines = new Map((edited.transfer.items as { id: string; productId: string; qty: number }[]).map((i) => [i.productId, i]));
      assert.deepEqual([lines.get(nails.id)!.qty, lines.get(bricks.id)!.qty], [kg, 3], `transfer ${label}`);
      await ok(`/api/stock-transfers/${transferId}/action`, { action: "send" });
      await ok(`/api/stock-transfers/${transferId}/action`, { action: "receive", items: [...lines.values()].map((i) => ({ itemId: i.id, receivedQty: 1.2 })) });
      assert.deepEqual([await have(nails.id), await have(nails.id, other.id)], on ? [98.8, 1.2] : [99, 1], `received ${label}`);
      assert.deepEqual([await have(bricks.id), await have(bricks.id, other.id)], [99, 1]);

      // Write-off.
      await start();
      const made = await ok("/api/write-offs", { name: "w", reason: "DAMAGED" });
      const writeOffId = made.id ?? made.writeOff.id;
      const written = await ok(`/api/write-offs/${writeOffId}`, { items: both(2.5) }, "PATCH");
      assert.deepEqual(written.writeOff.items.map((i: { qty: number }) => i.qty).sort(), [kg, 3], `write-off ${label}`);
      await ok(`/api/write-offs/${writeOffId}/action`, { action: "complete" });
      assert.deepEqual([await have(nails.id), await have(bricks.id)], [100 - kg, 97]);

      // Supplier order, received in two goes.
      await start();
      const item = (p: typeof nails, orderedQty: number) => ({ productId: p.id, productName: p.name, sku: p.sku, orderedQty, costPrice: 700 });
      const orderMade = await ok("/api/supplier-orders", { supplierId: supplier.id, items: [item(nails, 2.5), item(bricks, 2.5)] });
      const orderId = orderMade.id ?? orderMade.order.id;
      type OrderItem = { id: string; productId: string; orderedQty: number; receivedQty: number };
      const orderItems = async () => (await prisma.supplierOrderItem.findMany({ where: { orderId } })) as OrderItem[];
      const first = await orderItems();
      const of = (list: OrderItem[], p: typeof nails) => list.find((i) => i.productId === p.id)!;
      assert.deepEqual([of(first, nails).orderedQty, of(first, bricks).orderedQty], [kg, 3], `order ${label}`);
      await ok(`/api/supplier-orders/${orderId}`, { items: first.map((i) => ({ ...i, orderedQty: i.orderedQty })) }, "PATCH");
      const take = async (qty: (i: OrderItem) => number) => ok(`/api/supplier-orders/${orderId}/receive`, { paymentMethod: "CREDIT", items: (await orderItems()).map((i) => ({ itemId: i.id, qty: qty(i) })) });
      await take(() => 1.2);
      assert.deepEqual([of(await orderItems(), nails).receivedQty, of(await orderItems(), bricks).receivedQty], [on ? 1.2 : 1, 1]);
      await take((i) => i.orderedQty - i.receivedQty);
      assert.equal((await prisma.supplierOrder.findUniqueOrThrow({ where: { id: orderId } })).status, "RECEIVED", `order closed ${label}`);
      assert.deepEqual([await have(nails.id), await have(bricks.id)], [100 + kg, 103]);

      // Stock count: typed, scanned on top, loaded from a file, applied.
      await start();
      const auditMade = await ok("/api/inventory-audits", { name: "a", type: "FULL" });
      const auditId = auditMade.id ?? auditMade.audit.id;
      const scan = (body: object) => send(`/api/inventory-audits/${auditId}/scan`, { action: "scan", ...body });
      assert.equal((await scan({ productId: nails.id, qty: 0.1, mode: "set" })).status, 200);
      assert.equal((await scan({ productId: nails.id, qty: 0.2, mode: "increment" })).status, 200);
      assert.equal((await scan({ productId: bricks.id, qty: 2.5, mode: "set" })).status, on ? 400 : 200);
      const counted = async (p: typeof nails) => (await prisma.inventoryAuditItem.findFirstOrThrow({ where: { auditId, productId: p.id } })).countedQty;
      assert.equal(await counted(nails), on ? 0.3 : 0);
      await ok(`/api/inventory-audits/${auditId}/scan`, { action: "import", mode: "set", rows: [{ sku: nails.sku, qty: 7.25 }, { sku: bricks.sku, qty: 7.25 }, { sku: "YOQ", qty: 7.25 }] });
      await ok(`/api/inventory-audits/${auditId}/finish`, { applyToStock: true });
      assert.deepEqual([await have(nails.id), await have(bricks.id)], [on ? 7.25 : 7, 7], `count ${label}`);

      // The product form.
      await start();
      await refused(`/api/products/${bricks.id}`, form(bricks, { stock: 2.5 }), "PATCH");
      if (on) await ok(`/api/products/${nails.id}`, form(nails, { stock: 2.5, lowStockAt: 0.5 }), "PATCH");
      else {
        await refused(`/api/products/${nails.id}`, form(nails, { stock: 2.5 }), "PATCH");
        await refused(`/api/products/${nails.id}`, form(nails, { stock: 100, lowStockAt: 0.5 }), "PATCH");
      }

      // Excel import, with and without a unit column.
      const rows = (stock: number, unit = "") => [{ name: "MIX", sku: nails.sku, price: 1150, stock, unit }, { name: "GISHT", sku: bricks.sku, price: 1150, stock, unit: unit && "шт" }];
      await ok("/api/products/import", { rows: rows(3.7), mappedFields: ["name", "sku", "price", "stock"] });
      assert.deepEqual([await have(nails.id), await have(bricks.id)], [on ? 3.7 : 4, 4], `import ${label}`);
      const news = await ok("/api/products/import", { rows: [{ name: "Yangi", sku: `Y${label}${tag}`, price: 100, stock: 3.7, unit: "Кг." }], mappedFields: ["name", "sku", "price", "stock", "unit"] });
      assert.equal(news.created, 1);
      const added = await prisma.product.findFirstOrThrow({ where: { storeId, sku: `Y${label}${tag}` } });
      assert.deepEqual([added.unit, added.stock], on ? ["kg", 3.7] : ["Кг.", 4]);
    }

    // Moving to a unit counted whole: not while a branch holds part of one.
    await start();
    await setStock(prisma, { productId: nails.id, branchId: other.id, qty: 1.5 });
    await refused(`/api/products/${nails.id}`, form(nails, { stock: 100, unit: "dona" }), "PATCH");
    const skipped = await ok("/api/products/import", { rows: [{ name: "MIX", sku: nails.sku, price: 1150, stock: 5, unit: "шт" }], mappedFields: ["name", "sku", "price", "stock", "unit"] });
    assert.deepEqual([skipped.updated, skipped.skipped.length, await have(nails.id)], [0, 1, 100]);
    await ok(`/api/products/${nails.id}`, form(nails, { stock: 100, unit: "m²" }), "PATCH");
    await setStock(prisma, { productId: nails.id, branchId: other.id, qty: 1 });
    await setStock(prisma, { productId: nails.id, branchId: branch.id, qty: 2.5 });
    await refused(`/api/products/${nails.id}`, form(nails, { stock: 2.5, unit: "dona" }), "PATCH");
    // The count typed in the same form settles it.
    await ok(`/api/products/${nails.id}`, form(nails, { stock: 3, unit: "dona" }), "PATCH");

    // With the switch off again, goods already counted in decimals can still be edited.
    await ok(`/api/products/${nails.id}`, form(nails, { stock: 2.5, unit: "kg" }), "PATCH");
    await prisma.store.update({ where: { id: storeId }, data: { features: {} } });
    await ok(`/api/products/${nails.id}`, form(nails, { name: "Mix 2", stock: 2.5, unit: "kg" }), "PATCH");
    await refused(`/api/products/${nails.id}`, form(nails, { stock: 3.5, unit: "kg" }), "PATCH");
    assert.equal(await have(nails.id), 2.5);
  } catch (error) {
    // Printed here, in case cleaning up fails too.
    console.error(error);
    throw error;
  } finally {
    // The wipe doesn't know supplier orders yet, and they hold on to their supplier.
    await prisma.goodsReceipt.deleteMany({ where: { storeId } });
    await prisma.supplierOrder.deleteMany({ where: { storeId } });
    await wipeStoreData(storeId);
    await prisma.store.delete({ where: { id: storeId } });
    await prisma.$disconnect();
  }
}

async function main() {
  reading();
  if (process.argv.includes("--api")) await server();
  console.log("Fractional stock: OK");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
