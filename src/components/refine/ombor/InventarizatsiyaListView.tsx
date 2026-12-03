"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Filter,
  Lock,
  LockOpen,
  Plus,
  Search,
  Settings2,
  Square,
  Trash2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { formatCompact, formatDate, formatNumber, formatSom } from "@/lib/format";
import type { AuditListRow } from "@/lib/inventoryAudit";
import { RfDrawer, RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import "../sotuvlar.css";
import "../ombor.css";
import "./inventarizatsiya.css";

type BranchOption = { id: string; name: string };
type CategoryOption = { id: string; name: string };

type ColumnKey =
  | "code"
  | "name"
  | "branch"
  | "qty"
  | "diff"
  | "diffCost"
  | "type"
  | "status"
  | "createdAt"
  | "finishedAt"
  | "createdBy"
  | "finishedBy"
  | "actions";

const ALL_COLUMNS: { key: ColumnKey; label: string }[] = [
  { key: "code", label: "ID" },
  { key: "name", label: "Nomi" },
  { key: "branch", label: "Filial" },
  { key: "qty", label: "Miqdori" },
  { key: "diff", label: "Farq" },
  { key: "diffCost", label: "Farq summasi" },
  { key: "type", label: "Tur" },
  { key: "status", label: "Holat" },
  { key: "createdAt", label: "Yaratish" },
  { key: "finishedAt", label: "Yakunlash" },
  { key: "createdBy", label: "Yaratdi" },
  { key: "finishedBy", label: "Yakunladi" },
  { key: "actions", label: "Harakat" },
];

const PAGE_SIZES = [10, 20, 30, 50];

function defaultAuditNameClient() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `Inventarizatsiya ${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function formatTime(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function InventarizatsiyaListView({
  initialAudits,
  branches,
  categories,
  activeBranchId,
}: {
  initialAudits: AuditListRow[];
  branches: BranchOption[];
  categories: CategoryOption[];
  activeBranchId: string | null;
}) {
  const router = useRouter();
  const [audits, setAudits] = useState<AuditListRow[]>(initialAudits);
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [branchFilter, setBranchFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [colsOpen, setColsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Set<ColumnKey>>(
    () => new Set(ALL_COLUMNS.map((c) => c.key))
  );

  // Create drawer
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState(defaultAuditNameClient);
  const [newBranchId, setNewBranchId] = useState(activeBranchId ?? branches[0]?.id ?? "");
  const [newType, setNewType] = useState<"FULL" | "PARTIAL">("FULL");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // Confirm modals (lock / cancel / delete)
  const [lockTarget, setLockTarget] = useState<AuditListRow | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AuditListRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AuditListRow | null>(null);
  const [acting, setActing] = useState(false);

  async function refreshList() {
    const res = await fetch("/api/inventory-audits");
    if (res.ok) {
      const data = await res.json();
      setAudits(data.audits ?? []);
    }
    router.refresh();
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return audits.filter((a) => {
      if (q) {
        const hit =
          a.code.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.branchName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (branchFilter && a.branchId !== branchFilter) return false;
      if (typeFilter && a.type !== typeFilter) return false;
      if (statusFilter && a.status !== statusFilter) return false;
      if (fromDate) {
        const start = new Date(`${fromDate}T00:00:00`);
        if (new Date(a.createdAt) < start) return false;
      }
      if (toDate) {
        const end = new Date(`${toDate}T23:59:59`);
        if (new Date(a.createdAt) > end) return false;
      }
      return true;
    });
  }, [audits, query, branchFilter, typeFilter, statusFilter, fromDate, toDate]);

  const totals = useMemo(() => {
    const inProgress = audits.filter((a) => a.status === "IN_PROGRESS").length;
    const finished = audits.filter((a) => a.status === "FINISHED").length;
    const totalDiffCost = audits
      .filter((a) => a.status === "FINISHED")
      .reduce((sum, a) => sum + a.stats.diffCost, 0);
    return { total: audits.length, inProgress, finished, totalDiffCost };
  }, [audits]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const anyFilter = Boolean(query || branchFilter || typeFilter || statusFilter || fromDate || toDate);

  function resetFilters() {
    setQuery("");
    setBranchFilter("");
    setTypeFilter("");
    setStatusFilter("");
    setFromDate("");
    setToDate("");
    setPage(1);
  }

  function openCreateDrawer() {
    setNewName(defaultAuditNameClient());
    setNewBranchId(activeBranchId ?? branches[0]?.id ?? "");
    setNewType("FULL");
    setSelectedCategories([]);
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
    const res = await fetch("/api/inventory-audits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim() || defaultAuditNameClient(),
        branchId: newBranchId,
        type: newType,
        categoryIds: newType === "PARTIAL" ? selectedCategories : [],
      }),
    });
    const data = await res.json().catch(() => ({}));
    setCreating(false);
    if (!res.ok) {
      setCreateError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setCreateOpen(false);
    toast.success("Inventarizatsiya boshlandi");
    router.push(`/admin/yangi-dizayn/ombor/inventarizatsiya/${data.id}`);
  }

  async function handleLockConfirm() {
    if (!lockTarget) return;
    setActing(true);
    const res = await fetch(`/api/inventory-audits/${lockTarget.id}/lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locked: !lockTarget.locked }),
    });
    const data = await res.json().catch(() => ({}));
    setActing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    toast.success(lockTarget.locked ? "Blokdan chiqarildi" : "Inventarizatsiya bloklandi");
    setLockTarget(null);
    await refreshList();
  }

  async function handleCancelConfirm() {
    if (!cancelTarget) return;
    setActing(true);
    const res = await fetch(`/api/inventory-audits/${cancelTarget.id}/cancel`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setActing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    toast.success("Inventarizatsiya bekor qilindi");
    setCancelTarget(null);
    await refreshList();
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setActing(true);
    const res = await fetch(`/api/inventory-audits/${deleteTarget.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setActing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    toast.success("Inventarizatsiya o‘chirildi");
    setDeleteTarget(null);
    await refreshList();
  }

  return (
    <div className="sv-page inv-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Inventarizatsiya</h1>
          <p className="t-body-sm">Ombor qoldiqlarini sanash, kamomad va ortiqchalarni tekshirish</p>
        </div>
        <div className="acts">
          <button type="button" className="btn btn-primary btn-lg" onClick={openCreateDrawer}>
            <Plus className="ic" size={18} />
            Yangi inventarizatsiya
          </button>
        </div>
      </div>

      <div className="sv-kpis">
        <div className="card kpi sv-kpi sv-hero sv-hero-primary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Jami tekshiruvlar</span>
            <span className="kpi-val">{formatNumber(totals.total)}<small>ta</small></span>
            <span className="kpi-foot">{totals.inProgress} ta jarayonda</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-info">
          <div className="sv-kpi-body">
            <span className="kpi-label">Jarayonda</span>
            <span className="kpi-val">{formatNumber(totals.inProgress)}<small>ta</small></span>
            <span className="kpi-foot">Faol sanash ishlari</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-success">
          <div className="sv-kpi-body">
            <span className="kpi-label">Yakunlangan</span>
            <span className="kpi-val">{formatNumber(totals.finished)}<small>ta</small></span>
            <span className="kpi-foot">Tasdiqlangan natijalar</span>
          </div>
        </div>
        <div className={`card kpi sv-kpi sv-hero ${totals.totalDiffCost < 0 ? "sv-hero-danger" : "sv-hero-secondary"}`}>
          <div className="sv-kpi-body">
            <span className="kpi-label">Yakuniy farq summasi</span>
            <span className="kpi-val">{formatCompact(totals.totalDiffCost)}<small>UZS</small></span>
            <span className="kpi-foot">Tan narx bo‘yicha (yakunlangan)</span>
          </div>
        </div>
      </div>

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <div className="control control-soft control-lg sv-search">
            <Search className="ic" size={16} />
            <input
              placeholder="ID, nom, filial"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              aria-label="Inventarizatsiya qidirish"
            />
          </div>
          <button
            type="button"
            className={`btn btn-secondary btn-lg${filtersOpen ? " om-active" : ""}`}
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <Filter className="ic" size={16} />
            Filtrlar
            <ChevronDown className="ic" size={14} />
          </button>
          {anyFilter && (
            <button type="button" className="btn btn-ghost" onClick={resetFilters}>
              <X className="ic" size={14} />
              Tozalash
            </button>
          )}
          <span className="grow" />
          <div className="inv-cols-wrap">
            <button
              type="button"
              className="btn btn-outline btn-icon"
              aria-label="Jadval maydonlari"
              title="Jadval maydonlari"
              onClick={() => setColsOpen((v) => !v)}
            >
              <Settings2 className="ic" size={16} />
            </button>
            {colsOpen && (
              <div className="inv-cols-pop" role="dialog" aria-label="Jadval maydonlari">
                <div className="sv-section-h">
                  <b className="t-label">Jadval maydonlari</b>
                  <button
                    type="button"
                    className="btn-link t-caption"
                    onClick={() =>
                      setVisibleCols(
                        visibleCols.size === ALL_COLUMNS.length
                          ? new Set(["code", "name", "status", "actions"])
                          : new Set(ALL_COLUMNS.map((c) => c.key))
                      )
                    }
                  >
                    {visibleCols.size === ALL_COLUMNS.length ? "Asosiylari" : "Barchasini tanlash"}
                  </button>
                </div>
                <div className="inv-cols-list">
                  {ALL_COLUMNS.map((col) => (
                    <label key={col.key} className="check">
                      <input
                        type="checkbox"
                        checked={visibleCols.has(col.key)}
                        onChange={(e) => {
                          const next = new Set(visibleCols);
                          if (e.target.checked) next.add(col.key);
                          else next.delete(col.key);
                          setVisibleCols(next);
                        }}
                      />
                      <span className="box" />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setColsOpen(false)}>
                  Qo‘llash
                </button>
              </div>
            )}
          </div>
        </div>

        {filtersOpen && (
          <div className="inv-filters">
            <label className="field">
              <span className="label">Filial</span>
              <RfSelect value={branchFilter} onChange={(v) => { setBranchFilter(v); setPage(1); }}>
                <option value="">Barcha filiallar</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </RfSelect>
            </label>
            <label className="field">
              <span className="label">Tur</span>
              <RfSelect value={typeFilter} onChange={(v) => { setTypeFilter(v); setPage(1); }}>
                <option value="">Barchasi</option>
                <option value="FULL">To‘liq</option>
                <option value="PARTIAL">Qisman</option>
              </RfSelect>
            </label>
            <label className="field">
              <span className="label">Holat</span>
              <RfSelect value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }}>
                <option value="">Barchasi</option>
                <option value="IN_PROGRESS">Jarayonda</option>
                <option value="FINISHED">Yakunlangan</option>
                <option value="CANCELED">Bekor qilingan</option>
              </RfSelect>
            </label>
            <label className="field">
              <span className="label">Yaratilgan sana (dan)</span>
              <span className="control">
                <input type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(1); }} />
              </span>
            </label>
            <label className="field">
              <span className="label">Tugash sanasi (gacha)</span>
              <span className="control">
                <input type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(1); }} />
              </span>
            </label>
            <div className="inv-filters-acts">
              <button type="button" className="btn btn-outline btn-sm" onClick={resetFilters}>
                Filtrlarni tozalash
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setFiltersOpen(false)}>
                Yopish
              </button>
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="empty">
            <span className="em-ic">
              <ClipboardCheck className="ic" size={28} />
            </span>
            <h4>{anyFilter ? "Inventarizatsiya topilmadi" : "Hali inventarizatsiya yo‘q"}</h4>
            <p>
              {anyFilter
                ? "Qidiruv yoki filtrlarni o‘zgartirib ko‘ring."
                : "Ombor qoldiqlarini tekshirish uchun yangi inventarizatsiya boshlang."}
            </p>
            <div className="acts">
              {anyFilter ? (
                <button type="button" className="btn btn-outline" onClick={resetFilters}>
                  Filtrlarni tozalash
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={openCreateDrawer}>
                  <Plus className="ic" size={16} />
                  Yangi inventarizatsiya
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  {visibleCols.has("code") && <th>ID</th>}
                  {visibleCols.has("name") && <th>Nomi</th>}
                  {visibleCols.has("branch") && <th>Filial</th>}
                  {visibleCols.has("qty") && <th className="r">Miqdori</th>}
                  {visibleCols.has("diff") && <th>Farq</th>}
                  {visibleCols.has("diffCost") && <th className="r">Farq summasi</th>}
                  {visibleCols.has("type") && <th>Tur</th>}
                  {visibleCols.has("status") && <th>Holat</th>}
                  {visibleCols.has("createdAt") && <th>Yaratish</th>}
                  {visibleCols.has("finishedAt") && <th>Yakunlash</th>}
                  {visibleCols.has("createdBy") && <th>Yaratdi</th>}
                  {visibleCols.has("finishedBy") && <th>Yakunladi</th>}
                  {visibleCols.has("actions") && <th className="r">Harakat</th>}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((row) => {
                  const finished = row.status !== "IN_PROGRESS";
                  const href = `/admin/yangi-dizayn/ombor/inventarizatsiya/${row.id}${finished ? "?tab=result" : ""}`;
                  return (
                    <tr key={row.id}>
                      {visibleCols.has("code") && <td className="mono">{row.code}</td>}
                      {visibleCols.has("name") && (
                        <td>
                          <Link href={href} className="strong">
                            {row.name}
                          </Link>
                        </td>
                      )}
                      {visibleCols.has("branch") && <td>{row.branchName}</td>}
                      {visibleCols.has("qty") && <td className="r mono">{formatNumber(row.stats.totalExpectedQty)}</td>}
                      {visibleCols.has("diff") && (
                        <td>
                          <div className="inv-diff-stack">
                            <span className="inv-pill-stat is-ok" title="Mos kelgan">
                              +{formatNumber(row.stats.matchedCount)}
                            </span>
                            <span className="inv-pill-stat is-short" title="Kamomad">
                              &lt;{formatNumber(row.stats.shortageQty)}
                            </span>
                            <span className="inv-pill-stat is-over" title="Ortiqcha">
                              &gt;{formatNumber(row.stats.surplusQty)}
                            </span>
                          </div>
                        </td>
                      )}
                      {visibleCols.has("diffCost") && (
                        <td className="r mono">
                          <span className={row.stats.diffCost < 0 ? "help is-error" : "strong"}>
                            {row.stats.diffCost > 0 ? "+" : ""}
                            {formatSom(row.stats.diffCost)}
                          </span>
                        </td>
                      )}
                      {visibleCols.has("type") && <td>{row.type === "FULL" ? "To‘liq" : "Qisman"}</td>}
                      {visibleCols.has("status") && (
                        <td>
                          {row.status === "FINISHED" ? (
                            <span className="badge badge-success">
                              <span className="bd" />
                              Yakunlangan
                            </span>
                          ) : row.status === "CANCELED" ? (
                            <span className="badge badge-danger">
                              <span className="bd" />
                              Bekor qilingan
                            </span>
                          ) : (
                            <div className="inv-prog-cell">
                              <div className="prog prog-sm">
                                <i style={{ width: `${row.stats.progressPct}%` }} />
                              </div>
                              <span className="mono t-caption">{row.stats.progressPct}%</span>
                            </div>
                          )}
                        </td>
                      )}
                      {visibleCols.has("createdAt") && (
                        <td>
                          <div className="sv-cell">
                            <b className="mono">{formatDate(row.createdAt)}</b>
                            <span className="mono">{formatTime(row.createdAt)}</span>
                          </div>
                        </td>
                      )}
                      {visibleCols.has("finishedAt") && (
                        <td>
                          {row.finishedAt ? (
                            <div className="sv-cell">
                              <b className="mono">{formatDate(row.finishedAt)}</b>
                              <span className="mono">{formatTime(row.finishedAt)}</span>
                            </div>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      )}
                      {visibleCols.has("createdBy") && <td>{row.createdByName}</td>}
                      {visibleCols.has("finishedBy") && <td>{row.finishedByName ?? <span className="muted">—</span>}</td>}
                      {visibleCols.has("actions") && (
                        <td className="r">
                          <div className="inv-row-acts">
                            <button
                              type="button"
                              className={`btn btn-icon ${row.locked ? "btn-primary" : "btn-tertiary"}`}
                              disabled={finished}
                              title={row.locked ? "Blokdan chiqarish" : "Bloklash"}
                              aria-label={row.locked ? "Blokdan chiqarish" : "Bloklash"}
                              onClick={() => setLockTarget(row)}
                            >
                              {row.locked ? <Lock className="ic" size={15} /> : <LockOpen className="ic" size={15} />}
                            </button>
                            <button
                              type="button"
                              className="btn btn-icon btn-secondary"
                              disabled={finished}
                              title="Bekor qilish"
                              aria-label="Bekor qilish"
                              onClick={() => setCancelTarget(row)}
                            >
                              <Square className="ic" size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-icon btn-danger-soft"
                              disabled={finished}
                              title="O‘chirish"
                              aria-label="O‘chirish"
                              onClick={() => setDeleteTarget(row)}
                            >
                              <Trash2 className="ic" size={15} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > 0 && (
          <div className="sv-foot">
            <div className="om-foot-start">
              <span className="t-caption">
                Jami {filtered.length} ta inventarizatsiya
              </span>
              {pageCount > 1 && (
                <nav className="pager" aria-label="Sahifalar">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                    aria-label="Oldingi sahifa"
                  >
                    <ChevronLeft className="ic" size={16} />
                  </button>
                  {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => (
                    <button
                      type="button"
                      key={p}
                      className={p === currentPage ? "is-active" : ""}
                      onClick={() => setPage(p)}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={currentPage >= pageCount}
                    onClick={() => setPage(currentPage + 1)}
                    aria-label="Keyingi sahifa"
                  >
                    <ChevronRight className="ic" size={16} />
                  </button>
                </nav>
              )}
            </div>
            <div className="om-foot-end">
              <div className="control control-soft om-size">
                <select
                  aria-label="Sahifadagi qatorlar soni"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                >
                  {PAGE_SIZES.map((s) => (
                    <option key={s} value={s}>{s} qator</option>
                  ))}
                </select>
                <ChevronDown className="ic" size={14} />
              </div>
            </div>
          </div>
        )}
      </div>

      {createOpen && (
        <RfDrawer
          onClose={() => !creating && setCreateOpen(false)}
          onSubmit={submitCreate}
          title="Yangi inventarizatsiya"
          width={520}
          className="rfm-xl"
          busy={creating}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setCreateOpen(false)} disabled={creating}>
                Bekor qilish
              </button>
              <button type="submit" className={`btn btn-primary${creating ? " is-loading" : ""}`} disabled={creating || !newBranchId}>
                Boshlash
              </button>
            </>
          }
        >
          <RfField label="Nomi">
            <span className="control">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nomini kiriting"
              />
            </span>
          </RfField>

          <RfField label="Filial" required>
            <RfSelect value={newBranchId} onChange={setNewBranchId}>
              <option value="">Filialni tanlang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </RfSelect>
          </RfField>

          <RfField label="Tur" group>
            <RfSegment
              value={newType}
              onChange={setNewType}
              ariaLabel="Inventarizatsiya turi"
              options={[
                ["FULL", "To‘liq"],
                ["PARTIAL", "Qisman"],
              ]}
            />
          </RfField>

          {newType === "PARTIAL" && categories.length > 0 && (
            <RfField label="Kategoriyalar bo‘yicha (ixtiyoriy)" optional help="Tanlanmasa, skanerlash sahifasida istalgan mahsulotni qo‘shishingiz mumkin.">
              <div className="panel" style={{ maxHeight: 180, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
                {categories.map((c) => {
                  const checked = selectedCategories.includes(c.id);
                  return (
                    <label key={c.id} className="check">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedCategories((prev) => [...prev, c.id]);
                          else setSelectedCategories((prev) => prev.filter((id) => id !== c.id));
                        }}
                      />
                      <span className="box" />
                      <span>{c.name}</span>
                    </label>
                  );
                })}
              </div>
            </RfField>
          )}

          {createError && (
            <div className="alert alert-danger" role="alert">
              <p>{createError}</p>
            </div>
          )}
        </RfDrawer>
      )}

      {lockTarget && (
        <RfModal
          open
          onClose={() => !acting && setLockTarget(null)}
          busy={acting}
          icon={<Lock className="ic" size={20} />}
          iconTone="warning"
          title={lockTarget.locked ? "Blokdan chiqarish kerakmi?" : "Inventarizatsiyani bloklash kerakmi?"}
          description={
            lockTarget.locked
              ? "Blokdan chiqarilgach boshqa foydalanuvchilar ham skanerlashni davom ettirishi mumkin."
              : "Siz uni blokdan chiqarmaguningizcha boshqa foydalanuvchilar hech qanday harakatlarni amalga oshira olmaydi."
          }
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setLockTarget(null)} disabled={acting}>
                Yo‘q, qaytish
              </button>
              <button type="button" className={`btn btn-primary${acting ? " is-loading" : ""}`} onClick={handleLockConfirm} disabled={acting}>
                {lockTarget.locked ? "Ha, ochish" : "Ha, bloklash"}
              </button>
            </>
          }
        >
          <p className="t-body-sm">{lockTarget.name}</p>
        </RfModal>
      )}

      {cancelTarget && (
        <RfModal
          open
          onClose={() => !acting && setCancelTarget(null)}
          busy={acting}
          icon={<AlertTriangle className="ic" size={20} />}
          iconTone="danger"
          title="Inventarizatsiyani bekor qilish kerakmi?"
          description="Haqiqatan ham inventarizatsiyani bekor qilmoqchimisiz? Ombordagi qoldiqlar o‘zgartirilmaydi."
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setCancelTarget(null)} disabled={acting}>
                Yo‘q, qaytish
              </button>
              <button type="button" className={`btn btn-danger${acting ? " is-loading" : ""}`} onClick={handleCancelConfirm} disabled={acting}>
                Ha, bekor qilish
              </button>
            </>
          }
        >
          <p className="t-body-sm">{cancelTarget.name}</p>
        </RfModal>
      )}

      {deleteTarget && (
        <RfModal
          open
          onClose={() => !acting && setDeleteTarget(null)}
          busy={acting}
          icon={<Trash2 className="ic" size={20} />}
          iconTone="danger"
          title="Inventarizatsiyani o‘chirish kerakmi?"
          description="Bu amal qaytarilmaydi. Barcha skanerlangan ma’lumotlar o‘chiriladi."
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={acting}>
                Yo‘q, qaytish
              </button>
              <button type="button" className={`btn btn-danger${acting ? " is-loading" : ""}`} onClick={handleDeleteConfirm} disabled={acting}>
                Ha, o‘chirish
              </button>
            </>
          }
        >
          <p className="t-body-sm">{deleteTarget.name}</p>
        </RfModal>
      )}
    </div>
  );
}
