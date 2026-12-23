// Saves everything an elektron-savdo.uz store holds into a folder, for scripts/elektron/import.ts. Read-only: after
// signing in it only sends GET requests.
//
//   npx tsx scripts/elektron/snapshot.ts --slug 777-texnika
//
// Asks for the admin login and password (the password is not shown, saved or printed). Writes
// migration-data/<slug>-<date>/snapshot.json and images/. The folder holds customers' names and phones: it is
// git-ignored, so keep it that way.
import { parseArgs } from "node:util";
import { createInterface } from "node:readline";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Writable } from "node:stream";
import type { Snapshot } from "./types";

const { values } = parseArgs({
  options: {
    slug: { type: "string" },
    base: { type: "string", default: "https://www.elektron-savdo.uz" },
    out: { type: "string" },
  },
});

function ask(question: string, hidden = false): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _enc, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
    muted = hidden;
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const base = values.base!.replace(/\/$/, "");
let token = "";

/** GET with a pause between requests, waiting longer when the site says to slow down (429). */
async function request(path: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    await sleep(120);
    const url = path.startsWith("http") ? path : base + path;
    // The token only ever goes to the old site itself.
    const headers: Record<string, string> = url.startsWith(base + "/") ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetch(url, { headers });
    if (res.ok) return res;
    if ((res.status === 429 || res.status >= 500) && attempt < 6) {
      await sleep(attempt * 3000);
      continue;
    }
    throw new Error(`GET ${path} -> ${res.status}`);
  }
}

async function get<T>(path: string): Promise<T> {
  return (await request(path)).json() as Promise<T>;
}

async function main() {
  if (!values.slug) {
    console.error("Usage: npx tsx scripts/elektron/snapshot.ts --slug <store slug>");
    process.exit(2);
  }
  const username = process.env.ELEKTRON_LOGIN ?? (await ask("elektron-savdo login: "));
  const password = process.env.ELEKTRON_PASSWORD ?? (await ask("elektron-savdo password: ", true));

  const login = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, slug: values.slug }),
  });
  if (login.status === 429) {
    const wait = Number(login.headers.get("retry-after"));
    const when = wait > 0 ? `about ${Math.ceil(wait / 60)} minutes` : "15 minutes or so";
    throw new Error(`The old site is limiting sign-ins (429). Wait ${when}, then run this again. Your password was not checked.`);
  }
  if (!login.ok) throw new Error(`Sign-in failed (${login.status}). Check the login and password.`);
  token = ((await login.json()) as { token?: string }).token ?? "";
  if (!token) throw new Error("Sign-in answered without a token.");

  const dir = values.out ?? join("migration-data", `${values.slug}-${new Date().toISOString().slice(0, 16).replace(/:/g, "")}`);
  await mkdir(join(dir, "images"), { recursive: true });
  console.log(`Saving to ${dir}`);

  const step = async <T>(label: string, job: Promise<T>) => {
    const value = await job;
    console.log(`  ${label}: ${Array.isArray(value) ? value.length : "ok"}`);
    return value;
  };

  // Named fields only: the settings and staff answers also carry passwords and tokens, which must not be saved.
  const raw = await get<Snapshot["settings"]>("/api/tenant-settings");
  const settings = { name: raw.name, logo: raw.logo, paymentMethods: raw.paymentMethods };

  const categories = await step("categories", get<Snapshot["categories"]>("/api/categories"));
  const products = await step("products", get<Snapshot["products"]>("/api/products"));
  const suppliers = await step("suppliers", get<Snapshot["suppliers"]>("/api/suppliers"));
  const customerPage = await get<{ customers: Snapshot["customers"]; total: number }>("/api/customers?limit=100000&page=1");
  const customers = customerPage.customers;
  if (customers.length < customerPage.total) throw new Error(`Only ${customers.length} of ${customerPage.total} customers came back.`);
  console.log(`  customers: ${customers.length}`);
  const transactions = await step("sales", get<Snapshot["transactions"]>("/api/transactions"));

  const debtPayments: Snapshot["debtPayments"] = {};
  const credit = transactions.filter((t) => t.dueDate);
  for (const [i, t] of credit.entries()) {
    debtPayments[t.id] = await get(`/api/debts/${t.id}/payments`);
    if ((i + 1) % 50 === 0 || i + 1 === credit.length) console.log(`  debt payments: ${i + 1}/${credit.length}`);
  }

  const debtList = await get<Snapshot["independentDebts"]>("/api/independent-debts");
  const independentDebts: Snapshot["independentDebts"] = [];
  for (const d of debtList) {
    const full = await get<Snapshot["independentDebts"][number]>(`/api/independent-debts/${d.id}`);
    independentDebts.push({ ...d, payments: full.payments ?? [] });
  }
  console.log(`  debt book: ${independentDebts.length}`);

  const expenses = await step("expenses", get<Snapshot["expenses"]>("/api/expenses"));
  const expenseCategories = await step("expense categories", get<Snapshot["expenseCategories"]>("/api/expense-categories"));
  const cashEntries = await step("cash entries", get<Snapshot["cashEntries"]>("/api/cash-register/entries"));
  const staffRaw = await get<(Snapshot["staff"][number] & { token?: string; password?: string })[]>("/api/staff");
  const staff = staffRaw.map((person) => {
    const copy = { ...person };
    delete copy.token;
    delete copy.password;
    return copy;
  });
  console.log(`  staff: ${staff.length}`);
  const attendance = await step("attendance", get<Snapshot["attendance"]>("/api/attendance?from=2020-01-01&to=2100-01-01"));
  const couriers = await step("couriers", get<Snapshot["couriers"]>("/api/couriers"));
  const orders = await step("orders", get<Snapshot["orders"]>("/api/orders"));
  const auditLogs = await step("activity log", get<unknown[]>("/api/audit-logs"));

  // Only photos the store uploaded. The stock pictures from other sites are placeholders.
  const imageFiles: Record<string, string> = {};
  const own = [...new Set(products.map((p) => p.image).filter((u): u is string => !!u && u.startsWith("/")))];
  const failed: string[] = [];
  for (const [i, path] of own.entries()) {
    try {
      const res = await request(path);
      const type = res.headers.get("content-type") ?? "image/jpeg";
      const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
      const file = `${i}.${ext}`;
      await writeFile(join(dir, "images", file), Buffer.from(await res.arrayBuffer()));
      imageFiles[path] = file;
    } catch {
      failed.push(path);
    }
    if ((i + 1) % 50 === 0 || i + 1 === own.length) console.log(`  photos: ${i + 1}/${own.length}`);
  }
  if (failed.length) console.log(`  ${failed.length} photos could not be downloaded.`);

  const snapshot: Snapshot = {
    takenAt: new Date().toISOString(),
    settings,
    categories,
    products,
    suppliers,
    customers,
    transactions,
    debtPayments,
    independentDebts,
    expenses,
    expenseCategories,
    cashEntries,
    staff,
    attendance,
    couriers,
    orders,
    auditLogs,
    imageFiles,
  };
  await writeFile(join(dir, "snapshot.json"), JSON.stringify(snapshot));
  console.log(`\nDone: ${dir}/snapshot.json`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
