import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { prisma } from "@/lib/prisma";
import { formatSom } from "@/lib/format";
import { getBillingSettings, storeBilling } from "@/lib/billing";
import { BillingSettingsForm } from "@/components/platform/BillingControls";
import { InvoiceTable } from "@/components/platform/InvoiceTable";
import { AddCardForm, CardToggle, PasteNotification, UnmatchedActions } from "@/components/platform/CardControls";
import { maskCard } from "@/lib/cardPayments";
import { cardListenerStatus } from "@/lib/cardListener";
import { formatDate, formatDateTime } from "@/lib/platformFormat";

export const dynamic = "force-dynamic";

export default async function PlatformBillingPage() {
  // Issue whatever is due before listing, the same way a store's own pages do.
  const paying = await prisma.subscription.findMany({ where: { free: false }, select: { storeId: true } });
  for (const { storeId } of paying) await storeBilling(storeId);

  const [settings, unpaid, paid, cards, payments, listener] = await Promise.all([
    getBillingSettings(),
    prisma.invoice.findMany({ where: { status: "UNPAID" }, orderBy: { periodStart: "asc" }, include: { store: { select: { id: true, name: true } } } }),
    prisma.invoice.findMany({ where: { status: "PAID" }, orderBy: { paidAt: "desc" }, take: 20, include: { store: { select: { id: true, name: true } } } }),
    prisma.paymentCard.findMany({ orderBy: [{ active: "desc" }, { createdAt: "asc" }] }),
    prisma.cardPayment.findMany({ orderBy: { receivedAt: "desc" }, take: 30 }),
    cardListenerStatus(),
  ]);
  const unmatched = payments.filter((p) => p.status === "UNMATCHED");
  const invoiceOptions = unpaid.map((i) => ({ id: i.id, label: `${i.store.name} · ${formatSom(i.amount)} · ${formatDate(i.periodStart)}` }));
  const STATUS = { MATCHED: "to'landi", UNMATCHED: "bog'lanmagan", IGNORED: "e'tiborsiz" } as const;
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
              paymentWindowMinutes: settings.paymentWindowMinutes,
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
          <CardTitle>Kartalar · {cards.filter((c) => c.active).length} ta faol</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-xs text-muted">
            To&apos;lovchiga bitta bo&apos;sh karta beriladi va u {settings.paymentWindowMinutes} daqiqa faqat unga band bo&apos;ladi. Bir vaqtda nechta
            karta bo&apos;lsa, shuncha do&apos;kon to&apos;lay oladi. Kartaning oxirgi 4 raqami faol kartalar orasida takrorlanmasin.
          </p>
          {cards.length > 0 && (
            <ul className="flex flex-col divide-y divide-border text-sm">
              {cards.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-2">
                  <span className={`font-mono ${c.active ? "" : "text-muted line-through"}`}>{maskCard(c.number)}</span>
                  <span>{c.holderName}</span>
                  {c.label && <span className="text-muted">{c.label}</span>}
                  <span className="ml-auto">
                    <CardToggle cardId={c.id} active={c.active} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          <AddCardForm />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Kartaga kelgan to&apos;lovlar{unmatched.length ? ` · ${unmatched.length} ta bog'lanmagan` : ""}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className={`text-sm ${listener.state === "running" ? "text-muted" : "text-danger"}`}>
            @CardXabarBot tinglovchisi:{" "}
            {listener.state === "never"
              ? "hali ishga tushirilmagan. Hozircha xabarlarni pastda qo'lda qo'shing."
              : listener.state === "running"
                ? "ishlayapti"
                : `to'xtagan (oxirgi aloqa ${formatDateTime(listener.status!.lastSeenAt)}). To'lovlar avtomatik tasdiqlanmaydi.`}
            {listener.status?.lastMessageAt && ` · oxirgi xabar ${formatDateTime(listener.status.lastMessageAt)}`}
            {listener.status?.lastError && ` · xato: ${listener.status.lastError}`}
          </p>
          {payments.length === 0 ? (
            <p className="text-sm text-muted">Hali to&apos;lov kelmagan.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border text-sm">
              {payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="w-36 shrink-0 text-muted">{formatDateTime(p.occurredAt)}</span>
                  <span className="font-mono">***{p.cardLastFour}</span>
                  <span className="font-medium">{formatSom(p.amount)}</span>
                  <span className={p.status === "UNMATCHED" ? "text-danger" : "text-muted"}>
                    {STATUS[p.status]}
                    {p.note ? ` · ${p.note}` : ""}
                  </span>
                  {p.status === "UNMATCHED" && (
                    <span className="ml-auto">
                      <UnmatchedActions paymentId={p.id} invoices={invoiceOptions} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <details>
            <summary className="cursor-pointer text-sm text-muted">Xabarni qo&apos;lda qo&apos;shish (@CardXabarBot matni)</summary>
            <div className="mt-3">
              <PasteNotification />
            </div>
          </details>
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
