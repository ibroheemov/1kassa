import Link from "next/link";
import { formatSom } from "@/lib/format";
import { formatDate, formatDateTime } from "@/lib/platformFormat";
import { InvoiceActions } from "./BillingControls";

type Row = {
  id: string;
  store: { id: string; name: string };
  periodStart: Date;
  periodEnd: Date;
  branches: number;
  amount: number;
  paidAt: Date | null;
  paidVia: string | null;
  note: string | null;
};

export function InvoiceTable({ invoices, actions = false, showStore = true }: { invoices: Row[]; actions?: boolean; showStore?: boolean }) {
  return (
    <div className="tbl-wrap pf-inline-tbl">
    <table className="tbl tbl-compact">
      <thead>
        <tr>
          {showStore && <th>Do‘kon</th>}
          <th>Davr</th>
          <th className="r">Filial</th>
          <th className="r">Summa</th>
          <th>{actions ? "" : "To‘langan"}</th>
        </tr>
      </thead>
      <tbody>
        {invoices.map((i) => (
          <tr key={i.id}>
            {showStore && (
              <td>
                <Link href={`/platform/stores/${i.store.id}`} className="pf-link">
                  {i.store.name}
                </Link>
              </td>
            )}
            <td>
              {formatDate(i.periodStart)} – {formatDate(i.periodEnd)}
            </td>
            <td className="r">{i.branches}</td>
            <td className="r">{formatSom(i.amount)}</td>
            <td>
              {actions ? (
                <InvoiceActions invoiceId={i.id} label={`${i.store.name}, ${formatSom(i.amount)}`} />
              ) : (
                <span className="text-muted">
                  {i.paidAt ? formatDateTime(i.paidAt) : "—"} · {i.paidVia === "card" ? "karta" : "qo‘lda"}
                  {i.note ? ` · ${i.note}` : ""}
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
