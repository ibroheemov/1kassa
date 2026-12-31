// Store wipe check: deleting a store's data must work whatever the store has recorded, leave none of it behind, keep
// what the screen says is kept, and not touch another store.
//
//   npx tsx scripts/check-store-wipe.ts
//
// It fills two throwaway stores with a row in every table, going by the Prisma schema, so a table added later is
// covered by itself: it fails here until the wipe deletes it or it is listed under KEPT. Both stores are deleted at the end.
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

/** Stays after a wipe. */
const KEPT = new Set(["Store", "Branch", "Drawer", "User", "Employee", "CustomerGroup", "CustomerTag", "LoyaltyProgram"]);
/** The platform's own tables, which a wipe has nothing to do with. */
const PLATFORM = new Set(["PlatformAdmin", "PlatformAuditLog", "BillingSettings", "Subscription", "Invoice", "PaymentCard", "PaymentSession", "CardPayment", "WorkerStatus"]);

type Row = Record<string, unknown> & { id: string };
type Table = { create(args: object): Promise<Row>; findFirst(args: object): Promise<Row | null>; count(args: object): Promise<number> };

const models = new Map(Prisma.dmmf.datamodel.models.filter((m) => !PLATFORM.has(m.name)).map((m) => [m.name, m]));
const enums = new Map(Prisma.dmmf.datamodel.enums.map((e) => [e.name, e.values[0].name]));

let failures = 0;
function check(name: string, ok: boolean) {
  if (!ok) failures++;
  console.log(`  ${ok ? "ok   " : "FAIL "} ${name}`);
}

function value(type: string) {
  if (enums.has(type)) return enums.get(type);
  if (type === "String") return randomUUID();
  if (type === "Boolean") return false;
  if (type === "DateTime") return new Date();
  if (type === "Json") return {};
  return 1;
}

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { createStore } = await import("../src/lib/createStore");
  const { wipeStoreData } = await import("../src/lib/storeWipe");
  const table = (model: string) => (prisma as unknown as Record<string, Table>)[model[0].toLowerCase() + model.slice(1)];
  const stores: string[] = [];

  /** A store with a row in every table, each pointing at the others wherever it can. */
  async function fullStore(n: number) {
    const tag = `${Date.now().toString(36)}${n}`;
    const { store, branch, owner } = await createStore({ name: `Tozalash ${tag}`, slug: `tozalash-${tag}`, ownerName: "Ega", ownerPhone: `+9989${n}${String(Date.now()).slice(-7)}` });
    stores.push(store.id);
    const rows = new Map<string, Row>([["Store", store as Row], ["Branch", branch as Row], ["User", owner as Row]]);
    const underway = new Set<string>();

    async function row(name: string): Promise<Row | null> {
      const done = rows.get(name);
      if (done) return done;
      // Two tables that point at each other: the optional side stays empty.
      if (underway.has(name)) return null;
      underway.add(name);
      const data: Record<string, unknown> = {};
      const links = new Set<string>();
      for (const field of models.get(name)!.fields) {
        const from = field.relationFromFields?.[0];
        if (!from) continue;
        links.add(from);
        const target = models.has(field.type) ? await row(field.type) : null;
        if (target) data[from] = target.id;
        else if (field.isRequired) throw new Error(`${name}.${field.name}: nothing to point at`);
      }
      for (const field of models.get(name)!.fields) {
        if (field.kind === "object" || links.has(field.name) || !field.isRequired || field.hasDefaultValue || field.isUpdatedAt || field.isList) continue;
        data[field.name] = field.name === "storeId" ? store.id : value(field.type);
      }
      const made = (name === "Drawer" && (await table(name).findFirst({ where: { storeId: store.id } }))) || (await table(name).create({ data }));
      rows.set(name, made);
      underway.delete(name);
      return made;
    }
    for (const name of models.keys()) await row(name);
    return rows;
  }
  const left = async (rows: Map<string, Row>) => {
    const names = [...rows.keys()];
    const counts = await Promise.all(names.map((name) => table(name).count({ where: { id: rows.get(name)!.id } })));
    return new Set(names.filter((_, i) => counts[i] > 0));
  };

  try {
    const mine = await fullStore(1);
    const theirs = await fullStore(2);
    check(`a row in each of the ${models.size} tables`, mine.size === models.size && (await left(mine)).size === models.size);

    let error = "";
    const result = await wipeStoreData(stores[0]).catch((e: Error) => {
      error = e.message.trim().split("\n").at(-1)!;
      return null;
    });
    check(`the wipe goes through${error && `: ${error}`}`, result !== null);
    check("it reports one sale, product and customer", result?.sales === 1 && result.products === 1 && result.customers === 1);
    const mineLeft = await left(mine);
    for (const name of models.keys()) if (mineLeft.has(name) !== KEPT.has(name)) check(`${name} should be ${KEPT.has(name) ? "kept" : "deleted"}`, false);
    check("only what is kept is left", [...models.keys()].every((name) => mineLeft.has(name) === KEPT.has(name)));
    check("the other store has everything", (await left(theirs)).size === models.size);
    check("an emptied store can be wiped again", (await wipeStoreData(stores[0]).catch(() => null)) !== null);
  } finally {
    for (const id of stores) {
      await wipeStoreData(id);
      await prisma.store.delete({ where: { id } });
    }
    await prisma.$disconnect();
  }
  console.log(failures ? `\nStore wipe: ${failures} check(s) FAILED` : "\nStore wipe: all checks passed");
  if (failures) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
