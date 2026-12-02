"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Loader2, Pencil, Plus } from "lucide-react";
import { formatCompact, formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { Hero, PeriodSwitch, TableFoot, exportCsv, readError, usePaged } from "../xodimlar/shared";
import { LEDGER_PERIODS, LedgerEntryModal, PERIOD_TEXT, methodLabel, type LedgerEntry, type LedgerPeriod } from "./shared";

type Breakdown = {
  total: number;
  salesTotal: number;
  salesCount: number;
  manualTotal: number;
  manualCount: number;
  byCategory: { category: string; amount: number; count: number }[];
  entries: LedgerEntry[];
};

const OTHER = "Boshqa";

/**
 * New design -> Moliya -> Kirim va chiqim. Income: sales takings plus manual income. Expenses: manual outgoing entries
 * (goods purchases and sale refunds are left out, as in Old design Moliya), by category.
 */
export function KirimChiqimView() {
  const [direction, setDirection] = useState<"IN" | "OUT">("OUT");
  const [period, setPeriod] = useState<LedgerPeriod>("month");
  const [data, setData] = useState<Breakdown | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LedgerEntry | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/breakdown?direction=${direction}&period=${period}`);
      if (!res.ok) throw new Error(await readError(res));
      setData(await res.json());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ma’lumotni yuklab bo‘lmadi");
    } finally {
      setLoading(false);
    }
  }, [direction, period]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the breakdown for the chosen tab and period
    load();
  }, [load]);

  const income = direction === "IN";
  const entries = useMemo(
    () => (data?.entries ?? []).filter((entry) => !category || (entry.category || OTHER) === category),
    [data, category]
  );
  const paged = usePaged(entries);
  const categories = data?.byCategory ?? [];
  const maxCategory = Math.max(1, ...categories.map((c) => c.amount));
  const top = categories[0];

  function switchTo(next: "IN" | "OUT") {
    setDirection(next);
    setCategory(null);
    paged.setPage(1);
  }

  function exportRows() {
    exportCsv(
      income ? "kirimlar.csv" : "xarajatlar.csv",
      ["Sana", "Toifa", "Izoh", "To‘lov turi", "Summa"],
      entries.map((entry) => [formatDateTime(entry.createdAt), entry.category || OTHER, entry.note ?? "", methodLabel(entry), entry.amount])
    );
  }

  return (
    <div className="sv-page mo-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Kirim va chiqim</h1>
          <p className="t-body-sm">
            {income ? "Tushumlar" : "Xarajatlar"} · {PERIOD_TEXT[period]}
            {loading && <Loader2 className="ic mo-spin" size={14} aria-label="Yuklanmoqda" />}
          </p>
        </div>
        <div className="acts">
          <div className="seg" role="tablist" aria-label="Kirim yoki chiqim">
            <button type="button" role="tab" aria-selected={income} className={income ? "is-active" : ""} onClick={() => switchTo("IN")}>
              <ArrowDownLeft className="ic" size={16} />
              Kirim
            </button>
            <button type="button" role="tab" aria-selected={!income} className={!income ? "is-active" : ""} onClick={() => switchTo("OUT")}>
              <ArrowUpRight className="ic" size={16} />
              Chiqim
            </button>
          </div>
          <PeriodSwitch
            value={period}
            onChange={(next) => {
              setPeriod(next);
              setCategory(null);
              paged.setPage(1);
            }}
            options={LEDGER_PERIODS}
            ariaLabel="Davr"
          />
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setFormOpen(true)}>
            <Plus className="ic" size={18} />
            {income ? "Kirim qo‘shish" : "Xarajat qo‘shish"}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger sv-error">{error}</div>}

      <div className="sv-kpis">
        {income ? (
          <>
            <Hero tone="primary" label="Jami kirim" value={formatCompact(data?.total ?? 0)} unit="UZS" foot="Savdo va qo‘shimcha kirim" />
            <Hero
              tone="success"
              label="Savdodan tushum"
              value={formatCompact(data?.salesTotal ?? 0)}
              unit="UZS"
              foot={`${formatNumber(data?.salesCount ?? 0)} ta sotuv`}
            />
            <Hero
              tone="info"
              label="Qo‘shimcha kirim"
              value={formatCompact(data?.manualTotal ?? 0)}
              unit="UZS"
              foot={`${formatNumber(data?.manualCount ?? 0)} ta yozuv`}
            />
          </>
        ) : (
          <>
            <Hero tone="secondary" label="Jami xarajat" value={formatCompact(data?.total ?? 0)} unit="UZS" foot="Tovar xaridi va qaytarishlarsiz" />
            <Hero tone="info" label="Xarajatlar soni" value={formatNumber(data?.manualCount ?? 0)} unit="ta" foot={`${categories.length} ta toifa`} />
            <Hero
              tone="brand"
              label="Eng katta toifa"
              value={top ? top.category : "—"}
              foot={top ? `${formatCompact(top.amount)} UZS · ${Math.round((top.amount / Math.max(1, data?.total ?? 1)) * 100)}%` : "Xarajat yo‘q"}
            />
          </>
        )}
      </div>

      {categories.length > 0 && (
        <div className="card mo-card">
          <div className="mo-card-h">
            <div>
              <h2 className="t-h3">{income ? "Qo‘shimcha kirim toifalari" : "Xarajat taqsimoti"}</h2>
              <span className="t-caption">Toifani bosing, ro‘yxat shu toifa bo‘yicha saralanadi</span>
            </div>
            {category && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setCategory(null)}>
                Barchasi
              </button>
            )}
          </div>
          <ul className="mo-bars">
            {categories.map((c) => {
              const share = Math.round((c.amount / Math.max(1, data?.manualTotal || data?.total || 1)) * 100);
              const active = category === c.category;
              return (
                <li key={c.category}>
                  <button
                    type="button"
                    className={`mo-bar-row${active ? " is-active" : ""}${category && !active ? " is-dim" : ""}`}
                    aria-pressed={active}
                    title={`${c.category}: ${formatSom(c.amount)} · ${c.count} ta · ${share}%`}
                    onClick={() => {
                      setCategory(active ? null : c.category);
                      paged.setPage(1);
                    }}
                  >
                    <span className="mo-bar-name rf-ellipsis">{c.category}</span>
                    <span className="mo-bar-track" aria-hidden="true">
                      <span className={`mo-bar-fill ${income ? "is-in" : "is-out"}`} style={{ width: `${(c.amount / maxCategory) * 100}%` }} />
                    </span>
                    <span className="mo-bar-val mono">
                      {formatCompact(c.amount)} <small>· {share}%</small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="card sv-card">
        {!loading && entries.length === 0 ? (
          <div className="empty">
            <span className="em-ic">{income ? <ArrowDownLeft className="ic" size={28} /> : <ArrowUpRight className="ic" size={28} />}</span>
            <h4>{income ? "Qo‘shimcha kirim yo‘q" : "Xarajat topilmadi"}</h4>
            <p>{income ? "Savdodan tashqari tushumlar shu yerda ko‘rinadi." : "Ijara, kommunal to‘lov kabi xarajatlarni qo‘shing."}</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Sana</th>
                  <th>Toifa</th>
                  <th>Izoh</th>
                  <th>To‘lov turi</th>
                  <th className="r">Summa</th>
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono">{formatDateTime(entry.createdAt)}</td>
                    <td>
                      <b>{entry.category || OTHER}</b>
                    </td>
                    <td className="mo-note">{entry.note || "—"}</td>
                    <td>{methodLabel(entry)}</td>
                    <td className={`r mono strong ${income ? "mo-in" : "mo-out"}`}>
                      {income ? "+" : "−"}
                      {formatSom(entry.amount)}
                    </td>
                    <td className="yb-col-act r">
                      <button type="button" className="row-act" aria-label="Tahrirlash" title="Tahrirlash" onClick={() => setEditing(entry)}>
                        <Pencil className="ic" size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <TableFoot paged={paged} noun={income ? "kirim" : "xarajat"} onExport={exportRows} />
      </div>

      <LedgerEntryModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={load}
        defaultDirection={direction}
        lockDirection
      />
      <LedgerEntryModal open={!!editing} entry={editing} onClose={() => setEditing(null)} onSaved={load} lockDirection />
    </div>
  );
}
