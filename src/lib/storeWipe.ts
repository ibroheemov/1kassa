import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

/**
 * Deletes the store's products, stock documents, sales, accounting and customers. Kept: the store itself and its settings,
 * user logins, employee accounts, customer groups/tags and the loyalty program.
 * Children go before parents because several relations have no ON DELETE CASCADE.
 * scripts/check-store-wipe.ts fails when a table is missed.
 * Pass `client` to delete as part of a larger transaction.
 */
export async function wipeStoreData(storeId: string, client?: Prisma.TransactionClient) {
  const store = { storeId };
  const run = async (tx: Prisma.TransactionClient) => {
    await tx.thirdPartySettlement.deleteMany({ where: store });
    await tx.creditPayment.deleteMany({ where: { ledger: store } });
    await tx.creditLedger.deleteMany({ where: store });
    await tx.supplierPaymentReceipt.deleteMany({ where: { payment: store } });
    await tx.supplierPayment.deleteMany({ where: store });
    await tx.goodsReceipt.deleteMany({ where: store });
    await tx.supplierOrder.deleteMany({ where: store });
    await tx.inventoryAudit.deleteMany({ where: store });
    await tx.stockTransfer.deleteMany({ where: store });
    await tx.stockWriteOff.deleteMany({ where: store });
    await tx.productRevaluation.deleteMany({ where: store });
    await tx.saleDraft.deleteMany({ where: store });
    await tx.onlineOrder.deleteMany({ where: store });
    await tx.ledgerEntry.deleteMany({ where: store });
    await tx.saleItem.deleteMany({ where: { sale: store } });
    const sales = await tx.sale.deleteMany({ where: store });
    await tx.layawayPayment.deleteMany({ where: { order: store } });
    await tx.layawayOrder.deleteMany({ where: store });
    await tx.salaryPayment.deleteMany({ where: store });
    await tx.attendance.deleteMany({ where: { employee: store } });
    await tx.debtPayment.deleteMany({ where: { entry: store } });
    await tx.debtEntry.deleteMany({ where: store });
    await tx.cashHandover.deleteMany({ where: store });
    await tx.cashTransfer.deleteMany({ where: store });
    await tx.shift.deleteMany({ where: store });
    await tx.telegramSession.deleteMany({ where: store });
    const products = await tx.product.deleteMany({ where: store });
    await tx.category.deleteMany({ where: store });
    await tx.supplier.deleteMany({ where: store });
    const customers = await tx.customer.deleteMany({ where: store });
    return { sales: sales.count, products: products.count, customers: customers.count };
  };
  return client ? run(client) : prisma.$transaction(run, { timeout: 120_000, maxWait: 10_000 });
}
