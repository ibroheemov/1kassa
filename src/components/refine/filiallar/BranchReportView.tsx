"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, Download, Loader2, Store } from "lucide-react";
import { formatCompact, formatNumber } from "@/lib/format";
import { periodToParams, toDateInputValue, toMonthInputValue, type PeriodValue } from "@/lib/period";
import type { BranchReport, BranchReportRow } from "@/lib/branchReport";
import { Hero, exportCsv, readError } from "../xodimlar/shared";
import "../sotuvlar.css";
import "./branch-report.css";

type PeriodKind = "today" | "yesterday" | "month" | "range";

const PERIODS: [PeriodKind, string][] = [
  ["today", "Bugun"],
  ["yesterday", "Kecha"],
  ["month", "Oy"],
  ["range", "Oraliq"],
];

const som = (n: number) => formatNumber(Math.round(n));

/** Filiallar hisoboti: every branch side by side for a period, with the store total. */
export function BranchReportView({ initial }: { initial: BranchReport }) {
  const today = toDateInputValue(new Date());
  const [report, setReport] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [periodKind, setPeriodKind] = useState<PeriodKind>("month");
  const [month, setMonth] = useState(toMonthInputValue(new Date()));
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);

  const period: PeriodValue | null =
    periodKind === "month"
      ? { kind: "month", month }
      : periodKind === "range"
        ? from && to && from <= to
          ? { kind: "range", from, to }
          : null
        : { kind: periodKind };
  const periodKey = period ? JSON.stringify(period) : "";
  const firstRun = useRef(true);

  useEffect(() => {
    // The server already rendered this month.
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (!periodKey) return;
    const params = periodToParams(JSON.parse(periodKey) as PeriodValue);
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shows the spinner while the new period loads
    setLoading(true);
    fetch(`/api/branches/report?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(await readError(res));
        return res.json() as Promise<BranchReport>;
      })
      .then((next) => {
        if (cancelled) return;
        setReport(next);
        setError("");
      })
      .catch((err: Error) => !cancelled && setError(err.message || "Hisobotni yuklab bo‘lmadi"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [periodKey]);

  const periodText =
    periodKind === "today" ? "Bugun" : periodKind === "yesterday" ? "Kecha" : periodKind === "month" ? month : `${from} — ${to}`;
  const { rows, total } = report;
  const maxSales = Math.max(1, ...rows.map((row) => row.sales));
  const best = rows.reduce<BranchReportRow | null>((top, row) => (row.sales > (top?.sales ?? 0) ? row : top), null);
  const average = (row: Pick<BranchReportRow, "sales" | "receipts">) => (row.receipts ? Math.round(row.sales / row.receipts) : 0);

  function download() {
    const header = ["Filial", "Savdo", "Foyda", "Cheklar", "O‘rtacha chek", "Chiqim", "Kassa qoldig‘i", "Ombor (tan narx)", "Ombor (sotuv narxi)", "Ta’minotchi qarzi", "Xodimlar", "Faol buyurtmalar"];
    const line = (name: string, r: Omit<BranchReportRow, "id" | "name" | "isMain">) => [
      name, r.sales, r.profit, r.receipts, average(r), r.expenses, r.cashBalance, r.stockCost, r.stockValue, r.supplierDebt, r.employees, r.openOrders,
    ];
    exportCsv(`filiallar-hisoboti-${periodText.replace(/\s+/g, "")}.csv`, header, [...rows.map((r) => line(r.name, r)), line("Jami", total)]);
  }

  return (
    <div className="sv-page br-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Filiallar hisoboti</h1>
          <p className="t-body-sm">
            Filiallarni solishtirish · {periodText}
            {loading && <Loader2 className="ic br-spin" size={14} aria-label="Yuklanmoqda" />}
          </p>
        </div>
        <div className="acts sv-period">
          <div className="seg" role="tablist" aria-label="Davr">
            {PERIODS.map(([key, label]) => (
              <button
                type="button"
                key={key}
                role="tab"
                aria-selected={periodKind === key}
                className={periodKind === key ? "is-active" : ""}
                onClick={() => setPeriodKind(key)}
              >
                {label}
              </button>
            ))}
          </div>
          {periodKind === "month" && (
            <label className="control control-soft control-lg sv-date">
              <CalendarDays className="ic" size={16} />
              <input
                type="month"
                value={month}
                max={toMonthInputValue(new Date())}
                onChange={(event) => setMonth(event.target.value || toMonthInputValue(new Date()))}
                aria-label="Oy"
              />
            </label>
          )}
          {periodKind === "range" && (
            <>
              <label className="control control-soft control-lg sv-date">
                <CalendarDays className="ic" size={16} />
                <input type="date" value={from} max={to || today} onChange={(event) => setFrom(event.target.value)} aria-label="Boshlanish sanasi" />
              </label>
              <span className="sv-dash">—</span>
              <label className="control control-soft control-lg sv-date">
                <CalendarDays className="ic" size={16} />
                <input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} aria-label="Tugash sanasi" />
              </label>
            </>
          )}
        </div>
      </div>

      {error && <div className="alert alert-danger sv-error">{error}</div>}

      <div className="sv-kpis">
        <Hero tone="primary" label="Jami savdo" value={formatCompact(total.sales)} unit="UZS" foot={`${formatNumber(total.receipts)} ta chek`} />
        <Hero tone="success" label="Foyda" value={formatCompact(total.profit)} unit="UZS" foot={`Chiqim: ${formatCompact(total.expenses)} UZS`} />
        <Hero
          tone="info"
          label="Eng ko‘p savdo"
          value={best ? best.name : "—"}
          foot={best ? `${formatCompact(best.sales)} UZS · ${Math.round((best.sales / Math.max(1, total.sales)) * 100)}%` : "Bu davrda savdo yo‘q"}
        />
        <Hero tone="brand" label="Ombor qiymati" value={formatCompact(total.stockCost)} unit="UZS" foot="Hozirgi qoldiq, tan narxida" />
      </div>

      <div className="card br-card">
        <div className="br-card-h">
          <h2 className="t-h3">Savdo bo‘yicha</h2>
          <span className="t-caption">Har bir filialning savdosi va umumiy savdodagi ulushi</span>
        </div>
        {total.sales === 0 ? (
          <p className="t-body-sm br-empty">Bu davrda savdo yo‘q.</p>
        ) : (
          <ul className="br-bars">
            {rows.map((row) => {
              const share = Math.round((row.sales / total.sales) * 100);
              return (
                <li
                  key={row.id}
                  className="br-bar-row"
                  title={`${row.name}: ${som(row.sales)} so‘m · ${share}% · ${formatNumber(row.receipts)} ta chek`}
                >
                  <span className="br-bar-name rf-ellipsis">{row.name}</span>
                  <span className="br-bar-track" aria-hidden="true">
                    {row.sales > 0 && <span className="br-bar-fill" style={{ width: `${(row.sales / maxSales) * 100}%` }} />}
                  </span>
                  <span className="br-bar-val mono">
                    {formatCompact(row.sales)} <small>· {share}%</small>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="card sv-card br-table-card">
        <div className="tbl-wrap">
          <table className="tbl sv-tbl br-tbl">
            <thead>
              <tr>
                <th>Filial</th>
                <th className="r">Savdo</th>
                <th className="r">Foyda</th>
                <th className="r">Cheklar</th>
                <th className="r">O‘rtacha chek</th>
                <th className="r">Chiqim</th>
                <th className="r" title="Hozirgi naqd va karta qoldig‘i">Kassa qoldig‘i</th>
                <th className="r" title="Hozirgi qoldiq, tan narxida">Ombor</th>
                <th className="r">Ta’minotchi qarzi</th>
                <th className="r">Xodimlar</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="yb-name">
                      <span className="yb-avatar" aria-hidden="true">
                        <Store className="ic" size={14} />
                      </span>
                      <b className="rf-ellipsis">
                        {row.name}
                        {row.isMain && <span className="badge badge-sm badge-primary xd-inline-badge">Asosiy</span>}
                      </b>
                    </div>
                  </td>
                  <td className="r mono strong">{som(row.sales)}</td>
                  <td className="r mono">{som(row.profit)}</td>
                  <td className="r mono">{formatNumber(row.receipts)}</td>
                  <td className="r mono">{som(average(row))}</td>
                  <td className="r mono">{som(row.expenses)}</td>
                  <td className="r mono">{som(row.cashBalance)}</td>
                  <td className="r mono">{som(row.stockCost)}</td>
                  <td className="r mono">{som(row.supplierDebt)}</td>
                  <td className="r mono">{formatNumber(row.employees)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Jami</td>
                <td className="r mono">{som(total.sales)}</td>
                <td className="r mono">{som(total.profit)}</td>
                <td className="r mono">{formatNumber(total.receipts)}</td>
                <td className="r mono">{som(average(total))}</td>
                <td className="r mono">{som(total.expenses)}</td>
                <td className="r mono">{som(total.cashBalance)}</td>
                <td className="r mono">{som(total.stockCost)}</td>
                <td className="r mono">{som(total.supplierDebt)}</td>
                <td className="r mono">{formatNumber(total.employees)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="sv-foot br-foot">
          <span className="t-caption">
            Savdo, foyda, cheklar va chiqim tanlangan davr bo‘yicha. Kassa, ombor va qarz hozirgi holat.
          </span>
          <button type="button" className="btn btn-outline btn-sm" onClick={download}>
            <Download className="ic" size={16} />
            Excelga yuklash
          </button>
        </div>
      </div>
    </div>
  );
}
