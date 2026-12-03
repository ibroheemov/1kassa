import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { formatSom } from "@/lib/format";
import { formatBytes, platformStoreRows } from "@/lib/platformStats";
import { formatDate } from "@/lib/platformFormat";

export const dynamic = "force-dynamic";

export default async function PlatformStoresPage() {
  const stores = await platformStoreRows();
  const totalPhotos = stores.reduce((sum, s) => sum + s.photoBytes, 0);
  const now = new Date();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-xl font-bold">Do&apos;konlar</h1>
          <p className="text-sm text-muted">
            {stores.length} ta do&apos;kon · rasmlar bazada {formatBytes(totalPhotos)}
          </p>
        </div>
        <Link
          href="/platform/stores/new"
          className="ml-auto flex h-10 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground"
        >
          <Plus size={16} /> Yangi do&apos;kon
        </Link>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr className="border-b border-border">
              <th className="px-4 py-3 font-medium">Do&apos;kon</th>
              <th className="px-4 py-3 font-medium">Egasi</th>
              <th className="px-4 py-3 font-medium">Holat</th>
              <th className="px-4 py-3 font-medium">To&apos;langan</th>
              <th className="px-4 py-3 text-right font-medium">Filiallar</th>
              <th className="px-4 py-3 text-right font-medium">Xodimlar</th>
              <th className="px-4 py-3 text-right font-medium">Mahsulotlar</th>
              <th className="px-4 py-3 text-right font-medium">Shu oy sotuv</th>
              <th className="px-4 py-3 font-medium">Oxirgi sotuv</th>
              <th className="px-4 py-3 text-right font-medium">Rasmlar</th>
            </tr>
          </thead>
          <tbody>
            {stores.map((s) => (
              <tr key={s.id} className="border-b border-border last:border-0 hover:bg-surface-muted">
                <td className="px-4 py-3">
                  <Link href={`/platform/stores/${s.id}`} className="font-medium text-foreground hover:text-accent">
                    {s.name}
                  </Link>
                  <div className="text-xs text-muted">/{s.slug} · {formatDate(s.createdAt)}</div>
                </td>
                <td className="px-4 py-3">
                  {s.owner ? (
                    <>
                      <div>{s.owner.name}</div>
                      <div className="text-xs text-muted">{s.owner.phone ?? "telefon yo'q"}</div>
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {s.suspendedAt ? <Badge tone="danger">To&apos;xtatilgan</Badge> : <Badge tone="accent">Faol</Badge>}
                </td>
                <td className="px-4 py-3">
                  {!s.subscription || s.subscription.free ? (
                    <span className="text-muted">bepul</span>
                  ) : (
                    <span className={s.subscription.paidUntil < now ? "text-danger" : ""}>{formatDate(s.subscription.paidUntil)} gacha</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">{s.branches}</td>
                <td className="px-4 py-3 text-right">{s.staff}</td>
                <td className="px-4 py-3 text-right">{s.products}</td>
                <td className="px-4 py-3 text-right">{formatSom(s.salesThisMonth)}</td>
                <td className="px-4 py-3">{s.lastSaleAt ? formatDate(s.lastSaleAt) : <span className="text-muted">—</span>}</td>
                <td className="px-4 py-3 text-right">{formatBytes(s.photoBytes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
