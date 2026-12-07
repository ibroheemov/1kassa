"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, FileBarChart, Info, Loader2, Package, PackageX, TrendingUp, TriangleAlert, Wallet } from "lucide-react";
import Link from "next/link";
import { formatCompact, formatSom } from "@/lib/format";
import { todayYmd } from "@/lib/debtBook";
import { monthRange, rangeLabel } from "@/lib/dateRange";
import { DateRangePicker } from "../DateRangePicker";
import { exportCsv, readError } from "../xodimlar/shared";
import "./moliya.css";

type Report = {
  revenue: number;
  cogs: number;
  expense: number;
  writtenOff: number;
  cashShortage: number;
  netProfit: number;
  uncosted: { name: string; qty: number; amount: number }[];
  paymentBreakdown: { method: string; amount: number; pct: number }[];
  expenseByCategory: { category: string; amount: number }[];
  dailyBreakdown: { date: string; revenue: number; cogs: number; expense: number; loss: number; netProfit: number }[];
};

/** "Sof foyda hisobi": the result first, then what the revenue went into. */
function ProfitCard({ report, periodText }: { report: Report | null; periodText: string }) {
  const revenue = report?.revenue ?? 0;
  const cogs = report?.cogs ?? 0;
  const expense = report?.expense ?? 0;
  const net = report?.netProfit ?? 0;
  const writtenOff = report?.writtenOff ?? 0;
  const shortage = report?.cashShortage ?? 0;
  // Written-off goods and the cash differences of shift counts; negative when surpluses outweigh them.
  const loss = writtenOff + shortage;
  const uncosted = report?.uncosted ?? [];
  const uncostedTotal = uncosted.reduce((sum, p) => sum + p.amount, 0);
  const share = (value: number) => (revenue > 0 ? Math.round((value / revenue) * 1000) / 10 : 0);

  const lines = [
    { key: "revenue", label: "Tushum", hint: "Savdo va xaqdorlik to‘lovlari", sign: "+", value: revenue, Icon: TrendingUp },
    { key: "cogs", label: "Sotilgan tovar tannarxi", hint: revenue > 0 ? `Tushumning ${share(cogs)}%` : "Tovar tannarxi", sign: "−", value: cogs, Icon: Package },
    { key: "expense", label: "Xarajat", hint: revenue > 0 ? `Tushumning ${share(expense)}%` : "Boshqa chiqimlar", sign: "−", value: expense, Icon: Wallet },
    {
      key: "loss",
      label: shortage < 0 && loss < 0 ? "Kassa ortiqchasi" : "Yo‘qotishlar",
      hint: loss ? `Tovar ${formatSom(writtenOff)} · kassa ${formatSom(shortage)}` : "Hisobdan chiqarish va kamomad",
      sign: loss < 0 ? "+" : "−",
      value: Math.abs(loss),
      Icon: PackageX,
    },
  ];
  // How the revenue splits; a loss has no such split, so the bar is only drawn when something is left over.
  const parts = revenue > 0 && net >= 0 ? [["cogs", cogs], ["expense", expense], ["loss", loss], ["net", net]].filter(([, v]) => Number(v) > 0) : [];

  return (
    <section className="mo-soft">
      <div className="mo-soft-h">
        <h2>Sof foyda hisobi</h2>
        <span>{periodText}</span>
      </div>

      <div className={`mo-soft-result${net < 0 ? " is-loss" : ""}`}>
        <div className="mo-soft-result-h">
          <span>{net < 0 ? "Sof zarar" : "Sof foyda"}</span>
          {revenue > 0 && <span className="mo-soft-margin">Marja {share(net)}%</span>}
        </div>
        <b className="mono">{formatSom(net)}</b>
        {parts.length > 0 && (
          <>
            <div className="mo-soft-bar" aria-hidden="true">
              {parts.map(([key, value]) => (
                <span key={key} className={`is-${key}`} style={{ flexGrow: Number(value) }} />
              ))}
            </div>
            <ul className="mo-soft-legend">
              {parts.map(([key, value]) => (
                <li key={key}>
                  <i className={`is-${key}`} aria-hidden="true" />
                  {key === "cogs" ? "Tannarx" : key === "expense" ? "Xarajat" : key === "loss" ? "Yo‘qotish" : "Foyda"} {share(Number(value))}%
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {uncosted.length > 0 && (
        <details className="mo-soft-warn">
          <summary>
            <TriangleAlert size={22} aria-hidden="true" />
            <span>
              <b>Sof foyda aslidan ko‘p ko‘rinishi mumkin</b>
              <small>
                {uncosted.length} ta mahsulotning tannarxi kiritilmagan: {formatSom(uncostedTotal)} to‘liq foyda deb hisoblandi.
              </small>
            </span>
            <ChevronDown className="mo-soft-warn-chevron" size={20} aria-hidden="true" />
          </summary>
          <ul>
            {uncosted.map((p, i) => (
              <li key={`${p.name}-${i}`}>
                <span className="rf-ellipsis">{p.name}</span>
                <em>{p.qty} dona</em>
                <b className="mono">{formatSom(p.amount)}</b>
              </li>
            ))}
          </ul>
          <p>Tannarxni Omborda kiriting. Bu keyingi savdolarga ta’sir qiladi, o‘tgan savdolar o‘zgarmaydi.</p>
          <Link href="/admin/ombor" className="btn btn-outline btn-sm">
            Omborga o‘tish
          </Link>
        </details>
      )}

      <ul className="mo-soft-lines">
        {lines.map(({ key, label, hint, sign, value, Icon }) => (
          <li key={key} className={`is-${key}`}>
            <span className="mo-soft-ic">
              <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="mo-soft-text">
              <b>{label}</b>
              <small>{hint}</small>
            </span>
            <span className="mo-soft-value mono">
              {value ? sign : ""}
              {formatSom(value)}
            </span>
          </li>
        ))}
      </ul>

      <p className="mo-soft-note">
        <Info size={18} aria-hidden="true" />
        Yetkazib beruvchiga to‘langan pul xarajat hisoblanmaydi. Tovar sotilganda uning tannarxi ayiriladi.
      </p>
    </section>
  );
}

/**
 * A payment method's colour slot. It follows the method, not its size: cash, card and nasiya keep theirs, a store's
 * own methods take the next two by name, and any further ones share the grey.
 */
function colourSlots(methods: string[]) {
  const fixed: Record<string, number> = { Naqd: 1, Karta: 2, Nasiya: 3 };
  const own = methods.filter((m) => !(m in fixed)).sort((a, b) => a.localeCompare(b));
  return (method: string) => fixed[method] ?? (own.indexOf(method) < 2 ? 4 + own.indexOf(method) : 0);
}

const RING = 2 * Math.PI * 80;

/** "To‘lov usullari": a ring of the shares with the total inside, and a tile per method. */
function PaymentsCard({ payments, periodText }: { payments: Report["paymentBreakdown"]; periodText: string }) {
  // The method under the pointer: the ring and the tiles light up together.
  const [active, setActive] = useState<string | null>(null);
  const slot = colourSlots(payments.map((p) => p.method));
  const total = payments.reduce((sum, p) => sum + p.amount, 0);
  const rows = [...payments].sort((a, b) => b.amount - a.amount);
  const focus = rows.find((p) => p.method === active);

  const lengths = rows.map((p) => (total > 0 ? (p.amount / total) * RING : 0));
  const arcs = rows.map((p, i) => ({
    ...p,
    // A small gap separates neighbours; a single method is a closed ring.
    dash: Math.max(1, lengths[i] - (rows.length > 1 ? 4 : 0)),
    offset: -lengths.slice(0, i).reduce((sum, length) => sum + length, 0),
  }));

  return (
    <section className="mo-pay">
      <div className="mo-soft-h">
        <h2>To‘lov usullari</h2>
        <span>{periodText}</span>
      </div>

      <div className="mo-pay-ring">
        <svg viewBox="0 0 200 200" role="img" aria-label="Tushumning to‘lov usullari bo‘yicha ulushi">
          <circle className="mo-pay-track" cx="100" cy="100" r="80" />
          {arcs.map((arc) => (
            <circle
              key={arc.method}
              className={`mo-pay-arc c${slot(arc.method)}${active && active !== arc.method ? " is-dim" : ""}`}
              cx="100"
              cy="100"
              r="80"
              strokeDasharray={`${arc.dash} ${RING}`}
              strokeDashoffset={arc.offset}
              onPointerEnter={() => setActive(arc.method)}
              onPointerLeave={() => setActive(null)}
            >
              <title>{`${arc.method}: ${formatSom(arc.amount)} · ${arc.pct}%`}</title>
            </circle>
          ))}
        </svg>
        <div className="mo-pay-center">
          <span>{focus ? focus.method : "Jami"}</span>
          <b className="mono">{formatCompact(focus ? focus.amount : total)}</b>
          <small>{focus ? `${focus.pct}%` : "UZS"}</small>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="mo-pay-empty">Bu davrda tushum yo‘q.</p>
      ) : (
        <ul className="mo-pay-tiles">
          {rows.map((p) => (
            <li
              key={p.method}
              className={active === p.method ? "is-active" : ""}
              onPointerEnter={() => setActive(p.method)}
              onPointerLeave={() => setActive(null)}
            >
              <span className="mo-pay-name">
                <i className={`c${slot(p.method)}`} aria-hidden="true" />
                <span className="rf-ellipsis">{p.method}</span>
                <em>{p.pct}%</em>
              </span>
              <b className="mono">{formatSom(p.amount)}</b>
            </li>
          ))}
        </ul>
      )}

      <p className="mo-soft-note">
        <Info size={18} aria-hidden="true" />
        Savdolar qaysi usulda to‘langanini ko‘rsatadi. Xaqdorlik to‘lovlari bu yerga kirmaydi.
      </p>
    </section>
  );
}

/** New design -> Moliya -> Hisobot: revenue, cost of goods, expenses and net profit for the branch. */
export function HisobotView() {
  // Opens on the last full month.
  const [range, setRange] = useState(() => monthRange(todayYmd(), -1));
  const periodText = rangeLabel(range, todayYmd());
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/report?from=${range.from}&to=${range.to}`);
      if (!res.ok) throw new Error(await readError(res));
      setReport(await res.json());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hisobotni yuklab bo‘lmadi");
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the report for the chosen period
    load();
  }, [load]);

  const r = report;
  const expenses = [...(r?.expenseByCategory ?? [])].sort((a, b) => b.amount - a.amount);
  const maxExpense = Math.max(1, ...expenses.map((e) => e.amount));
  const days = [...(r?.dailyBreakdown ?? [])].reverse();

  function exportDays() {
    exportCsv(
      `hisobot-${range.from}_${range.to}.csv`,
      ["Sana", "Tushum", "Tannarx", "Xarajat", "Yo‘qotish", "Sof foyda"],
      days.map((d) => [d.date, d.revenue, d.cogs, d.expense, d.loss, d.netProfit])
    );
  }

  return (
    <div className="sv-page mo-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Hisobot</h1>
          <p className="t-body-sm">
            Tushum, tannarx, xarajat va sof foyda · {periodText}
            {loading && <Loader2 className="ic mo-spin" size={14} aria-label="Yuklanmoqda" />}
          </p>
        </div>
        <div className="acts">
          <DateRangePicker value={range} onChange={setRange} />
        </div>
      </div>

      {error && <div className="alert alert-danger sv-error">{error}</div>}

      <div className="mo-grid-2">
        <ProfitCard report={r} periodText={periodText} />

        <PaymentsCard payments={r?.paymentBreakdown ?? []} periodText={periodText} />
      </div>

      <div className="card mo-card">
        <div className="mo-card-h">
          <div>
            <h2 className="t-h3">Xarajat toifalari</h2>
            <span className="t-caption">Batafsil ro‘yxat Kirim/Chiqim sahifasida</span>
          </div>
          <Link href="/admin/moliya" className="btn btn-outline btn-sm">
            Kirim/Chiqim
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
            <span className="t-caption">Har bir kunning tushumi, tannarxi, xarajati, yo‘qotishi va sof foydasi</span>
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
                  <th className="r">Tannarx</th>
                  <th className="r">Xarajat</th>
                  <th className="r">Yo‘qotish</th>
                  <th className="r">Sof foyda</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.date}>
                    <td className="mono">{d.date}</td>
                    <td className="r mono">{formatSom(d.revenue)}</td>
                    <td className="r mono">{formatSom(d.cogs)}</td>
                    <td className="r mono">{formatSom(d.expense)}</td>
                    <td className="r mono">{formatSom(d.loss)}</td>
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
