"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  History,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  UserRound,
} from "lucide-react";
import { RfModal } from "../RfModal";
import { CustomerFormModal } from "./CustomerFormModal";
import { CustomerHistoryModal } from "./CustomerHistoryModal";
import { SegmentBadge, readError } from "./shared";
import { Hero } from "../xodimlar/shared";
import "../sotuvlar.css";
import "../xodimlar/xodimlar.css";
import "../installments.css";
import { formatCompact, formatNumber, formatSom } from "@/lib/format";
import { tierFor, type LoyaltyTier } from "@/lib/customerSegments";
import type { NdCustomerRow, SegmentRef } from "@/lib/customerRows";

type StatusFilter = "all" | "debtors" | "paid" | "dueSoon";
type SortKey = "name-asc" | "name-desc" | "orders-desc" | "spent-desc" | "debt-desc" | "recent";

const SORT_OPTIONS: [SortKey, string][] = [
  ["name-asc", "Ism: A → Z"],
  ["name-desc", "Ism: Z → A"],
  ["spent-desc", "Xaridlar: ko‘pdan kamga"],
  ["orders-desc", "Buyurtmalar: ko‘pdan kamga"],
  ["debt-desc", "Qarz: ko‘pdan kamga"],
  ["recent", "Oxirgi xarid: yangilari"],
];

