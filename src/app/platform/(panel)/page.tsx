import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, Card, PageHead } from "@/components/platform/ui";
import { formatSom } from "@/lib/format";
import { formatBytes, platformStoreRows } from "@/lib/platformStats";
import { formatDate } from "@/lib/platformFormat";

export const dynamic = "force-dynamic";

export default async function PlatformStoresPage() {
  const stores = await platformStoreRows();
  const totalPhotos = stores.reduce((sum, s) => sum + s.photoBytes, 0);
  const now = new Date();

  return (
    <>
      <PageHead
        title="Do‘konlar"
        subtitle={`${stores.length} ta do‘kon · rasmlar bazada ${formatBytes(totalPhotos)}`}
        actions={
          <Link href="/platform/stores/new" className="btn btn-primary">
            <Plus size={18} /> Yangi do‘kon
          </Link>
        }
      />
      <Card>
        {stores.length === 0 ? (
          <div className="card-b text-sm text-muted">Hali do‘kon yo‘q. «Yangi do‘kon» tugmasi bilan birinchisini yarating.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Do‘kon</th>
                  <th>Egasi</th>
                  <th>Holat</th>
                  <th>To‘langan</th>
                  <th className="r">Filiallar</th>
                  <th className="r">Xodimlar</th>
                  <th className="r">Mahsulotlar</th>
                  <th className="r">Shu oy sotuv</th>
                  <th>Oxirgi sotuv</th>
                  <th className="r">Rasmlar</th>
                </tr>
              </thead>
              <tbody>
                {stores.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link href={`/platform/stores/${s.id}`} className="pf-link">
                        {s.name}
                      </Link>
                      <span className="pf-sub">/{s.slug} · {formatDate(s.createdAt)}</span>
                    </td>
                    <td>
                      {s.owner ? (
                        <>
                          <div>{s.owner.name}</div>
                          <span className="pf-sub">{s.owner.phone ?? "telefon yo‘q"}</span>
                        </>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      {s.suspendedAt ? <Badge tone="danger">To‘xtatilgan</Badge> : <Badge tone="success">Faol</Badge>}
                    </td>
                    <td>
                      {!s.subscription || s.subscription.free ? (
                        <span className="text-muted">bepul</span>
                      ) : (
                        <span className={s.subscription.paidUntil < now ? "text-danger" : ""}>{formatDate(s.subscription.paidUntil)} gacha</span>
                      )}
                    </td>
                    <td className="r">{s.branches}</td>
                    <td className="r">{s.staff}</td>
                    <td className="r">{s.products}</td>
                    <td className="r">{formatSom(s.salesThisMonth)}</td>
                    <td>{s.lastSaleAt ? formatDate(s.lastSaleAt) : <span className="text-muted">—</span>}</td>
                    <td className="r">{formatBytes(s.photoBytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
