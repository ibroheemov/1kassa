"use client";

import { useEffect, useRef, useState } from "react";
import {
  Banknote,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Package,
  Percent,
  Printer,
  Receipt,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import { ReceiptModal } from "../pos/ReceiptModal";
import { formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { periodToParams, toDateInputValue, toMonthInputValue, type PeriodValue } from "@/lib/period";
import { receiptNumber as shortReceiptNumber, resolveMethodLabel, type ReceiptSale, type ReceiptSettings } from "@/lib/receipt";
import type { SaleListRow, SalesListResult, SalesMethodFilter, SalesStatusFilter } from "@/lib/salesList";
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
  ["MIXED", "Aralash"],
  ["CUSTOM", "Boshqa"],
];

const PAGE_SIZE = 20;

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
    case "MIXED":
      return "badge-primary";
    default:
      return "badge-outline";
  }
}

function itemsSummary(row: SaleListRow) {
  const qty = row.items.reduce((sum, item) => sum + item.qty, 0);
  const first = row.items[0]?.name ?? "—";
  return { qty, first, more: Math.max(0, row.items.length - 1) };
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
}: {
  initial: SalesListResult;
  canSeeProfit: boolean;
  receipt: ReceiptSettings;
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
  const rangeStart = data.totalRows === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const rangeEnd = Math.min(data.totalRows, data.page * data.pageSize);
  const averageReceipt = summary.receipts ? Math.round(summary.totalSales / summary.receipts) : 0;
  const filtered = !!debouncedQuery || status !== "all" || method !== "all";

  const periodText =
    periodKind === "today"
      ? "Bugun"
      : periodKind === "yesterday"
        ? "Kecha"
        : periodKind === "month"
          ? month
          : `${from} — ${to}`;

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
    });
  }

  return (
    <>
      <div className="page-h">
        <div className="ttl">
          <span className="t-overline" style={{ color: "var(--primary-text)" }}>
            Savdo
          </span>
          <h1 className="t-h1">Sotuvlar</h1>
          <p className="t-body-sm">Cheklar va savdo tarixi · {periodText}</p>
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
            <label className="control control-sm sv-date">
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
            <>
              <label className="control control-sm sv-date">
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
              <label className="control control-sm sv-date">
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
            </>
          )}
        </div>
      </div>

      <div className="sv-kpis">
        <div className="card kpi sv-kpi">
          <span className="ic-tile">
            <Banknote className="ic" size={20} />
          </span>
          <div className="sv-kpi-body">
            <span className="kpi-label">Jami savdo</span>
            <span className="kpi-val">{formatNumber(summary.totalSales)}<small>UZS</small></span>
            <span className="kpi-foot">O‘rtacha chek: {formatSom(averageReceipt)}</span>
          </div>
        </div>
        <div className="card kpi sv-kpi">
          <span className="ic-tile info">
            <Receipt className="ic" size={20} />
          </span>
          <div className="sv-kpi-body">
            <span className="kpi-label">Cheklar</span>
            <span className="kpi-val">{formatNumber(summary.receipts)}</span>
            <span className="kpi-foot">
              {summary.canceledCount > 0 ? `${summary.canceledCount} ta bekor qilingan` : "Bekor qilinganlar yo‘q"}
            </span>
          </div>
        </div>
        <div className="card kpi sv-kpi">
          <span className="ic-tile warning">
            <Package className="ic" size={20} />
          </span>
          <div className="sv-kpi-body">
            <span className="kpi-label">Sotilgan mahsulot</span>
            <span className="kpi-val">{formatNumber(summary.itemsSold)}<small>dona</small></span>
            <span className="kpi-foot">
              {summary.discountTotal > 0 ? (
                <>
                  <Percent className="ic" size={12} /> Chegirma: {formatSom(summary.discountTotal)}
                </>
              ) : (
                "Chegirmalarsiz"
              )}
            </span>
          </div>
        </div>
        {canSeeProfit && summary.totalProfit !== null && (
          <div className="card kpi sv-kpi">
            <span className="ic-tile success">
              <TrendingUp className="ic" size={20} />
            </span>
            <div className="sv-kpi-body">
              <span className="kpi-label">Daromad</span>
              <span className="kpi-val">{formatNumber(summary.totalProfit)}<small>UZS</small></span>
              <span className="kpi-foot">
                {summary.totalSales > 0 ? `Marja ${Math.round((summary.totalProfit / summary.totalSales) * 100)}%` : "—"}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="card sv-card">
        <div className="sv-pay">
          <span className="t-overline">To‘lov turlari bo‘yicha</span>
          <div className="sv-pay-items">
            <span><i className="dot dot-success" />Naqd <b className="mono">{formatSom(summary.payments.cash)}</b></span>
            <span><i className="dot dot-info" />Karta <b className="mono">{formatSom(summary.payments.card)}</b></span>
            {summary.payments.credit > 0 && (
              <span><i className="dot dot-warning" />Nasiya <b className="mono">{formatSom(summary.payments.credit)}</b></span>
            )}
          </div>
        </div>

        <div className="tbl-bar sv-bar">
          <div className="control control-sm sv-search">
            <Search className="ic" size={16} />
            <input
              placeholder="Mijoz, sotuvchi, mahsulot yoki chek raqami"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Savdolarni qidirish"
            />
          </div>
          <span className="grow" />
          <div className="control control-sm sv-select">
            <select
              aria-label="To‘lov turi"
              value={method}
              onChange={(event) => {
                setMethod(event.target.value as SalesMethodFilter);
                setPage(1);
              }}
            >
              {METHODS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown className="ic" size={14} />
          </div>
          <div className="seg seg-sm" role="tablist" aria-label="Holat">
            {STATUSES.map(([key, label]) => (
              <button
                type="button"
                key={key}
                role="tab"
                aria-selected={status === key}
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

        {error && <div className="alert alert-danger sv-error">{error}</div>}

        {data.rows.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <Receipt className="ic" size={28} />
            </span>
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
                          <b className="mono">{receiptNumber(row.id)}</b>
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
                          <span>{items.qty} dona</span>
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
                          {row.canceled || row.profit === null ? <span className="muted">—</span> : formatNumber(row.profit)}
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
          onClose={() => setSelected(null)}
          onReceipt={() => openReceipt(selected)}
        />
      )}

      <ReceiptModal open={!!previewSale} onClose={() => setPreviewSale(null)} sale={previewSale} settings={receipt} />
    </>
  );
}

function SaleDrawer({
  row,
  canSeeProfit,
  onClose,
  onReceipt,
}: {
  row: SaleListRow;
  canSeeProfit: boolean;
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
  const qty = row.items.reduce((sum, item) => sum + item.qty, 0);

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
            {canSeeProfit && row.profit !== null && !row.canceled && (
              <div>
                <dt>Daromad</dt>
                <dd className="mono">{formatSom(row.profit)}</dd>
              </div>
            )}
          </dl>

          <section className="sv-section">
            <div className="sv-section-h">
              <h4 className="t-overline">Mahsulotlar</h4>
              <span className="t-caption">
                {row.items.length} ta · {qty} dona
              </span>
            </div>
            <ul className="sv-lines">
              {row.items.map((item, index) => (
                <li key={`${item.name}-${index}`} className="panel sv-line">
                  <div>
                    <b>{item.name}</b>
                    <span className="t-caption">
                      {item.qty} × {formatNumber(item.price)}
                    </span>
                  </div>
                  <b className="mono">{formatNumber(item.qty * item.price)}</b>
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
