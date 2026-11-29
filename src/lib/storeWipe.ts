import { createHash, timingSafeEqual } from "node:crypto";
import { prisma } from "./prisma";

export const WIPE_CODE_TTL_MS = 10 * 60 * 1000;
export const WIPE_MAX_ATTEMPTS = 5;
export const WIPE_RESEND_AFTER_MS = 60 * 1000;

export function hashWipeCode(requestId: string, code: string) {
  return createHash("sha256").update(`${requestId}:${code}`).digest("hex");
}

export function wipeCodeMatches(requestId: string, code: string, storedHash: string) {
  const a = Buffer.from(hashWipeCode(requestId, code), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Sends a plain message through the store's bot and reports whether Telegram accepted it. */
export async function sendBotMessage(token: string, chatId: string, text: string) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Deletes the store's products, sales, accounting and customers. Kept: the store itself and its settings,
 * user logins, employee accounts, customer groups/tags and the loyalty program.
 * Children go before parents because several relations have no ON DELETE CASCADE.
 */
export async function wipeStoreData(storeId: string) {
  const store = { storeId };
  return prisma.$transaction(
    async (tx) => {
      await tx.thirdPartySettlement.deleteMany({ where: store });
      await tx.creditPayment.deleteMany({ where: { ledger: store } });
      await tx.creditLedger.deleteMany({ where: store });
      await tx.supplierPaymentReceipt.deleteMany({ where: { payment: store } });
      await tx.supplierPayment.deleteMany({ where: store });
      await tx.goodsReceipt.deleteMany({ where: store });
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
      await tx.telegramSession.deleteMany({ where: store });
      const products = await tx.product.deleteMany({ where: store });
      await tx.category.deleteMany({ where: store });
      await tx.supplier.deleteMany({ where: store });
      const customers = await tx.customer.deleteMany({ where: store });
      await tx.storeWipeRequest.deleteMany({ where: store });
      return { sales: sales.count, products: products.count, customers: customers.count };
    },
    { timeout: 120_000, maxWait: 10_000 }
  );
}
