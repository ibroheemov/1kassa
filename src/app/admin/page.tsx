import { productImageOmit, withImageUrls } from "@/lib/productImageUrls";
import { getScope } from "@/lib/scope";
import { inStockWhere, withBranchStock } from "@/lib/stock";
import { prisma } from "@/lib/prisma";
import { resolveFeatures } from "@/lib/features";
import { syncUsdPrices } from "@/lib/usdRate";
import { PosView } from "@/components/pos/PosView";
import { ShiftGate } from "@/components/shift/ShiftGate";
import { currentShift } from "@/lib/shiftView";

export default async function NewDesignKassaPage() {
  const scope = await getScope();
  if (!scope) return null;
  const { session } = scope;

  await syncUsdPrices(session.storeId);

  const isEmployee = session.role === "EMPLOYEE";
  const [products, customers, store, employees, currentUser, owner] = await Promise.all([
    // Products in stock in this branch, with this branch's counts.
    prisma.product
      .findMany({
        where: { storeId: session.storeId, hidden: false, ...inStockWhere(scope.branchId) },
        orderBy: { name: "asc" },
        take: 24,
        include: { category: true },
        omit: productImageOmit,
      })
      .then((rows) => withBranchStock(rows, scope.branchId))
      .then(withImageUrls),
    prisma.customer.findMany({ where: { storeId: session.storeId }, orderBy: { name: "asc" } }),
    prisma.store.findUnique({ where: { id: session.storeId } }),
    isEmployee
      ? Promise.resolve([] as { id: string; name: string }[])
      : prisma.employee.findMany({
          // Sellers of this branch (and anyone not placed in a branch yet).
          where: {
            storeId: session.storeId,
            active: true,
            ...(scope.branchId ? { OR: [{ branchId: scope.branchId }, { branchId: null }] } : {}),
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

  const receipt = {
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

  const shift = await currentShift(scope);

  return (
    <ShiftGate initial={shift}>
      <PosView
        initialProducts={products}
        customers={customers}
        employees={employees}
        currentUserName={currentUser?.name ?? "Men"}
        // Who a sale is under until a seller is picked; an employee's sales are always their own.
        defaultSellerName={(isEmployee ? currentUser?.name : owner?.name) ?? "Men"}
        enableMixedPayment={store?.enableMixedPayment ?? true}
        customPaymentMethods={
          Array.isArray(store?.customPaymentMethods) ? (store.customPaymentMethods as string[]) : []
        }
        features={resolveFeatures(store?.features)}
        paymentMethodOrder={Array.isArray(store?.paymentMethodOrder) ? (store.paymentMethodOrder as string[]) : []}
        deferredPaymentMethods={
          store?.deferredPaymentMethods && typeof store.deferredPaymentMethods === "object"
            ? (store.deferredPaymentMethods as Record<string, boolean>)
            : {}
        }
        receipt={receipt}
      />
    </ShiftGate>
  );
}
