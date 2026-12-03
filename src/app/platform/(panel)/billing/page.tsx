import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { prisma } from "@/lib/prisma";
import { formatSom } from "@/lib/format";
import { getBillingSettings, storeBilling } from "@/lib/billing";
import { BillingSettingsForm } from "@/components/platform/BillingControls";
import { InvoiceTable } from "@/components/platform/InvoiceTable";

export const dynamic = "force-dynamic";

export default async function PlatformBillingPage() {
  // Issue whatever is due before listing, the same way a store's own pages do.
  const paying = await prisma.subscription.findMany({ where: { free: false }, select: { storeId: true } });
  for (const { storeId } of paying) await storeBilling(storeId);

  const [settings, unpaid, paid] = await Promise.all([
    getBillingSettings(),
    prisma.invoice.findMany({ where: { status: "UNPAID" }, orderBy: { periodStart: "asc" }, include: { store: { select: { id: true, name: true } } } }),
    prisma.invoice.findMany({ where: { status: "PAID" }, orderBy: { paidAt: "desc" }, take: 20, include: { store: { select: { id: true, name: true } } } }),
  ]);
  const owed = unpaid.reduce((sum, i) => sum + i.amount, 0);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">To&apos;lovlar</h1>

      <Card>
        <CardHeader>
          <CardTitle>Narxlar</CardTitle>
        </CardHeader>
        <CardContent>
          <BillingSettingsForm
            initial={{
              monthlyPrice: settings.monthlyPrice,
              extraBranchPrice: settings.extraBranchPrice,
              trialDays: settings.trialDays,
              graceDays: settings.graceDays,
              invoiceLeadDays: settings.invoiceLeadDays,
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            To&apos;lanmagan hisoblar · {unpaid.length} ta · {formatSom(owed)}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {unpaid.length === 0 ? (
            <p className="text-sm text-muted">Hammasi to&apos;langan.</p>
          ) : (
            <InvoiceTable invoices={unpaid} actions />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Oxirgi to&apos;lovlar</CardTitle>
        </CardHeader>
        <CardContent>
          {paid.length === 0 ? <p className="text-sm text-muted">Hali to&apos;lov yo&apos;q.</p> : <InvoiceTable invoices={paid} />}
        </CardContent>
      </Card>
    </div>
  );
}
