import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/platform/ui";
import { prisma } from "@/lib/prisma";
import { formatSom } from "@/lib/format";
import { formatBytes, platformStoreRows } from "@/lib/platformStats";
import { formatDate, formatDateTime } from "@/lib/platformFormat";
import { ResetPasswordButton, SuspendControl } from "@/components/platform/StoreActions";
import { SubscriptionControls } from "@/components/platform/BillingControls";
import { InvoiceTable } from "@/components/platform/InvoiceTable";
import { monthlyAmount, storeBilling } from "@/lib/billing";

export const dynamic = "force-dynamic";

const ACTION_LABEL: Record<string, string> = {
  "store-created": "Do‘kon yaratildi",
  "store-suspended": "To‘xtatildi",
  "store-restored": "Qayta yoqildi",
  "password-reset": "Parol tiklandi",
  "invoice-paid": "Hisob to‘landi",
  "invoice-voided": "Hisob bekor qilindi",
  "subscription-extended": "Muddat uzaytirildi",
  "subscription-free": "Bepul qilindi",
  "subscription-paid": "Pullik qilindi",
};

const STATE_LABEL = { free: "Bepul", active: "Faol", grace: "Muddati o‘tgan (imtiyozli davr)", readOnly: "Faqat ko‘rish" } as const;

export default async function PlatformStorePage(props: PageProps<"/platform/stores/[id]">) {
  const { id } = await props.params;
  const [row] = await platformStoreRows(id);
  if (!row) notFound();

  const billing = await storeBilling(id);
  const [store, admins, log, invoices] = await Promise.all([
    prisma.store.findUniqueOrThrow({ where: { id }, select: { suspendedReason: true, telegramBotToken: true, phone: true } }),
    prisma.user.findMany({ where: { storeId: id, role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, login: true, phone: true } }),
    prisma.platformAuditLog.findMany({ where: { storeId: id }, orderBy: { createdAt: "desc" }, take: 30, include: { admin: { select: { name: true } } } }),
    prisma.invoice.findMany({
      where: { storeId: id, status: { not: "VOID" } },
      orderBy: { periodStart: "desc" },
      take: 12,
      include: { store: { select: { id: true, name: true } } },
    }),
  ]);

  const stat = (label: string, value: string | number) => (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );

  return (
    <>
      <div className="flex flex-col gap-3">
        <Link href="/platform" className="btn btn-link self-start">
          <ArrowLeft size={16} /> Do‘konlar
        </Link>
        <div className="page-h">
          <div className="ttl">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="t-h1">{row.name}</h1>
              {row.suspendedAt ? <Badge tone="danger">To‘xtatilgan</Badge> : <Badge tone="success">Faol</Badge>}
            </div>
          </div>
          <div className="acts">
            <a href={`/${row.slug}`} target="_blank" rel="noreferrer" className="btn btn-outline">
              /{row.slug} <ExternalLink size={16} />
            </a>
          </div>
        </div>
      </div>

      <Card>
        <CardContent>
          <dl className="pf-stats">
          {stat("Yaratilgan", formatDate(row.createdAt))}
          {stat("Filiallar", row.branches)}
          {stat("Xodimlar", row.staff)}
          {stat("Mahsulotlar", row.products)}
          {stat("Shu oy sotuv", formatSom(row.salesThisMonth))}
          {stat("Oxirgi sotuv", row.lastSaleAt ? formatDateTime(row.lastSaleAt) : "—")}
          {stat("Rasmlar bazada", formatBytes(row.photoBytes))}
          {stat("Telegram bot", store.telegramBotToken ? "Ulangan" : "Yo‘q")}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Obuna</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="pf-stats">
            {stat("Holat", STATE_LABEL[billing.state])}
            {stat("To‘langan muddat", billing.paidUntil ? formatDate(billing.paidUntil) : "—")}
            {stat("Oylik summa", billing.state === "free" ? "—" : formatSom(monthlyAmount(row.branches, billing.settings)))}
            {stat("Qarz", formatSom(billing.unpaid.reduce((sum, i) => sum + i.amount, 0)))}
          </dl>
          <SubscriptionControls storeId={id} free={billing.state === "free"} />
          {invoices.some((i) => i.status === "UNPAID") && (
            <InvoiceTable
              invoices={invoices.filter((i) => i.status === "UNPAID")}
              actions
              showStore={false}
            />
          )}
          {invoices.some((i) => i.status === "PAID") && (
            <InvoiceTable invoices={invoices.filter((i) => i.status === "PAID")} showStore={false} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Administratorlar</CardTitle>
        </CardHeader>
        <CardContent className="pf-rows">
          {admins.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-3">
              <div>
                <div className="font-medium text-foreground">{a.name}</div>
                <span className="pf-sub">
                  {a.phone ?? "telefon yo‘q"} · login {a.login}
                </span>
              </div>
              <div className="ml-auto">
                <ResetPasswordButton storeId={id} userId={a.id} userName={a.name} />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{row.suspendedAt ? "Do‘kon to‘xtatilgan" : "Do‘konni to‘xtatish"}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {row.suspendedAt && (
            <p className="text-sm">
              {formatDateTime(row.suspendedAt)} dan beri. Sababi: {store.suspendedReason}
            </p>
          )}
          <p className="help">
            To‘xtatilgan do‘konga hech kim kira olmaydi, onlayn do‘kon va buyurtmalar yopiladi. Ma’lumotlar o‘chmaydi.
          </p>
          <SuspendControl storeId={id} suspended={Boolean(row.suspendedAt)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Platforma tarixi</CardTitle>
        </CardHeader>
        <CardContent>
          {log.length === 0 ? (
            <p className="text-sm text-muted">Hali hech narsa qilinmagan.</p>
          ) : (
            <ul className="pf-rows text-sm">
              {log.map((l) => (
                <li key={l.id} className="flex gap-3">
                  <span className="w-36 shrink-0 text-muted">{formatDateTime(l.createdAt)}</span>
                  <span className="font-medium text-foreground">{ACTION_LABEL[l.action] ?? l.action}</span>
                  <span className="text-muted">
                    {l.admin.name}
                    {l.detail && typeof l.detail === "object" && "reason" in l.detail ? ` · ${String(l.detail.reason)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
