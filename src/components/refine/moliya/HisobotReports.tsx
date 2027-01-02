"use client";

// Moliya -> Hisobot, the extra reports: the page only names each one; its figures are loaded when it is opened.

import { useEffect, useId, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowDownRight, ArrowUpRight, Banknote, CalendarClock, ChevronDown, ChevronRight, CreditCard, FileSpreadsheet, GitCompareArrows, Hourglass, Info,
  Layers, Loader2, PackageMinus, PackageX, TrendingDown, Trophy, Wallet, type LucideIcon,
} from "lucide-react";
import { formatNumber, formatSom } from "@/lib/format";
import { qtyText, totalText } from "@/lib/units";
import { todayYmd } from "@/lib/debtBook";
import { formatDay, rangeLabel, type DateRange } from "@/lib/dateRange";
import type { ReportData, ReportKind } from "@/lib/reports";
import { RfDrawer, RfSegment } from "../RfModal";
import { readError } from "../xodimlar/shared";
import { methodLabel } from "./shared";
import { exportExpenses } from "./exportExpenses";
import { exportReport } from "./exportReport";
import "./reports.css";

type Tone = "green" | "blue" | "violet" | "amber" | "red";
type ReportInfo = { kind: ReportKind; title: string; about: string; Icon: LucideIcon; tone: Tone; now?: boolean };

const GROUPS: { title: string; reports: ReportInfo[] }[] = [
  {
    title: "Savdo va foyda",
    reports: [
      { kind: "compare", title: "Oldingi davr bilan taqqoslash", about: "Savdo va foyda oshdimi yoki kamaydimi", Icon: GitCompareArrows, tone: "blue" },
      { kind: "top", title: "Eng yaxshi mahsulotlar", about: "Eng ko‘p foyda bergan va eng ko‘p sotilganlar", Icon: Trophy, tone: "green" },
      { kind: "categories", title: "Toifalar bo‘yicha foyda", about: "Qaysi turdagi tovar ko‘proq daromad beryapti", Icon: Layers, tone: "violet" },
      { kind: "below-cost", title: "Tannarxdan arzon savdolar", about: "Foydasiz yoki zararga sotilgan tovarlar", Icon: TrendingDown, tone: "red" },
    ],
  },
  {
    title: "Pul va qarzlar",
    reports: [
      { kind: "money", title: "Pul holati", about: "Naqd va karta, qarzdorlar va o‘z qarzlaringiz", Icon: Wallet, tone: "green", now: true },
      { kind: "installments", title: "Nasiya", about: "Yig‘ilgan to‘lovlar va kechikkan mijozlar", Icon: CalendarClock, tone: "blue" },
      { kind: "losses", title: "Yo‘qotishlar", about: "Hisobdan chiqarilgan tovar va kassa kamomadi", Icon: PackageX, tone: "red" },
    ],
  },
  {
    title: "Ombor",
    reports: [
      { kind: "unsold", title: "Sotilmayotgan tovarlar", about: "Uzoq vaqtdan beri sotilmay turgan mahsulotlar", Icon: Hourglass, tone: "amber", now: true },
      { kind: "running-out", title: "Tugab qolayotgan tovarlar", about: "Tez orada buyurtma berish kerak bo‘lganlar", Icon: PackageMinus, tone: "amber", now: true },
    ],
  },
];

/** Opened from the profit card's "Xarajat" line, so it has no tile of its own. */
export const EXPENSE_REPORT: ReportInfo = { kind: "expenses", title: "Xarajatlar", about: "Pul nimalarga sarflangani", Icon: Wallet, tone: "amber" };

