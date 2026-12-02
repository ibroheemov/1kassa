import Link from "next/link";
import { ArrowLeftRight, ArrowRight, ChevronLeft } from "lucide-react";
import { formatDateTime, formatNumber } from "@/lib/format";
import { formatTransferNumber, type TransferRow } from "@/lib/transfers";
import "../sotuvlar.css";
import "../ombor.css";

/** "O'tkazmalar tarixi": stock moved between branches, as seen from the branch being worked in (or all of them). */
export function TransfersView({ transfers, branchId, branchName }: { transfers: TransferRow[]; branchId: string | null; branchName: string | null }) {
  return (
    <div className="sv-page om-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">O‘tkazmalar tarixi</h1>
          <p className="t-body-sm">
            {branchName ? `«${branchName}» filialidan chiqqan va unga kelgan tovarlar` : "Barcha filiallar o‘rtasidagi o‘tkazmalar"}
          </p>
        </div>
        <div className="acts">
          <Link href="/admin/yangi-dizayn/ombor" className="btn btn-outline btn-lg">
            <ChevronLeft className="ic" size={18} />
            Omborga qaytish
          </Link>
        </div>
      </div>

      <div className="card sv-card">
        {transfers.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <ArrowLeftRight className="ic" size={28} />
            </span>
            <h4>Hali o‘tkazma yo‘q</h4>
            <p>Ombordagi mahsulot menyusidan «Filialga o‘tkazish»ni tanlang.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Raqam</th>
                  <th>Sana</th>
                  <th>Yo‘nalish</th>
                  <th>Mahsulotlar</th>
                  <th className="r">Jami</th>
                  <th>Kim</th>
                </tr>
              </thead>
              <tbody>
                {transfers.map((t) => {
                  const outgoing = branchId === t.fromBranch.id;
                  const incoming = branchId === t.toBranch.id;
                  return (
                    <tr key={t.id}>
                      <td className="mono">{formatTransferNumber(t.number)}</td>
                      <td className="mono">{formatDateTime(t.createdAt)}</td>
                      <td>
                        <div className="sv-cell">
                          <span className="om-transfer-route">
                            {t.fromBranch.name}
                            <ArrowRight className="ic" size={14} />
                            {t.toBranch.name}
                          </span>
                          {(outgoing || incoming) && (
                            <span>
                              <span className={`badge badge-sm ${outgoing ? "badge-warning" : "badge-success"}`}>
                                {outgoing ? "Chiqim" : "Kirim"}
                              </span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="om-transfer-items">
                          {t.items.map((item, index) => (
                            <span key={index}>
                              {item.name} <b className="mono">× {formatNumber(item.qty)}</b>
                            </span>
                          ))}
                          {t.note && <span className="t-body-sm">{t.note}</span>}
                        </div>
                      </td>
                      <td className="r mono strong">{formatNumber(t.totalQty)} dona</td>
                      <td>{t.createdByName}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
