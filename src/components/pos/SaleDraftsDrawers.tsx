"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Download, Filter, Printer, Search, Trash2, X, Flag } from "lucide-react";
import { formatSom } from "@/lib/format";
import { timesText, totalCells, totalOf, totalText, type QtyTotal } from "@/lib/units";
import { formatDraftNumber, isDraftExpired, type SaleDraftDto, type SaleDraftKindName, type SaleDraftLine } from "@/lib/saleDrafts";
import { DatePicker } from "./DatePicker";
import { lineTotal } from "@/lib/qty";
import "./sale-drafts.css";

const PAGE_SIZES = [5, 10, 20];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function fmtDate(value: string | Date) {
  const d = new Date(value);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function fmtDateTime(value: string | Date) {
  const d = new Date(value);
  return `${fmtDate(d)} | ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/** YYYY-MM-DD in the browser's time zone (what a date input holds). */
function localYmd(value: string | Date) {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function endOfDayIso(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59).toISOString();
}

function addDaysYmd(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localYmd(d);
}

const KIND_TITLE: Record<SaleDraftKindName, string> = { DRAFT: "Qoralama", POSTPONED: "Kechiktirish" };

type Filters = { date: string; customerId: string; active: boolean; expired: boolean };
const NO_FILTERS: Filters = { date: "", customerId: "", active: true, expired: true };

type SaleDraftsDrawerProps = {
  open: boolean;
  onClose: () => void;
  drafts: SaleDraftDto[];
  loading: boolean;
  activeDraftId: string | null;
  customers: { id: string; name: string }[];
  storeName: string;
  unitPrice: (line: SaleDraftLine) => number;
  onResume: (draft: SaleDraftDto) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
  onPrint: (draft: SaleDraftDto) => void;
};

// Mounted only while open, so every opening starts on a fresh list (tab, search, filters, no detail).
export function SaleDraftsDrawer({ open, ...rest }: SaleDraftsDrawerProps) {
  return open ? <SaleDraftsDrawerBody {...rest} /> : null;
}

function SaleDraftsDrawerBody({
  onClose,
  drafts,
  loading,
  activeDraftId,
  customers,
  storeName,
  unitPrice,
  onResume,
  onDelete,
  onPrint,
}: Omit<SaleDraftsDrawerProps, "open">) {
  const [tab, setTab] = useState<SaleDraftKindName>("DRAFT");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<Filters>(NO_FILTERS);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      if (detailId) {
        setDetailId(null);
        setConfirmDelete(false);
      } else onClose();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [detailId, onClose]);

  // The sale in the cart right now is already on screen, so it is not listed.
  const listed = useMemo(() => drafts.filter((draft) => draft.id !== activeDraftId), [drafts, activeDraftId]);
  const counts = useMemo(
    () => ({
      DRAFT: listed.filter((draft) => draft.kind === "DRAFT").length,
      POSTPONED: listed.filter((draft) => draft.kind === "POSTPONED").length,
    }),
    [listed]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, "");
    return listed.filter((draft) => {
      if (draft.kind !== tab) return false;
      if (q) {
        const haystack = `${formatDraftNumber(draft.number)} ${draft.number} ${draft.customerName ?? ""} ${draft.createdByName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (filters.date && localYmd(draft.createdAt) !== filters.date) return false;
      if (filters.customerId && draft.customerId !== filters.customerId) return false;
      if (tab === "POSTPONED") {
        const expired = isDraftExpired(draft);
        if (expired && !filters.expired) return false;
        if (!expired && !filters.active) return false;
      }
      return true;
    });
  }, [listed, tab, search, filters]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const detail = detailId ? (drafts.find((draft) => draft.id === detailId) ?? null) : null;
  const filtersActive =
    !!filters.date || !!filters.customerId || (tab === "POSTPONED" && !(filters.active && filters.expired));

  function exportCsv() {
    const header = ["Raqam", "Turi", "Sana", "Mijoz", "Kassir", "Miqdor", "Birlik", "Summa", "Muddati", "Holat"];
    const rows = filtered.map((draft) => [
      formatDraftNumber(draft.number),
      KIND_TITLE[draft.kind],
      fmtDateTime(draft.createdAt),
      draft.customerName ?? "",
      draft.createdByName,
      ...totalCells(draftGoods(draft)).map(String),
      String(draft.total),
      draft.expiresAt ? fmtDateTime(draft.expiresAt) : "",
      draft.kind === "POSTPONED" ? (isDraftExpired(draft) ? "Muddati o'tgan" : "Faol") : "",
    ]);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${tab === "DRAFT" ? "qoralamalar" : "kechiktirilganlar"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function finish(draft: SaleDraftDto) {
    setBusy(true);
    try {
      await onResume(draft);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function remove(draft: SaleDraftDto) {
    setBusy(true);
    try {
      await onDelete(draft.id);
      setDetailId(null);
      setConfirmDelete(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sd-overlay" role="presentation" onMouseDown={onClose}>
      <aside
        className="sd-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sd-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        {detail ? (
          <DraftDetail
            draft={detail}
            storeName={storeName}
            unitPrice={unitPrice}
            busy={busy}
            confirmDelete={confirmDelete}
            onBack={() => {
              setDetailId(null);
              setConfirmDelete(false);
            }}
            onAskDelete={() => setConfirmDelete(true)}
            onCancelDelete={() => setConfirmDelete(false)}
            onDelete={() => void remove(detail)}
            onPrint={() => onPrint(detail)}
            onFinish={() => void finish(detail)}
          />
        ) : (
          <>
            <header className="sd-head">
              <h2 id="sd-title">Qoralamalar / Kechiktirilganlar</h2>
              <button type="button" className="btn btn-tertiary btn-icon" onClick={onClose} aria-label="Yopish">
                <X className="ic" size={18} />
              </button>
            </header>

            <div className="sd-body">
              <div className="seg sd-tabs" role="tablist">
                {(["DRAFT", "POSTPONED"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    role="tab"
                    aria-selected={tab === kind}
                    className={tab === kind ? "is-active" : ""}
                    onClick={() => {
                      setTab(kind);
                      setPage(1);
                    }}
                  >
                    {kind === "DRAFT" ? "Qoralamalar" : "Kechiktirilganlar"}
                    <span className="count-soft">{counts[kind]}</span>
                  </button>
                ))}
              </div>

              <div className="sd-searchrow">
                <label className="control control-soft sd-search">
                  <Search className="ic" size={18} aria-hidden="true" />
                  <input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(1);
                    }}
                    placeholder="ID, mijoz, foydalanuvchi"
                  />
                </label>
                <button
                  type="button"
                  className={`btn btn-secondary${filtersActive ? " is-active" : ""}`}
                  aria-expanded={filtersOpen}
                  onClick={() => setFiltersOpen((value) => !value)}
                >
                  <Filter className="ic" size={16} />
                  Filtrlar
                  <ChevronDown className="ic" size={16} style={{ transform: filtersOpen ? "rotate(180deg)" : undefined }} />
                </button>
              </div>

              {filtersOpen && (
                <div className="sd-filters card">
                  <div className="sd-filter-grid">
                    <div className="field">
                      <span className="label">Yaratilgan sana</span>
                      <input
                        type="date"
                        className="control control-soft"
                        value={draftFilters.date}
                        onChange={(event) => setDraftFilters({ ...draftFilters, date: event.target.value })}
                      />
                    </div>
                    <div className="field">
                      <span className="label">Mijoz</span>
                      <select
                        className="control control-soft"
                        value={draftFilters.customerId}
                        onChange={(event) => setDraftFilters({ ...draftFilters, customerId: event.target.value })}
                      >
                        <option value="">Barchasi</option>
                        {customers.map((customer) => (
                          <option key={customer.id} value={customer.id}>
                            {customer.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {tab === "POSTPONED" && (
                      <div className="field sd-filter-wide">
                        <span className="label">Holat</span>
                        <div className="sd-status-chips">
                          <button
                            type="button"
                            className={`chip${draftFilters.active ? " chip-primary" : ""}`}
                            aria-pressed={draftFilters.active}
                            onClick={() => setDraftFilters({ ...draftFilters, active: !draftFilters.active })}
                          >
                            Faol
                          </button>
                          <button
                            type="button"
                            className={`chip${draftFilters.expired ? " chip-primary" : ""}`}
                            aria-pressed={draftFilters.expired}
                            onClick={() => setDraftFilters({ ...draftFilters, expired: !draftFilters.expired })}
                          >
                            Muddati o‘tgan
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="sd-filter-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setDraftFilters(NO_FILTERS);
                        setFilters(NO_FILTERS);
                        setPage(1);
                      }}
                    >
                      Tozalash
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setFilters(draftFilters);
                        setPage(1);
                        setFiltersOpen(false);
                      }}
                    >
                      Qo‘llash
                    </button>
                  </div>
                </div>
              )}

              <div className="sd-list">
                {loading && !drafts.length ? (
                  <p className="sd-empty">Yuklanmoqda…</p>
                ) : visible.length ? (
                  visible.map((draft) => (
                    <DraftRow key={draft.id} draft={draft} onOpen={() => setDetailId(draft.id)} />
                  ))
                ) : (
                  <p className="sd-empty">
                    {tab === "DRAFT" ? "Qoralamalar yo‘q." : "Kechiktirilgan savdolar yo‘q."}
                  </p>
                )}
              </div>
            </div>

            <footer className="sd-foot">
              <div className="pager" aria-label="Sahifalar">
                <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} aria-label="Oldingi">
                  <ChevronLeft className="ic" size={16} />
                </button>
                <button type="button" className="is-active" aria-current="page">
                  {currentPage}
                </button>
                <span className="muted sd-pagecount">/ {pageCount}</span>
                <button
                  type="button"
                  disabled={currentPage >= pageCount}
                  onClick={() => setPage(currentPage + 1)}
                  aria-label="Keyingi"
                >
                  <ChevronRight className="ic" size={16} />
                </button>
              </div>
              <span className="grow" />
              <label className="sd-pagesize">
                <span>Bo‘yicha ko‘rsatish</span>
                <select
                  className="control control-soft"
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setPage(1);
                  }}
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn btn-secondary" onClick={exportCsv} disabled={!filtered.length}>
                <Download className="ic" size={16} />
                Yuklab olish
              </button>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}

function StatusBadge({ draft }: { draft: SaleDraftDto }) {
  if (draft.kind !== "POSTPONED") return null;
  const expired = isDraftExpired(draft);
  return (
    <span className={`badge badge-sm ${expired ? "badge-warning" : "badge-success"}`}>
      <span className="bd" />
      {expired ? "Muddati o‘tgan" : "Faol"}
    </span>
  );
}

/** Products deleted since are only known by their number. */
function draftGoods(draft: SaleDraftDto): QtyTotal {
  return draft.lines.length < draft.positions
    ? { qty: 0, unit: null, kinds: draft.positions }
    : totalOf(draft.lines.map((line) => ({ qty: line.qty, unit: line.product.unit })));
}

function DraftRow({ draft, onOpen }: { draft: SaleDraftDto; onOpen: () => void }) {
  return (
    <button type="button" className="sd-row" onClick={onOpen}>
      <span className="badge badge-primary sd-count">{totalText(draftGoods(draft))}</span>
      <span className="sd-row-main">
        <b>
          {KIND_TITLE[draft.kind]} #{formatDraftNumber(draft.number)}
        </b>
        <small>{fmtDateTime(draft.createdAt)}</small>
        <StatusBadge draft={draft} />
      </span>
      <span className="sd-row-end">
        <strong>{formatSom(draft.total)}</strong>
        <small>
          <span className="dot dot-primary" /> {draft.createdByName}
        </small>
      </span>
      <ChevronRight className="ic sd-row-chev" size={18} />
    </button>
  );
}

function DraftDetail({
  draft,
  storeName,
  unitPrice,
  busy,
  confirmDelete,
  onBack,
  onAskDelete,
  onCancelDelete,
  onDelete,
  onPrint,
  onFinish,
}: {
  draft: SaleDraftDto;
  storeName: string;
  unitPrice: (line: SaleDraftLine) => number;
  busy: boolean;
  confirmDelete: boolean;
  onBack: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
  onPrint: () => void;
  onFinish: () => void;
}) {
  const expired = isDraftExpired(draft);
  const postponed = draft.kind === "POSTPONED";
  return (
    <>
      <header className="sd-head sd-head-detail">
        <button type="button" className="btn btn-secondary btn-icon" onClick={onBack} aria-label="Orqaga">
          <ChevronLeft className="ic" size={18} />
        </button>
        <div>
          <h2 id="sd-title">
            {KIND_TITLE[draft.kind]} #{formatDraftNumber(draft.number)}
          </h2>
          <p className="sd-sub">
            <b>{formatSom(draft.total)}</b>
            {postponed && (
              <>
                {" · "}
                {expired ? "Muddati o‘tgan" : "Faol"}
                {draft.expiresAt && ` · gacha ${fmtDate(draft.expiresAt)}`}
              </>
            )}
          </p>
        </div>
      </header>

      <div className="sd-body">
        <section>
          <div className="sd-section-h">
            <h3>Savatcha</h3>
            <span className="muted">
              Kassir: <b>{draft.createdByName}</b>
            </span>
          </div>
          <div className="sd-lines">
            {draft.lines.length ? (
              draft.lines.map((line) => (
                <div className="sd-line" key={line.product.id}>
                  <div className="sd-line-main">
                    <b>
                      {timesText(line.qty, line.product.unit)} <span className="muted">×</span> {line.product.name}
                    </b>
                    <small>{line.product.sku}</small>
                  </div>
                  <div className="sd-line-end">
                    <strong>{formatSom(lineTotal(unitPrice(line), line.qty))}</strong>
                    {draft.employeeName && <small>{draft.employeeName}</small>}
                  </div>
                </div>
              ))
            ) : (
              <p className="sd-empty">Tovarlar topilmadi (omborda o‘chirilgan bo‘lishi mumkin).</p>
            )}
          </div>
        </section>

        <section>
          <div className="sd-section-h">
            <h3>Tafsilotlar</h3>
          </div>
          <dl className="sd-tiles">
            {postponed && draft.expiresAt && <Tile label="Tugash muddati" value={fmtDateTime(draft.expiresAt)} />}
            <Tile label="Yaratilgan sana" value={fmtDateTime(draft.createdAt)} />
            {postponed && (
              <Tile
                label="Holat"
                value={
                  <>
                    <span className={`dot ${expired ? "dot-warning" : "dot-success"}`} /> {expired ? "Muddati o‘tgan" : "Faol"}
                  </>
                }
              />
            )}
            <Tile label="Do‘kon" value={storeName} />
            {draft.customerName && <Tile label="Mijoz" value={draft.customerName} />}
            <Tile label="Eslatma" value={draft.note || "—"} wide />
          </dl>
        </section>
      </div>

      <footer className="sd-foot sd-foot-actions">
        {confirmDelete ? (
          <>
            <span className="sd-confirm">Bu {KIND_TITLE[draft.kind].toLowerCase()} o‘chiriladi. Ishonchingiz komilmi?</span>
            <button type="button" className="btn btn-secondary" onClick={onCancelDelete} disabled={busy}>
              Yo‘q
            </button>
            <button type="button" className="btn btn-danger" onClick={onDelete} disabled={busy}>
              Ha, o‘chirish
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-secondary" onClick={onPrint}>
              <Printer className="ic" size={16} />
              Chekni chop etish
            </button>
            <button type="button" className="btn btn-danger-soft" onClick={onAskDelete} disabled={busy}>
              <Trash2 className="ic" size={16} />
              O‘chirish
            </button>
            <button type="button" className="btn btn-primary" onClick={onFinish} disabled={busy || !draft.lines.length}>
              <Flag className="ic" size={16} />
              Yakunlash
            </button>
          </>
        )}
      </footer>
    </>
  );
}

function Tile({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`sd-tile${wide ? " sd-tile-wide" : ""}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

type PostponeDrawerProps = {
  open: boolean;
  onClose: () => void;
  /** Resolves when the sale is saved; throws a user-facing Error otherwise. */
  onSubmit: (expiresAt: string, note: string, print: boolean) => Promise<void>;
};

// Mounted only while open, so the form starts empty every time.
export function PostponeDrawer({ open, ...rest }: PostponeDrawerProps) {
  return open ? <PostponeDrawerBody {...rest} /> : null;
}

function PostponeDrawerBody({ onClose, onSubmit }: Omit<PostponeDrawerProps, "open">) {
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [print, setPrint] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      // An open calendar closes first (it handles this Escape itself).
      if (event.key === "Escape" && !busy && !document.querySelector(".dp-pop")) {
        event.stopPropagation();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [busy, onClose]);

  const chips = [
    { label: "Ertagacha", days: 1 },
    { label: "3 kunga", days: 3 },
    { label: "Bir haftaga", days: 7 },
  ];

  async function submit() {
    if (!date || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(endOfDayIso(date), note.trim(), print);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kechiktirib bo‘lmadi");
      setBusy(false);
    }
  }

  return (
    <div className="sd-overlay" role="presentation" onMouseDown={() => !busy && onClose()}>
      <aside
        className="sd-drawer sd-drawer-narrow"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sd-postpone-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="sd-head sd-head-detail">
          <button type="button" className="btn btn-secondary btn-icon" onClick={onClose} disabled={busy} aria-label="Orqaga">
            <ChevronLeft className="ic" size={18} />
          </button>
          <h2 id="sd-postpone-title">Kechiktirish</h2>
        </header>

        <form
          className="sd-body nc-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="field">
            <label className="label" htmlFor="sd-date">
              Qaytish sanasi
            </label>
            <DatePicker id="sd-date" value={date} onChange={setDate} min={addDaysYmd(0)} />
            <div className="sd-chips">
              {chips.map((chip) => {
                const value = addDaysYmd(chip.days);
                return (
                  <button
                    key={chip.label}
                    type="button"
                    className={`chip${date === value ? " chip-primary" : ""}`}
                    onClick={() => setDate(value)}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field">
            <label className="label" htmlFor="sd-note">
              Eslatma <span className="opt">ixtiyoriy</span>
            </label>
            <textarea
              id="sd-note"
              className="control control-soft sd-note nc-note"
              rows={4}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Masalan, tovarni haydovchi olib ketadi va to‘laydi"
            />
          </div>

          <label className="check">
            <input type="checkbox" checked={print} onChange={(event) => setPrint(event.target.checked)} />
            <span className="box">
              <Check size={14} strokeWidth={3} aria-hidden="true" />
            </span>
            <span>Kechiktirish haqida chek chop etish</span>
          </label>

          {error && <p className="sd-error">{error}</p>}

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={!date || busy}>
            {busy ? "Saqlanmoqda…" : "Kechiktirish"}
          </button>
        </form>
      </aside>
    </div>
  );
}
