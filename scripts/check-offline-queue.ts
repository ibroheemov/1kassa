// Offline queue check: when a queued sale may leave the device, and what the till may still sell. Needs nothing running.
//
//   npx tsx scripts/check-offline-queue.ts
import assert from "node:assert/strict";
import { judgeLateAnswer } from "../src/lib/lateAnswer";
import { lessUnsent, maySend, type QueuedSale } from "../src/lib/till";
import { readSalesFile } from "../src/lib/tillFile";

const ID = "s123";
const kind = (status: number, body: unknown) => judgeLateAnswer(ID, status, body).kind;

// Only the server's own yes, about this very sale, takes it off the device.
assert.equal(kind(200, { ok: true, saleId: ID }), "sent");
assert.equal(kind(200, { ok: true, saleId: "other" }), "unreached");
assert.equal(kind(200, { ok: true }), "unreached");
assert.equal(kind(200, null), "unreached", "a parked domain's page");
assert.equal(kind(200, "ok"), "unreached");
assert.equal(kind(204, null), "unreached");
// A page answering in the server's place is no refusal either.
for (const status of [302, 401, 402, 403, 404, 429]) assert.equal(kind(status, null), "unreached", String(status));
for (const status of [502, 503, 504]) assert.equal(kind(status, { error: "x" }), "unreached", String(status));
assert.equal(kind(500, null), "failed");
assert.deepEqual(judgeLateAnswer(ID, 401, { error: "x" }), { kind: "paused", why: "signin" });
assert.deepEqual(judgeLateAnswer(ID, 402, { error: "x" }), { kind: "paused", why: "readOnly" });
for (const status of [400, 403, 404, 409]) assert.deepEqual(judgeLateAnswer(ID, status, { error: "Sabab" }), { kind: "refused", reason: "Sabab" });

const entry = (branchId: string, userId: string, items: [string, number][]) =>
  ({ storeId: "st", total: 1, sale: { id: ID, branchId, userId, items: items.map(([productId, qty]) => ({ productId, qty, unitPrice: 1 })) } }) as QueuedSale;

const products = [{ id: "a", stock: 5 }, { id: "b", stock: 1 }];
assert.deepEqual(
  lessUnsent(products, [entry("b1", "u", [["a", 2]]), entry("b1", "u", [["a", 1], ["b", 1]]), entry("b2", "u", [["a", 9]])], "b1"),
  [{ id: "a", stock: 2 }, { id: "b", stock: 0 }],
);

const owner = { storeId: "st", branchId: "b1", userId: "u", role: "CASHIER" };
assert.ok(maySend(entry("b1", "u", []), owner));
assert.ok(!maySend(entry("b1", "someone", []), owner));
assert.ok(maySend(entry("b1", "someone", []), { ...owner, role: "ADMIN" }));
assert.ok(!maySend(entry("b1", "u", []), { ...owner, storeId: "other", role: "ADMIN" }));

const file = (sales: unknown) => JSON.stringify({ kind: "1kassa-unsent-sales", version: 1, sales });
assert.equal(readSalesFile(file([entry("b1", "u", [])]))?.length, 1);
for (const bad of ["", "{}", "[]", file("x"), file([{}]), file([null])]) assert.equal(readSalesFile(bad), null, bad);

console.log("Offline queue: all checks passed");
process.exit(0);
