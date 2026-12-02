"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, Check, HandCoins, Loader2, MoreHorizontal, Pencil, Plus, Search, Wallet, X } from "lucide-react";
import { CashRemovalModal } from "./HandoverModals";
import { ShiftsCard } from "./ShiftsCard";
import { formatCompact, formatDateTime, formatSom } from "@/lib/format";
import { RfModal } from "../RfModal";
import { Hero, PeriodSwitch, TableFoot, exportCsv, readError, usePaged } from "../xodimlar/shared";
import {
  DirectionBadge,
  LEDGER_PERIODS,
  LedgerEntryModal,
  PERIOD_TEXT,
  entryTitle,
  methodLabel,
  type LedgerBalances,
  type LedgerEntry,
  type LedgerPeriod,
} from "./shared";

type DirectionFilter = "all" | "IN" | "OUT";
type MenuState = { id: string; top?: number; bottom?: number; right: number } | null;
const MENU_HEIGHT = 96;

type Handover = {
  id: string;
  handedOverBy: string;
  receivedBy: string;
  note: string | null;
  cashAmount: number;
  cardAmount: number;
  totalAmount: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  kind: "REMOVAL" | "SHIFT";
  difference: number;
  countedCash: number | null;
  createdAt: string;
};

const HANDOVER_STATUS: Record<Handover["status"], [string, string]> = {
  PENDING: ["Kutilmoqda", "badge-warning"],
  APPROVED: ["Tasdiqlangan", "badge-success"],
  REJECTED: ["Rad etilgan", "badge-danger"],
};

