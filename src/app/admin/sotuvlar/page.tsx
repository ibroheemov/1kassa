import { getScope } from "@/lib/scope";
import { prisma } from "@/lib/prisma";
import { getSalesList } from "@/lib/salesList";
import { SotuvlarView } from "@/components/refine/SotuvlarView";

export default async function NewDesignSotuvlarPage() {
  const scope = await getScope();
  if (!scope) return null;
  const { session } = scope;

  const canSeeProfit = session.role !== "EMPLOYEE";
  const [store, initial] = await Promise.all([
    prisma.store.findUnique({ where: { id: session.storeId } }),
    getSalesList(session.storeId, { period: "today", page: 1, pageSize: 20 }, canSeeProfit, scope.branchId),
  ]);

  const receipt = {
    storeName: store?.name ?? "",
    phone: store?.phone ?? null,
    address: store?.address ?? null,
    logoUrl: store?.logoUrl || "/logo.png",
    telegramUsername: store?.telegramUsername ?? null,
    instagramUsername: store?.instagramUsername ?? null,
    telegramBotUsername: store?.telegramBotUsername ?? null,
    telegramChannelUsername: store?.telegramChannelUsername ?? null,
    footer: store?.receiptFooter ?? null,
    autoPrint: store?.autoPrintReceipt ?? false,
  };

  return <SotuvlarView initial={initial} canSeeProfit={canSeeProfit} receipt={receipt} />;
}