export function BarchaMijozlarView({
  customers,
  groups,
  tags,
  tiers,
  initialGroup = "",
  initialTag = "",
}: {
  customers: NdCustomerRow[];
  groups: SegmentRef[];
  tags: SegmentRef[];
  /** Loyalty tiers when the program is on, else null. */
  tiers: LoyaltyTier[] | null;
  initialGroup?: string;
  initialTag?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [groupFilter, setGroupFilter] = useState(initialGroup);
  const [tagFilter, setTagFilter] = useState(initialTag);
  const [sortKey, setSortKey] = useState<SortKey>("name-asc");

  const [formTarget, setFormTarget] = useState<NdCustomerRow | "new" | null>(null);
  const [historyTarget, setHistoryTarget] = useState<NdCustomerRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NdCustomerRow | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const stats = useMemo(() => {
    const debtors = customers.filter((c) => c.debt > 0);
    return {
      total: customers.length,
      debtors: debtors.length,
      totalDebt: debtors.reduce((sum, c) => sum + c.debt, 0),
      dueSoon: customers.filter((c) => c.dueSoon).length,
      overdue: customers.filter((c) => c.overdue).length,
    };
  }, [customers]);

  const statusCounts: Record<StatusFilter, number> = {
    all: stats.total,
    debtors: stats.debtors,
    paid: stats.total - stats.debtors,
    dueSoon: stats.dueSoon,
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (status === "debtors" && c.debt <= 0) return false;
      if (status === "paid" && c.debt > 0) return false;
      if (status === "dueSoon" && !c.dueSoon) return false;
      if (groupFilter === "none" ? c.group : groupFilter && c.group?.id !== groupFilter) return false;
      if (tagFilter && !c.tags.some((t) => t.id === tagFilter)) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.phone?.toLowerCase().includes(q)) return false;
      return true;
    });
    list.sort((a, b) => {
      switch (sortKey) {
        case "name-desc":
          return b.name.localeCompare(a.name);
        case "orders-desc":
          return b.ordersCount - a.ordersCount;
        case "spent-desc":
          return b.totalSpent - a.totalSpent;
        case "debt-desc":
          return b.debt - a.debt;
        case "recent":
          return (b.lastPurchaseAt ?? "").localeCompare(a.lastPurchaseAt ?? "");
        default:
          return a.name.localeCompare(b.name);
      }
    });
    return list;
  }, [customers, status, groupFilter, tagFilter, query, sortKey]);

  const anyFilter = !!(query || groupFilter || tagFilter || status !== "all");

  function resetFilters() {
    setQuery("");
    setGroupFilter("");
    setTagFilter("");
    setStatus("all");
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError("");
    const res = await fetch(`/api/customers/${deleteTarget.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!res.ok) {
      setDeleteError(await readError(res));
      return;
    }
    setDeleteTarget(null);
    router.refresh();
  }

  const showSegments = customers.some((c) => c.group || c.tags.length > 0 || (tiers && tierFor(tiers, c.totalSpent)));

  return (
    <div className="sv-page xd-page">
      <div className="sv-kpis ins-kpis">
        <Hero tone="primary" label="Jami mijozlar" value={formatNumber(stats.total)} unit="ta" />
        <Hero
          tone="secondary"
          label="Qarzdorlar"
          value={formatNumber(stats.debtors)}
          unit="ta"
          foot={stats.overdue > 0 ? `${stats.overdue} tasida muddat o‘tgan` : undefined}
        />
        <Hero tone="danger" label="Jami qarz" value={formatCompact(stats.totalDebt)} unit="UZS" />
        <Hero tone="info" label="Muddati yaqin" value={formatNumber(stats.dueSoon)} unit="ta" foot="3 kun ichida" />
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar ins-tabs mj-bar">
          <div className="seg" role="tablist" aria-label="Holat bo‘yicha">
            {(
              [
                ["all", "Hammasi"],
                ["debtors", "Qarzdorlar"],
                ["paid", "Qarzi yo‘q"],
                ["dueSoon", "Muddati yaqin"],
              ] as [StatusFilter, string][]
            ).map(([key, label]) => (
              <button type="button" key={key} role="tab" aria-selected={status === key} className={status === key ? "is-active" : ""} onClick={() => setStatus(key)}>
                {label} · {statusCounts[key]}
              </button>
            ))}
          </div>
          <label className="control control-soft control-lg sv-search xd-search">
            <Search size={24} strokeWidth={1.6} aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ism, telefon" aria-label="Mijoz qidirish" />
          </label>
          {groups.length > 0 && (
            <div className="control control-soft control-lg rfm-select mj-filter">
              <select aria-label="Guruh bo‘yicha" value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}>
                <option value="">Barcha guruhlar</option>
                <option value="none">Guruhsiz</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="ic" size={16} />
            </div>
          )}
          {tags.length > 0 && (
            <div className="control control-soft control-lg rfm-select mj-filter">
              <select aria-label="Teg bo‘yicha" value={tagFilter} onChange={(event) => setTagFilter(event.target.value)}>
                <option value="">Barcha teglar</option>
                {tags.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="ic" size={16} />
            </div>
          )}
          <div className="control control-soft control-lg rfm-select mj-filter">
            <select aria-label="Tartiblash" value={sortKey} onChange={(event) => setSortKey(event.target.value as SortKey)}>
              {SORT_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown className="ic" size={16} />
          </div>
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setFormTarget("new")}>
            <Plus className="ic" size={18} />
            Mijoz qo‘shish
          </button>
        </div>

        {visible.length === 0 ? (
          <div className="empty xd-empty">
            <svg className="xd-empty-outline" aria-hidden="true">
              <rect />
            </svg>
            <UserRound className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />
            {customers.length === 0 ? (
              <>
                <h4>Hali mijoz yo‘q</h4>
                <p>“Mijoz qo‘shish” tugmasi yoki “Yangi sotuv” sahifasi orqali qo‘shiladi.</p>
              </>
            ) : (
              <>
                <h4>Mijoz topilmadi</h4>
                <p>Tanlangan filtrlar bo‘yicha hech narsa topilmadi.</p>
                {anyFilter && (
                  <button type="button" className="btn btn-outline" onClick={resetFilters}>
                    Filtrlarni tozalash
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Mijoz</th>
                  {showSegments && <th className="mj-col-hide-m">Guruh va teglar</th>}
                  <th className="mj-col-hide-m">Manzil</th>
                  <th className="r">Buyurtmalar</th>
                  <th className="r">Jami xaridlar</th>
                  <th className="r">Qarzi</th>
                  <th className="r">
                    <span className="sr">Amallar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => {
                  const tier = tiers ? tierFor(tiers, c.totalSpent) : null;
                  return (
                    <tr
                      key={c.id}
                      tabIndex={0}
                      style={{ cursor: "pointer" }}
                      onClick={() => setHistoryTarget(c)}
                      onKeyDown={(event) => event.key === "Enter" && event.target === event.currentTarget && setHistoryTarget(c)}
                    >
                      <td>
                        <div className="sv-cell">
                          <b>{c.name}</b>
                          <span>
                            {c.phone ?? "Telefon yo‘q"}
                            {c.fromTelegram && (
                              <>
                                {" · "}
                                <span className="mj-tg" title="Telegram bot orqali ro‘yxatdan o‘tgan">
                                  <Send className="ic" size={11} />
                                  Telegram
                                </span>
                              </>
                            )}
                          </span>
                        </div>
                      </td>
                      {showSegments && (
                        <td className="mj-col-hide-m">
                          <div className="mj-segs">
                            {c.group && <SegmentBadge kind="group" name={c.group.name} color={c.group.color} small />}
                            {c.tags.map((t) => (
                              <SegmentBadge key={t.id} name={t.name} color={t.color} small />
                            ))}
                            {tier && (
                              <span className={`badge badge-sm badge-outline mj-tierbadge mj-c-${tier.color}`} title="Sodiqlik darajasi">
                                ★ {tier.name}
                              </span>
                            )}
                          </div>
                        </td>
                      )}
                      <td className="mj-col-hide-m">
                        <div className="mj-addr" title={c.address ?? undefined}>
                          {c.address || <span className="mj-muted">—</span>}
                        </div>
                      </td>
                      <td className="r mono">{c.ordersCount}</td>
                      <td className="r mono" style={{ whiteSpace: "nowrap" }}>
                        {formatSom(c.totalSpent)}
                      </td>
                      <td className="r">
                        {c.debt > 0 ? (
                          <div className="sv-cell">
                            <b className="mono">{formatSom(c.debt)}</b>
                            {(c.overdue || c.dueSoon) && (
                              <span className={c.overdue ? "mj-late" : ""}>{c.overdue ? "Muddati o‘tgan" : "Muddati yaqin"}</span>
                            )}
                          </div>
                        ) : (
                          <span className="mj-muted">—</span>
                        )}
                      </td>
                      <td className="r">
                        <div className="mj-acts" onClick={(event) => event.stopPropagation()}>
                          <button type="button" className="row-act" onClick={() => setHistoryTarget(c)} aria-label={`${c.name}: xaridlar tarixi`} title="Xaridlar tarixi">
                            <History className="ic" size={16} />
                          </button>
                          <button type="button" className="row-act" onClick={() => setFormTarget(c)} aria-label={`${c.name}: tahrirlash`} title="Tahrirlash">
                            <Pencil className="ic" size={16} />
                          </button>
                          <button
                            type="button"
                            className="row-act mj-danger"
                            onClick={() => {
                              setDeleteError("");
                              setDeleteTarget(c);
                            }}
                            aria-label={`${c.name}: o‘chirish`}
                            title="O‘chirish"
                          >
                            <Trash2 className="ic" size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {visible.length > 0 && (
          <div className="sv-foot">
            <span className="t-caption">
              {visible.length === customers.length ? `${customers.length} ta mijoz` : `${visible.length} / ${customers.length} ta mijoz`}
            </span>
          </div>
        )}
      </div>

      {formTarget && (
        <CustomerFormModal
          customer={formTarget === "new" ? null : formTarget}
          groups={groups}
          tags={tags}
          onClose={() => setFormTarget(null)}
          onSaved={() => router.refresh()}
        />
      )}

      {historyTarget && <CustomerHistoryModal customer={historyTarget} onClose={() => setHistoryTarget(null)} />}

      <RfModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        busy={deleting}
        width={440}
        title="Mijozni o‘chirasizmi?"
        icon={<Trash2 className="ic" size={20} />}
        iconTone="danger"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Bekor qilish
            </button>
            <button
              type="button"
              className={`btn btn-danger${deleting ? " is-loading" : ""}`}
              onClick={confirmDelete}
              disabled={deleting}
            >
              O‘chirish
            </button>
          </>
        }
      >
        {deleteTarget && (
          <div className="mj-confirm">
            <p className="t-body-sm">
              «{deleteTarget.name}» o‘chiriladi. Sotuvlarda ishlatilgan mijozni o‘chirib bo‘lmaydi. Bu amalni ortga
              qaytarib bo‘lmaydi.
            </p>
            {deleteError && (
              <div className="alert mj-alert" role="alert">
                <p>{deleteError}</p>
              </div>
            )}
          </div>
        )}
      </RfModal>
    </div>
  );
}
