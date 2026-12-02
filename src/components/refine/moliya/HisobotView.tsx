"use client";

import { useCallback, useEffect, useState } from "react";
import { FileBarChart, Loader2 } from "lucide-react";
import Link from "next/link";
import { formatCompact, formatSom } from "@/lib/format";
import { Hero, PeriodSwitch, exportCsv, readError } from "../xodimlar/shared";
import { LEDGER_PERIODS, PERIOD_TEXT, type LedgerPeriod } from "./shared";
import "./moliya.css";

type Report = {
  revenue: number;
  cogs: number;
  expense: number;
  netProfit: number;
  paymentBreakdown: { method: string; amount: number; pct: number }[];
  expenseByCategory: { category: string; amount: number }[];
  dailyBreakdown: { date: string; revenue: number; expense: number; netProfit: number }[];
};

/** New design -> Moliya -> Hisobot: revenue, cost of goods, expenses and net profit for the branch. */
export function HisobotView() {
  const [period, setPeriod] = useState<LedgerPeriod>("month");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/report?period=${period}`);
      if (!res.ok) throw new Error(await readError(res));
      setReport(await res.json());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hisobotni yuklab bo‘lmadi");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the report for the chosen period
    load();
  }, [load]);

  const r = report;
  const expenses = [...(r?.expenseByCategory ?? [])].sort((a, b) => b.amount - a.amount);
  const maxExpense = Math.max(1, ...expenses.map((e) => e.amount));
  const payments = [...(r?.paymentBreakdown ?? [])].sort((a, b) => b.amount - a.amount);
  const maxPayment = Math.max(1, ...payments.map((p) => p.amount));
  const days = [...(r?.dailyBreakdown ?? [])].reverse();

  function exportDays() {
    exportCsv(
      `hisobot-${period}.csv`,
      ["Sana", "Tushum", "Xarajat", "Sof foyda"],
      days.map((d) => [d.date, d.revenue, d.expense, d.netProfit])
    );
  }

  return (
    <div className="sv-page mo-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Hisobot</h1>
          <p className="t-body-sm">
            Tushum, tannarx, xarajat va sof foyda · {PERIOD_TEXT[period]}
            {loading && <Loader2 className="ic mo-spin" size={14} aria-label="Yuklanmoqda" />}
          </p>
        </div>
        <div className="acts">
          <PeriodSwitch value={period} onChange={setPeriod} options={LEDGER_PERIODS} ariaLabel="Davr" />
        </div>
      </div>

      {error && <div className="alert alert-danger sv-error">{error}</div>}

      <div className="sv-kpis">
        <Hero tone="primary" label="Tushum" value={formatCompact(r?.revenue ?? 0)} unit="UZS" foot="Savdo va xaqdorlik to‘lovlari" />
        <Hero tone="info" label="Tannarx" value={formatCompact(r?.cogs ?? 0)} unit="UZS" foot="Sotilgan tovarlar tannarxi" />
        <Hero tone="secondary" label="Xarajat" value={formatCompact(r?.expense ?? 0)} unit="UZS" foot="Tovar xaridi va qaytarishlarsiz" />
        <Hero
          tone={(r?.netProfit ?? 0) >= 0 ? "success" : "brand"}
          label="Sof foyda"
          value={formatCompact(r?.netProfit ?? 0)}
          unit="UZS"
          foot="Tushum − tannarx − xarajat"
        />
      </div>

      <div className="mo-grid-2">
        <div className="card mo-card">
          <div className="mo-card-h">
            <div>
              <h2 className="t-h3">Sof foyda hisobi</h2>
              <span className="t-caption">{PERIOD_TEXT[period]}</span>
            </div>
          </div>
          <dl className="mo-statement">
            <div>
              <dt>Tushum</dt>
              <dd className="mono mo-in">{r?.revenue ? "+" : ""}{formatSom(r?.revenue ?? 0)}</dd>
            </div>
            <div>
              <dt>Sotilgan tovar tannarxi</dt>
              <dd className="mono mo-out">{r?.cogs ? "−" : ""}{formatSom(r?.cogs ?? 0)}</dd>
            </div>
            <div>
              <dt>Xarajat</dt>
              <dd className="mono mo-out">{r?.expense ? "−" : ""}{formatSom(r?.expense ?? 0)}</dd>
            </div>
            <div className="is-total">
              <dt>Sof foyda</dt>
              <dd className={`mono ${(r?.netProfit ?? 0) >= 0 ? "mo-in" : "mo-out"}`}>{formatSom(r?.netProfit ?? 0)}</dd>
            </div>
          </dl>
          <p className="t-caption">
            Ta’minotchiga tovar uchun to‘lov kassadan ayriladi, lekin xarajat sifatida qayta ayirilmaydi: tannarx sotuv orqali hisoblanadi.
          </p>
        </div>

        <div className="card mo-card">
          <div className="mo-card-h">
            <div>
              <h2 className="t-h3">To‘lov usullari</h2>
              <span className="t-caption">Tushumning to‘lov turlari bo‘yicha ulushi</span>
            </div>
          </div>
          {payments.length === 0 ? (
            <p className="t-body-sm mo-empty">Bu davrda tushum yo‘q.</p>
          ) : (
            <ul className="mo-bars">
              {payments.map((p) => (
                <li key={p.method} className="mo-bar-row is-static" title={`${p.method}: ${formatSom(p.amount)} · ${p.pct}%`}>
                  <span className="mo-bar-name rf-ellipsis">{p.method}</span>
                  <span className="mo-bar-track" aria-hidden="true">
                    <span className="mo-bar-fill is-primary" style={{ width: `${(p.amount / maxPayment) * 100}%` }} />
                  </span>
                  <span className="mo-bar-val mono">
                    {formatCompact(p.amount)} <small>· {p.pct}%</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card mo-card">
        <div className="mo-card-h">
          <div>
            <h2 className="t-h3">Xarajat toifalari</h2>
            <span className="t-caption">Batafsil ro‘yxat “Kirim va chiqim” sahifasida</span>
          </div>
          <Link href="/admin/yangi-dizayn/moliya/kirim-chiqim" className="btn btn-outline btn-sm">
            Kirim va chiqim
          </Link>
        </div>
        {expenses.length === 0 ? (
          <p className="t-body-sm mo-empty">Bu davrda xarajat yo‘q.</p>
        ) : (
          <ul className="mo-bars">
            {expenses.map((e) => (
              <li key={e.category} className="mo-bar-row is-static" title={`${e.category}: ${formatSom(e.amount)}`}>
                <span className="mo-bar-name rf-ellipsis">{e.category}</span>
                <span className="mo-bar-track" aria-hidden="true">
                  <span className="mo-bar-fill is-out" style={{ width: `${(e.amount / maxExpense) * 100}%` }} />
                </span>
                <span className="mo-bar-val mono">
                  {formatCompact(e.amount)} <small>· {Math.round((e.amount / Math.max(1, r?.expense ?? 1)) * 100)}%</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card sv-card">
        <div className="mo-card-h mo-card-pad">
          <div>
            <h2 className="t-h3">Kunlik hisobot</h2>
            <span className="t-caption">Har bir kunning tushumi, xarajati va sof foydasi</span>
          </div>
        </div>
        {days.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <FileBarChart className="ic" size={28} />
            </span>
            <h4>Bu davrda harakat yo‘q</h4>
            <p>Boshqa davrni tanlab ko‘ring.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Sana</th>
                  <th className="r">Tushum</th>
                  <th className="r">Xarajat</th>
                  <th className="r">Sof foyda</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.date}>
                    <td className="mono">{d.date}</td>
                    <td className="r mono">{formatSom(d.revenue)}</td>
                    <td className="r mono">{formatSom(d.expense)}</td>
                    <td className={`r mono strong ${d.netProfit >= 0 ? "mo-in" : "mo-out"}`}>{formatSom(d.netProfit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {days.length > 0 && (
          <div className="sv-foot">
            <span className="t-caption">{days.length} kun</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={exportDays}>
              Excelga yuklash
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
