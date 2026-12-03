"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Filter,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { formatCompact, formatDate, formatDateTime, formatNumber, formatSom } from "@/lib/format";
import type { TransferRow, TransferStatusValue } from "@/lib/transfers";
import { RfDrawer, RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import "../sotuvlar.css";
import "../ombor.css";
import "./inventarizatsiya.css";

type BranchOption = { id: string; name: string };
type ColumnKey =
  | "code"
  | "name"
  | "fromBranch"
  | "toBranch"
  | "qty"
  | "status"
  | "createdBy"
  | "receivedBy"
  | "amount"
  | "sentAt"
  | "receivedAt";

const ALL_COLUMNS: { key: ColumnKey; label: string }[] = [
  { key: "code", label: "ID" },
  { key: "name", label: "Nomi" },
  { key: "fromBranch", label: "Filialdan" },
  { key: "toBranch", label: "Filialga" },
  { key: "qty", label: "Miqdori" },
  { key: "status", label: "Holat" },
  { key: "createdBy", label: "Yaratdi" },
  { key: "receivedBy", label: "Qabul qildi" },
  { key: "amount", label: "Summa" },
  { key: "sentAt", label: "Jo‘natish sanasi" },
  { key: "receivedAt", label: "Qabul qilish sanasi" },
];

const STATUS_OPTIONS: [TransferStatusValue, string][] = [
  ["NEW", "Yangi"],
  ["PENDING", "Kutilmoqda"],
  ["VERIFYING", "Tekshirilmoqda"],
  ["COMPLETED", "Yakunlangan"],
  ["CANCELED", "Bekor qilingan"],
];

const PAGE_SIZES = [10, 20, 50];

function defaultTransferNameClient() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `Transfer ${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function transferStatusBadge(status: TransferStatusValue) {
  if (status === "COMPLETED") {
    return (
      <span className="badge badge-success">
        <span className="bd" />
        Yakunlangan
      </span>
    );
  }
  if (status === "PENDING") {
    return (
      <span className="badge badge-warning">
        <span className="bd" />
        Kutilmoqda
      </span>
    );
  }
  if (status === "VERIFYING") {
    return (
      <span className="badge badge-accent">
        <span className="bd" />
        Tekshirilmoqda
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

export function TransfersView({
  transfers: initialTransfers,
  branches,
  branchId,
  branchName,
}: {
  transfers: TransferRow[];
  branches: BranchOption[];
  branchId: string | null;
  branchName: string | null;
}) {
  const router = useRouter();
  const [transfers, setTransfers] = useState<TransferRow[]>(initialTransfers);
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [fromFilter, setFromFilter] = useState("");
  const [toFilter, setToFilter] = useState("");
  const [sentDateFilter, setSentDateFilter] = useState("");
  const [receivedDateFilter, setReceivedDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [colsOpen, setColsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Set<ColumnKey>>(
    () => new Set(ALL_COLUMNS.map((c) => c.key))
  );

  // Create drawer
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState(defaultTransferNameClient);
  const [fromFile, setFromFile] = useState<"no" | "yes">("no");
  const [fromBranchId, setFromBranchId] = useState(branchId ?? branches[0]?.id ?? "");
  const [toBranchId, setToBranchId] = useState("");
  const [note, setNote] = useState("");
  const [fileItems, setFileItems] = useState<{ sku: string; qty: number }[]>([]);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<TransferRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function refreshList() {
    const res = await fetch("/api/stock-transfers");
    if (res.ok) {
      const data = await res.json();
      setTransfers(data.transfers ?? []);
    }
    router.refresh();
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transfers.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (fromFilter && t.fromBranch.id !== fromFilter) return false;
      if (toFilter && t.toBranch.id !== toFilter) return false;
      if (sentDateFilter) {
        const ref = t.sentAt ?? t.createdAt;
        if (!ref.startsWith(sentDateFilter)) return false;
      }
      if (receivedDateFilter) {
        if (!t.receivedAt || !t.receivedAt.startsWith(receivedDateFilter)) return false;
      }
      if (q) {
        const hit =
          t.code.toLowerCase().includes(q) ||
          t.name.toLowerCase().includes(q) ||
          t.fromBranch.name.toLowerCase().includes(q) ||
          t.toBranch.name.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [transfers, statusFilter, fromFilter, toFilter, sentDateFilter, receivedDateFilter, query]);

  const totals = useMemo(() => {
    const waiting = transfers.filter((t) => t.status === "PENDING" || t.status === "VERIFYING" || t.status === "NEW").length;
    const completed = transfers.filter((t) => t.status === "COMPLETED").length;
    const totalAmount = transfers
      .filter((t) => t.status !== "CANCELED")
      .reduce((sum, t) => sum + t.totalAmount, 0);
    return { total: transfers.length, waiting, completed, totalAmount };
  }, [transfers]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const anyFilter = Boolean(query || statusFilter || fromFilter || toFilter || sentDateFilter || receivedDateFilter);

  function resetFilters() {
    setQuery("");
    setStatusFilter("");
    setFromFilter("");
    setToFilter("");
    setSentDateFilter("");
    setReceivedDateFilter("");
    setPage(1);
  }

  function openCreateDrawer() {
    const defaultFrom = branchId ?? branches[0]?.id ?? "";
    const defaultTo = branches.find((b) => b.id !== defaultFrom)?.id ?? "";
    setNewName(defaultTransferNameClient());
    setFromFile("no");
    setFromBranchId(defaultFrom);
    setToBranchId(defaultTo);
    setNote("");
    setFileItems([]);
    setFileName("");
    setFileError("");
    setCreateError("");
    setCreateOpen(true);
  }

  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const rows = [{ "Shtrix-kod": "100001", Miqdori: 5 }];
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [{ wch: 18 }, { wch: 12 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Transfer");
    XLSX.writeFile(book, "transfer-shablon.xlsx");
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
      const qtyKey = headers.find((h) => /miqdor|soni|qty|count/i.test(h)) ?? headers[1];
      const parsed = json
        .map((r) => ({
          sku: String(r[skuKey] ?? "").trim(),
          qty: Math.max(1, Math.round(Number(r[qtyKey] ?? 1))),
        }))
        .filter((r) => r.sku.length > 0);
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
    if (!fromBranchId || !toBranchId) {
      setCreateError("Jo‘natuvchi va qabul qiluvchi filiallarni tanlang");
      return;
    }
    if (fromBranchId === toBranchId) {
      setCreateError("Ikkita boshqa filial tanlang");
      return;
    }
    setCreating(true);
    setCreateError("");
    const res = await fetch("/api/stock-transfers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        draft: true,
        name: newName.trim() || defaultTransferNameClient(),
        fromBranchId,
        toBranchId,
        fromFile: fromFile === "yes",
        note: note.trim() || undefined,
        items: fromFile === "yes" ? fileItems : [],
      }),
    });
    const data = await res.json().catch(() => ({}));
    setCreating(false);
    if (!res.ok) {
      setCreateError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setCreateOpen(false);
    toast.success("Transfer yaratildi");
    router.push(`/admin/yangi-dizayn/ombor/otkazmalar/${data.id}`);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await fetch(`/api/stock-transfers/${deleteTarget.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setDeleting(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    toast.success("Transfer o‘chirildi");
    setDeleteTarget(null);
    await refreshList();
  }

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const rows = filtered.map((t) => ({
      ID: t.code,
      Nomi: t.name,
      Filialdan: t.fromBranch.name,
      Filialga: t.toBranch.name,
      Miqdori: t.totalQty,
      Summa: t.totalAmount,
      Holat: STATUS_OPTIONS.find(([k]) => k === t.status)?.[1] ?? t.status,
      Yaratdi: t.createdByName,
      "Qabul qildi": t.receivedByName ?? "",
      "Jo'natish sanasi": t.sentAt ? formatDateTime(t.sentAt) : "",
      "Qabul qilish sanasi": t.receivedAt ? formatDateTime(t.receivedAt) : "",
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [
      { wch: 12 }, { wch: 24 }, { wch: 18 }, { wch: 18 }, { wch: 10 },
      { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 18 },
    ];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Transferlar");
    XLSX.writeFile(book, `transferlar-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <div className="sv-page inv-page">
      <div className="page-h">
        <div className="ttl">
          <h1 className="t-h1">Transfer</h1>
          <p className="t-body-sm">
            {branchName ? `«${branchName}» filiali bo‘yicha tovar o‘tkazmalari` : "Filiallar o‘rtasida tovar o‘tkazmalari"}
          </p>
        </div>
        <div className="acts">
          <button type="button" className="btn btn-primary btn-lg" onClick={openCreateDrawer} disabled={branches.length < 2}>
            <Plus className="ic" size={18} />
            Yangi transfer
          </button>
        </div>
      </div>

      <div className="sv-kpis">
        <div className="card kpi sv-kpi sv-hero sv-hero-primary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Jami transferlar</span>
            <span className="kpi-val">{formatNumber(totals.total)}<small>ta</small></span>
            <span className="kpi-foot">{totals.waiting} ta jarayonda</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-info">
          <div className="sv-kpi-body">
            <span className="kpi-label">Kutilmoqda</span>
            <span className="kpi-val">{formatNumber(totals.waiting)}<small>ta</small></span>
            <span className="kpi-foot">Yangi, yo‘lda va tekshiruvda</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-success">
          <div className="sv-kpi-body">
            <span className="kpi-label">Yakunlangan</span>
            <span className="kpi-val">{formatNumber(totals.completed)}<small>ta</small></span>
            <span className="kpi-foot">Qabul qilib bo‘lingan</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-secondary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Umumiy summa</span>
            <span className="kpi-val">{formatCompact(totals.totalAmount)}<small>UZS</small></span>
            <span className="kpi-foot">Sotuv qiymati bo‘yicha</span>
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
              <span className="label">Jo‘natish sanasi</span>
              <span className="control">
                <input type="date" value={sentDateFilter} onChange={(e) => { setSentDateFilter(e.target.value); setPage(1); }} />
              </span>
            </label>
            <label className="field">
              <span className="label">Qabul qilish sanasi</span>
              <span className="control">
                <input type="date" value={receivedDateFilter} onChange={(e) => { setReceivedDateFilter(e.target.value); setPage(1); }} />
              </span>
            </label>
            <label className="field">
              <span className="label">Holat</span>
              <RfSelect value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }}>
                <option value="">Barchasi</option>
                {STATUS_OPTIONS.map(([val, label]) => (
                  <option key={val} value={val}>{label}</option>
                ))}
              </RfSelect>
            </label>
            <label className="field">
              <span className="label">Jo‘natuvchi filial</span>
              <RfSelect value={fromFilter} onChange={(v) => { setFromFilter(v); setPage(1); }}>
                <option value="">Barchasi</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </RfSelect>
            </label>
            <label className="field">
              <span className="label">Qabul qiluvchi filial</span>
              <RfSelect value={toFilter} onChange={(v) => { setToFilter(v); setPage(1); }}>
                <option value="">Barchasi</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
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
              <ArrowLeftRight className="ic" size={28} />
            </span>
            <h4>Ma’lumotlar topilmadi</h4>
            <p>
              {branches.length < 2
                ? "Filiallar o‘rtasida transfer uchun kamida 2 ta filial bo‘lishi kerak."
                : "Yangi transfer yarating yoki filtrlarni o‘zgartiring."}
            </p>
            {anyFilter ? (
              <button type="button" className="btn btn-outline" onClick={resetFilters}>
                Filtrlarni tozalash
              </button>
            ) : branches.length >= 2 ? (
              <button type="button" className="btn btn-primary" onClick={openCreateDrawer}>
                <Plus className="ic" size={16} />
                Yangi transfer
              </button>
            ) : null}
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  {visibleCols.has("code") && <th>ID</th>}
                  {visibleCols.has("name") && <th>Nomi</th>}
                  {visibleCols.has("fromBranch") && <th>Filialdan</th>}
                  {visibleCols.has("toBranch") && <th>Filialga</th>}
                  {visibleCols.has("qty") && <th className="r">Miqdori</th>}
                  {visibleCols.has("status") && <th>Holat</th>}
                  {visibleCols.has("createdBy") && <th>Yaratdi</th>}
                  {visibleCols.has("receivedBy") && <th>Qabul qildi</th>}
                  {visibleCols.has("amount") && <th className="r">Summa</th>}
                  {visibleCols.has("sentAt") && <th>Jo‘natish sanasi</th>}
                  {visibleCols.has("receivedAt") && <th>Qabul qilish sanasi</th>}
                  <th className="r">Harakat</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((t) => {
                  const canDelete = t.status === "NEW" || t.status === "CANCELED";
                  return (
                    <tr key={t.id}>
                      {visibleCols.has("code") && <td className="mono">{t.code}</td>}
                      {visibleCols.has("name") && (
                        <td>
                          <Link href={`/admin/yangi-dizayn/ombor/otkazmalar/${t.id}`} className="strong">
                            {t.name}
                          </Link>
                        </td>
                      )}
                      {visibleCols.has("fromBranch") && <td>{t.fromBranch.name}</td>}
                      {visibleCols.has("toBranch") && <td>{t.toBranch.name}</td>}
                      {visibleCols.has("qty") && <td className="r mono">{formatNumber(t.totalQty)}</td>}
                      {visibleCols.has("status") && <td>{transferStatusBadge(t.status)}</td>}
                      {visibleCols.has("createdBy") && <td>{t.createdByName}</td>}
                      {visibleCols.has("receivedBy") && <td>{t.receivedByName ?? <span className="muted">—</span>}</td>}
                      {visibleCols.has("amount") && <td className="r mono">{formatSom(t.totalAmount)}</td>}
                      {visibleCols.has("sentAt") && (
                        <td className="mono">{t.sentAt ? formatDate(t.sentAt) : "—"}</td>
                      )}
                      {visibleCols.has("receivedAt") && (
                        <td className="mono">{t.receivedAt ? formatDate(t.receivedAt) : "—"}</td>
                      )}
                      <td className="r">
                        <button
                          type="button"
                          className="btn btn-icon btn-danger-soft"
                          disabled={!canDelete}
                          onClick={() => setDeleteTarget(t)}
                          title={canDelete ? "O‘chirish" : "Faqat yangi yoki bekor qilingan transferni o‘chirish mumkin"}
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
              <span className="t-caption">Jami {filtered.length} ta transfer</span>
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
          title="Yangi transfer"
          width={560}
          className="rfm-xl"
          busy={creating}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setCreateOpen(false)} disabled={creating}>
                Bekor qilish
              </button>
              <button
                type="submit"
                className={`btn btn-primary${creating ? " is-loading" : ""}`}
                disabled={creating || !fromBranchId || !toBranchId || fromBranchId === toBranchId}
              >
                Davom etish
              </button>
            </>
          }
        >
          <RfField label="Transferni nomlang">
            <span className="control">
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nomini kiriting" />
            </span>
          </RfField>

          <RfField label="Fayldan transfer" group>
            <RfSegment
              value={fromFile}
              onChange={setFromFile}
              ariaLabel="Fayldan transfer"
              options={[
                ["no", "Yo‘q"],
                ["yes", "Ha"],
              ]}
            />
          </RfField>

          <RfField label="Jo‘natuvchi filial" required>
            <RfSelect value={fromBranchId} onChange={setFromBranchId}>
              <option value="">Filialni tanlang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </RfSelect>
          </RfField>

          <RfField label="Qabul qiluvchi filial" required>
            <RfSelect value={toBranchId} onChange={setToBranchId}>
              <option value="">Filialni tanlang</option>
              {branches
                .filter((b) => b.id !== fromBranchId)
                .map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
            </RfSelect>
          </RfField>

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
              {fileItems.length > 0 && <p className="help is-success">{fileItems.length} ta qator tayyor</p>}
              {fileError && <p className="help is-error">{fileError}</p>}
            </div>
          )}

          <RfField label="Izoh" optional>
            <span className="control">
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qo‘shimcha eslatma" />
            </span>
          </RfField>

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
          title="Transferni o‘chirish"
          description="Bu transfer butunlay o‘chiriladi."
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Bekor qilish
              </button>
              <button type="button" className={`btn btn-danger${deleting ? " is-loading" : ""}`} onClick={confirmDelete} disabled={deleting}>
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
