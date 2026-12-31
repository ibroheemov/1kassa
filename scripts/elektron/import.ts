// Loads a snapshot of an elektron-savdo.uz store (snapshot.ts) into an empty 1kassa store.
//
//   npx tsx scripts/elektron/import.ts --dir migration-data/777-texnika-... --store <1kassa slug>
//
// Without --apply nothing is saved: everything is written inside a transaction that is then rolled back, and the
// report shows what would happen. Uses DATABASE_URL (or .env).
//
// Options:
//   --apply            save it
//   --rate 12000       dollar rate to peg prices at; the store's live rate when left out
//   --cash 1500000     money really in the till on the day of the move: the till balance is set to it
//   --card 0           the same for the card balance
//   --balances f.json  what is owed to each supplier today: {"Supplier name": 1500000}
//   --replace          delete the store's current products, sales and books first, in the same transaction as the
//                      import, so a failure leaves the store as it was. A dry run rehearses both.
import { parseArgs } from "node:util";
import { createInterface } from "node:readline/promises";
import { readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { Prisma, PaymentMethod } from "@prisma/client";
import type { OldItem, OldProduct, Snapshot } from "./types";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

const { values } = parseArgs({
  options: {
    dir: { type: "string" },
    store: { type: "string" },
    apply: { type: "boolean", default: false },
    replace: { type: "boolean", default: false },
    rate: { type: "string" },
    cash: { type: "string" },
    card: { type: "string" },
    balances: { type: "string" },
  },
});

const DAY = 86_400_000;
const id = () => randomUUID().replace(/-/g, "");
const clean = (s: string | null | undefined) => (s ?? "").trim();
const key = (s: string | null | undefined) => clean(s).toLowerCase();
/** The last 9 digits: the same number typed with or without +998. */
const phoneKey = (s: string | null | undefined) => clean(s).replace(/\D/g, "").slice(-9);
/** UTC midnight of the calendar day in Uzbekistan, which is how due dates are stored. */
const day = (iso: string) => new Date(`${new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString().slice(0, 10)}T00:00:00.000Z`);
const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + pick(row), 0);
const som = (n: number) => Math.round(n).toLocaleString("en-US");

class DryRun extends Error {}