/** New design -> Moliya -> Kassa: the branch's balances, cash book and cash handovers. */
export function MoliyaKassaView() {
  const [period, setPeriod] = useState<LedgerPeriod>("month");
  const [direction, setDirection] = useState<DirectionFilter>("all");
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [balances, setBalances] = useState<LedgerBalances | null>(null);
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [canDecide, setCanDecide] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LedgerEntry | null>(null);
  const [cancelTarget, setCancelTarget] = useState<LedgerEntry | null>(null);
  const [canceling, setCanceling] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuState>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ledgerRes, handoverRes] = await Promise.all([fetch(`/api/ledger?period=${period}`), fetch("/api/handovers")]);
      if (!ledgerRes.ok) throw new Error(await readError(ledgerRes));
      const ledger = await ledgerRes.json();
      setEntries(ledger.entries ?? []);
      setBalances(ledger.balances ?? null);
      const handoverData = handoverRes.ok ? await handoverRes.json() : null;
      setHandovers(handoverData?.handovers ?? []);
      setCanDecide(Boolean(handoverData?.canDecide));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ma’lumotni yuklab bo‘lmadi");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the cash book for the chosen period
    load();
  }, [load]);

  // The row menu is fixed-positioned; close it on any outside click, scroll, resize or Escape.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (direction !== "all" && entry.direction !== direction) return false;
      if (!q) return true;
      return [entryTitle(entry), entry.note ?? "", entry.category ?? "", String(entry.amount)].some((text) =>
        text.toLowerCase().includes(q)
      );
    });
  }, [entries, direction, query]);
  const paged = usePaged(visible);
  const menuEntry = menu ? entries.find((entry) => entry.id === menu.id) : null;
  const pendingHandovers = handovers.filter((h) => h.status === "PENDING").length;
  const pendingRemoval = handovers.some((h) => h.status === "PENDING" && h.kind === "REMOVAL");

  function exportRows() {
    exportCsv(
      "kassa.csv",
      ["Sana", "Turi", "Tavsif", "Izoh", "To‘lov turi", "Summa"],
      visible.map((entry) => [
        formatDateTime(entry.createdAt),
        entry.direction === "IN" ? "Kirim" : "Chiqim",
        entryTitle(entry),
        entry.note ?? "",
        methodLabel(entry),
        entry.direction === "IN" ? entry.amount : -entry.amount,
      ])
    );
  }

  async function confirmCancel() {
    if (!cancelTarget?.sale) return;
    setCanceling(true);
    const res = await fetch(`/api/sales/${cancelTarget.sale.id}/cancel`, { method: "POST" });
    setCanceling(false);
    if (!res.ok) {
      setActionError(await readError(res));
      setCancelTarget(null);
      return;
    }
    setCancelTarget(null);
    load();
  }

  async function decide(handover: Handover, status: "APPROVED" | "REJECTED") {
    setDecidingId(handover.id);
    setActionError("");
    const res = await fetch(`/api/handovers/${handover.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setDecidingId(null);
    if (!res.ok) setActionError(await readError(res));
    // Reload either way: a refusal usually means the list on screen is out of date.
    load();
  }

  return (
    <div className="sv-page mo-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Kassa</h1>
          <p className="t-body-sm">
            Naqd va karta qoldig‘i, pul harakatlari · {PERIOD_TEXT[period]}
            {loading && <Loader2 className="ic mo-spin" size={14} aria-label="Yuklanmoqda" />}
          </p>
        </div>
        <div className="acts">
          <button type="button" className="btn btn-secondary btn-lg" onClick={() => setHandoverOpen(true)}>
            <HandCoins className="ic" size={18} />
            Kassadan pul olish
          </button>
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setFormOpen(true)}>
            <Plus className="ic" size={18} />
            Kirim / chiqim
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger sv-error">{error}</div>}

      <div className="sv-kpis">
        <Hero
          tone="primary"
          label="Kassa qoldig‘i"
          value={formatCompact(balances?.kassa ?? 0)}
          unit="UZS"
          foot="Naqd va karta, hozirgi holat"
        />
        <Hero tone="success" label="Naqd" value={formatCompact(balances?.cash ?? 0)} unit="UZS" foot="Kassada bo‘lishi kerak" />
        <Hero tone="info" label="Karta" value={formatCompact(balances?.card ?? 0)} unit="UZS" foot="Kartaga tushgan pul" />
        <Hero
          tone="brand"
          label="Davr bo‘yicha"
          value={formatCompact((balances?.totalIn ?? 0) - (balances?.totalOut ?? 0))}
          unit="UZS"
          foot={`Kirim ${formatCompact(balances?.totalIn ?? 0)} · Chiqim ${formatCompact(balances?.totalOut ?? 0)}`}
        />
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar mo-bar">
          <div className="control control-soft control-lg sv-search">
            <Search className="ic" size={16} />
            <input
              placeholder="Mijoz, toifa, izoh yoki summa"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                paged.setPage(1);
              }}
              aria-label="Pul harakatlarini qidirish"
            />
          </div>
          <PeriodSwitch
            value={period}
            onChange={(next) => {
              setPeriod(next);
              paged.setPage(1);
            }}
            options={LEDGER_PERIODS}
            ariaLabel="Davr"
          />
          <PeriodSwitch
            value={direction}
            onChange={(next) => {
              setDirection(next);
              paged.setPage(1);
            }}
            options={[
              ["all", "Barchasi"],
              ["IN", "Kirim"],
              ["OUT", "Chiqim"],
            ]}
            ariaLabel="Turi"
          />
        </div>

        {actionError && <div className="alert alert-danger sv-error">{actionError}</div>}

        {!loading && visible.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <Wallet className="ic" size={28} />
            </span>
            <h4>Pul harakati topilmadi</h4>
            <p>{entries.length ? "Qidiruv yoki filtrni o‘zgartirib ko‘ring." : "Bu davrda kassada harakat bo‘lmagan."}</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Sana</th>
                  <th>Turi</th>
                  <th>Tavsif</th>
                  <th>To‘lov turi</th>
                  <th className="r">Summa</th>
                  <th className="yb-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((entry) => {
                  const canceled = !!entry.sale?.canceled;
                  const actionable = !entry.sale || (entry.direction === "IN" && !canceled);
                  return (
                    <tr key={entry.id} className={canceled ? "mo-row-muted" : undefined}>
                      <td className="mono">{formatDateTime(entry.createdAt)}</td>
                      <td>
                        <DirectionBadge direction={entry.direction} />
                      </td>
                      <td>
                        <div className="sv-cell">
                          <b className="rf-ellipsis">
                            {entryTitle(entry)}
                            {canceled && <span className="badge badge-sm badge-danger xd-inline-badge">Bekor qilingan</span>}
                          </b>
                          {entry.note && <span className="rf-ellipsis">{entry.note}</span>}
                        </div>
                      </td>
                      <td>{methodLabel(entry)}</td>
                      <td className={`r mono strong ${entry.direction === "IN" ? "mo-in" : "mo-out"}`}>
                        {entry.direction === "IN" ? "+" : "−"}
                        {formatSom(entry.amount)}
                      </td>
                      <td className="yb-col-act r">
                        {actionable && (
                          <button
                            type="button"
                            className="row-act"
                            aria-label={`${entryTitle(entry)}: amallar`}
                            aria-haspopup="menu"
                            aria-expanded={menu?.id === entry.id}
                            onClick={(event) => {
                              event.stopPropagation();
                              const rect = event.currentTarget.getBoundingClientRect();
                              const right = window.innerWidth - rect.right;
                              const below = window.innerHeight - rect.bottom;
                              setMenu(
                                menu?.id === entry.id
                                  ? null
                                  : below >= MENU_HEIGHT || below >= rect.top
                                    ? { id: entry.id, top: rect.bottom + 4, right }
                                    : { id: entry.id, bottom: window.innerHeight - rect.top + 4, right }
                              );
                            }}
                          >
                            <MoreHorizontal className="ic" size={18} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <TableFoot paged={paged} noun="harakat" onExport={exportRows} />
      </div>

      <ShiftsCard version={balances} onChanged={load} />

      <div className="card mo-card">
        <div className="mo-card-h">
          <div>
            <h2 className="t-h3">Pul olish va smena farqlari</h2>
            <span className="t-caption">
              Olingan pul va smena farqi tasdiqlangach kassa qoldig‘iga yoziladi
              {pendingHandovers > 0 ? ` · ${pendingHandovers} ta kutilmoqda${canDecide ? "" : " (administrator tasdiqlaydi)"}` : ""}
            </span>
          </div>
        </div>
        {handovers.length === 0 ? (
          <p className="t-body-sm mo-empty">Hali yozuv yo‘q.</p>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Sana</th>
                  <th>Turi</th>
                  <th>Kimdan → kimga</th>
                  <th className="r">Summa</th>
                  <th>Holat</th>
                  <th className="r" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {handovers.map((h) => (
                  <tr key={h.id}>
                    <td className="mono">{formatDateTime(h.createdAt)}</td>
                    <td>{h.kind === "SHIFT" ? "Smena farqi" : "Pul olish"}</td>
                    <td>
                      <div className="sv-cell">
                        <b className="rf-ellipsis">
                          {h.handedOverBy} → {h.receivedBy}
                        </b>
                        {h.note && <span className="rf-ellipsis">{h.note}</span>}
                      </div>
                    </td>
                    <td className="r">
                      <div className="sv-cell sv-amount">
                        <b className="mono">{formatSom(h.kind === "SHIFT" ? (h.countedCash ?? 0) : h.cashAmount)}</b>
                        {h.kind === "SHIFT" &&
                          (h.difference === 0 ? (
                            <span>Farq yo‘q</span>
                          ) : (
                            <span className={h.difference < 0 ? "mo-short" : "mo-over"}>
                              {h.difference < 0 ? "Kamomad −" : "Ortiqcha +"}
                              {formatSom(Math.abs(h.difference))}
                            </span>
                          ))}
                        {h.kind === "REMOVAL" && h.cardAmount > 0 && <span>karta {formatSom(h.cardAmount)}</span>}
                      </div>
                    </td>
                    <td>
                      <span className={`badge badge-sm ${HANDOVER_STATUS[h.status][1]}`}>{HANDOVER_STATUS[h.status][0]}</span>
                    </td>
                    <td className="r">
                      {h.status === "PENDING" && canDecide && (
                        <div className="mo-decide">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={decidingId === h.id}
                            onClick={() => decide(h, "REJECTED")}
                          >
                            <X className="ic" size={14} />
                            Rad etish
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={decidingId === h.id}
                            onClick={() => decide(h, "APPROVED")}
                          >
                            <Check className="ic" size={14} />
                            Tasdiqlash
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {menu && menuEntry && (
        <div
          className="menu xd-menu"
          role="menu"
          style={{ top: menu.top, bottom: menu.bottom, right: menu.right }}
          onClick={(event) => event.stopPropagation()}
        >
          {menuEntry.sale ? (
            <button
              type="button"
              role="menuitem"
              className="menu-item is-danger"
              onClick={() => {
                setMenu(null);
                setActionError("");
                setCancelTarget(menuEntry);
              }}
            >
              <Ban className="ic" size={16} />
              Savdoni bekor qilish
            </button>
          ) : (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setMenu(null);
                setEditing(menuEntry);
              }}
            >
              <Pencil className="ic" size={16} />
              Tahrirlash
            </button>
          )}
        </div>
      )}

      <LedgerEntryModal open={formOpen} onClose={() => setFormOpen(false)} onSaved={load} />
      <LedgerEntryModal open={!!editing} entry={editing} onClose={() => setEditing(null)} onSaved={load} />
      {handoverOpen && (
        <CashRemovalModal
          cash={balances?.cash ?? 0}
          hasPending={pendingRemoval}
          onClose={() => setHandoverOpen(false)}
          onSaved={load}
        />
      )}

      <RfModal
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        busy={canceling}
        width={440}
        title="Savdoni bekor qilasizmi?"
        description={
          cancelTarget
            ? `${entryTitle(cancelTarget)} · ${formatSom(cancelTarget.amount)}. Tovarlar omborga qaytadi, pul kassadan chiqim qilinadi.`
            : undefined
        }
        icon={<Ban className="ic" size={20} />}
        iconTone="danger"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setCancelTarget(null)} disabled={canceling}>
              Yopish
            </button>
            <button
              type="button"
              className={`btn btn-danger${canceling ? " is-loading" : ""}`}
              onClick={confirmCancel}
              disabled={canceling}
            >
              Bekor qilish
            </button>
          </>
        }
      >
        <p className="t-body-sm">Bu amalni ortga qaytarib bo‘lmaydi.</p>
      </RfModal>
    </div>
  );
}
