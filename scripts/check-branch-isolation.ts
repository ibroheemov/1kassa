// Branch isolation check: builds a throwaway store with two branches, writes through `scopedDb`, and fails if any
// query leaks rows across branches or stores. Run with: npx tsx scripts/check-branch-isolation.ts
import assert from "node:assert/strict";
import { prisma } from "../src/lib/prisma";
import { scopedDb, BranchRequiredError } from "../src/lib/scope";
import { changeStock, setStock } from "../src/lib/stock";

async function main() {
  const tag = `iso_${Date.now()}`;
  const store = await prisma.store.create({ data: { name: tag } });
  const other = await prisma.store.create({ data: { name: `${tag}_other` } });
  try {
    const a = await prisma.branch.create({ data: { storeId: store.id, name: "A", isMain: true } });
    const b = await prisma.branch.create({ data: { storeId: store.id, name: "B" } });
    const x = await prisma.branch.create({ data: { storeId: other.id, name: "X", isMain: true } });

    const dbA = scopedDb({ storeId: store.id, branchId: a.id });
    const dbB = scopedDb({ storeId: store.id, branchId: b.id });
    const dbAll = scopedDb({ storeId: store.id, branchId: null });
    const dbX = scopedDb({ storeId: other.id, branchId: x.id });

    // Writes get the scope's store and branch.
    await dbA.ledgerEntry.create({ data: { storeId: store.id, direction: "IN", amount: 100 } });
    await dbB.ledgerEntry.create({ data: { storeId: store.id, direction: "IN", amount: 7 } });
    await dbX.ledgerEntry.create({ data: { storeId: other.id, direction: "IN", amount: 1 } });

    assert.equal((await dbA.ledgerEntry.findMany()).length, 1, "A sees only A");
    assert.equal((await dbB.ledgerEntry.aggregate({ _sum: { amount: true } }))._sum.amount, 7, "B totals only B");
    assert.equal(await dbAll.ledgerEntry.count(), 2, "all-branches view sees A + B, not the other store");
    assert.equal(await dbA.ledgerEntry.count({ where: { storeId: other.id } }), 0, "a storeId in the query can't widen it");

    // Updates and deletes can't reach another branch's rows.
    const bRow = await prisma.ledgerEntry.findFirstOrThrow({ where: { branchId: b.id } });
    await assert.rejects(dbA.ledgerEntry.update({ where: { id: bRow.id }, data: { amount: 0 } }), "update across branches fails");
    assert.equal((await dbA.ledgerEntry.deleteMany({ where: { id: bRow.id } })).count, 0, "deleteMany across branches is a no-op");

    // Writing with a foreign branch or store id, or in the all-branches view, is refused.
    await assert.rejects(dbA.ledgerEntry.create({ data: { storeId: store.id, branchId: b.id, direction: "IN", amount: 1 } }));
    await assert.rejects(dbA.ledgerEntry.create({ data: { storeId: other.id, direction: "IN", amount: 1 } }));
    await assert.rejects(dbAll.ledgerEntry.create({ data: { storeId: store.id, direction: "IN", amount: 1 } }), BranchRequiredError);

    // Shared tables (catalog) are filtered by store only.
    const product = await dbA.product.create({ data: { storeId: store.id, name: "P", sku: tag, price: 10 } });
    assert.ok(await dbB.product.findUnique({ where: { id: product.id } }), "B sees the shared catalog");
    assert.equal(await dbX.product.findUnique({ where: { id: product.id } }), null, "other store doesn't");

    // Stock is per branch; Product.stock is the total.
    await changeStock(prisma, { productId: product.id, branchId: a.id, delta: 5 });
    await changeStock(prisma, { productId: product.id, branchId: b.id, delta: 3 });
    await setStock(prisma, { productId: product.id, branchId: a.id, qty: 2 });
    assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 5, "total = 2 + 3");
    assert.equal((await dbA.branchStock.findFirstOrThrow({ where: { productId: product.id } })).qty, 2, "A's count");
    assert.equal((await dbB.branchStock.findFirstOrThrow({ where: { productId: product.id } })).qty, 3, "B's count");
    assert.equal(await dbAll.branchStock.count({ where: { productId: product.id } }), 2, "all-branches stock rows");
    assert.equal(await dbX.branchStock.count({ where: { productId: product.id } }), 0, "other store sees no stock");

    // Without a branchId, the database trigger files a new row under the main branch (Phase 1 safety net).
    const sale = await prisma.sale.create({ data: { storeId: store.id, total: 1, paymentMethod: "CASH" } });
    assert.equal(sale.branchId, a.id, "trigger fills the main branch");

    console.log("Branch isolation: all checks passed");
  } finally {
    // Store deletion cascades to branches and every row above.
    await prisma.store.deleteMany({ where: { id: { in: [store.id, other.id] } } });
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