async function main() {
  if (!values.dir || !values.store) {
    console.error("Usage: npx tsx scripts/elektron/import.ts --dir <snapshot folder> --store <slug> [--apply]");
    process.exit(2);
  }
  const money = (name: "cash" | "card" | "rate") => {
    const raw = values[name];
    if (raw === undefined) return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || (name === "rate" && n === 0)) throw new Error(`--${name} must be a number`);
    return n;
  };
  const realCash = money("cash");
  const realCard = money("card");

  const { prisma } = await import("../../src/lib/prisma");
  const { wipeStoreData } = await import("../../src/lib/storeWipe");
  const { getUsdRate } = await import("../../src/lib/usdRate");
  const { BALANCE_FIX_CATEGORY } = await import("../../src/lib/balanceFix");
  const { SUPPLIER_PAYMENT_CATEGORY, SALE_CANCEL_CATEGORY } = await import("../../src/lib/stats");
  const { DEBT_BOOK_LEDGER_CATEGORY } = await import("../../src/lib/debtBook");

  const snap = JSON.parse(await readFile(join(values.dir, "snapshot.json"), "utf8")) as Snapshot;
  const balances: Record<string, number> = values.balances ? JSON.parse(await readFile(values.balances, "utf8")) : {};

  const host = new URL(process.env.DATABASE_URL ?? "postgresql://unknown").hostname;
  const local = ["localhost", "127.0.0.1", "::1"].includes(host);
  const store = await prisma.store.findUnique({ where: { slug: values.store }, include: { branches: true } });
  if (!store) throw new Error(`No store "${values.store}" in this database. Create it first (scripts/create-store.ts).`);
  const storeId = store.id;
  const branch = store.branches.find((b) => b.isMain);
  if (!branch) throw new Error("The store has no main branch.");
  const branchId = branch.id;

  console.log(`Database: ${host}\nStore:    ${store.name}  (/${store.slug})\nSnapshot: ${snap.takenAt}\n`);

  const used = () =>
    Promise.all([
      prisma.product.count({ where: { storeId } }),
      prisma.sale.count({ where: { storeId } }),
      prisma.customer.count({ where: { storeId } }),
      prisma.ledgerEntry.count({ where: { storeId } }),
      prisma.employee.count({ where: { storeId } }),
      prisma.debtEntry.count({ where: { storeId } }),
      prisma.supplier.count({ where: { storeId } }),
    ]);
  const [products, sales, customers, books, employees, debts, suppliers] = await used();
  const holds = [products, sales, customers, books, employees, debts, suppliers].some((n) => n > 0);
  if (holds && !values.replace) {
    throw new Error("The store already has data. Import into an empty store, or pass --replace to delete it first.");
  }
  const deletes = holds
    ? `${products} products, ${sales} sales, ${customers} customers, ${books} cash book rows, ${employees} staff, ${debts} debts, ${suppliers} suppliers`
    : "";
  if (deletes) console.log(`Deleted first: ${deletes}`);

  const rate = money("rate") ?? (await getUsdRate(storeId))?.rate;
  if (!rate) throw new Error("No dollar rate is available. Pass --rate.");
  console.log(`Dollar rate: ${rate}`);

  if (values.apply && !local) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`This ${deletes ? `permanently deletes ${deletes} and ` : ""}writes to ${host}. Type the store's slug to continue: `);
    rl.close();
    if (answer.trim() !== store.slug) throw new Error("Nothing imported.");
  }

  const warnings: string[] = [];
  const notes: string[] = [];

  // ---------- payment methods ----------
  const methods = snap.settings.paymentMethods ?? [];
  const customNames = new Set<string>();
  /** Old method id -> the name it has in 1kassa. Old ids of a re-added method share their first part. */
  function customName(method: string): string {
    const prefix = method.split("_")[0].toLowerCase();
    const found =
      methods.find((m) => m.id === method) ?? methods.find((m) => m.id.split("_")[0].toLowerCase() === prefix);
    const name = found?.name ?? prefix.toUpperCase();
    if (!found && !customNames.has(name)) warnings.push(`Payment method "${method}" is no longer in the old settings; named "${name}".`);
    customNames.add(name);
    return name;
  }
  function ledgerMethod(method: string | null | undefined): PaymentMethod {
    if (!method || method === "cash" || method === "naqd") return "CASH";
    if (method === "card" || method === "karta") return "CARD";
    customName(method);
    return "CUSTOM";
  }

  // ---------- categories, suppliers ----------
  const categoryIds = new Map<string, string>();
  const categoryRows: Prisma.CategoryCreateManyInput[] = [];
  function categoryId(name: string | null | undefined, extra: Partial<Prisma.CategoryCreateManyInput> = {}) {
    const label = clean(name);
    if (!label) return null;
    let found = categoryIds.get(key(label));
    if (!found) {
      found = id();
      categoryIds.set(key(label), found);
      categoryRows.push({ id: found, storeId, name: label, ...extra });
    }
    return found;
  }
  for (const c of snap.categories) categoryId(c.name, { sortOrder: c.sortOrder ?? 0, isPinned: c.isPinned ?? false });

  const supplierIds = new Map<string, string>();
  const supplierRows: Prisma.SupplierCreateManyInput[] = [];
  function supplierId(name: string | null | undefined, extra: Partial<Prisma.SupplierCreateManyInput> = {}) {
    const label = clean(name);
    if (!label) return null;
    let found = supplierIds.get(key(label));
    if (!found) {
      found = id();
      supplierIds.set(key(label), found);
      supplierRows.push({ id: found, storeId, name: label, ...extra });
    }
    return found;
  }
  for (const s of snap.suppliers) {
    supplierId(s.name, {
      phone: clean(s.phone) || null,
      legalAddress: clean(s.address) || null,
      note: clean(s.note) || null,
      ...(s.createdAt ? { createdAt: new Date(s.createdAt) } : {}),
    });
  }

  // ---------- products ----------
  const skus = new Set<string>();
  const uniqueSku = (wanted: string) => {
    let sku = wanted;
    for (let n = 2; skus.has(sku); n++) sku = `${wanted}-${n}`;
    skus.add(sku);
    return sku;
  };
  async function photo(p: OldProduct) {
    const file = p.image ? snap.imageFiles[p.image] : undefined;
    if (!file) return null;
    const bytes = await readFile(join(values.dir!, "images", file));
    const type = file.endsWith(".png") ? "image/png" : file.endsWith(".webp") ? "image/webp" : "image/jpeg";
    return `data:${type};base64,${bytes.toString("base64")}`;
  }
  /** Cost in today's so'm: the dollar amount paid, at the rate prices are pegged to. */
  const costNow = (p: OldProduct) => {
    const oldRate = p.supplierCurrencyRate || rate;
    const usd = p.supplierCurrency === "usd" && p.supplierOriginalPrice ? p.supplierOriginalPrice : p.costPrice / oldRate;
    return Math.round(usd * rate);
  };

  const productIds = new Map<string, string>(); // old product id -> new
  const byBarcode = new Map<string, string>();
  const byName = new Map<string, string[]>();
  const productRows: Prisma.ProductCreateManyInput[] = [];
  const stockRows: Prisma.BranchStockCreateManyInput[] = [];
  for (const p of snap.products) {
    const newId = id();
    const stock = Math.max(0, Math.round(p.stock));
    if (p.stock < 0) warnings.push(`"${p.name}" had negative stock (${p.stock}); imported as 0.`);
    const sku = uniqueSku(clean(p.barcode) || `IMPORT-${productRows.length + 1}`);
    productIds.set(p.id, newId);
    byBarcode.set(key(p.barcode), newId);
    byName.set(key(p.name), [...(byName.get(key(p.name)) ?? []), newId]);
    productRows.push({
      id: newId,
      storeId,
      name: clean(p.name),
      sku,
      // Today's selling prices are kept as they are; from now on they move with the rate.
      price: Math.round(p.price),
      costPrice: costNow(p),
      barcodePrice: p.barcodePrice ? Math.round(p.barcodePrice) : null,
      wholesalePrice: p.wholesalePrice ? Math.round(p.wholesalePrice) : null,
      usdRate: rate,
      stock,
      unit: clean(p.unit) || "dona",
      categoryId: categoryId(p.category),
      supplierId: supplierId(p.supplier),
      imageUrl: await photo(p),
    });
    stockRows.push({ id: id(), branchId, productId: newId, qty: stock });
  }

  // Sold products that have since been deleted: matched to a current one, or recreated hidden.
  let matchedByBarcode = 0;
  let recreated = 0;
  const nameMatches = new Set<string>();
  function productFor(item: OldItem): string {
    const old = item.product;
    const oldId = old?.id ?? item.productId ?? "";
    const known = productIds.get(oldId);
    if (known) return known;
    const name = clean(old?.name ?? item.productName) || "Noma’lum mahsulot";
    let found = old?.barcode ? byBarcode.get(key(old.barcode)) : undefined;
    if (found) matchedByBarcode++;
    else if (byName.get(key(name))?.length === 1) {
      found = byName.get(key(name))![0];
      nameMatches.add(name);
    } else {
      found = id();
      recreated++;
      productRows.push({
        id: found,
        storeId,
        name,
        sku: uniqueSku(`ARXIV-${recreated}`),
        price: Math.round(old?.price ?? item.price ?? 0),
        costPrice: Math.round(old?.costPrice ?? 0),
        unit: clean(old?.unit) || "dona",
        categoryId: categoryId(old?.category),
        stock: 0,
        hidden: true,
      });
    }
    if (oldId) productIds.set(oldId, found);
    return found;
  }

  // ---------- customers ----------
  const customerRows: Prisma.CustomerCreateManyInput[] = [];
  const customerByPhone = new Map<string, string>();
  const customerByName = new Map<string, string>();
  function addCustomer(data: Omit<Prisma.CustomerCreateManyInput, "id" | "storeId">) {
    const newId = id();
    customerRows.push({ id: newId, storeId, ...data });
    if (phoneKey(data.phone)) customerByPhone.set(phoneKey(data.phone), newId);
    customerByName.set(key(data.name), newId);
    return newId;
  }
  for (const c of snap.customers) {
    addCustomer({
      name: clean(c.name) || "Noma’lum mijoz",
      phone: clean(c.phone) || null,
      note: clean(c.notes) || null,
      ...(c.createdAt ? { createdAt: new Date(c.createdAt) } : {}),
    });
  }
  let customersAdded = 0;
  function customerFor(name: string | null | undefined, phone: string | null | undefined, address?: string | null) {
    const found =
      (phoneKey(phone) && customerByPhone.get(phoneKey(phone))) || (!phoneKey(phone) && customerByName.get(key(name))) || null;
    if (found) return found;
    if (!clean(name) && !phoneKey(phone)) return null;
    customersAdded++;
    return addCustomer({ name: clean(name) || clean(phone), phone: clean(phone) || null, address: clean(address) || null });
  }

  // ---------- sales, their money and their debts ----------
  const saleRows: Prisma.SaleCreateManyInput[] = [];
  const itemRows: Prisma.SaleItemCreateManyInput[] = [];
  const ledgerRows: Prisma.LedgerEntryCreateManyInput[] = [];
  const debtRows: Prisma.DebtEntryCreateManyInput[] = [];
  const paymentRows: Prisma.DebtPaymentCreateManyInput[] = [];

  /**
   * The payments behind a debt's "paid" figure. The old list and the old total sometimes disagree; the total wins,
   * since it is what the customer was told they still owe.
   */
  function payments(
    who: string,
    listed: Snapshot["debtPayments"][string],
    paid: number,
    fallbackDate: string,
  ): Snapshot["debtPayments"][string] {
    const rows = [...listed].sort((a, b) => a.date.localeCompare(b.date));
    const total = sum(rows, (r) => r.amount);
    if (total !== paid) {
      warnings.push(`${who}: payments add up to ${som(total)}, the old system says ${som(paid)} paid. Kept ${som(paid)}.`);
    }
    let left = paid;
    const out: typeof rows = [];
    for (const r of rows) {
      const amount = Math.min(Math.round(r.amount), left);
      if (amount > 0) out.push({ ...r, amount });
      left -= Math.max(0, amount);
    }
    if (left > 0) out.push({ amount: left, date: fallbackDate, note: "Eski dasturdan (sanasi noma’lum)" });
    return out;
  }

  for (const t of [...snap.transactions].sort((a, b) => a.date.localeCompare(b.date))) {
    const createdAt = new Date(t.date);
    const canceled = t.status === "voided" || !!t.voidedAt;
    const saleId = id();
    const total = Math.round(t.totalAmount);

    const parts = t.paymentSplits?.length ? t.paymentSplits : [{ method: t.paymentMethod, amount: total }];
    let cash = 0;
    let card = 0;
    let credit = 0;
    const custom: Record<string, number> = {};
    for (const part of parts) {
      const amount = Math.round(part.amount);
      if (part.method === "cash") cash += amount;
      else if (part.method === "card") card += amount;
      else if (part.method === "nasiya") credit += amount;
      else {
        const name = customName(part.method);
        custom[name] = (custom[name] ?? 0) + amount;
      }
    }
    if (cash + card + credit + sum(Object.values(custom), (v) => v) !== total) {
      warnings.push(`Sale of ${t.date.slice(0, 10)} (${som(total)}): the payment parts don't add up to the total.`);
    }

    // A line's discount is for the whole line. 1kassa keeps a whole price per unit, so any remainder that doesn't
    // divide goes into the sale's discount and the total stays exact.
    let discountAmount = 0;
    let linesTotal = 0;
    for (const item of t.items) {
      const qty = Math.round(item.quantity);
      const unit = item.product?.price ?? item.price ?? 0;
      const net = Math.round(unit * qty - (item.discount ?? 0));
      const price = Math.ceil(net / qty);
      discountAmount += price * qty - net;
      linesTotal += net;
      itemRows.push({
        id: id(),
        saleId,
        productId: productFor(item),
        name: clean(item.product?.name ?? item.productName) || "Noma’lum mahsulot",
        qty,
        unit: clean(item.product?.unit) || "dona",
        price,
        costPrice: Math.round(item.product?.costPrice ?? 0),
      });
    }
    if (linesTotal !== total) warnings.push(`Sale of ${t.date.slice(0, 10)}: lines add up to ${som(linesTotal)}, total is ${som(total)}.`);

    const customerId = customerFor(t.customerName, t.customerPhone, t.customerInfo?.address);
    const single = t.paymentMethod;
    saleRows.push({
      id: saleId,
      storeId,
      branchId,
      customerId,
      total,
      discountAmount,
      profit: Math.round(t.totalProfit),
      paymentMethod:
        single === "mixed" ? "MIXED" : single === "nasiya" ? "CREDIT" : single === "cash" ? "CASH" : single === "card" ? "CARD" : "CUSTOM",
      cashAmount: cash,
      cardAmount: card,
      creditAmount: credit,
      customAmounts: Object.keys(custom).length ? custom : undefined,
      canceled,
      canceledAt: canceled ? new Date(t.voidedAt ?? t.date) : null,
      createdAt,
    });

    const incoming: { method: PaymentMethod; amount: number }[] = [
      { method: "CASH", amount: cash },
      { method: "CARD", amount: card },
      { method: "CUSTOM", amount: sum(Object.values(custom), (v) => v) },
    ];
    for (const row of incoming.filter((r) => r.amount > 0)) {
      ledgerRows.push({ id: id(), storeId, branchId, saleId, direction: "IN", ...row, createdAt });
      // A canceled sale's money went back.
      if (canceled) {
        ledgerRows.push({
          id: id(), storeId, branchId, saleId, direction: "OUT", ...row,
          category: SALE_CANCEL_CATEGORY, createdAt: new Date(t.voidedAt ?? t.date),
        });
      }
    }

    if (credit > 0 && !canceled) {
      const debtor = customerId ?? addCustomer({ name: "Noma’lum mijoz" });
      const person = customerRows.find((c) => c.id === debtor)!;
      // What was paid at the till is in the sale itself; the debt counts only what came in afterwards.
      const paid = Math.min(credit, Math.max(0, Math.round(t.paidAmount) - (total - credit)));
      const entryId = id();
      const what = t.items
        .map((i) => `${clean(i.product?.name ?? i.productName)}${i.quantity > 1 ? ` × ${i.quantity}` : ""}`)
        .join(", ");
      debtRows.push({
        id: entryId,
        storeId,
        branchId,
        saleId,
        customerId: debtor,
        debtorName: clean(t.customerName) || person.name,
        phone: clean(t.customerPhone) || person.phone || null,
        item: what,
        totalAmount: credit,
        paidAmount: paid,
        dueDate: t.dueDate ? day(t.dueDate) : day(new Date(createdAt.getTime() + 30 * DAY).toISOString()),
        note: clean(t.customerInfo?.note) || null,
        createdAt,
      });
      for (const pay of payments(`${clean(t.customerName) || person.name}, ${t.date.slice(0, 10)}`, snap.debtPayments[t.id] ?? [], paid, t.date)) {
        const at = new Date(pay.date);
        paymentRows.push({ id: id(), entryId, amount: pay.amount, note: clean(pay.note) || null, createdAt: at });
        ledgerRows.push({
          id: id(), storeId, branchId, direction: "IN", amount: pay.amount, method: ledgerMethod(pay.paymentMethod),
          category: DEBT_BOOK_LEDGER_CATEGORY, note: `${person.name} — ${what}`, createdAt: at,
        });
      }
    }
  }

  // ---------- the separate debt book ----------
  for (const d of snap.independentDebts) {
    const entryId = id();
    const canceled = d.status === "voided";
    const total = Math.round(d.totalAmount);
    const paid = Math.min(total, Math.round(d.paidAmount));
    debtRows.push({
      id: entryId,
      storeId,
      branchId,
      customerId: customerByPhone.get(phoneKey(d.phone)) ?? null,
      debtorName: clean(d.debtorName),
      phone: clean(d.phone) || null,
      item: clean(d.itemDescription),
      totalAmount: total,
      paidAmount: paid,
      dueDate: day(d.dueDate),
      note: clean(d.note) || null,
      canceledAt: canceled ? new Date(d.updatedAt ?? d.createdAt) : null,
      createdAt: new Date(d.createdAt),
    });
    if (canceled && !paid) continue;
    for (const pay of payments(`Debt book, ${clean(d.debtorName)}`, d.payments, paid, d.createdAt)) {
      const at = new Date(pay.date);
      paymentRows.push({ id: id(), entryId, amount: pay.amount, note: clean(pay.note) || null, createdAt: at });
      ledgerRows.push({
        id: id(), storeId, branchId, direction: "IN", amount: pay.amount, method: ledgerMethod(pay.paymentMethod),
        category: DEBT_BOOK_LEDGER_CATEGORY, note: `${clean(d.debtorName)} — ${clean(d.itemDescription)}`, createdAt: at,
      });
    }
  }

  // ---------- expenses and goods bought ----------
  const expenseNames = new Map(snap.expenseCategories.map((c) => [c.id, clean(c.name)]));
  for (const e of snap.expenses) {
    if (e.voidedAt) continue;
    ledgerRows.push({
      id: id(), storeId, branchId, direction: "OUT", amount: Math.round(e.amount), method: ledgerMethod(e.paymentMethod),
      category: expenseNames.get(e.categoryId) ?? "Boshqa",
      isPrincipal: e.classification === "principal",
      note: clean(e.description) || null,
      createdAt: new Date(e.createdAt ?? e.date),
    });
  }
  // "refund" entries are skipped: a canceled sale above already carries its own money back.
  const otherSources = new Set<string>();
  for (const e of snap.cashEntries) {
    if (e.voidedAt || e.source === "refund") continue;
    if (e.source !== "purchase") otherSources.add(e.source);
    ledgerRows.push({
      id: id(), storeId, branchId,
      direction: e.type === "income" ? "IN" : "OUT",
      amount: Math.round(e.amount),
      method: ledgerMethod(e.paymentType),
      category: e.source === "purchase" ? SUPPLIER_PAYMENT_CATEGORY : null,
      note: clean(e.note) || null,
      createdAt: new Date(e.date),
    });
  }
  if (otherSources.size) warnings.push(`Cash entries of an unexpected kind: ${[...otherSources].join(", ")}. Check them.`);

  // ---------- what the till and card really hold ----------
  const balanceOf = (method: PaymentMethod) =>
    sum(ledgerRows.filter((r) => r.method === method), (r) => (r.direction === "IN" ? r.amount : -r.amount));
  for (const [method, real, label] of [
    ["CASH", realCash, "Till"],
    ["CARD", realCard, "Card"],
  ] as const) {
    const booked = balanceOf(method);
    if (real === null) {
      notes.push(`${label} balance will show ${som(booked)} (the sum of the history). Pass --${method.toLowerCase()} with the counted amount.`);
    } else if (real !== booked) {
      ledgerRows.push({
        id: id(), storeId, branchId, direction: real > booked ? "IN" : "OUT", amount: Math.abs(real - booked), method,
        category: BALANCE_FIX_CATEGORY, note: "Eski dasturdan ko‘chirishda haqiqiy qoldiqqa moslandi",
      });
    }
  }

  // ---------- supplier debts ----------
  const receiptRows: Prisma.GoodsReceiptCreateManyInput[] = [];
  for (const [name, owed] of Object.entries(balances)) {
    const supplier = supplierIds.get(key(name));
    if (!supplier) throw new Error(`--balances: no supplier called "${name}".`);
    if (!(owed > 0)) continue;
    receiptRows.push({
      id: id(), storeId, branchId, supplierId: supplier, productName: "Boshlang‘ich qarz (eski dasturdan)",
      qty: 1, totalCost: Math.round(owed), paymentMethod: "CREDIT", paidAmount: 0,
    });
  }
  if (!receiptRows.length) notes.push("No supplier debts imported (pass --balances).");

  // ---------- staff, attendance ----------
  const taken = new Set((await prisma.user.findMany({ where: { storeId }, select: { login: true } })).map((u) => u.login));
  const employeeRows: Prisma.EmployeeCreateManyInput[] = [];
  const employeeIds = new Map<string, string>(); // old staff or courier id -> new
  const employeeByPhone = new Map<string, string>();
  for (const s of snap.staff) {
    const newId = id();
    const login = clean(s.username);
    employeeIds.set(s.id, newId);
    if (phoneKey(s.phone)) employeeByPhone.set(phoneKey(s.phone), newId);
    if (login && taken.has(login)) warnings.push(`${s.name}: login "${login}" is taken; set another one in Xodimlar.`);
    employeeRows.push({
      id: newId,
      storeId,
      branchId,
      name: clean(s.name),
      phone: clean(s.phone) || null,
      login: login && !taken.has(login) ? login : null,
      salary: Math.round(s.hourlyRate ?? 0),
      salaryType: "HOURLY",
      isCourier: !!s.isCourier,
      active: s.isActive ?? true,
      faceDescriptor: s.faceDescriptor?.length ? JSON.stringify(s.faceDescriptor) : null,
      photoUrl: s.facePhoto?.startsWith("data:") ? s.facePhoto : null,
      allowedLat: s.locationLat ? Number(s.locationLat) : null,
      allowedLng: s.locationLng ? Number(s.locationLng) : null,
      allowedRadius: s.locationRadius ?? 100,
      allowedLocationName: clean(s.locationName) || null,
      ...(s.createdAt ? { createdAt: new Date(s.createdAt) } : {}),
    });
    if (login) taken.add(login);
  }
  for (const c of snap.couriers) {
    const found = employeeByPhone.get(phoneKey(c.phone));
    if (found) {
      employeeIds.set(c.id, found);
      continue;
    }
    const newId = id();
    employeeIds.set(c.id, newId);
    employeeRows.push({
      id: newId, storeId, branchId, name: clean(c.name), phone: clean(c.phone) || null, isCourier: true, active: c.isActive ?? true,
    });
  }
  if (employeeRows.some((e) => e.login)) notes.push("Staff passwords were not copied: set them in Xodimlar.");

  const days = new Map<string, Prisma.AttendanceCreateManyInput>();
  for (const a of [...snap.attendance].sort((x, y) => x.date.localeCompare(y.date))) {
    const employeeId = employeeIds.get(a.staffId);
    if (!employeeId) continue;
    const date = day(a.date);
    const dayKey = `${employeeId}|${date.toISOString()}`;
    const row = days.get(dayKey) ?? { id: id(), employeeId, date, status: "PRESENT" as const };
    if (a.type === "check_in" && !row.checkIn) {
      row.checkIn = new Date(a.date);
      row.checkInLat = a.locationLat ? Number(a.locationLat) : null;
      row.checkInLng = a.locationLng ? Number(a.locationLng) : null;
      row.withinRange = a.locationVerified ?? null;
      row.faceVerified = a.faceVerified ?? null;
    }
    if (a.type === "check_out") row.checkOut = new Date(a.date);
    days.set(dayKey, row);
  }

  // ---------- online orders ----------
  const orderRows: Prisma.OnlineOrderCreateManyInput[] = snap.orders.map((o) => ({
    id: id(),
    storeId,
    branchId,
    customerName: clean(o.customerName),
    customerPhone: clean(o.customerPhone),
    customerAddress: clean(o.address) || null,
    items: o.items.map((i) => ({ productId: productIds.get(i.productId) ?? "", name: i.productName, qty: i.quantity, price: i.price })),
    total: Math.round(o.totalAmount),
    paymentMethod: o.paymentMethod === "nasiya" ? "CREDIT" : o.paymentMethod === "cash" ? "CASH" : o.paymentMethod === "card" ? "CARD" : "CUSTOM",
    status: /cancel/i.test(o.status) ? "CANCELED" : /deliver|complet|done/i.test(o.status) ? "DELIVERED" : "PENDING",
    courierId: (o.courierId && employeeIds.get(o.courierId)) || null,
    createdAt: new Date(o.createdAt),
  }));

  // ---------- write ----------
  const chunk = <T>(rows: T[], size: number) => Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, i * size + size));
  const counts: Record<string, number> = {};
  try {
    await prisma.$transaction(
      async (tx) => {
        const insert = async <T>(label: string, rows: T[], run: (data: T[]) => Promise<{ count: number }>, size = 500) => {
          counts[label] = 0;
          for (const data of chunk(rows, size)) counts[label] += (await run(data)).count;
        };
        if (values.replace) {
          await wipeStoreData(storeId, tx);
          await tx.employee.deleteMany({ where: { storeId } });
        }
        await insert("categories", categoryRows, (data) => tx.category.createMany({ data }));
        await insert("suppliers", supplierRows, (data) => tx.supplier.createMany({ data }));
        await insert("products", productRows, (data) => tx.product.createMany({ data }), 50);
        await insert("stock rows", stockRows, (data) => tx.branchStock.createMany({ data }));
        await insert("customers", customerRows, (data) => tx.customer.createMany({ data }));
        await insert("staff", employeeRows, (data) => tx.employee.createMany({ data }), 20);
        await insert("attendance days", [...days.values()], (data) => tx.attendance.createMany({ data }));
        await insert("sales", saleRows, (data) => tx.sale.createMany({ data }));
        await insert("sale lines", itemRows, (data) => tx.saleItem.createMany({ data }));
        await insert("debts", debtRows, (data) => tx.debtEntry.createMany({ data }));
        await insert("debt payments", paymentRows, (data) => tx.debtPayment.createMany({ data }));
        await insert("cash book rows", ledgerRows, (data) => tx.ledgerEntry.createMany({ data }));
        await insert("supplier debts", receiptRows, (data) => tx.goodsReceipt.createMany({ data }));
        await insert("online orders", orderRows, (data) => tx.onlineOrder.createMany({ data }));

        const existing = Array.isArray(store.customPaymentMethods) ? (store.customPaymentMethods as string[]) : [];
        await tx.store.update({
          where: { id: storeId },
          data: {
            usdRate: Math.round(rate),
            customPaymentMethods: [...new Set([...existing, ...methods.filter((m) => !["cash", "card", "nasiya"].includes(m.id)).map((m) => m.name)])],
            features: {
              ...((store.features as Record<string, boolean> | null) ?? {}),
              debtBook: true,
              ...(orderRows.length ? { delivery: true, customerOrders: true } : {}),
            },
            ...(!store.logoUrl && snap.settings.logo?.startsWith("data:") ? { logoUrl: snap.settings.logo } : {}),
          },
        });
        if (!values.apply) throw new DryRun();
      },
      { timeout: 900_000, maxWait: 20_000 },
    );
  } catch (error) {
    if (!(error instanceof DryRun)) throw error;
  }

  // ---------- report: old system against what was written ----------
  const oldLive = snap.transactions.filter((t) => t.status !== "voided" && !t.voidedAt);
  const newLive = saleRows.filter((s) => !s.canceled);
  const month = (d: Date | string) => new Date(d).toISOString().slice(0, 7);
  const checks: [string, number, number][] = [
    ["Products", snap.products.length, productRows.filter((p) => !p.hidden).length],
    ["Units in stock", sum(snap.products, (p) => Math.max(0, p.stock)), sum(stockRows, (s) => s.qty ?? 0)],
    ["Sales", snap.transactions.length, saleRows.length],
    ["Sales total, not canceled", sum(oldLive, (t) => t.totalAmount), sum(newLive, (s) => s.total)],
    ["Profit", sum(oldLive, (t) => t.totalProfit), sum(newLive, (s) => s.profit ?? 0)],
    ...[...new Set(oldLive.map((t) => month(t.date)))].sort().map(
      (m): [string, number, number] => [
        `  ${m}`,
        sum(oldLive.filter((t) => month(t.date) === m), (t) => t.totalAmount),
        sum(newLive.filter((s) => month(s.createdAt as Date) === m), (s) => s.total),
      ],
    ),
    ["Open debt, sales", sum(oldLive.filter((t) => t.dueDate), (t) => Math.max(0, t.totalAmount - t.paidAmount)),
      sum(debtRows.filter((d) => d.saleId), (d) => d.totalAmount - (d.paidAmount ?? 0))],
    ["Open debt, debt book", sum(snap.independentDebts.filter((d) => d.status !== "voided"), (d) => Math.max(0, d.totalAmount - d.paidAmount)),
      sum(debtRows.filter((d) => !d.saleId && !d.canceledAt), (d) => d.totalAmount - (d.paidAmount ?? 0))],
    ["Expenses", sum(snap.expenses.filter((e) => !e.voidedAt), (e) => e.amount),
      // Cash-book money out that isn't a supplier payment, a canceled sale or the balance adjustment.
      sum(
        ledgerRows.filter(
          (r) => r.direction === "OUT" && !!r.category &&
            ![SUPPLIER_PAYMENT_CATEGORY, SALE_CANCEL_CATEGORY, BALANCE_FIX_CATEGORY].includes(r.category),
        ),
        (r) => r.amount,
      )],
  ];

  const lines = [
    values.apply ? "IMPORTED" : "DRY RUN: nothing was saved.",
    ...(deletes ? [`${values.apply ? "Deleted" : "Would delete"} first: ${deletes}`] : []),
    "",
    "Written:",
    ...Object.entries(counts).map(([label, n]) => `  ${label}: ${n}`),
    "",
    `${"Check".padEnd(30)}${"old".padStart(18)}${"1kassa".padStart(18)}`,
    ...checks.map(([label, was, now]) => `${label.padEnd(30)}${som(was).padStart(18)}${som(now).padStart(18)}${Math.round(was) === Math.round(now) ? "" : "   <-- differs"}`),
    "",
    `Deleted products on old sales: ${matchedByBarcode} lines matched by barcode, ${nameMatches.size} names matched by name, ${recreated} recreated as hidden.`,
    ...(nameMatches.size ? ["Matched by name, please check:", ...[...nameMatches].map((n) => `  ${n}`)] : []),
    `Customers added from sales: ${customersAdded}.`,
    ...notes,
    "",
    `Warnings: ${warnings.length}`,
    ...warnings.map((w) => `  ${w}`),
  ];
  const reportFile = join(values.dir, values.apply ? "report.txt" : "report-dry-run.txt");
  await writeFile(reportFile, lines.join("\n"));
  console.log(`\n${lines.join("\n")}\n\nSaved to ${reportFile}`);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
