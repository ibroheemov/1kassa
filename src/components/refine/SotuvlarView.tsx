"use client";

import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Percent,
  Printer,
  Receipt,
  Search,
  X,
} from "lucide-react";
import { FlaggedSales } from "./FlaggedSales";
import { timesText, totalOf, totalParts, totalText } from "@/lib/units";
import { ReceiptPreviewModal } from "./ReceiptPreviewModal";
import { formatCompact, formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { periodToParams, toDateInputValue, toMonthInputValue, type PeriodValue } from "@/lib/period";
import { receiptNumber as shortReceiptNumber, resolveMethodLabel, type ReceiptSale, type ReceiptSettings } from "@/lib/receipt";
import type { SaleListRow, SalesListResult, SalesMethodFilter, SalesStatusFilter } from "@/lib/salesList";
import { HeroCardsIcon, useKpiToggle } from "./xodimlar/shared";
import { lineTotal } from "@/lib/qty";
import "./sotuvlar.css";

type PeriodKind = "today" | "yesterday" | "month" | "range";

const PERIODS: [PeriodKind, string][] = [
  ["today", "Bugun"],
  ["yesterday", "Kecha"],
  ["month", "Oy"],
  ["range", "Oraliq"],
];

const STATUSES: [SalesStatusFilter, string][] = [
  ["all", "Barchasi"],
  ["active", "Yakunlangan"],
  ["canceled", "Bekor qilingan"],
];

const METHODS: [SalesMethodFilter, string][] = [
  ["all", "Barcha to‘lovlar"],
  ["CASH", "Naqd"],
  ["CARD", "Karta"],
  ["CREDIT", "Nasiya"],
  ["DEBT", "Qarzga"],
  ["MIXED", "Aralash"],
  ["CUSTOM", "Boshqa"],
];

const PAGE_SIZE = 20;
// Shown instead of money while the eye is closed.
const MASK = "••••••";

function receiptNumber(id: string) {
  return `#${shortReceiptNumber(id)}`;
}

function methodTone(method: string) {
  switch (method) {
    case "CASH":
      return "badge-success";
    case "CARD":
      return "badge-info";
    case "CREDIT":
      return "badge-warning";
    case "DEBT":
      return "badge-danger";
    case "MIXED":
      return "badge-accent";
    default:
      return "badge-primary";
  }
}

function itemsSummary(row: SaleListRow) {
  const goods = totalText(totalOf(row.items));
  const first = row.items[0]?.name ?? "—";
  return { goods, first, more: Math.max(0, row.items.length - 1) };
}

function pageList(current: number, total: number) {
  const pages: number[] = [];
  for (let p = Math.max(1, current - 2); p <= Math.min(total, current + 2); p++) pages.push(p);
  return pages;
}

export function SotuvlarView({
  initial,
  canSeeProfit,
  receipt,
  flagged,
  branchKey,
}: {
  initial: SalesListResult;
  canSeeProfit: boolean;
  receipt: ReceiptSettings;
  /** Sales made offline that wait for an admin's look; 0 for everyone else. */
  flagged: number;
  /** The branch being looked at, or "all". */
  branchKey: string;
}) {
  const today = toDateInputValue(new Date());
  const [data, setData] = useState<SalesListResult>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [periodKind, setPeriodKind] = useState<PeriodKind>("today");
  const [month, setMonth] = useState(toMonthInputValue(new Date()));
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [status, setStatus] = useState<SalesStatusFilter>("all");
  const [method, setMethod] = useState<SalesMethodFilter>("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<SaleListRow | null>(null);
  const [previewSale, setPreviewSale] = useState<ReceiptSale | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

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
  const { hidden: kpisHidden, setHidden: setKpisHidden, ref: kpisRef } = useKpiToggle("savdo_sotuvlar_kpis_hidden");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!filterOpen) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) return event.key === "Escape" ? setFilterOpen(false) : undefined;
      if (!filterRef.current?.contains(event.target as Node)) setFilterOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [filterOpen]);
  const statusLabel = STATUSES.find(([key]) => key === status)?.[1] ?? "";
  const methodLabel = METHODS.find(([key]) => key === method)?.[1] ?? "";
  const periodText =
    periodKind === "today"
      ? "Bugun"
      : periodKind === "yesterday"
        ? "Kecha"
        : periodKind === "month"
          ? month
          : `${from} — ${to}`;
  const filterLabel = [periodText, status !== "all" ? statusLabel : "", method !== "all" ? methodLabel : ""]
    .filter(Boolean)
    .join(" · ");

  useEffect(() => {
    // The server already rendered "today, everything, page 1".
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (!period) return;
    const controller = new AbortController();
    const params = periodToParams(period);
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (status !== "all") params.set("status", status);
    if (method !== "all") params.set("method", method);
    params.set("page", String(page));
    params.set("pageSize", String(PAGE_SIZE));

    // Marking the request as started is part of kicking off the fetch below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");
    fetch(`/api/sales?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Savdolarni yuklab bo‘lmadi");
        return (await res.json()) as SalesListResult;
      })
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Savdolarni yuklab bo‘lmadi");
        setLoading(false);
      });
    return () => controller.abort();
    // `period` is derived from periodKey; depending on the key avoids refetching on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodKey, debouncedQuery, status, method, page]);

  const { summary } = data;
  const totalPages = Math.max(1, Math.ceil(data.totalRows / data.pageSize));
  // The sales total and profit can be kept from onlookers; remembered on this device.
  const amounts = useKpiToggle("sv-amounts-hidden");
  const money = (text: string) => (amounts.hidden ? MASK : text);
  const rangeStart = data.totalRows === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const rangeEnd = Math.min(data.totalRows, data.page * data.pageSize);
  const averageReceipt = summary.receipts ? Math.round(summary.totalSales / summary.receipts) : 0;
  const filtered = !!debouncedQuery || status !== "all" || method !== "all";

  function resetFilters() {
    setQuery("");
    setDebouncedQuery("");
    setStatus("all");
    setMethod("all");
    setPage(1);
  }

  function openReceipt(row: SaleListRow) {
    setPreviewSale({
      items: row.items,
      total: row.total,
      discountAmount: row.discountAmount || undefined,
      method: resolveMethodLabel(row.paymentMethod, row.customAmounts),
      customerName: row.customerName,
      createdAt: row.createdAt,
      number: shortReceiptNumber(row.id),
      soldByName: row.soldByName,
    });
  }

  return (
    <div className="sv-page xd-page">
      {/* Another branch picked in the sidebar has its own number. */}
      <FlaggedSales key={`${branchKey}:${flagged}`} initial={flagged} onReceipt={openReceipt} />
      <div ref={kpisRef} id="sv-kpis" className={`xd-kpis${kpisHidden ? " is-hidden" : ""}`} inert={kpisHidden}>
      <div className="xd-kpis-inner">
      <div className="sv-kpis">
        <div className="card kpi sv-kpi sv-hero sv-hero-primary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Jami savdo</span>
            <span className="kpi-val">{money(formatCompact(summary.totalSales))}<small>UZS</small></span>
            <span className="kpi-foot">O‘rtacha chek: {money(formatCompact(averageReceipt))} so&apos;m</span>
          </div>
          <div className="sv-hero-action">
            <button
              type="button"
              className="sv-hero-btn"
              aria-label={amounts.hidden ? "Summani ko‘rsatish" : "Summani yashirish"}
              title={amounts.hidden ? "Summani ko‘rsatish" : "Summani yashirish"}
              onClick={() => amounts.setHidden(!amounts.hidden)}
            >
              {amounts.hidden ? <EyeOff className="ic" size={18} /> : <Eye className="ic" size={18} />}
            </button>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-secondary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Cheklar</span>
            <span className="kpi-val">{formatNumber(summary.receipts)}</span>
            <span className="kpi-foot">
              {summary.canceledCount > 0 ? `${summary.canceledCount} ta bekor qilingan` : "Bekor qilinganlar yo‘q"}
            </span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-info">
          <div className="sv-kpi-body">
            <span className="kpi-label">Sotilgan mahsulot</span>
            <span className="kpi-val">{totalParts(summary.itemsSold)[0]}<small>{totalParts(summary.itemsSold)[1]}</small></span>
            <span className="kpi-foot">
              {summary.discountTotal > 0 ? (
                <>
                  <Percent className="ic" size={12} /> Chegirma: {formatCompact(summary.discountTotal)} so&apos;m
                </>
              ) : (
                "Chegirmalarsiz"
              )}
            </span>
          </div>
        </div>
        {canSeeProfit && summary.totalProfit !== null && (
          <div className="card kpi sv-kpi sv-hero sv-hero-brand">
            <div className="sv-kpi-body">
              <span className="kpi-label">Daromad</span>
              <span className={`kpi-val${!amounts.hidden && summary.totalProfit < 0 ? " is-negative" : ""}`}>{money(formatCompact(summary.totalProfit))}<small>UZS</small></span>
              <span className="kpi-foot">
                {summary.totalSales > 0 ? `Marja ${money(`${Math.round((summary.totalProfit / summary.totalSales) * 100)}%`)}` : "—"}
              </span>
            </div>
          </div>
        )}
      </div>
      <div className="sv-pay">
          <span className="t-overline">To‘lov turlari bo‘yicha</span>
          <div className="sv-pay-items">
            <span><i className="dot dot-success" />Naqd <b className="mono">{money(formatSom(summary.payments.cash))}</b></span>
            <span><i className="dot dot-info" />Karta <b className="mono">{money(formatSom(summary.payments.card))}</b></span>
            {summary.payments.credit > 0 && (
              <span><i className="dot dot-warning" />Nasiya <b className="mono">{money(formatSom(summary.payments.credit))}</b></span>
            )}
          </div>
        </div>

      </div>
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <label className="control control-soft control-lg sv-search xd-search">
            <Search size={24} strokeWidth={1.6} aria-hidden="true" />
            <input
              placeholder="Mijoz, mahsulot yoki chek raqami"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Savdolarni qidirish"
            />
          </label>
          <div className="sv-filter" ref={filterRef}>
            <button
              type="button"
              className="control control-soft control-lg sv-filter-btn"
              aria-haspopup="dialog"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((open) => !open)}
            >
              <span>{filterLabel}</span>
              <ChevronDown className="ic" size={14} />
            </button>
            {filterOpen && (
              <div className="sv-filter-panel" role="dialog" aria-label="Filtr">
                <div className="sv-filter-group">
                  <span className="sv-filter-title">Davr</span>
                  <div className="sv-filter-opts">
                    {PERIODS.map(([key, label]) => (
                      <button
                        type="button"
                        key={key}
                        className={periodKind === key ? "is-active" : ""}
                        onClick={() => {
                          setPeriodKind(key);
                          setPage(1);
                        }}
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
                        onChange={(event) => {
                          setMonth(event.target.value || toMonthInputValue(new Date()));
                          setPage(1);
                        }}
                        aria-label="Oy"
                      />
                    </label>
                  )}
                  {periodKind === "range" && (
                    <div className="sv-filter-dates">
                      <label className="control control-soft control-lg sv-date">
                        <CalendarDays className="ic" size={16} />
                        <input
                          type="date"
                          value={from}
                          max={to || today}
                          onChange={(event) => {
                            setFrom(event.target.value);
                            setPage(1);
                          }}
                          aria-label="Boshlanish sanasi"
                        />
                      </label>
                      <span className="sv-dash">—</span>
                      <label className="control control-soft control-lg sv-date">
                        <CalendarDays className="ic" size={16} />
                        <input
                          type="date"
                          value={to}
                          min={from}
                          max={today}
                          onChange={(event) => {
                            setTo(event.target.value);
                            setPage(1);
                          }}
                          aria-label="Tugash sanasi"
                        />
                      </label>
                    </div>
                  )}
                </div>
                <div className="sv-filter-group">
                  <span className="sv-filter-title">Holat</span>
                  <div className="sv-filter-opts">
                    {STATUSES.map(([key, label]) => (
                      <button
                        type="button"
                        key={key}
                        className={status === key ? "is-active" : ""}
                        onClick={() => {
                          setStatus(key);
                          setPage(1);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sv-filter-group">
                  <span className="sv-filter-title">To‘lov turi</span>
                  <div className="sv-filter-opts">
                    {METHODS.map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        className={method === value ? "is-active" : ""}
                        onClick={() => {
                          setMethod(value);
                          setPage(1);
                        }}
                      >
                        {value === "all" ? "Barchasi" : label}
                      </button>
                    ))}
                  </div>
                </div>
                {(status !== "all" || method !== "all") && (
                  <button
                    type="button"
                    className="sv-filter-clear"
                    onClick={() => {
                      setStatus("all");
                      setMethod("all");
                      setPage(1);
                    }}
                  >
                    Tozalash
                  </button>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            className="xd-tool-btn"
            onClick={() => setKpisHidden(!kpisHidden)}
            aria-expanded={!kpisHidden}
            aria-controls="sv-kpis"
            aria-label={kpisHidden ? "Kartalarni ko‘rsatish" : "Kartalarni yashirish"}
          >
            <HeroCardsIcon open={!kpisHidden} size={42} />
            <span className="xd-tool-tip" aria-hidden="true">
              {kpisHidden ? "Kartalarni ko‘rsatish" : "Kartalarni yashirish"}
            </span>
          </button>
        </div>

        {error && <div className="alert alert-danger sv-error">{error}</div>}

        {data.rows.length === 0 ? (
          <div className="empty xd-empty">
            <svg className="xd-empty-outline" aria-hidden="true">
              <rect />
            </svg>
            <Receipt className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />
            <h4>{filtered ? "Savdo topilmadi" : "Bu davrda savdo yo‘q"}</h4>
            <p>{filtered ? "Qidiruv yoki filtrlarni o‘zgartirib ko‘ring." : "Tanlangan davrda hali chek chiqarilmagan."}</p>
            {filtered && (
              <div className="acts">
                <button type="button" className="btn btn-outline" onClick={resetFilters}>
                  Filtrlarni tozalash
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className={`tbl-wrap${loading ? " sv-loading" : ""}`}>
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Chek</th>
                  <th>Mijoz</th>
                  <th className="sv-col-seller">Sotuvchi</th>
                  <th>Mahsulotlar</th>
                  <th>To‘lov</th>
                  <th className="r">Jami</th>
                  {canSeeProfit && <th className="r sv-col-profit">Daromad</th>}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const items = itemsSummary(row);
                  return (
                    <tr
                      key={row.id}
                      className={`sv-row${row.canceled ? " is-canceled" : ""}`}
                      tabIndex={0}
                      onClick={() => setSelected(row)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelected(row);
                        }
                      }}
                    >
                      <td>
                        <div className="sv-cell">
                          <b className="mono sv-number">
                            {receiptNumber(row.id)}
                            {row.syncedAt && <i className="badge badge-sm badge-info">Oflayn</i>}
                          </b>
                          <span>{formatDateTime(row.createdAt)}</span>
                        </div>
                      </td>
                      <td>{row.customerName ?? <span className="muted">—</span>}</td>
                      <td className="sv-col-seller">{row.soldByName ?? <span className="muted">—</span>}</td>
                      <td>
                        <div className="sv-cell sv-items">
                          <b className="rf-ellipsis">
                            {items.first}
                            {items.more > 0 && <em> +{items.more}</em>}
                          </b>
                          <span>{items.goods}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-sm ${methodTone(row.paymentMethod)}`}>
                          {resolveMethodLabel(row.paymentMethod, row.customAmounts)}
                        </span>
                      </td>
                      <td className="r">
                        <div className="sv-cell sv-amount">
                          <b className="mono">{formatNumber(row.total)}</b>
                          {row.canceled && <span className="badge badge-sm badge-danger">Bekor qilingan</span>}
                        </div>
                      </td>
                      {canSeeProfit && (
                        <td className="r sv-col-profit mono">
                          {row.canceled || row.profit === null ? <span className="muted">—</span> : money(formatNumber(row.profit))}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data.totalRows > 0 && (
          <div className="sv-foot">
            <span className="t-caption">
              {rangeStart}–{rangeEnd} / {data.totalRows} ta chek
              {loading && <Loader2 className="ic sv-spin" size={14} />}
            </span>
            {totalPages > 1 && (
              <div className="pager" role="navigation" aria-label="Sahifalar">
                <button type="button" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)} aria-label="Oldingi sahifa">
                  <ChevronLeft className="ic" size={16} />
                </button>
                {pageList(data.page, totalPages).map((p) => (
                  <button
                    type="button"
                    key={p}
                    className={p === data.page ? "is-active" : ""}
                    aria-current={p === data.page ? "page" : undefined}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={data.page >= totalPages}
                  onClick={() => setPage(data.page + 1)}
                  aria-label="Keyingi sahifa"
                >
                  <ChevronRight className="ic" size={16} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {selected && (
        <SaleDrawer
          row={selected}
          canSeeProfit={canSeeProfit}
          hideProfit={amounts.hidden}
          // Escape closes the receipt first, not the drawer behind it.
          onClose={() => !previewSale && setSelected(null)}
          onReceipt={() => openReceipt(selected)}
        />
      )}

      <ReceiptPreviewModal sale={previewSale} onClose={() => setPreviewSale(null)} settings={receipt} />
    </div>
  );
}

function SaleDrawer({
  row,
  canSeeProfit,
  hideProfit,
  onClose,
  onReceipt,
}: {
  row: SaleListRow;
  canSeeProfit: boolean;
  hideProfit: boolean;
  onClose: () => void;
  onReceipt: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const subtotal = row.total + row.discountAmount;
  const goods = totalOf(row.items);

  return (
    <div className="sv-overlay" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Chek tafsilotlari"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-h">
          <div className="sv-drawer-title">
            <b className="mono">{receiptNumber(row.id)}</b>
            <span className="t-caption">{formatDateTime(row.createdAt)}</span>
          </div>
          {row.canceled && <span className="badge badge-danger">Bekor qilingan</span>}
          <button type="button" className="x-btn" onClick={onClose} aria-label="Yopish">
            <X className="ic" size={18} />
          </button>
        </div>

        <div className="drawer-b">
          <div className="panel sv-total">
            <span className="t-overline" style={{ color: "var(--primary-text)" }}>
              Jami summa
            </span>
            <b className="mono sv-total-val">{formatSom(row.total)}</b>
            {row.discountAmount > 0 && (
              <div className="sv-total-foot">
                <span>Oraliq jami {formatSom(subtotal)}</span>
                <span>Chegirma −{formatSom(row.discountAmount)}</span>
              </div>
            )}
          </div>

          <dl className="sv-facts">
            <div>
              <dt>Mijoz</dt>
              <dd>{row.customerName ?? "—"}</dd>
            </div>
            <div>
              <dt>Sotuvchi</dt>
              <dd>{row.soldByName ?? "—"}</dd>
            </div>
            <div>
              <dt>To‘lov</dt>
              <dd>{resolveMethodLabel(row.paymentMethod, row.customAmounts)}</dd>
            </div>
            {row.syncedAt && (
              <div>
                <dt>Oflayn, serverga keldi</dt>
                <dd>{formatDateTime(row.syncedAt)}</dd>
              </div>
            )}
            {canSeeProfit && row.profit !== null && !row.canceled && (
              <div>
                <dt>Daromad</dt>
                <dd className="mono">{hideProfit ? MASK : formatSom(row.profit)}</dd>
              </div>
            )}
          </dl>

          <section className="sv-section">
            <div className="sv-section-h">
              <h4 className="t-overline">Mahsulotlar</h4>
              <span className="t-caption">
                {goods.unit === null ? totalText(goods) : <>{row.items.length} ta · {totalText(goods)}</>}
              </span>
            </div>
            <ul className="sv-lines">
              {row.items.map((item, index) => (
                <li key={`${item.name}-${index}`} className="panel sv-line">
                  <div>
                    <b>{item.name}</b>
                    <span className="t-caption">
                      {timesText(item.qty, item.unit)} × {formatNumber(item.price)}
                    </span>
                  </div>
                  <b className="mono">{formatNumber(lineTotal(item.price, item.qty))}</b>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="drawer-f">
          <button type="button" className="btn btn-primary btn-lg btn-block" onClick={onReceipt}>
            <Printer className="ic" size={18} />
            Chekni ko‘rish
          </button>
        </div>
      </aside>
    </div>
  );
}
