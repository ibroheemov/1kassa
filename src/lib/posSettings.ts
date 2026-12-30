import { prisma } from "./prisma";
import type { Scope } from "./scope";
import { resolveFeatures } from "./features";
import type { ReceiptSettings } from "./receipt";

/** What the sale screen shows besides products and customers. The page and the device's copy both read it here. */
export async function posSettings({ session, branchId }: Pick<Scope, "session" | "branchId">) {
  const isEmployee = session.role === "EMPLOYEE";
  const [store, employees, currentUser, owner] = await Promise.all([
    prisma.store.findUnique({ where: { id: session.storeId } }),
    isEmployee
      ? Promise.resolve([] as { id: string; name: string }[])
      : prisma.employee.findMany({
          // Sellers of this branch (and anyone not placed in a branch yet).
          where: {
            storeId: session.storeId,
            active: true,
            ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
          },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        }),
    isEmployee
      ? prisma.employee.findUnique({ where: { id: session.employeeId }, select: { name: true } })
      : prisma.user.findUnique({ where: { id: session.userId }, select: { name: true } }),
    // The account's owner: the first admin of the store.
    prisma.user.findFirst({
      where: { storeId: session.storeId, role: "ADMIN" },
      orderBy: { createdAt: "asc" },
      select: { name: true },
    }),
  ]);

  const receipt: ReceiptSettings = {
    storeName: store?.name ?? "",
    phone: store?.phone ?? null,
    address: store?.address ?? null,
    logoUrl: store?.logoUrl || null,
    telegramUsername: store?.telegramUsername ?? null,
    instagramUsername: store?.instagramUsername ?? null,
    telegramBotUsername: store?.telegramBotUsername ?? null,
    telegramChannelUsername: store?.telegramChannelUsername ?? null,
    footer: store?.receiptFooter ?? null,
    autoPrint: store?.autoPrintReceipt ?? false,
  };

  return {
    employees,
    currentUserName: currentUser?.name ?? "Men",
    // Who a sale is under until a seller is picked; an employee's sales are always their own.
    defaultSellerName: (isEmployee ? currentUser?.name : owner?.name) ?? "Men",
    enableMixedPayment: store?.enableMixedPayment ?? true,
    customPaymentMethods: Array.isArray(store?.customPaymentMethods) ? (store.customPaymentMethods as string[]) : [],
    paymentMethodOrder: Array.isArray(store?.paymentMethodOrder) ? (store.paymentMethodOrder as string[]) : [],
    deferredPaymentMethods:
      store?.deferredPaymentMethods && typeof store.deferredPaymentMethods === "object"
        ? (store.deferredPaymentMethods as Record<string, boolean>)
        : {},
    features: resolveFeatures(store?.features),
    receipt,
  };
}

export type PosSettings = Awaited<ReturnType<typeof posSettings>>;
