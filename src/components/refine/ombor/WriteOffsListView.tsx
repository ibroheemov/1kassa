"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Filter, PackageMinus, Plus, Trash2, XCircle } from "lucide-react";
import toast from "@/lib/i18n/toast";
import { totalCells, totalOf, totalParts, totalText } from "@/lib/units";
import { formatCompact, formatDate, formatNumber, formatSom } from "@/lib/format";
import {
  WRITE_OFF_REASONS,
  WRITE_OFF_REASON_LABEL,
  defaultWriteOffName,
  type WriteOffRow,
  type WriteOffStatusValue,
} from "@/lib/writeOff";
import { RfField, RfModal, RfSelect } from "../RfModal";
import { Hero, TableFoot, exportCsv, usePaged } from "../xodimlar/shared";
import { CardsToggle, EmptyState, HeroRow, RowMenu, ToolBtn, ToolSearch, useCardsHidden } from "./OmborChrome";
import "../ombor.css";
import "./inventarizatsiya.css";

type BranchOption = { id: string; name: string };

export function writeOffStatusBadge(status: WriteOffStatusValue) {
  if (status === "COMPLETED")
    return (
      <span className="badge badge-success">
        <span className="bd" />
        Yakunlangan
      </span>
    );
  if (status === "CANCELED")
    return (
      <span className="badge badge-danger">
        <span className="bd" />
        Rad etilgan
      </span>
    );
  return (
    <span className="badge badge-info">
      <span className="bd" />
      Yangi
    </span>
  );
}

