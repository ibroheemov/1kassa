"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2 } from "lucide-react";
import { formatCompact, formatDate, formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { RfField, RfModal, RfSegment } from "../RfModal";
import { Hero, PeriodSwitch, exportCsv, readError } from "../xodimlar/shared";
import { LEDGER_PERIODS, PERIOD_TEXT, type LedgerPeriod } from "./shared";
import "./moliya.css";

type Pending = {
  id: string;
  saleId: string;
  customerName: string | null;
  methodName: string;
  amount: number;
  expectedDate: string;
  note: string | null;
  overdue: boolean;
};
type Received = {
  id: string;
  saleId: string;
  customerName: string | null;
  methodName: string;
  amount: number;
  note: string | null;
  receivedAt: string;
  receivedMethod: "CASH" | "CARD" | null;
};
type Data = {
  pending: Pending[];
  received: Received[];
  totals: { pendingTotal: number; pendingCount: number; overdueCount: number; receivedTotal: number };
};

/**
 * New design -> Moliya -> Uchinchi tomon to'lovlari: money an installment company (a payment method marked as
 * deferred, e.g. "Ishonch") still owes for sales, and what has already come in.
 */
export function SettlementsView() {
  const [period, setPeriod] = useState<LedgerPeriod>("month");
  const [tab, setTab] = useState<"pending" | "received">("pending");
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [target, setTarget] = useState<Pending | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/settlements?period=${period}`);
      if (!res.ok) throw new Error(await readError(res));
      setData(await res.json());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ma’lumotni yuklab bo‘lmadi");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads settlements for the chosen period
    load();
  }, [load]);

  const totals = data?.totals ?? { pendingTotal: 0, pendingCount: 0, overdueCount: 0, receivedTotal: 0 };
  const pending = data?.pending ?? [];
  const received = data?.received ?? [];

  function exportRows() {
    if (tab === "pending") {
      exportCsv(
        "kutilayotgan-tolovlar.csv",
        ["Mijoz", "Kompaniya", "Summa", "Kutilayotgan sana", "Muddati o‘tgan", "Izoh"],
        pending.map((p) => [p.customerName ?? "", p.methodName, p.amount, formatDate(p.expectedDate), p.overdue ? "Ha" : "", p.note ?? ""])
      );
    } else {
      exportCsv(
        "qabul-qilingan-tolovlar.csv",
        ["Mijoz", "Kompaniya", "Summa", "Qabul qilingan", "Qayerga"],
        received.map((r) => [r.customerName ?? "", r.methodName, r.amount, formatDateTime(r.receivedAt), r.receivedMethod === "CARD" ? "Karta" : "Naqd"])
      );
    }
  }

  return (
    <div className="sv-page mo-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Uchinchi tomon to‘lovlari</h1>
          <p className="t-body-sm">
            Muddatli to‘lov kompaniyalaridan kutilayotgan pul
            {loading && <Loader2 className="ic mo-spin" size={14} aria-label="Yuklanmoqda" />}
          </p>
        </div>
      </div>

      {error && <div className="alert alert-danger sv-error">{error}</div>}

      <div className="sv-kpis">
        <Hero tone="primary" label="Kutilmoqda" value={formatCompact(totals.pendingTotal)} unit="UZS" foot={`${formatNumber(totals.pendingCount)} ta to‘lov`} />
        <Hero
          tone={totals.overdueCount > 0 ? "secondary" : "info"}
          label="Muddati o‘tgan"
          value={formatNumber(totals.overdueCount)}
          unit="ta"
          foot={totals.overdueCount > 0 ? "Kompaniya bilan bog‘laning" : "Hammasi o‘z vaqtida"}
        />
        <Hero tone="brand" label="Qabul qilingan" value={formatCompact(totals.receivedTotal)} unit="UZS" foot={PERIOD_TEXT[period]} />
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar mo-bar">
          <div className="seg" role="tablist" aria-label="Holat">
            <button type="button" role="tab" aria-selected={tab === "pending"} className={tab === "pending" ? "is-active" : ""} onClick={() => setTab("pending")}>
              Kutilmoqda {pending.length > 0 && <span className="count">{pending.length}</span>}
            </button>
            <button type="button" role="tab" aria-selected={tab === "received"} className={tab === "received" ? "is-active" : ""} onClick={() => setTab("received")}>
              Qabul qilingan
            </button>
          </div>
          {tab === "received" && <PeriodSwitch value={period} onChange={setPeriod} options={LEDGER_PERIODS} ariaLabel="Davr" />}
        </div>

        {tab === "pending" ? (
          pending.length === 0 && !loading ? (
            <div className="empty">
              <span className="em-ic">
                <Clock className="ic" size={28} />
              </span>
              <h4>Kutilayotgan to‘lov yo‘q</h4>
              <p>Muddatli to‘lov bilan sotilganda shu yerda ko‘rinadi.</p>
            </div>
          ) : (
            <div className="tbl-wrap">
              <table className="tbl sv-tbl">
                <thead>
                  <tr>
                    <th>Mijoz</th>
                    <th>Kompaniya</th>
                    <th className="r">Summa</th>
                    <th>Kutilayotgan sana</th>
                    <th className="r" aria-label="Amallar" />
                  </tr>
                </thead>
                <tbody>
                  {pending.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="sv-cell">
                          <b className="rf-ellipsis">{p.customerName ?? "Mijozsiz"}</b>
                          {p.note && <span className="rf-ellipsis">{p.note}</span>}
                        </div>
                      </td>
                      <td>{p.methodName}</td>
                      <td className="r mono strong">{formatSom(p.amount)}</td>
                      <td>
                        <span className="mono">{formatDate(p.expectedDate)}</span>
                        {p.overdue && <span className="badge badge-sm badge-danger xd-inline-badge">Muddati o‘tgan</span>}
                      </td>
                      <td className="r">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => setTarget(p)}>
                          <CheckCircle2 className="ic" size={14} />
                          Qabul qilindi
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : received.length === 0 && !loading ? (
          <div className="empty">
            <span className="em-ic">
              <CheckCircle2 className="ic" size={28} />
            </span>
            <h4>Bu davrda qabul qilingan to‘lov yo‘q</h4>
            <p>Boshqa davrni tanlab ko‘ring.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Mijoz</th>
                  <th>Kompaniya</th>
                  <th className="r">Summa</th>
                  <th>Qabul qilingan</th>
                  <th>Qayerga</th>
                </tr>
              </thead>
              <tbody>
                {received.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="sv-cell">
                        <b className="rf-ellipsis">{r.customerName ?? "Mijozsiz"}</b>
                        {r.note && <span className="rf-ellipsis">{r.note}</span>}
                      </div>
                    </td>
                    <td>{r.methodName}</td>
                    <td className="r mono strong mo-in">+{formatSom(r.amount)}</td>
                    <td className="mono">{formatDateTime(r.receivedAt)}</td>
                    <td>{r.receivedMethod === "CARD" ? "Karta" : "Naqd"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(tab === "pending" ? pending.length : received.length) > 0 && (
          <div className="sv-foot">
            <span className="t-caption">{tab === "pending" ? pending.length : received.length} ta to‘lov</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={exportRows}>
              Excelga yuklash
            </button>
          </div>
        )}
      </div>

      {target && <ReceiveModal row={target} onClose={() => setTarget(null)} onSaved={load} />}
    </div>
  );
}

/** Records that the company paid: the money joins the cash book of the branch that made the sale. */
function ReceiveModal({ row, onClose, onSaved }: { row: Pending; onClose: () => void; onSaved: () => void }) {
  const [method, setMethod] = useState<"CASH" | "CARD">("CARD");
  const [amount, setAmount] = useState(String(row.amount));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const rest = Number(amount) > 0 ? row.amount - Number(amount) : 0;

  async function save() {
    if (!Number(amount)) return setError("Summani kiriting");
    setSaving(true);
    setError("");
    const res = await fetch(`/api/finance/settlements/${row.id}/receive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method, amount: Number(amount) }),
    });
    setSaving(false);
    if (!res.ok) return setError(await readError(res));
    onSaved();
    onClose();
  }

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      title="To‘lov qabul qilindi"
      description={`${row.methodName} · ${row.customerName ?? "Mijozsiz"}`}
      icon={<CheckCircle2 className="ic" size={20} />}
      iconTone="success"
      width={480}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
            Tasdiqlash
          </button>
        </>
      }
    >
      <div className="mo-handover-sum">
        <div>
          <span>Kutilgan summa</span>
          <b className="mono">{formatSom(row.amount)}</b>
        </div>
        <div>
          <span>Kutilgan sana</span>
          <b className="mono">{formatDate(row.expectedDate)}</b>
        </div>
      </div>
      <RfField label="Tushgan summa">
        <span className="control">
          <input
            className="mono"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={amount && formatNumber(Number(amount))}
            onChange={(event) => setAmount(event.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 10))}
          />
        </span>
      </RfField>
      {rest > 0 && <p className="t-caption">Qoldiq {formatSom(rest)} keyin to‘lanadi.</p>}
      <RfField label="Pul qayerga tushdi" group>
        <RfSegment
          value={method}
          onChange={setMethod}
          ariaLabel="Pul qayerga tushdi"
          options={[
            ["CARD", "Karta"],
            ["CASH", "Naqd"],
          ]}
        />
      </RfField>
      <p className="t-caption">Summa kassaga kirim sifatida yoziladi.</p>
      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfModal>
  );
}
