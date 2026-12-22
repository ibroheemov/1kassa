"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ban, ChevronDown, MoreHorizontal, Pencil, Plus, Search, Wallet } from "lucide-react";
import { formatCompact, formatDateTime, formatSom } from "@/lib/format";
import { RfField, RfModal } from "../RfModal";
import { GroupedInput } from "../GroupedInput";
import { BALANCE_FIX_CATEGORY } from "@/lib/balanceFix";
import { Hero, HeroCardsIcon, TableFoot, exportCsv, readError, useKpiToggle, usePaged } from "../xodimlar/shared";
import {
  DirectionBadge,
  LEDGER_PERIODS,
  LedgerEntryModal,
  entryTitle,
  methodLabel,
  type LedgerBalances,
  type LedgerEntry,
  type LedgerPeriod,
} from "./shared";

type DirectionFilter = "all" | "IN" | "OUT";
// Where the money came from: a sale, or an entry added by hand (expenses, extra income, supplier payments...).
type SourceFilter = "all" | "sale" | "manual";
type MenuState = { id: string; top?: number; bottom?: number; right: number } | null;
const MENU_HEIGHT = 96;

/** New design -> Moliya -> Kirim/Chiqim: the branch's balances and cash book. */
/** `canAdjust`: the owner may set the Naqd and Karta balances to what is really there. */
export function MoliyaKassaView({ canAdjust = false }: { canAdjust?: boolean }) {
  const [period, setPeriod] = useState<LedgerPeriod>("month");
  const [direction, setDirection] = useState<DirectionFilter>("all");
  const [source, setSource] = useState<SourceFilter>("all");
  const { hidden: kpisHidden, setHidden: setKpisHidden, ref: kpisRef } = useKpiToggle("savdo_kirimchiqim_kpis_hidden");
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
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [balances, setBalances] = useState<LedgerBalances | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LedgerEntry | null>(null);
  const [adjusting, setAdjusting] = useState<"CASH" | "CARD" | null>(null);
  const [cancelTarget, setCancelTarget] = useState<LedgerEntry | null>(null);
  const [canceling, setCanceling] = useState(false);
  const [menu, setMenu] = useState<MenuState>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const ledgerRes = await fetch(`/api/ledger?period=${period}`);
      if (!ledgerRes.ok) throw new Error(await readError(ledgerRes));
      const ledger = await ledgerRes.json();
      setEntries(ledger.entries ?? []);
      setBalances(ledger.balances ?? null);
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
      if (source === "sale" && !entry.sale) return false;
      if (source === "manual" && entry.sale) return false;
      if (!q) return true;
      return [entryTitle(entry), entry.note ?? "", entry.category ?? "", String(entry.amount)].some((text) =>
        text.toLowerCase().includes(q)
      );
    });
  }, [entries, direction, source, query]);
  const paged = usePaged(visible);
  const menuEntry = menu ? entries.find((entry) => entry.id === menu.id) : null;
  const filterGroups = [
    { title: "Davr", value: period, set: (v: string) => setPeriod(v as LedgerPeriod), options: LEDGER_PERIODS as [string, string][] },
    {
      title: "Turi",
      value: direction,
      set: (v: string) => setDirection(v as DirectionFilter),
      options: [["all", "Barchasi"], ["IN", "Kirim"], ["OUT", "Chiqim"]] as [string, string][],
    },
    {
      title: "Manba",
      value: source,
      set: (v: string) => setSource(v as SourceFilter),
      options: [["all", "Hammasi"], ["sale", "Savdo"], ["manual", "Qo‘shilgan"]] as [string, string][],
    },
  ];
  const filterLabel = [
    LEDGER_PERIODS.find(([key]) => key === period)?.[1] ?? "",
    direction !== "all" ? (direction === "IN" ? "Kirim" : "Chiqim") : "",
    source !== "all" ? (source === "sale" ? "Savdo" : "Qo‘shilgan") : "",
  ]
    .filter(Boolean)
    .join(" · ");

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

  return (
    <div className="sv-page xd-page mo-page">
      <div ref={kpisRef} id="mo-kpis" className={`xd-kpis${kpisHidden ? " is-hidden" : ""}`} inert={kpisHidden}>
        <div className="xd-kpis-inner">
          <div className="sv-kpis">
            <Hero tone="primary" label="Jami pul" value={formatCompact(balances?.kassa ?? 0)} unit="UZS" foot="Naqd + karta" />
            <Hero
              tone="secondary"
              label="Naqd"
              value={formatCompact(balances?.cash ?? 0)}
              unit="UZS"
              foot="Kassadagi pul"
              action={canAdjust && <AdjustButton label="Naqd qoldiqni o‘zgartirish" onClick={() => setAdjusting("CASH")} />}
            />
            <Hero
              tone="info"
              label="Karta"
              value={formatCompact(balances?.card ?? 0)}
              unit="UZS"
              foot="Kartaga tushgan pul"
              action={canAdjust && <AdjustButton label="Karta qoldig‘ini o‘zgartirish" onClick={() => setAdjusting("CARD")} />}
            />
          </div>
        </div>
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <label className="control control-soft control-lg sv-search xd-search">
            <Search size={24} strokeWidth={1.6} aria-hidden="true" />
            <input
              placeholder="Mijoz, toifa, izoh yoki summa"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                paged.setPage(1);
              }}
              aria-label="Pul harakatlarini qidirish"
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
                {filterGroups.map((group) => (
                  <div className="sv-filter-group" key={group.title}>
                    <span className="sv-filter-title">{group.title}</span>
                    <div className="sv-filter-opts">
                      {group.options.map(([value, label]) => (
                        <button
                          type="button"
                          key={value}
                          className={group.value === value ? "is-active" : ""}
                          onClick={() => {
                            group.set(value);
                            paged.setPage(1);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {(direction !== "all" || source !== "all") && (
                  <button
                    type="button"
                    className="sv-filter-clear"
                    onClick={() => {
                      setDirection("all");
                      setSource("all");
                      paged.setPage(1);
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
            aria-controls="mo-kpis"
            aria-label={kpisHidden ? "Kartalarni ko‘rsatish" : "Kartalarni yashirish"}
          >
            <HeroCardsIcon open={!kpisHidden} size={42} />
            <span className="xd-tool-tip" aria-hidden="true">
              {kpisHidden ? "Kartalarni ko‘rsatish" : "Kartalarni yashirish"}
            </span>
          </button>
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setFormOpen(true)}>
            <Plus className="ic" size={18} />
            Kirim / chiqim
          </button>
        </div>

        {error && <div className="alert alert-danger sv-error">{error}</div>}
        {actionError && <div className="alert alert-danger sv-error">{actionError}</div>}

        {!loading && visible.length === 0 ? (
          <div className="empty xd-empty">
            <svg className="xd-empty-outline" aria-hidden="true">
              <rect />
            </svg>
            <Wallet className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />
            <h4>Pul harakati topilmadi</h4>
            <p>{entries.length ? "Qidiruv yoki filtrni o‘zgartirib ko‘ring." : "Bu davrda kassada harakat bo‘lmagan."}</p>
          </div>
        ) : (
          <div className={`tbl-wrap${loading ? " sv-loading" : ""}`}>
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
                  // A balance correction is fixed with a new one from the card, not edited.
                  const actionable =
                    entry.category !== BALANCE_FIX_CATEGORY && (!entry.sale || (entry.direction === "IN" && !canceled));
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
                            {entry.isPrincipal && <span className="badge badge-sm badge-outline xd-inline-badge">Xarajat emas</span>}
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
      {adjusting && (
        <BalanceModal
          method={adjusting}
          current={(adjusting === "CARD" ? balances?.card : balances?.cash) ?? 0}
          onClose={() => setAdjusting(null)}
          onSaved={() => {
            setAdjusting(null);
            load();
          }}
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

function AdjustButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="sv-hero-btn" onClick={onClick} aria-label={label} title={label}>
      <Pencil size={16} />
    </button>
  );
}

/**
 * Sets the Naqd or Karta balance to what is really there. The difference is saved as a "Qoldiq tuzatish" entry: it
 * changes the balance only, never income, expense or profit.
 */
function BalanceModal({
  method,
  current,
  onClose,
  onSaved,
}: {
  method: "CASH" | "CARD";
  current: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState(String(Math.max(0, current)));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const cash = method === "CASH";
  const target = Number(amount || 0);
  const diff = target - current;

  async function save() {
    if (amount === "" || !Number.isFinite(target) || target < 0) return setError("Summani kiriting");
    setSaving(true);
    setError("");
    const res = await fetch("/api/ledger/balance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method, amount: target, note }),
    });
    setSaving(false);
    if (!res.ok) return setError(await readError(res));
    onSaved();
  }

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      width={480}
      title={cash ? "Kassadagi naqd pulni o‘zgartirish" : "Kartadagi pulni o‘zgartirish"}
      description={cash ? "Kassada haqiqatda qancha naqd pul bo‘lsa, shuni kiriting." : "Kartada haqiqatda qancha pul bo‘lsa, shuni kiriting."}
      icon={<Wallet className="ic" size={20} />}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving || diff === 0}>
            Saqlash
          </button>
        </>
      }
    >
      <div className="xd-summary">
        <div>
          <span>Hozir tizimda</span>
          <b className={current < 0 ? "xd-neg" : undefined}>{formatSom(current)}</b>
        </div>
        <div>
          <span>Farq</span>
          <b className={diff > 0 ? "xd-pos" : diff < 0 ? "xd-neg" : undefined}>
            {diff > 0 ? "+" : diff < 0 ? "−" : ""}
            {formatSom(Math.abs(diff))}
          </b>
        </div>
      </div>
      <RfField label="Yangi qoldiq" required>
        <span className="control">
          <GroupedInput value={amount} onChange={setAmount} autoFocus />
          <span className="addon">so‘m</span>
        </span>
      </RfField>
      <RfField label="Izoh" optional>
        <span className="control">
          <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Masalan: kun boshidagi pul" />
        </span>
      </RfField>
      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
      <p className="xd-note">
        Farq Kirim/Chiqim ro‘yxatiga “{BALANCE_FIX_CATEGORY}” bo‘lib yoziladi. U kirim, xarajat yoki foyda hisoblanmaydi.
      </p>
    </RfModal>
  );
}