/** New design -> Ombor -> Hisobdan chiqarish: write-off documents, in the Xodimlar look. */
export function WriteOffsListView({
  initialWriteOffs,
  branches,
  activeBranchId,
}: {
  initialWriteOffs: WriteOffRow[];
  branches: BranchOption[];
  activeBranchId: string | null;
}) {
  const router = useRouter();
  const [writeOffs, setWriteOffs] = useState(initialWriteOffs);
  const [cardsHidden, toggleCards] = useCardsHidden("hisobdan-chiqarish");
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [reasonFilter, setReasonFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newBranchId, setNewBranchId] = useState("");
  const [newReason, setNewReason] = useState<string>("DAMAGED");
  const [newComment, setNewComment] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const [cancelTarget, setCancelTarget] = useState<WriteOffRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WriteOffRow | null>(null);
  const [acting, setActing] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return writeOffs.filter((w) => {
      if (q && !(w.code.includes(q) || w.name.toLowerCase().includes(q) || w.branchName.toLowerCase().includes(q))) {
        return false;
      }
      if (statusFilter && w.status !== statusFilter) return false;
      if (reasonFilter && w.reason !== reasonFilter) return false;
      if (branchFilter && w.branchId !== branchFilter) return false;
      if (fromDate && new Date(w.createdAt) < new Date(`${fromDate}T00:00:00`)) return false;
      if (toDate && new Date(w.createdAt) > new Date(`${toDate}T23:59:59`)) return false;
      return true;
    });
  }, [writeOffs, query, statusFilter, reasonFilter, branchFilter, fromDate, toDate]);
  const paged = usePaged(filtered);

  const totals = useMemo(() => {
    const done = writeOffs.filter((w) => w.status === "COMPLETED");
    return {
      count: writeOffs.length,
      fresh: writeOffs.filter((w) => w.status === "NEW").length,
      done: done.length,
      goods: totalParts(totalOf(done.flatMap((w) => w.goods))),
      cost: done.reduce((s, w) => s + w.totalCost, 0),
      sale: done.reduce((s, w) => s + w.totalSale, 0),
    };
  }, [writeOffs]);

  const filterCount = [statusFilter, reasonFilter, branchFilter, fromDate, toDate].filter(Boolean).length;

  function resetFilters() {
    setStatusFilter("");
    setReasonFilter("");
    setBranchFilter("");
    setFromDate("");
    setToDate("");
    paged.setPage(1);
  }

  async function refreshList() {
    const res = await fetch("/api/write-offs");
    if (res.ok) setWriteOffs((await res.json()).writeOffs ?? []);
    router.refresh();
  }

  function openCreate() {
    setNewName(defaultWriteOffName());
    setNewBranchId(activeBranchId ?? branches[0]?.id ?? "");
    setNewReason("DAMAGED");
    setNewComment("");
    setCreateError("");
    setCreateOpen(true);
  }

  async function submitCreate() {
    if (!newBranchId) {
      setCreateError("Filialni tanlang");
      return;
    }
    setCreating(true);
    setCreateError("");
    const res = await fetch("/api/write-offs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName, branchId: newBranchId, reason: newReason, comment: newComment }),
    });
    const data = await res.json().catch(() => ({}));
    setCreating(false);
    if (!res.ok) {
      setCreateError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setCreateOpen(false);
    router.push(`/admin/ombor/hisobdan-chiqarish/${data.id}`);
  }

  async function confirmCancel() {
    if (!cancelTarget) return;
    setActing(true);
    const res = await fetch(`/api/write-offs/${cancelTarget.id}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel" }),
    });
    const data = await res.json().catch(() => ({}));
    setActing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    toast.success("Hujjat rad etildi");
    setCancelTarget(null);
    await refreshList();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setActing(true);
    const res = await fetch(`/api/write-offs/${deleteTarget.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setActing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    toast.success("Hujjat o‘chirildi");
    setDeleteTarget(null);
    await refreshList();
  }

  function exportRows() {
    exportCsv(
      "hisobdan-chiqarish.csv",
      ["ID", "Nomi", "Sabab", "Filial", "Miqdor", "Birlik", "Tan narxda", "Sotuv narxida", "Holat", "Sana", "Yaratdi", "Yakunladi"],
      filtered.map((w) => [
        w.code,
        w.name,
        WRITE_OFF_REASON_LABEL[w.reason],
        w.branchName,
        ...totalCells(totalOf(w.goods)),
        w.totalCost,
        w.totalSale,
        w.status === "COMPLETED" ? "Yakunlangan" : w.status === "CANCELED" ? "Rad etilgan" : "Yangi",
        formatDate(w.createdAt),
        w.createdByName,
        w.completedByName ?? "",
      ]),
    );
  }

  const open = (w: WriteOffRow) => router.push(`/admin/ombor/hisobdan-chiqarish/${w.id}`);

  return (
    <div className="sv-page xd-page inv-page">
      <HeroRow id="wo-kpis" hidden={cardsHidden}>
        <Hero tone="primary" label="Hujjatlar" value={formatNumber(totals.count)} unit="ta" foot={`${totals.fresh} tasi yangi`} />
        <Hero tone="info" label="Hisobdan chiqarilgan" value={totals.goods[0]} unit={totals.goods[1]} foot={`${totals.done} ta yakunlangan hujjat`} />
        <Hero tone="secondary" label="Tan narxda" value={formatCompact(totals.cost)} unit="UZS" foot="Yakunlangan hujjatlar" />
        <Hero tone="brand" label="Sotuv narxida" value={formatCompact(totals.sale)} unit="UZS" foot="Yo‘qotilgan savdo" />
      </HeroRow>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <ToolSearch
            value={query}
            onChange={(v) => {
              setQuery(v);
              paged.setPage(1);
            }}
            placeholder="ID, nom yoki filial"
            label="Hisobdan chiqarishni qidirish"
          />
          <ToolBtn
            label={filterCount ? `Filtrlar (${filterCount})` : "Filtrlar"}
            onClick={() => setFiltersOpen((v) => !v)}
            active={filtersOpen}
            dot={filterCount > 0}
            expanded={filtersOpen}
            controls="wo-filters"
          >
            <Filter size={22} strokeWidth={1.8} />
          </ToolBtn>
          <CardsToggle hidden={cardsHidden} onToggle={toggleCards} controls="wo-kpis" />
          <button type="button" className="btn btn-primary btn-lg" onClick={openCreate}>
            <Plus className="ic" size={18} />
            Hisobdan chiqarish
          </button>
        </div>

        {filtersOpen && (
          <div className="inv-filters" id="wo-filters">
            <label className="field">
              <span className="label">Holat</span>
              <RfSelect value={statusFilter} onChange={(v) => { setStatusFilter(v); paged.setPage(1); }}>
                <option value="">Barchasi</option>
                <option value="NEW">Yangi</option>
                <option value="COMPLETED">Yakunlangan</option>
                <option value="CANCELED">Rad etilgan</option>
              </RfSelect>
            </label>
            <label className="field">
              <span className="label">Sabab</span>
              <RfSelect value={reasonFilter} onChange={(v) => { setReasonFilter(v); paged.setPage(1); }}>
                <option value="">Barchasi</option>
                {WRITE_OFF_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </RfSelect>
            </label>
            {!activeBranchId && branches.length > 1 && (
              <label className="field">
                <span className="label">Filial</span>
                <RfSelect value={branchFilter} onChange={(v) => { setBranchFilter(v); paged.setPage(1); }}>
                  <option value="">Barcha filiallar</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </RfSelect>
              </label>
            )}
            <label className="field">
              <span className="label">Sana (dan)</span>
              <span className="control">
                <input type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); paged.setPage(1); }} />
              </span>
            </label>
            <label className="field">
              <span className="label">Sana (gacha)</span>
              <span className="control">
                <input type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); paged.setPage(1); }} />
              </span>
            </label>
            <div className="inv-filters-acts">
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters} disabled={!filterCount}>
                Tozalash
              </button>
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          <EmptyState
            icon={PackageMinus}
            title={writeOffs.length === 0 ? "Hali hisobdan chiqarilmagan" : "Hujjat topilmadi"}
            text={
              writeOffs.length === 0
                ? "Nuqsonli, yo‘qolgan yoki katalogdan chiqarilgan mahsulotlarni shu yerdan ombordan chiqaring."
                : "Qidiruv yoki filtrlarni o‘zgartirib ko‘ring."
            }
          />
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nomi</th>
                  <th>Filial</th>
                  <th className="r">Miqdor</th>
                  <th className="r">Summa</th>
                  <th>Holat</th>
                  <th>Sana</th>
                  <th>Yaratdi</th>
                  <th className="om-col-act" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((w) => (
                  <tr
                    key={w.id}
                    className="sv-row om-row-link"
                    tabIndex={0}
                    onClick={() => open(w)}
                    onKeyDown={(e) => e.key === "Enter" && open(w)}
                  >
                    <td className="mono">{w.code}</td>
                    <td>
                      <div className="sv-cell">
                        <b className="rf-ellipsis">{w.name}</b>
                        <span>{WRITE_OFF_REASON_LABEL[w.reason]}</span>
                      </div>
                    </td>
                    <td>{w.branchName}</td>
                    <td className="r mono">{totalText(totalOf(w.goods))}</td>
                    <td className="r">
                      <div className="sv-cell sv-amount">
                        <b className="mono">{formatSom(w.totalCost)}</b>
                        <span className="mono">{formatSom(w.totalSale)}</span>
                      </div>
                    </td>
                    <td>{writeOffStatusBadge(w.status)}</td>
                    <td className="mono">{formatDate(w.completedAt ?? w.createdAt)}</td>
                    <td>{w.createdByName}</td>
                    <td className="om-col-act r" onClick={(e) => e.stopPropagation()}>
                      <RowMenu
                        label={`${w.name}: amallar`}
                        items={[
                          { label: "Ochish", icon: ExternalLink, href: `/admin/ombor/hisobdan-chiqarish/${w.id}` },
                          w.status === "NEW" && { label: "Rad etish", icon: XCircle, onClick: () => setCancelTarget(w) },
                          w.status !== "COMPLETED" && {
                            label: "O‘chirish",
                            icon: Trash2,
                            danger: true,
                            sep: true,
                            onClick: () => setDeleteTarget(w),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <TableFoot paged={paged} noun="hujjat" onExport={exportRows} />
      </div>

      <RfModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        busy={creating}
        onSubmit={submitCreate}
        width={480}
        title="Hisobdan chiqarish"
        description="Hujjatni yarating, keyin mahsulotlarni qo‘shing."
        icon={<PackageMinus className="ic" size={20} />}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setCreateOpen(false)} disabled={creating}>
              Bekor qilish
            </button>
            <button type="submit" className={`btn btn-primary${creating ? " is-loading" : ""}`} disabled={creating}>
              Yaratish
            </button>
          </>
        }
      >
        <RfField label="Nomi">
          <span className="control">
            <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={120} />
          </span>
        </RfField>
        {branches.length > 1 && (
          <RfField label="Filial" error={createError === "Filialni tanlang" ? createError : undefined}>
            <RfSelect value={newBranchId} onChange={setNewBranchId}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </RfSelect>
          </RfField>
        )}
        <RfField label="Sabab">
          <RfSelect value={newReason} onChange={setNewReason}>
            {WRITE_OFF_REASONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </RfSelect>
        </RfField>
        <RfField label="Izoh" optional>
          <span className="control">
            <input value={newComment} onChange={(e) => setNewComment(e.target.value)} maxLength={1000} />
          </span>
        </RfField>
        {createError && createError !== "Filialni tanlang" && (
          <div className="alert alert-danger rfm-alert" role="alert">
            <p>{createError}</p>
          </div>
        )}
      </RfModal>

      <RfModal
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        busy={acting}
        width={440}
        title="Hujjatni rad etasizmi?"
        icon={<XCircle className="ic" size={20} />}
        iconTone="warning"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setCancelTarget(null)} disabled={acting}>
              Yo‘q
            </button>
            <button type="button" className={`btn btn-primary${acting ? " is-loading" : ""}`} onClick={confirmCancel} disabled={acting}>
              Rad etish
            </button>
          </>
        }
      >
        {cancelTarget && <p className="t-body-sm">«{cancelTarget.name}» yopiladi, ombor qoldig‘i o‘zgarmaydi.</p>}
      </RfModal>

      <RfModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        busy={acting}
        width={440}
        title="Hujjatni o‘chirasizmi?"
        icon={<Trash2 className="ic" size={20} />}
        iconTone="danger"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={acting}>
              Bekor qilish
            </button>
            <button type="button" className={`btn btn-danger${acting ? " is-loading" : ""}`} onClick={confirmDelete} disabled={acting}>
              O‘chirish
            </button>
          </>
        }
      >
        {deleteTarget && <p className="t-body-sm">«{deleteTarget.name}» o‘chiriladi. Bu amalni ortga qaytarib bo‘lmaydi.</p>}
      </RfModal>
    </div>
  );
}
