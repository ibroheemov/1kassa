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
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-muted">
        <tr className="border-b border-border">
          {showStore && <th className="py-2 font-medium">Do&apos;kon</th>}
          <th className="py-2 font-medium">Davr</th>
          <th className="py-2 text-right font-medium">Filial</th>
          <th className="py-2 text-right font-medium">Summa</th>
          <th className="py-2 pl-4 font-medium">{actions ? "" : "To'langan"}</th>
        </tr>
      </thead>
      <tbody>
        {invoices.map((i) => (
          <tr key={i.id} className="border-b border-border last:border-0">
            {showStore && (
              <td className="py-2">
                <Link href={`/platform/stores/${i.store.id}`} className="hover:text-accent">
                  {i.store.name}
                </Link>
              </td>
            )}
            <td className="py-2">
              {formatDate(i.periodStart)} – {formatDate(i.periodEnd)}
            </td>
            <td className="py-2 text-right">{i.branches}</td>
            <td className="py-2 text-right font-medium">{formatSom(i.amount)}</td>
            <td className="py-2 pl-4">
              {actions ? (
                <InvoiceActions invoiceId={i.id} label={`${i.store.name}, ${formatSom(i.amount)}`} />
              ) : (
                <span className="text-muted">
                  {i.paidAt ? formatDateTime(i.paidAt) : "—"} · {i.paidVia === "card" ? "karta" : "qo'lda"}
                  {i.note ? ` · ${i.note}` : ""}
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
