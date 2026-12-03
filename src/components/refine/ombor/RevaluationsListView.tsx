"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Filter,
  Info,
  Plus,
  Search,
  Settings2,
  Tags,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import {
  REVALUATION_TYPE_LABEL,
  type RevaluationListRow,
  type RevaluationStatusValue,
  type RevaluationTypeValue,
} from "@/lib/revaluation";
import { RfDrawer, RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import "../sotuvlar.css";
import "../ombor.css";
import "./inventarizatsiya.css";

type BranchOption = { id: string; name: string };
type ColumnKey = "code" | "name" | "branch" | "type" | "count" | "status" | "createdBy" | "completedBy" | "date";

const ALL_COLUMNS: { key: ColumnKey; label: string }[] = [
  { key: "code", label: "ID" },
  { key: "name", label: "Nomi" },
  { key: "branch", label: "Filial" },
  { key: "type", label: "Tur" },
  { key: "count", label: "Miqdori" },
  { key: "status", label: "Holat" },
  { key: "createdBy", label: "Yaratdi" },
  { key: "completedBy", label: "Yakunladi" },
  { key: "date", label: "Qayta baholash sanasi" },
];

const TYPE_OPTIONS: RevaluationTypeValue[] = [
  "EXCHANGE_RATE",
  "SALE_PRICE",
  "COST_PRICE",
  "RETRO_COST_PRICE",
];

const PAGE_SIZES = [10, 20, 50];

function defaultRevaluationNameClient() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `Qayta baholash ${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function revaluationStatusBadge(status: RevaluationStatusValue) {
  if (status === "COMPLETED") {
    return (
      <span className="badge badge-success">
        <span className="bd" />
        Yakunlangan
      </span>
    );
  }
  if (status === "CANCELED") {
    return (
      <span className="badge badge-danger">
        <span className="bd" />
        Bekor qilingan
      </span>
    );
  }
  return (
    <span className="badge badge-info">
      <span className="bd" />
      Yangi
    </span>
  );
}

export function RevaluationsListView({
  initialRevaluations,
  branches,
  users,
  activeBranchId,
  storeUsdRate,
}: {
  initialRevaluations: RevaluationListRow[];
  branches: BranchOption[];
  users: string[];
  activeBranchId: string | null;
  storeUsdRate: number | null;
}) {
  const router = useRouter();
  const [revaluations, setRevaluations] = useState<RevaluationListRow[]>(initialRevaluations);
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [colsOpen, setColsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Set<ColumnKey>>(
    () => new Set(ALL_COLUMNS.map((c) => c.key))
  );

  // Create drawer
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState(defaultRevaluationNameClient);
  const [fromFile, setFromFile] = useState<"no" | "yes">("no");
  const [newBranchId, setNewBranchId] = useState(activeBranchId ?? "ALL");
  const [newType, setNewType] = useState<RevaluationTypeValue>("SALE_PRICE");
  const [fileItems, setFileItems] = useState<{ sku: string; newCostPrice?: number; newSalePrice?: number }[]>([]);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<RevaluationListRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function refreshList() {
    const res = await fetch("/api/revaluations");
    if (res.ok) {
      const data = await res.json();
      setRevaluations(data.revaluations ?? []);
    }
    router.refresh();
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return revaluations.filter((r) => {
      if (dateFilter && !r.createdAt.startsWith(dateFilter)) return false;
      if (branchFilter) {
        if (branchFilter === "ALL" && r.branchId !== null) return false;
        if (branchFilter !== "ALL" && r.branchId !== branchFilter) return false;
      }
      if (typeFilter && r.type !== typeFilter) return false;
      if (userFilter && r.createdByName !== userFilter) return false;
      if (q) {
        const hit =
          r.code.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.branchName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [revaluations, dateFilter, branchFilter, typeFilter, userFilter, query]);

  const totals = useMemo(() => {
    const draftCount = revaluations.filter((r) => r.status === "NEW").length;
    const completedCount = revaluations.filter((r) => r.status === "COMPLETED").length;
    const lastCompleted = revaluations.find((r) => r.status === "COMPLETED")?.completedAt ?? null;
    return { total: revaluations.length, draftCount, completedCount, lastCompleted };
  }, [revaluations]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const anyFilter = Boolean(query || dateFilter || branchFilter || typeFilter || userFilter);

  function resetFilters() {
    setQuery("");
    setDateFilter("");
    setBranchFilter("");
    setTypeFilter("");
    setUserFilter("");
    setPage(1);
  }

  function openCreateDrawer() {
    setNewName(defaultRevaluationNameClient());
    setFromFile("no");
    setNewBranchId(activeBranchId ?? "ALL");
    setNewType("SALE_PRICE");
    setFileItems([]);
    setFileName("");
    setFileError("");
    setCreateError("");
    setCreateOpen(true);
  }

  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const rows = [
      { "Shtrix-kod": "100001", "Yangi kelish narxi": 120000, "Yangi sotuv narxi": 160000 },
    ];
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [{ wch: 16 }, { wch: 20 }, { wch: 20 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "QaytaBaholash");
    XLSX.writeFile(book, "qayta-baholash-shablon.xlsx");
  }

  async function handleFileSelect(file: File) {
    setFileError("");
    setFileName(file.name);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (json.length === 0) {
        setFileError("Fayl bo‘sh");
        return;
      }
      const headers = Object.keys(json[0]);
      const skuKey = headers.find((h) => /shtrix|barcode|sku|kod/i.test(h)) ?? headers[0];
      const costKey = headers.find((h) => /kelish|tan|cost|xarid/i.test(h));
      const saleKey = headers.find((h) => /sotuv|sale|narx|price/i.test(h));
      const parsed = json
        .map((r) => {
          const sku = String(r[skuKey] ?? "").trim();
          if (!sku) return null;
          const costRaw = costKey ? r[costKey] : undefined;
          const saleRaw = saleKey ? r[saleKey] : undefined;
          return {
            sku,
            ...(costRaw !== undefined && costRaw !== "" ? { newCostPrice: Math.max(0, Math.round(Number(costRaw))) } : {}),
            ...(saleRaw !== undefined && saleRaw !== "" ? { newSalePrice: Math.max(0, Math.round(Number(saleRaw))) } : {}),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      if (parsed.length === 0) {
        setFileError("Shtrix-kodli qatorlar topilmadi");
        return;
      }
      setFileItems(parsed);
    } catch {
      setFileError("Faylni o‘qib bo‘lmadi (.xlsx, .xls, .csv)");
    }
  }

  async function submitCreate() {
    setCreating(true);
    setCreateError("");
    const res = await fetch("/api/revaluations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName.trim() || defaultRevaluationNameClient(),
        fromFile: fromFile === "yes",
        branchId: fromFile === "yes" ? "ALL" : newBranchId,
        type: newType,
        newUsdRate: newType === "EXCHANGE_RATE" ? storeUsdRate : undefined,
        items: fromFile === "yes" ? fileItems : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setCreating(false);
    if (!res.ok) {
      setCreateError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setCreateOpen(false);
    toast.success("Qayta baholash yaratildi");
    router.push(`/admin/yangi-dizayn/ombor/qayta-baholash/${data.id}`);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await fetch(`/api/revaluations/${deleteTarget.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setDeleting(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    toast.success("Qayta baholash o‘chirildi");
    setDeleteTarget(null);
    await refreshList();
  }

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const rows = filtered.map((r) => ({
      ID: r.code,
      Nomi: r.name,
      Filial: r.branchName,
      Tur: REVALUATION_TYPE_LABEL[r.type],
      Miqdori: r.selectedCount,
      Holat: r.status === "COMPLETED" ? "Yakunlangan" : r.status === "CANCELED" ? "Bekor qilingan" : "Yangi",
      Yaratdi: r.createdByName,
      Yakunladi: r.completedByName ?? "",
      Sana: formatDateTime(r.completedAt ?? r.createdAt),
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [
      { wch: 12 }, { wch: 26 }, { wch: 18 }, { wch: 28 }, { wch: 10 },
      { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 18 },
    ];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "QaytaBaholash");
    XLSX.writeFile(book, `qayta-baholash-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <div className="sv-page inv-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Qayta baholash</h1>
          <p className="t-body-sm">Sotuv narxi, kelish narxi va valyuta kursi bo‘yicha ommaviy narx yangilash</p>
        </div>
        <div className="acts">
          <button type="button" className="btn btn-primary btn-lg" onClick={openCreateDrawer}>
            <Plus className="ic" size={18} />
            Yangi qayta baholash
          </button>
        </div>
      </div>

      <div className="sv-kpis">
        <div className="card kpi sv-kpi sv-hero sv-hero-primary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Jami hujjatlar</span>
            <span className="kpi-val">{formatNumber(totals.total)}<small>ta</small></span>
            <span className="kpi-foot">{totals.draftCount} ta qoralama</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-info">
          <div className="sv-kpi-body">
            <span className="kpi-label">Jarayonda (Yangi)</span>
            <span className="kpi-val">{formatNumber(totals.draftCount)}<small>ta</small></span>
            <span className="kpi-foot">Tasdiqlash kutilmoqda</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-success">
          <div className="sv-kpi-body">
            <span className="kpi-label">Yakunlangan</span>
            <span className="kpi-val">{formatNumber(totals.completedCount)}<small>ta</small></span>
            <span className="kpi-foot">Narxlar qo‘llangan</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-secondary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Oxirgi yangilanish</span>
            <span className="kpi-val" style={{ fontSize: 22 }}>
              {totals.lastCompleted ? formatDate(totals.lastCompleted) : "—"}
            </span>
            <span className="kpi-foot">
              {storeUsdRate ? `Joriy kurs: 1$=${formatNumber(storeUsdRate)} so‘m` : "So‘m narxlari"}
            </span>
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
                    onClick={() => setVisibleCols(new Set(ALL_COLUMNS.map((c) => c.key)))}
                  >
                    Barchasini tanlash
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
              <span className="label">Sana</span>
              <span className="control">
                <input type="date" value={dateFilter} onChange={(e) => { setDateFilter(e.target.value); setPage(1); }} />
              </span>
            </label>
            <label className="field">
              <span className="label">Filial</span>
              <RfSelect value={branchFilter} onChange={(v) => { setBranchFilter(v); setPage(1); }}>
                <option value="">Barchasi</option>
                <option value="ALL">Barcha filiallar</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </RfSelect>
            </label>
            <label className="field">
              <span className="label">Qayta baholash turi</span>
              <RfSelect value={typeFilter} onChange={(v) => { setTypeFilter(v); setPage(1); }}>
                <option value="">Barchasi</option>
                {TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>{REVALUATION_TYPE_LABEL[t]}</option>
                ))}
              </RfSelect>
            </label>
            <label className="field">
              <span className="label">Foydalanuvchi</span>
              <RfSelect value={userFilter} onChange={(v) => { setUserFilter(v); setPage(1); }}>
                <option value="">Barchasi</option>
                {users.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </RfSelect>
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
              <Tags className="ic" size={28} />
            </span>
            <h4>Qayta baholash topilmadi</h4>
            <p>Mahsulotlar narxini yangilash uchun yangi qayta baholash yarating.</p>
            {anyFilter ? (
              <button type="button" className="btn btn-outline" onClick={resetFilters}>
                Filtrlarni tozalash
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={openCreateDrawer}>
                <Plus className="ic" size={16} />
                Yangi qayta baholash
              </button>
            )}
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  {visibleCols.has("code") && <th>ID</th>}
                  {visibleCols.has("name") && <th>Nomi</th>}
                  {visibleCols.has("branch") && <th>Filial</th>}
                  {visibleCols.has("type") && <th>Tur</th>}
                  {visibleCols.has("count") && <th className="r">Miqdori</th>}
                  {visibleCols.has("status") && <th>Holat</th>}
                  {visibleCols.has("createdBy") && <th>Yaratdi</th>}
                  {visibleCols.has("completedBy") && <th>Yakunladi</th>}
                  {visibleCols.has("date") && <th>Qayta baholash sanasi</th>}
                  <th className="r">Harakat</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((row) => {
                  const canDelete = row.status !== "COMPLETED";
                  return (
                    <tr key={row.id}>
                      {visibleCols.has("code") && <td className="mono">{row.code}</td>}
                      {visibleCols.has("name") && (
                        <td>
                          <Link href={`/admin/yangi-dizayn/ombor/qayta-baholash/${row.id}`} className="strong">
                            {row.name}
                          </Link>
                        </td>
                      )}
                      {visibleCols.has("branch") && <td>{row.branchName}</td>}
                      {visibleCols.has("type") && <td>{REVALUATION_TYPE_LABEL[row.type]}</td>}
                      {visibleCols.has("count") && <td className="r mono">{formatNumber(row.selectedCount)}</td>}
                      {visibleCols.has("status") && <td>{revaluationStatusBadge(row.status)}</td>}
                      {visibleCols.has("createdBy") && <td>{row.createdByName}</td>}
                      {visibleCols.has("completedBy") && <td>{row.completedByName ?? <span className="muted">—</span>}</td>}
                      {visibleCols.has("date") && (
                        <td className="mono">{formatDateTime(row.completedAt ?? row.createdAt)}</td>
                      )}
                      <td className="r">
                        <button
                          type="button"
                          className="btn btn-icon btn-danger-soft"
                          disabled={!canDelete}
                          onClick={() => setDeleteTarget(row)}
                          title={canDelete ? "O‘chirish" : "Yakunlangan qayta baholashni o‘chirib bo‘lmaydi"}
                        >
                          <Trash2 className="ic" size={14} />
                        </button>
                      </td>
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
              <span className="t-caption">Jami {filtered.length} ta qayta baholash</span>
              {pageCount > 1 && (
                <nav className="pager" aria-label="Sahifalar">
                  <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                    <ChevronLeft className="ic" size={16} />
                  </button>
                  <span className="t-caption mono" style={{ padding: "0 8px" }}>{currentPage} / {pageCount}</span>
                  <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>
                    <ChevronRight className="ic" size={16} />
                  </button>
                </nav>
              )}
            </div>
            <div className="om-foot-end">
              <button type="button" className="btn btn-outline" onClick={exportExcel}>
                <Download className="ic" size={16} />
                Yuklab olish
              </button>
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
          title="Yangi qayta baholash"
          width={560}
          className="rfm-xl"
          busy={creating}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setCreateOpen(false)} disabled={creating}>
                Bekor qilish
              </button>
              <button type="submit" className={`btn btn-primary${creating ? " is-loading" : ""}`} disabled={creating}>
                {newType === "RETRO_COST_PRICE" ? "Yetkazib berishlarni tanlash" : "Davom etish"}
              </button>
            </>
          }
        >
          <RfField label="Qayta baholashni nomlang">
            <span className="control">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Qayta baholash nomini kiriting"
              />
            </span>
          </RfField>

          <RfField label="Fayldan qayta baholash" group>
            <RfSegment
              value={fromFile}
              onChange={(v) => {
                setFromFile(v);
                if (v === "yes") setNewBranchId("ALL");
              }}
              ariaLabel="Fayldan qayta baholash"
              options={[
                ["no", "Yo‘q"],
                ["yes", "Ha"],
              ]}
            />
          </RfField>

          <RfField label="Filialda">
            <RfSelect value={fromFile === "yes" ? "ALL" : newBranchId} onChange={setNewBranchId}>
              <option value="ALL">Barcha filiallar</option>
              {fromFile === "no" &&
                branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
            </RfSelect>
          </RfField>

          <RfField label="Qayta baholash turi" required>
            <RfSelect value={newType} onChange={(v) => setNewType(v as RevaluationTypeValue)}>
              {TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>{REVALUATION_TYPE_LABEL[t]}</option>
              ))}
            </RfSelect>
          </RfField>

          {newType === "RETRO_COST_PRICE" && (
            <div className="alert alert-info">
              <Info className="ic a-ic" size={18} />
              <p>
                Yetkazib berish narxini retrospektiv qayta baholash — bu xarid narxini orqa sana bilan o‘zgartirishdir.
                Tizim tanlangan mahsulotlar tannarxini qayta hisoblab chiqadi va o‘tgan davrlar foyda hisobotlarini yangilaydi.
              </p>
            </div>
          )}

          {fromFile === "yes" && (
            <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="sv-section-h">
                <span className="label">Excel / CSV fayl</span>
                <button type="button" className="btn-link t-caption" onClick={downloadTemplate}>
                  <FileSpreadsheet className="ic" size={14} style={{ display: "inline", marginRight: 4 }} />
                  Shablonni yuklab olish
                </button>
              </div>
              <label className="upload">
                <span className="up-ic"><Upload className="ic" size={20} /></span>
                <b className="t-label">{fileName || "Faylni tanlash yoki shu yerga tashlash"}</b>
                <span className="t-caption">.xlsx, .xls, .csv</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="sr"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileSelect(f);
                    e.target.value = "";
                  }}
                />
              </label>
              {fileItems.length > 0 && <p className="help is-success">{fileItems.length} ta mahsulot o‘qildi</p>}
              {fileError && <p className="help is-error">{fileError}</p>}
            </div>
          )}

          {createError && (
            <div className="alert alert-danger" role="alert">
              <p>{createError}</p>
            </div>
          )}
        </RfDrawer>
      )}

      {deleteTarget && (
        <RfModal
          open
          onClose={() => !deleting && setDeleteTarget(null)}
          busy={deleting}
          icon={<Trash2 className="ic" size={20} />}
          iconTone="danger"
          title="Qayta baholash o‘chirilsinmi?"
          description="Haqiqatan ham ushbu qayta baholashni o‘chirmoqchimisiz?"
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Bekor qilish
              </button>
              <button type="button" className={`btn btn-danger${deleting ? " is-loading" : ""}`} onClick={confirmDelete} disabled={deleting}>
                O‘chirish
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