/** The tiles, and the panel of the one that is open. */
export function HisobotReports({ range }: { range: DateRange }) {
  const [open, setOpen] = useState<ReportInfo | null>(null);
  return (
    <section className="mr-hub" aria-labelledby="mr-hub-title">
      <div className="mo-soft-h">
        <h2 id="mr-hub-title">Batafsil hisobotlar</h2>
        <span>Kerakli bo‘limni bosing</span>
      </div>
      {GROUPS.map((group) => (
        <div key={group.title} className="mr-group">
          <h3>{group.title}</h3>
          <div className="mr-tiles">
            {group.reports.map((report) => (
              <button key={report.kind} type="button" className="mr-tile" onClick={() => setOpen(report)}>
                <span className={`mr-ic is-${report.tone}`}>
                  <report.Icon size={24} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="mr-tile-text">
                  <b>{report.title}</b>
                  <small>{report.about}</small>
                </span>
                <ChevronRight className="mr-chevron" size={22} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      ))}
      {open && <ReportDrawer report={open} range={range} onClose={() => setOpen(null)} />}
    </section>
  );
}

export function ReportDrawer({ report, range, onClose }: { report: ReportInfo; range: DateRange; onClose: () => void }) {
  const [days, setDays] = useState("60");
  const url = `/api/finance/reports/${report.kind}?from=${range.from}&to=${range.to}${report.kind === "unsold" ? `&days=${days}` : ""}`;
  // Kept with the address it came from, so a changed choice never shows the previous one's figures.
  const [result, setResult] = useState<{ url: string; data?: unknown; error?: string } | null>(null);

  useEffect(() => {
    let stale = false;
    (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(await readError(res));
        const data = await res.json();
        if (!stale) setResult({ url, data });
      } catch (err) {
        if (!stale) setResult({ url, error: err instanceof Error ? err.message : "Hisobotni yuklab bo‘lmadi" });
      }
    })();
    return () => {
      stale = true;
    };
  }, [url]);

  const current = result?.url === url ? result : null;

  return (
    <RfDrawer onClose={onClose} title={report.title} width={640} className="mr-drawer">
      <p className="mr-period">{report.now ? "Hozirgi holat" : rangeLabel(range, todayYmd())}</p>
      {report.kind === "unsold" && (
        <RfSegment
          value={days}
          onChange={setDays}
          ariaLabel="Necha kundan beri sotilmagan"
          options={[["30", "30 kun"], ["60", "60 kun"], ["90", "90 kun"]]}
        />
      )}
      {current?.error ? (
        <div className="alert alert-danger">{current.error}</div>
      ) : current?.data ? (
        <Body kind={report.kind} data={current.data} range={range} />
      ) : (
        <p className="mr-loading">
          <Loader2 className="ic mo-spin" size={20} aria-hidden="true" /> Yuklanmoqda…
        </p>
      )}
    </RfDrawer>
  );
}

function Body({ kind, data, range }: { kind: ReportKind; data: unknown; range: DateRange }) {
  switch (kind) {
    case "compare":
      return <Compare data={data as ReportData<"compare">} />;
    case "money":
      return <Money data={data as ReportData<"money">} />;
    case "top":
      return <Top data={data as ReportData<"top">} />;
    case "categories":
      return <Categories data={data as ReportData<"categories">} />;
    case "below-cost":
      return <BelowCost data={data as ReportData<"below-cost">} />;
    case "unsold":
      return <Unsold data={data as ReportData<"unsold">} />;
    case "running-out":
      return <RunningOut data={data as ReportData<"running-out">} />;
    case "losses":
      return <Losses data={data as ReportData<"losses">} />;
    case "expenses":
      return <Expenses data={data as ReportData<"expenses">} period={range} />;
    case "installments":
      return <Installments data={data as ReportData<"installments">} />;
  }
}

/* ------------------------------------------------------------------ shared pieces */

/** The one figure a report leads with. */
function Lead({ tone = "green", label, value, pill, children }: { tone?: "green" | "red" | "blue"; label: string; value: string; pill?: ReactNode; children?: ReactNode }) {
  return (
    <div className={`mr-lead is-${tone}`}>
      <div className="mr-lead-h">
        <span>{label}</span>
        {pill && <span className="mr-pill">{pill}</span>}
      </div>
      <b className="mono">{value}</b>
      {children && <small>{children}</small>}
    </div>
  );
}

type Row = { key: string; title: ReactNode; hint?: ReactNode; value: ReactNode; under?: ReactNode; bad?: boolean; icon?: ReactNode; bar?: number };

function Rows({ rows }: { rows: Row[] }) {
  return (
    <ul className="mr-rows">
      {rows.map((row) => (
        <li key={row.key}>
          {row.icon}
          <span className="mr-row-text">
            <b>{row.title}</b>
            {row.hint && <small>{row.hint}</small>}
          </span>
          <span className="mr-row-value">
            <b className={`mono${row.bad ? " is-bad" : ""}`}>{row.value}</b>
            {row.under && <small>{row.under}</small>}
          </span>
          {row.bar !== undefined && (
            <span className="mr-bar" aria-hidden="true">
              <span style={{ width: `${Math.max(0, Math.min(1, row.bar)) * 100}%` }} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function Heading({ title, total }: { title: string; total?: string }) {
  return (
    <h4 className="mr-heading">
      <span>{title}</span>
      {total && <b className="mono">{total}</b>}
    </h4>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="mr-empty">{children}</p>;

const Note = ({ children }: { children: ReactNode }) => (
  <p className="mr-note">
    <Info size={18} aria-hidden="true" />
    <span>{children}</span>
  </p>
);

/** "Yana 12 tasi ko‘rsatilmadi" under a list the server cut short. */
const More = ({ total, shown }: { total: number; shown: number }) =>
  total > shown ? <Empty>Yana {formatNumber(total - shown)} tasi ko‘rsatilmadi.</Empty> : null;

/* ------------------------------------------------------------------ the reports */

/** How much `now` differs from `before`, in percent; null when there was nothing before. */
const change = (now: number, before: number) => (before === 0 ? null : Math.round(((now - before) / Math.abs(before)) * 100));

function Delta({ now, before, upIsBad }: { now: number; before: number; upIsBad?: boolean }) {
  const pct = change(now, before);
  if (now === before) return <span className="mr-delta">O‘zgarmadi</span>;
  const up = now > before;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`mr-delta ${up !== Boolean(upIsBad) ? "is-good" : "is-bad"}`}>
      <Arrow size={16} aria-hidden="true" />
      {pct === null ? (up ? "Oshdi" : "Kamaydi") : `${up ? "+" : "−"}${formatNumber(Math.abs(pct))}%`}
    </span>
  );
}

function Compare({ data }: { data: ReportData<"compare"> }) {
  const { now, before, previous } = data;
  const range = previous.from === previous.to ? formatDay(previous.from) : `${formatDay(previous.from)} – ${formatDay(previous.to)}`;
  const diff = now.netProfit - before.netProfit;
  const lines: { label: string; key: keyof typeof now; money: boolean; upIsBad?: boolean }[] = [
    { label: "Tushum", key: "revenue", money: true },
    { label: "Sotuvlar soni", key: "sales", money: false },
    { label: "O‘rtacha chek", key: "average", money: true },
    { label: "Xarajat", key: "expense", money: true, upIsBad: true },
  ];
  const show = (value: number, money: boolean) => (money ? formatSom(value) : `${formatNumber(value)} ta`);
  const pct = change(now.netProfit, before.netProfit);
  return (
    <>
      <Lead
        tone={diff < 0 ? "red" : "green"}
        label={now.netProfit < 0 ? "Sof zarar" : "Sof foyda"}
        value={formatSom(now.netProfit)}
        pill={pct !== null && diff !== 0 ? `${diff > 0 ? "+" : "−"}${formatNumber(Math.abs(pct))}%` : undefined}
      >
        {diff === 0 ? "Oldingi davr bilan bir xil" : `Oldingi davrdan ${formatSom(Math.abs(diff))} ${diff > 0 ? "ko‘p" : "kam"}`}
      </Lead>
      <Rows
        rows={lines.map((l) => ({
          key: l.key,
          title: l.label,
          hint: `Oldin: ${show(before[l.key], l.money)}`,
          value: show(now[l.key], l.money),
          under: <Delta now={now[l.key]} before={before[l.key]} upIsBad={l.upIsBad} />,
        }))}
      />
      <Note>Solishtirilayotgan davr: {range}.</Note>
    </>
  );
}

const iconSquare = (tone: Tone, Icon: LucideIcon) => (
  <span className={`mr-ic is-${tone}`}>
    <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
  </span>
);

function Money({ data }: { data: ReportData<"money"> }) {
  const owedToYou = data.installments + data.debtBook + data.thirdParty;
  const youOwe = data.suppliersTotal + data.prepaid;
  return (
    <>
      <Lead label="Kassa va kartadagi pul" value={formatSom(data.cash + data.card)} />
      <Rows
        rows={[
          { key: "cash", title: "Naqd", value: formatSom(data.cash), bad: data.cash < 0, icon: iconSquare("green", Banknote) },
          { key: "card", title: "Karta", value: formatSom(data.card), bad: data.card < 0, icon: iconSquare("blue", CreditCard) },
        ]}
      />
      <Heading title="Sizga berishlari kerak" total={formatSom(owedToYou)} />
      <Rows
        rows={[
          { key: "installments", title: "Nasiya", hint: "Barcha filiallar bo‘yicha", value: formatSom(data.installments) },
          ...(data.debtBook ? [{ key: "book", title: "Qarz daftari", value: formatSom(data.debtBook) }] : []),
          ...(data.thirdParty ? [{ key: "third", title: "Hamkor to‘lov tizimlari", hint: "Hali kelib tushmagan", value: formatSom(data.thirdParty) }] : []),
        ]}
      />
      <Heading title="Siz berishingiz kerak" total={formatSom(youOwe)} />
      {youOwe === 0 && <Empty>Qarzingiz yo‘q.</Empty>}
      <Rows
        rows={[
          ...data.suppliers.map((s, i) => ({
            key: `s${i}`,
            title: s.name,
            hint: "Yetkazib beruvchi",
            value: formatSom(s.som),
            under: s.usd ? `shundan $${s.usd.toLocaleString("en-US")} dollarda` : undefined,
          })),
          ...(data.prepaid ? [{ key: "prepaid", title: "Xaqdorlar", hint: "Pul olingan, tovar hali berilmagan", value: formatSom(data.prepaid) }] : []),
        ]}
      />
    </>
  );
}

function Top({ data }: { data: ReportData<"top"> }) {
  const [by, setBy] = useState<"profit" | "qty">("profit");
  const rows = by === "profit" ? data.byProfit : data.byQty;
  const max = Math.max(1, ...rows.map((r) => r[by]));
  return (
    <>
      <RfSegment value={by} onChange={setBy} ariaLabel="Tartiblash" options={[["profit", "Foyda bo‘yicha"], ["qty", "Soni bo‘yicha"]]} />
      {data.count === 0 ? (
        <Empty>Bu davrda savdo yo‘q.</Empty>
      ) : (
        <>
          <Lead label="Mahsulotlardan foyda" value={formatSom(data.profit)}>
            {formatNumber(data.count)} xil mahsulot, {totalText(data.sold)} sotildi
          </Lead>
          <Rows
            rows={rows.map((r, i) => ({
              key: `${by}${i}`,
              title: `${i + 1}. ${r.name}`,
              hint: by === "profit" ? `${qtyText(r.qty, r.unit)} · tushum ${formatSom(r.revenue)}` : `Foyda ${formatSom(r.profit)}`,
              value: by === "profit" ? formatSom(r.profit) : qtyText(r.qty, r.unit),
              bad: by === "profit" && r.profit < 0,
              bar: r[by] / max,
            }))}
          />
          <More total={data.count} shown={rows.length} />
          <Note>Foyda = sotilgan narx minus tannarx. Xarajatlar bu yerda ayirilmagan.</Note>
        </>
      )}
    </>
  );
}

function Categories({ data }: { data: ReportData<"categories"> }) {
  if (data.rows.length === 0) return <Empty>Bu davrda savdo yo‘q.</Empty>;
  const max = Math.max(1, ...data.rows.map((r) => r.profit));
  return (
    <>
      <Lead label="Tovardan foyda" value={formatSom(data.profit)}>
        Tushum {formatSom(data.revenue)}
      </Lead>
      <Rows
        rows={data.rows.map((r) => ({
          key: r.name,
          title: r.name,
          hint: `Tushum ${formatSom(r.revenue)}`,
          value: formatSom(r.profit),
          under: r.revenue > 0 ? `Marja ${Math.round((r.profit / r.revenue) * 100)}%` : undefined,
          bad: r.profit < 0,
          bar: r.profit / max,
        }))}
      />
      <Note>Marja — tushumning qancha qismi foyda bo‘lib qolgani.</Note>
    </>
  );
}

function BelowCost({ data }: { data: ReportData<"below-cost"> }) {
  if (data.count === 0) return <Empty>Bu davrda tannarxdan arzon yoki teng narxda savdo bo‘lmagan.</Empty>;
  return (
    <>
      <Lead tone="red" label="Tannarxdan kam olingan pul" value={formatSom(data.loss)}>
        {formatNumber(data.count)} ta savdo qatori
      </Lead>
      <Rows
        rows={data.rows.map((r) => ({
          key: r.id,
          title: r.name,
          hint: <>{formatDay(r.date)}{r.seller ? ` · ${r.seller}` : ""} · {qtyText(r.qty, r.unit)}</>,
          value: r.loss > 0 ? `−${formatSom(r.loss)}` : "Foydasiz",
          bad: r.loss > 0,
          under: `${formatNumber(r.price)} / tannarx ${formatNumber(r.cost)}`,
        }))}
      />
      <More total={data.count} shown={data.rows.length} />
      <Note>Chekdagi chegirma tovarlarga narxiga qarab bo‘lib hisoblangan.</Note>
    </>
  );
}

function Unsold({ data }: { data: ReportData<"unsold"> }) {
  if (data.count === 0) return <Empty>{data.days} kundan beri sotilmay turgan tovar yo‘q.</Empty>;
  return (
    <>
      <Lead tone="blue" label="Tovarda turib qolgan pul" value={formatSom(data.value)}>
        {formatNumber(data.count)} xil mahsulot {data.days} kundan beri sotilmagan
      </Lead>
      <Rows
        rows={data.rows.map((r) => ({
          key: r.id,
          title: r.name,
          hint: r.lastSold ? `Oxirgi savdo: ${formatDay(r.lastSold)}` : "Hali sotilmagan",
          value: formatSom(r.value),
          under: qtyText(r.qty, r.unit),
        }))}
      />
      <More total={data.count} shown={data.rows.length} />
      <Note>Summa tannarx bo‘yicha. {data.days} kundan kam vaqt oldin qo‘shilgan mahsulotlar kirmaydi.</Note>
    </>
  );
}

function RunningOut({ data }: { data: ReportData<"running-out"> }) {
  if (data.count === 0) return <Empty>Hozircha tugab qolayotgan tovar yo‘q.</Empty>;
  return (
    <>
      <Lead tone={data.out ? "red" : "blue"} label="Buyurtma qilish kerak" value={`${formatNumber(data.count)} xil mahsulot`}>
        {data.out ? `Shundan ${formatNumber(data.out)} tasi butunlay tugagan` : "Hammasidan hali qoldiq bor"}
      </Lead>
      <Rows
        rows={data.rows.map((r) => ({
          key: r.id,
          title: r.name,
          hint: r.sold ? `Oxirgi 30 kunda ${qtyText(r.sold, r.unit)} sotilgan` : "Oxirgi 30 kunda sotilmagan",
          value: r.qty === 0 ? "Tugagan" : qtyText(r.qty, r.unit),
          bad: r.qty === 0,
          under: r.qty > 0 && r.daysLeft !== null ? (r.daysLeft < 1 ? "1 kunga ham yetmaydi" : `≈ ${formatNumber(r.daysLeft)} kunga yetadi`) : undefined,
        }))}
      />
      <More total={data.count} shown={data.rows.length} />
      <Note>Qoldig‘i belgilangan chegaraga tushgan yoki 14 kun ichida tugaydigan mahsulotlar.</Note>
      <Link href="/admin/ombor" className="btn btn-outline">
        Omborga o‘tish
      </Link>
    </>
  );
}

function Losses({ data }: { data: ReportData<"losses"> }) {
  const total = data.goodsTotal + data.cashTotal;
  if (data.goods.length === 0 && data.cash.length === 0) return <Empty>Bu davrda yo‘qotish yo‘q.</Empty>;
  return (
    <>
      <Lead tone={total > 0 ? "red" : "green"} label={total < 0 ? "Kassa ortiqchasi" : "Jami yo‘qotish"} value={formatSom(Math.abs(total))} />
      <Heading title="Hisobdan chiqarilgan tovar" total={formatSom(data.goodsTotal)} />
      {data.goods.length === 0 && <Empty>Yo‘q.</Empty>}
      <Rows rows={data.goods.map((g) => ({ key: g.id, title: g.name, hint: `${formatDay(g.date)} · ${g.reason} · ${g.by}`, value: formatSom(g.amount) }))} />
      <Heading title={data.cashTotal < 0 ? "Kassa ortiqchasi" : "Kassa kamomadi"} total={formatSom(Math.abs(data.cashTotal))} />
      {data.cash.length === 0 && <Empty>Yo‘q.</Empty>}
      <Rows
        rows={data.cash.map((c) => ({
          key: c.id,
          title: c.by,
          hint: `${formatDay(c.date)} · ${c.drawer}`,
          value: `${c.difference < 0 ? "−" : "+"}${formatSom(Math.abs(c.difference))}`,
          bad: c.difference < 0,
          under: c.difference < 0 ? "Kam chiqdi" : "Ortiq chiqdi",
        }))}
      />
      <Note>Tovar tannarx bo‘yicha. Kassa farqlari tasdiqlangan smena sanoqlaridan olinadi.</Note>
    </>
  );
}

// The same words as the form the expense was entered in.
const PAID_FROM: Record<string, { label: string; tone: Tone; Icon: LucideIcon }> = {
  CASH: { label: "Kassadan (naqd)", tone: "green", Icon: Banknote },
  CARD: { label: "Kartadan", tone: "blue", Icon: CreditCard },
  EXTERNAL: { label: "Boshqa manba", tone: "violet", Icon: Wallet },
};
const paidFrom = (method: string) => PAID_FROM[method] ?? { label: methodLabel({ method }), tone: "amber" as Tone, Icon: Wallet };

type ExpenseCategory = ReportData<"expenses">["categories"][number];

/** A category with its share; pressing it shows the entries it is made of. */
function ExpenseGroup({ group, share, bar }: { group: ExpenseCategory; share: number; bar: number }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li className={open ? "is-open" : ""}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="mr-row-text">
          <b>{group.name ?? "Toifasiz"}</b>
          <small>{`${formatNumber(group.count)} ta yozuv`}</small>
        </span>
        <span className="mr-row-value">
          <b className="mono">{formatSom(group.amount)}</b>
          <small>{share}%</small>
        </span>
        <ChevronDown className="mr-chevron" size={20} aria-hidden="true" />
        <span className="mr-bar" aria-hidden="true">
          <span style={{ width: `${bar * 100}%` }} />
        </span>
      </button>
      {open && (
        <div id={id} className="mr-entries">
          <ul>
            {group.entries.map((e) => (
              <li key={e.id}>
                <span className="mr-row-text">
                  <b>{e.note ?? "Izohsiz"}</b>
                  <small>
                    <span>{formatDay(e.date)}</span> · <span>{paidFrom(e.method).label}</span>
                    {e.branch && <> · <span>{e.branch}</span></>}
                  </small>
                </span>
                <b className="mono">{formatSom(e.amount)}</b>
              </li>
            ))}
          </ul>
          <More total={group.count} shown={group.entries.length} />
        </div>
      )}
    </li>
  );
}

const paidFromLabel = (method: string) => paidFrom(method).label;

function ExcelButton({ make }: { make: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      await make();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Faylni yuklab bo‘lmadi");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <button type="button" className={`btn btn-outline${busy ? " is-loading" : ""}`} onClick={download} disabled={busy}>
        <FileSpreadsheet className="ic" size={18} aria-hidden="true" />
        Excelga yuklash
      </button>
    </>
  );
}

/** Downloads the whole page: the profit card and every report, each on its own sheet. */
export const ReportExcelButton = ({ period }: { period: DateRange }) => <ExcelButton make={() => exportReport(period, paidFromLabel)} />;

/** Downloads the period's expenses. The file is read afresh, as the panel lists only the latest entries of a category. */
async function downloadExpenses(period: DateRange) {
  const res = await fetch(`/api/finance/reports/expenses?from=${period.from}&to=${period.to}&full=1`);
  if (!res.ok) throw new Error(await readError(res));
  await exportExpenses(await res.json(), period, paidFromLabel);
}

function Expenses({ data, period }: { data: ReportData<"expenses">; period: DateRange }) {
  const { total, before, revenue, previous } = data;
  const share = (value: number, of: number) => Math.round((value / of) * 1000) / 10;
  const diff = total - before;
  const max = Math.max(1, ...data.categories.map((c) => c.amount));
  const range = previous.from === previous.to ? formatDay(previous.from) : `${formatDay(previous.from)} – ${formatDay(previous.to)}`;
  return (
    <>
      <Lead tone="blue" label="Jami xarajat" value={formatSom(total)} pill={revenue > 0 ? `Tushumning ${share(total, revenue)}%` : undefined}>
        {diff === 0
          ? "Oldingi davr bilan bir xil"
          : before === 0
            ? "Oldingi davrda xarajat bo‘lmagan"
            : `Oldingi davrdan ${formatSom(Math.abs(diff))} ${diff > 0 ? "ko‘p" : "kam"}`}
      </Lead>
      {data.categories.length === 0 ? (
        <Empty>Bu davrda xarajat yo‘q.</Empty>
      ) : (
        <>
          <ExcelButton make={() => downloadExpenses(period)} />
          <Heading title="Toifalar bo‘yicha" />
          <ul className="mr-groups">
            {data.categories.map((c) => (
              <ExpenseGroup key={c.name ?? ""} group={c} share={share(c.amount, total)} bar={c.amount / max} />
            ))}
          </ul>
          <Heading title="Qayerdan to‘landi" />
          <Rows
            rows={data.methods.map((m) => {
              const { label, tone, Icon } = paidFrom(m.method);
              return {
                key: m.method,
                title: label,
                hint: m.method === "EXTERNAL" ? "Kassa va karta qoldig‘iga ta’sir qilmaydi" : `${formatNumber(m.count)} ta yozuv`,
                value: formatSom(m.amount),
                under: `${share(m.amount, total)}%`,
                icon: iconSquare(tone, Icon),
              };
            })}
          />
        </>
      )}
      <Note>Yetkazib beruvchiga to‘langan pul, qaytarilgan qarz va sarmoya bu yerga kirmaydi.</Note>
      <Note>Solishtirilayotgan davr: {range}.</Note>
    </>
  );
}

function Installments({ data }: { data: ReportData<"installments"> }) {
  return (
    <>
      <Lead label="Shu davrda yig‘ildi" value={formatSom(data.monthly + data.down)}>
        Oylik va boshlang‘ich to‘lovlar
      </Lead>
      <Rows
        rows={[
          { key: "monthly", title: "Oylik to‘lovlar", hint: `${formatNumber(data.monthlyCount)} ta to‘lov`, value: formatSom(data.monthly) },
          { key: "down", title: "Boshlang‘ich to‘lovlar", hint: `${formatNumber(data.contracts)} ta yangi shartnoma`, value: formatSom(data.down) },
        ]}
      />
      <Heading title="Hozir kechikkanlar" total={formatSom(data.overdue)} />
      {data.lateCount === 0 && <Empty>Kechikkan mijoz yo‘q.</Empty>}
      <Rows
        rows={data.late.map((c) => ({
          key: c.id,
          title: c.name,
          hint: c.phone,
          value: formatSom(c.overdue),
          bad: true,
          under: `${formatNumber(c.days)} kun kechikdi`,
        }))}
      />
      <More total={data.lateCount} shown={data.late.length} />
      <Note>Barcha filiallar bo‘yicha. Kechikkanlar tanlangan davrga emas, bugungi kunga qarab hisoblanadi.</Note>
      <Link href="/admin/nasiya" className="btn btn-outline">
        Nasiya sahifasi
      </Link>
    </>
  );
}
