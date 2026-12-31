"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Barcode,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Flag,
  History,
  Lock,
  LockOpen,
  Printer,
  Search,
  Settings2,
  Trash2,
  Upload,
} from "lucide-react";
import toast from "@/lib/i18n/toast";
import { ProductImage } from "@/components/ui/ProductImage";
import { formatDate, formatNumber, formatSom } from "@/lib/format";
import type { AuditDetailItem, AuditDetailPayload } from "@/lib/inventoryAudit";
import { LegacyScope } from "../LegacyScope";
import { RfField, RfModal, RfSegment } from "../RfModal";
import { formatQty, lineTotal, roundQty } from "@/lib/qty";
import "../sotuvlar.css";
import "../ombor.css";
import "./inventarizatsiya.css";
import { SHEET_OPTIONS, sheetNumber } from "@/lib/sheetNumber";
import { lineQty, roundToUnit, totalParts, totalText, type QtyTotal } from "@/lib/units";
import { QtyInput, useFractions } from "../QtyInput";

type CatalogOption = {
  id: string;
  name: string;
  sku: string;
  unit: string;
  stock: number;
};

type ViewMode = "scan" | "result";
type ScanSubTab = "scanned" | "shortage" | "surplus" | "new" | "all" | "disputed";
type ResultActionTab = "new" | "shortage" | "surplus" | "matched";
type ScanColKey = "image" | "name" | "sku" | "category" | "expected" | "counted" | "diff" | "moves";

const SCAN_COLUMNS: { key: ScanColKey; label: string }[] = [
  { key: "image", label: "Rasm" },
  { key: "name", label: "Nomi" },
  { key: "sku", label: "Shtrix-kod / Artikul" },
  { key: "category", label: "Kategoriya" },
  { key: "expected", label: "E‘lon qilingan" },
  { key: "counted", label: "Skanerlangan" },
  { key: "diff", label: "Farq" },
  { key: "moves", label: "Mahsulot harakati" },
];

const PAGE_SIZES = [5, 10, 20, 30, 50];

function formatTime(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function AuditTotal({ total }: { total: QtyTotal }) {
  const [qty, unit] = totalParts(total);
  return <>{qty}<small>{unit}</small></>;
}

export function InventarizatsiyaDetailView({
  initialAudit,
  initialMode,
  catalogProducts,
  currentUserId,
  isAdmin,
}: {
  initialAudit: AuditDetailPayload;
  initialMode: ViewMode;
  catalogProducts: CatalogOption[];
  currentUserId: string;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [audit, setAudit] = useState<AuditDetailPayload>(initialAudit);
  const [mode, setMode] = useState<ViewMode>(
    initialAudit.status === "IN_PROGRESS" ? initialMode : initialMode
  );

  // Scan controls
  const [scanCode, setScanCode] = useState("");
  const [entryMode, setEntryMode] = useState<"scan" | "manual">("scan");
  const fractions = useFractions();
  const [manualQty, setManualQty] = useState("1");
  const [subTab, setSubTab] = useState<ScanSubTab>(
    initialAudit.status === "IN_PROGRESS" ? "all" : "all"
  );
  const [tableSearch, setTableSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [colsOpen, setColsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Set<ScanColKey>>(
    () => new Set(["image", "name", "sku", "expected", "counted", "diff", "moves"])
  );
  const [draftCounts, setDraftCounts] = useState<Record<string, string>>({});
  const [logsOpen, setLogsOpen] = useState(true);

  // Modals
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadRows, setUploadRows] = useState<{ sku: string; qty: number; name?: string }[]>([]);
  const [uploadFileName, setUploadFileName] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportScope, setReportScope] = useState<"summary" | "with_items">("with_items");
  const [reportFormat, setReportFormat] = useState<"excel" | "print">("excel");

  const [finishOpen, setFinishOpen] = useState(false);
  const [applyToStock, setApplyToStock] = useState(true);
  const [finishing, setFinishing] = useState(false);

  const [resultTab, setResultTab] = useState<ResultActionTab>("shortage");

  const isFinished = audit.status !== "IN_PROGRESS";
  const isLockedForMe = audit.locked && audit.lockedById !== currentUserId;
  const canEdit = !isFinished && !isLockedForMe;

  const suggestions = useMemo(() => {
    const q = scanCode.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    return catalogProducts
      .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .slice(0, 6);
  }, [scanCode, catalogProducts]);

  const tabCounts = useMemo(() => {
    let scanned = 0;
    let shortage = 0;
    let surplus = 0;
    let isNew = 0;
    let all = 0;
    let disputed = 0;
    for (const item of audit.items) {
      if (item.scanned) scanned += 1;
      if (item.isNew) {
        isNew += 1;
      } else {
        all += 1;
        if (item.countedQty < item.expectedQty) shortage += 1;
        else if (item.countedQty > item.expectedQty) surplus += 1;
      }
      if (item.disputed || item.soldDuringAudit > 0 || item.transferDuringAudit !== 0) {
        disputed += 1;
      }
    }
    return { scanned, shortage, surplus, new: isNew, all, disputed };
  }, [audit.items]);

  const filteredItems = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return audit.items.filter((item) => {
      if (subTab === "scanned" && !item.scanned) return false;
      if (subTab === "shortage" && (item.isNew || item.countedQty >= item.expectedQty)) return false;
      if (subTab === "surplus" && (item.isNew || item.countedQty <= item.expectedQty)) return false;
      if (subTab === "new" && !item.isNew) return false;
      if (subTab === "all" && item.isNew) return false;
      if (
        subTab === "disputed" &&
        !item.disputed &&
        item.soldDuringAudit === 0 &&
        item.transferDuringAudit === 0
      ) {
        return false;
      }
      if (q) {
        return (
          item.productName.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          (item.categoryName ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [audit.items, subTab, tableSearch]);

  const pageCount = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  async function submitScan(payload: Record<string, unknown>, successMsg?: string) {
    const res = await fetch(`/api/inventory-audits/${audit.id}/scan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return null;
    }
    if (data.audit) setAudit(data.audit);
    if (successMsg) toast.success(successMsg);
    return data;
  }

  async function handleBarcodeSubmit(override?: { productId?: string; sku?: string }) {
    if (!canEdit) return;
    const sku = override?.sku ?? scanCode.trim();
    const productId = override?.productId;
    if (!sku && !productId) return;

    const qty = entryMode === "manual" ? lineQty(manualQty, null, fractions) : 1;
    const data = await submitScan({
      action: "scan",
      productId,
      sku,
      qty,
      mode: "increment",
    });
    if (data) {
      setScanCode("");
      if (data.matchedIsNew) {
        toast(`Yangi shtrix-kod qo‘shildi: ${data.matchedName}`);
      } else {
        toast.success(`${data.matchedName} (+${qty})`, { id: "inv-scan-ok" });
      }
    }
  }

  async function commitInlineQty(item: AuditDetailItem, rawValue: string) {
    if (!canEdit) return;
    const trimmed = rawValue.trim();
    setDraftCounts((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    if (trimmed === "") {
      if (!item.scanned) return;
      await submitScan({ action: "scan", itemId: item.id, clear: true });
      return;
    }
    const num = Math.max(0, roundToUnit(trimmed, item.unit, fractions));
    if (!Number.isFinite(num)) return;
    if (item.scanned && num === item.countedQty) return;
    await submitScan({ action: "scan", itemId: item.id, qty: num, mode: "set" });
  }

  async function handleLockToggle() {
    if (isFinished) return;
    if (audit.locked && audit.lockedById !== currentUserId && !isAdmin) {
      toast.error("Faqat bloklagan foydalanuvchi yoki administrator blokdan chiqarishi mumkin");
      return;
    }
    const res = await fetch(`/api/inventory-audits/${audit.id}/lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locked: !audit.locked }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    if (data.audit) setAudit(data.audit);
    toast.success(audit.locked ? "Blokdan chiqarildi" : "Inventarizatsiya bloklandi");
  }

  async function handleFinish() {
    setFinishing(true);
    const res = await fetch(`/api/inventory-audits/${audit.id}/finish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applyToStock }),
    });
    const data = await res.json().catch(() => ({}));
    setFinishing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setFinishOpen(false);
    if (data.audit) setAudit(data.audit);
    setMode("result");
    toast.success(applyToStock ? "Inventarizatsiya yakunlandi va qoldiqlar yangilandi" : "Inventarizatsiya yakunlandi");
    router.refresh();
  }

  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const sample = audit.items.slice(0, 5).map((i) => ({
      "Shtrix-kod": i.sku,
      Nomi: i.productName,
      Miqdori: i.expectedQty,
    }));
    const rows = sample.length ? sample : [{ "Shtrix-kod": "100001", Nomi: "Namuna mahsulot", Miqdori: 5 }];
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [{ wch: 18 }, { wch: 30 }, { wch: 12 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Shablon");
    XLSX.writeFile(book, `inventarizatsiya-shablon-${audit.code}.xlsx`);
  }

  async function handleFileSelect(file: File) {
    setUploadError("");
    setUploadFileName(file.name);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, SHEET_OPTIONS);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (json.length === 0) {
        setUploadError("Fayl bo‘sh");
        return;
      }
      const headers = Object.keys(json[0]);
      const skuKey = headers.find((h) => /shtrix|barcode|sku|kod/i.test(h)) ?? headers[0];
      const qtyKey = headers.find((h) => /miqdor|soni|qty|count/i.test(h)) ?? headers[1];
      const nameKey = headers.find((h) => /nom|name|mahsulot/i.test(h));
      const parsed = json
        .map((r) => ({
          sku: String(r[skuKey] ?? "").trim(),
          qty: Math.max(0, roundToUnit(sheetNumber(r[qtyKey]), null, fractions)),
          name: nameKey ? String(r[nameKey] ?? "").trim() : undefined,
        }))
        .filter((r) => r.sku.length > 0);
      if (parsed.length === 0) {
        setUploadError("Shtrix-kod ustuni topilmadi");
        return;
      }
      setUploadRows(parsed);
    } catch {
      setUploadError("Faylni o‘qib bo‘lmadi (.xlsx, .xls, .csv)");
    }
  }

  async function submitUpload() {
    if (uploadRows.length === 0) return;
    setUploading(true);
    const data = await submitScan(
      { action: "import", rows: uploadRows, mode: "set" },
      `${uploadRows.length} ta qator yuklandi`
    );
    setUploading(false);
    if (data) {
      setUploadOpen(false);
      setUploadRows([]);
      setUploadFileName("");
    }
  }

  async function exportExcel(scope: "summary" | "with_items") {
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();

    const summaryRows = [
      { Ko_rsatkich: "Nomi", Qiymat: audit.name },
      { Ko_rsatkich: "ID", Qiymat: audit.code },
      { Ko_rsatkich: "Filial", Qiymat: audit.branchName },
      { Ko_rsatkich: "Tur", Qiymat: audit.type === "FULL" ? "To'liq" : "Qisman" },
      { Ko_rsatkich: "Holat", Qiymat: audit.status === "FINISHED" ? "Yakunlangan" : audit.status === "CANCELED" ? "Bekor qilingan" : "Jarayonda" },
      { Ko_rsatkich: "Jami tekshirilgan mahsulotlar", Qiymat: totalText(audit.stats.counted) },
      { Ko_rsatkich: "Kamomadlar soni", Qiymat: totalText(audit.stats.shortage) },
      { Ko_rsatkich: "Ortiqchalar soni", Qiymat: totalText(audit.stats.surplus) },
      { Ko_rsatkich: "Tan narx bo'yicha kamomadlar", Qiymat: audit.stats.shortageCost },
      { Ko_rsatkich: "Sotuv narxi bo'yicha kamomadlar", Qiymat: audit.stats.shortageSale },
      { Ko_rsatkich: "Tan narx bo'yicha ortiqchalar", Qiymat: audit.stats.surplusCost },
      { Ko_rsatkich: "Sotuv narxi bo'yicha ortiqchalar", Qiymat: audit.stats.surplusSale },
    ];
    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    summarySheet["!cols"] = [{ wch: 34 }, { wch: 24 }];
    XLSX.utils.book_append_sheet(book, summarySheet, "Statistika");

    if (scope === "with_items") {
      const itemRows = audit.items.map((item) => ({
        Nomi: item.productName,
        "Shtrix-kod": item.sku,
        Kategoriya: item.categoryName ?? "",
        "E'lon qilingan": item.expectedQty,
        Skanerlangan: item.countedQty,
        Farq: roundQty(item.countedQty - item.expectedQty),
        Birlik: item.unit,
        "Tan narx": item.costPrice,
        "Sotuv narxi": item.salePrice,
        "Farq summasi (tan narx)": lineTotal(item.costPrice, roundQty(item.countedQty - item.expectedQty)),
        Holati: item.isNew ? "Yangi" : item.countedQty < item.expectedQty ? "Kamomad" : item.countedQty > item.expectedQty ? "Ortiqcha" : "Mos",
      }));
      const itemsSheet = XLSX.utils.json_to_sheet(itemRows);
      itemsSheet["!cols"] = [
        { wch: 28 }, { wch: 16 }, { wch: 18 }, { wch: 14 }, { wch: 14 },
        { wch: 10 }, { wch: 8 }, { wch: 14 }, { wch: 14 }, { wch: 22 }, { wch: 12 },
      ];
      XLSX.utils.book_append_sheet(book, itemsSheet, "Mahsulotlar");
    }

    XLSX.writeFile(book, `inventarizatsiya-${audit.code}.xlsx`);
  }

  // Prints (or "Save as PDF"s) in its own window with its own clean HTML/CSS, the same way SaleReceipt.tsx
  // does — calling window.print() on the admin page itself would capture the full dashboard chrome (sidebar,
  // buttons) and, if a modal was still closing, its full-screen overlay too (what used to make the PDF blank).
  function printReport(scope: "summary" | "with_items") {
    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) return;

    const statusLabel =
      audit.status === "FINISHED" ? "Yakunlangan" : audit.status === "CANCELED" ? "Bekor qilingan" : "Jarayonda";
    const typeLabel = audit.type === "FULL" ? "To'liq" : "Qisman";
    const summaryRows: [string, string][] = [
      ["Filial", audit.branchName],
      ["Tur", typeLabel],
      ["Holat", statusLabel],
      ["Jami tekshirilgan mahsulotlar", totalText(audit.stats.counted)],
      ["Kamomadlar soni", totalText(audit.stats.shortage)],
      ["Ortiqchalar soni", totalText(audit.stats.surplus)],
      ["Tan narx bo'yicha kamomadlar", formatSom(audit.stats.shortageCost)],
      ["Sotuv narxi bo'yicha kamomadlar", formatSom(audit.stats.shortageSale)],
      ["Tan narx bo'yicha ortiqchalar", formatSom(audit.stats.surplusCost)],
      ["Sotuv narxi bo'yicha ortiqchalar", formatSom(audit.stats.surplusSale)],
    ];

    const itemsTable =
      scope === "with_items"
        ? `<table>
      <thead><tr>
        <th>Nomi</th><th>Shtrix-kod</th><th>Kategoriya</th>
        <th class="num">E'lon qilingan</th><th class="num">Skanerlangan</th><th class="num">Farq</th>
        <th class="num">Tan narx</th><th class="num">Sotuv narxi</th><th class="num">Farq summasi</th><th>Holati</th>
      </tr></thead>
      <tbody>${audit.items
        .map((item) => {
          const diff = roundQty(item.countedQty - item.expectedQty);
          const holati = item.isNew ? "Yangi" : diff < 0 ? "Kamomad" : diff > 0 ? "Ortiqcha" : "Mos";
          return `<tr>
            <td>${escapeHtml(item.productName)}</td>
            <td>${escapeHtml(item.sku)}</td>
            <td>${escapeHtml(item.categoryName ?? "")}</td>
            <td class="num">${formatQty(item.expectedQty)} ${escapeHtml(item.unit)}</td>
            <td class="num">${formatQty(item.countedQty)} ${escapeHtml(item.unit)}</td>
            <td class="num">${formatQty(diff)} ${escapeHtml(item.unit)}</td>
            <td class="num">${formatSom(item.costPrice)}</td>
            <td class="num">${formatSom(item.salePrice)}</td>
            <td class="num">${formatSom(lineTotal(item.costPrice, diff))}</td>
            <td>${escapeHtml(holati)}</td>
          </tr>`;
        })
        .join("")}</tbody>
    </table>`
        : "";

    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>${escapeHtml(audit.name)}</title>
<style>
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #111; padding: 28px; }
  h1 { font-size: 20px; margin: 0 0 2px; }
  p.sub { margin: 0 0 20px; color: #666; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
  th, td { border: 1px solid #ddd; padding: 6px 10px; font-size: 12px; text-align: left; vertical-align: top; }
  th { background: #f6f6f6; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  .summary td:first-child { color: #555; width: 55%; }
  .summary td:last-child { font-weight: 600; }
  @media print { body { padding: 0; } }
</style></head><body>
<h1>${escapeHtml(audit.name)}</h1>
<p class="sub">${escapeHtml(audit.code)} &middot; ${escapeHtml(formatDate(new Date()))}</p>
<table class="summary"><tbody>${summaryRows
      .map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`)
      .join("")}</tbody></table>
${itemsTable}
<script>window.onload = () => { window.print(); };</script>
</body></html>`);
    win.document.close();
  }

  async function handleGenerateReport() {
    if (reportFormat === "excel") {
      await exportExcel(reportScope);
      setReportOpen(false);
      toast.success("Excel hisobot yuklab olindi");
    } else {
      printReport(reportScope);
      setReportOpen(false);
    }
  }

  const resultActionItems = useMemo(() => {
    if (resultTab === "new") return audit.items.filter((i) => i.isNew);
    if (resultTab === "shortage") return audit.items.filter((i) => !i.isNew && i.countedQty < i.expectedQty);
    if (resultTab === "surplus") return audit.items.filter((i) => !i.isNew && i.countedQty > i.expectedQty);
    return audit.items.filter((i) => !i.isNew && i.scanned && i.countedQty === i.expectedQty);
  }, [audit.items, resultTab]);

  return (
    <div className="sv-page inv-page">
      <div className="page-h">
        <div className="ttl">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Link href="/admin/ombor/inventarizatsiya" className="btn btn-outline btn-sm">
              <ChevronLeft className="ic" size={16} />
              Orqaga
            </Link>
            <span className="mono t-caption">#{audit.code}</span>
            {audit.status === "FINISHED" && (
              <span className="badge badge-success"><span className="bd" />Yakunlangan</span>
            )}
            {audit.status === "CANCELED" && (
              <span className="badge badge-danger"><span className="bd" />Bekor qilingan</span>
            )}
            {audit.locked && (
              <span className="badge badge-warning">
                <Lock className="ic" size={12} />
                Bloklangan{audit.lockedByName ? ` (${audit.lockedByName})` : ""}
              </span>
            )}
          </div>
          <h1 className="t-h1">{audit.name}</h1>
          <p className="t-body-sm">
            {audit.type === "FULL" ? "To‘liq inventarizatsiya" : "Qisman inventarizatsiya"} · {audit.branchName} ·{" "}
            {audit.createdByName}
          </p>
        </div>

        <div className="acts">
          {!isFinished && (
            <button
              type="button"
              className={`btn btn-lg ${audit.locked ? "btn-secondary" : "btn-outline"}`}
              onClick={handleLockToggle}
            >
              {audit.locked ? <LockOpen className="ic" size={16} /> : <Lock className="ic" size={16} />}
              {audit.locked ? "Blokdan chiqarish" : "Bloklash"}
            </button>
          )}
          {mode === "scan" ? (
            <button type="button" className="btn btn-primary btn-lg" onClick={() => setMode("result")}>
              Natijalar
              <ChevronRight className="ic" size={18} />
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-outline btn-lg" onClick={() => setMode("scan")}>
                <ChevronLeft className="ic" size={18} />
                Skanerlash
              </button>
              {!isFinished && (
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  disabled={isLockedForMe}
                  onClick={() => setFinishOpen(true)}
                >
                  <CheckCircle2 className="ic" size={18} />
                  Yakunlash
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {isFinished && (
        <div className="seg" role="tablist" aria-label="Inventarizatsiya bo‘limlari" style={{ alignSelf: "flex-start" }}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "result"}
            className={mode === "result" ? "is-active" : ""}
            onClick={() => setMode("result")}
          >
            Natijalar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "scan"}
            className={mode === "scan" ? "is-active" : ""}
            onClick={() => setMode("scan")}
          >
            Skanerlash
          </button>
        </div>
      )}

      {mode === "result" ? (
        <>
          <div className="inv-stat-grid">
            <div className="inv-stat-card">
              <span className="kpi-label">Jami tekshirilgan mahsulotlar</span>
              <b className="kpi-val"><AuditTotal total={audit.stats.counted} /></b>
              <span className="t-caption">{audit.stats.scannedItemsCount} ta pozitsiya skanerlandi</span>
            </div>
            <div className="inv-stat-card">
              <span className="kpi-label">Kamomadlar soni</span>
              <b className="kpi-val" style={{ color: audit.stats.shortageItemsCount > 0 ? "var(--danger-text)" : undefined }}>
                <AuditTotal total={audit.stats.shortage} />
              </b>
              <span className="t-caption">{audit.stats.shortageItemsCount} xil mahsulotda</span>
            </div>
            <div className="inv-stat-card">
              <span className="kpi-label">Ortiqchalar soni</span>
              <b className="kpi-val" style={{ color: audit.stats.surplusItemsCount > 0 ? "var(--success-text)" : undefined }}>
                <AuditTotal total={audit.stats.surplus} />
              </b>
              <span className="t-caption">{audit.stats.surplusItemsCount} xil mahsulotda</span>
            </div>
            <button type="button" className="inv-stat-card is-action" onClick={() => setReportOpen(true)}>
              <span className="kpi-label">Generatsiya qilish</span>
              <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                <b>Hisobot</b>
                <ArrowRight className="ic" size={20} />
              </span>
            </button>

            <div className="inv-stat-card">
              <span className="kpi-label">Tan narx bo‘yicha kamomadlar</span>
              <b className="kpi-val">{formatNumber(audit.stats.shortageCost)}<small>UZS</small></b>
            </div>
            <div className="inv-stat-card">
              <span className="kpi-label">Sotuv narxi bo‘yicha kamomadlar</span>
              <b className="kpi-val">{formatNumber(audit.stats.shortageSale)}<small>UZS</small></b>
            </div>
            <div className="inv-stat-card">
              <span className="kpi-label">Tan narx bo‘yicha ortiqchalar</span>
              <b className="kpi-val">{formatNumber(audit.stats.surplusCost)}<small>UZS</small></b>
            </div>
            <div className="inv-stat-card">
              <span className="kpi-label">Sotuv narxi bo‘yicha ortiqchalar</span>
              <b className="kpi-val">{formatNumber(audit.stats.surplusSale)}<small>UZS</small></b>
            </div>
          </div>

          <div className="card sv-card">
            <div className="tbl-bar sv-bar">
              <div className="seg" role="tablist" aria-label="Natija guruhlari">
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultTab === "shortage"}
                  className={resultTab === "shortage" ? "is-active" : ""}
                  onClick={() => setResultTab("shortage")}
                >
                  Kamomadlar ({audit.stats.shortageItemsCount})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultTab === "surplus"}
                  className={resultTab === "surplus" ? "is-active" : ""}
                  onClick={() => setResultTab("surplus")}
                >
                  Ortiqchalar ({audit.stats.surplusItemsCount})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultTab === "new"}
                  className={resultTab === "new" ? "is-active" : ""}
                  onClick={() => setResultTab("new")}
                >
                  Yangi mahsulotlar ({audit.stats.newItemsCount})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={resultTab === "matched"}
                  className={resultTab === "matched" ? "is-active" : ""}
                  onClick={() => setResultTab("matched")}
                >
                  Mos kelganlar ({audit.stats.matchedCount})
                </button>
              </div>
              <span className="grow" />
              <button type="button" className="btn btn-outline" onClick={() => exportExcel("with_items")}>
                <Download className="ic" size={16} />
                Excelga yuklash
              </button>
            </div>

            {resultActionItems.length === 0 ? (
              <div className="empty">
                <h4>Bu bo‘limda mahsulotlar yo‘q</h4>
              </div>
            ) : (
              <div className="tbl-wrap">
                <table className="tbl sv-tbl">
                  <thead>
                    <tr>
                      <th>Mahsulot</th>
                      <th>Shtrix-kod</th>
                      <th className="r">E‘lon qilingan</th>
                      <th className="r">Skanerlangan</th>
                      <th className="r">Farq</th>
                      <th className="r">Summa (tan narx)</th>
                      <th>Holat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultActionItems.map((item) => {
                      const delta = roundQty(item.countedQty - item.expectedQty);
                      return (
                        <tr key={item.id}>
                          <td><b>{item.productName}</b></td>
                          <td className="mono">{item.sku}</td>
                          <td className="r mono">{formatQty(item.expectedQty)} {item.unit}</td>
                          <td className="r mono">{formatQty(item.countedQty)} {item.unit}</td>
                          <td className="r mono">
                            <span className={delta < 0 ? "help is-error" : delta > 0 ? "help is-success" : ""}>
                              {delta > 0 ? `+${delta}` : delta}
                            </span>
                          </td>
                          <td className="r mono">{formatSom(delta * item.costPrice)}</td>
                          <td>
                            {item.isNew ? (
                              <span className="badge badge-accent">Yangi shtrix-kod</span>
                            ) : delta < 0 ? (
                              <span className="badge badge-danger">Hisobdan chiqarish</span>
                            ) : delta > 0 ? (
                              <span className="badge badge-success">Qo‘shishga</span>
                            ) : (
                              <span className="badge badge-info">Mos kelgan</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {canEdit && (
            <div className="inv-scan-bar">
              <div className="inv-scan-input">
                <span className="control control-lg">
                  <Barcode className="ic" size={18} />
                  <input
                    value={scanCode}
                    onChange={(e) => setScanCode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleBarcodeSubmit();
                      }
                    }}
                    placeholder="Shtrix-kod yoki mahsulot nomi bo‘yicha kiritish"
                    aria-label="Shtrix-kod bo‘yicha mahsulot kiritish"
                  />
                </span>
                {suggestions.length > 0 && (
                  <div className="inv-scan-suggest" role="listbox">
                    {suggestions.map((s) => (
                      <button
                        type="button"
                        key={s.id}
                        className="menu-item"
                        onClick={() => handleBarcodeSubmit({ productId: s.id, sku: s.sku })}
                      >
                        <div className="sv-cell" style={{ flex: 1 }}>
                          <b>{s.name}</b>
                          <span className="mono">{s.sku} · Qoldiq: {s.stock} {s.unit}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="seg" role="radiogroup" aria-label="Kiritish usuli">
                <button
                  type="button"
                  role="radio"
                  aria-checked={entryMode === "scan"}
                  className={entryMode === "scan" ? "is-active" : ""}
                  onClick={() => setEntryMode("scan")}
                >
                  Skanerlash
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={entryMode === "manual"}
                  className={entryMode === "manual" ? "is-active" : ""}
                  onClick={() => setEntryMode("manual")}
                >
                  Qo‘lda kiritish
                </button>
              </div>

              {entryMode === "manual" && (
                <span className="control control-lg inv-scan-qty">
                  <QtyInput
                    min={1}
                    unit={null}
                    value={manualQty}
                    onChange={setManualQty}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleBarcodeSubmit();
                      }
                    }}
                    aria-label="Miqdori"
                    placeholder="Miqdori"
                  />
                </span>
              )}

              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => handleBarcodeSubmit()}
                disabled={!scanCode.trim()}
              >
                Kiritish
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-lg"
                onClick={() => {
                  setUploadRows([]);
                  setUploadFileName("");
                  setUploadError("");
                  setUploadOpen(true);
                }}
              >
                <FileSpreadsheet className="ic" size={18} />
                Fayl yuklash
              </button>
            </div>
          )}

          <div className="card sv-card">
            <div className="tbl-bar sv-bar">
              <div className="seg om-status" role="tablist" aria-label="Skanerlash holatlari">
                {(
                  [
                    ["scanned", `Skanerlangan (${tabCounts.scanned})`],
                    ["shortage", `Kamomad (${tabCounts.shortage})`],
                    ["surplus", `Ortiqcha (${tabCounts.surplus})`],
                    ["new", `Yangilar (${tabCounts.new})`],
                    ["all", `Barchasi (${tabCounts.all})`],
                    ["disputed", `Munozarali (${tabCounts.disputed})`],
                  ] as [ScanSubTab, string][]
                ).map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    role="tab"
                    aria-selected={subTab === key}
                    className={subTab === key ? "is-active" : ""}
                    onClick={() => {
                      setSubTab(key);
                      setPage(1);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="tbl-bar sv-bar">
              <div className="control control-soft control-lg sv-search">
                <Search className="ic" size={16} />
                <input
                  placeholder="Jadval bo‘yicha qidirish"
                  value={tableSearch}
                  onChange={(e) => {
                    setTableSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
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
                        onClick={() => setVisibleCols(new Set(SCAN_COLUMNS.map((c) => c.key)))}
                      >
                        Barchasini tanlash
                      </button>
                    </div>
                    <div className="inv-cols-list">
                      {SCAN_COLUMNS.map((col) => (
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

            {filteredItems.length === 0 ? (
              <div className="empty">
                <h4>
                  {subTab === "scanned" ? "Mahsulotlarni skanerlashni boshlang" : "Mahsulot topilmadi"}
                </h4>
                <p>
                  {subTab === "scanned"
                    ? "Shtrix-kodni skanerlang yoki jadvaldan sonini qo‘lda kiriting."
                    : "Boshqa bo‘limni tanlang yoki qidiruv matnini o‘zgartiring."}
                </p>
              </div>
            ) : (
              <div className="tbl-wrap">
                <table className="tbl sv-tbl">
                  <thead>
                    <tr>
                      {visibleCols.has("image") && <th>Rasm</th>}
                      {visibleCols.has("name") && <th>Nomi</th>}
                      {visibleCols.has("sku") && <th>Shtrix-kod</th>}
                      {visibleCols.has("category") && <th>Kategoriya</th>}
                      {visibleCols.has("expected") && <th className="r">E‘lon qilingan</th>}
                      {visibleCols.has("counted") && <th className="r">Skanerlangan</th>}
                      {visibleCols.has("diff") && <th className="r">Farq</th>}
                      {visibleCols.has("moves") && <th>Mahsulot harakati</th>}
                      {canEdit && <th className="r">Amal</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((item) => {
                      const delta = roundQty(item.countedQty - item.expectedQty);
                      const draftVal = draftCounts[item.id];
                      const inputVal =
                        draftVal !== undefined ? draftVal : item.scanned ? String(item.countedQty) : "";
                      return (
                        <tr key={item.id}>
                          {visibleCols.has("image") && (
                            <td>
                              <LegacyScope>
                                <ProductImage src={item.imageUrl} name={item.productName} className="w-10 h-10 rounded-lg object-cover" />
                              </LegacyScope>
                            </td>
                          )}
                          {visibleCols.has("name") && (
                            <td>
                              <div className="sv-cell">
                                <b>{item.productName}</b>
                                {item.isNew && <span className="badge badge-sm badge-accent">Yangi</span>}
                              </div>
                            </td>
                          )}
                          {visibleCols.has("sku") && <td className="mono">{item.sku}</td>}
                          {visibleCols.has("category") && <td>{item.categoryName ?? "—"}</td>}
                          {visibleCols.has("expected") && (
                            <td className="r mono">{formatQty(item.expectedQty)} {item.unit}</td>
                          )}
                          {visibleCols.has("counted") && (
                            <td className="r">
                              {canEdit ? (
                                <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                  <QtyInput
                                    min={0}
                                    placeholder="0"
                                    className="inv-count-input"
                                    unit={item.unit}
                                    value={inputVal}
                                    onChange={(text) => setDraftCounts((prev) => ({ ...prev, [item.id]: text }))}
                                    onBlur={(e) => commitInlineQty(item, e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.currentTarget.blur();
                                      }
                                    }}
                                    aria-label={`${item.productName} skanerlangan miqdori`}
                                  />
                                  <span className="t-caption">{item.unit}</span>
                                </div>
                              ) : (
                                <span className="mono strong">{formatQty(item.countedQty)} {item.unit}</span>
                              )}
                            </td>
                          )}
                          {visibleCols.has("diff") && (
                            <td className="r mono">
                              <span className={delta < 0 ? "help is-error" : delta > 0 ? "help is-success" : ""}>
                                {delta > 0 ? `+${delta}` : delta}
                              </span>
                            </td>
                          )}
                          {visibleCols.has("moves") && (
                            <td>
                              <div className="inv-moves">
                                <span className="inv-move-chip" title="Audit davomida sotilgan">
                                  Sotilgan: {item.soldDuringAudit}
                                </span>
                                <span className="inv-move-chip" title="Audit davomida transfer">
                                  Transfer: {item.transferDuringAudit}
                                </span>
                                {delta > 0 && (
                                  <span className="inv-move-chip is-plus" title="Inventarizatsiyadan so‘ng qo‘shishga">
                                    +{delta}
                                  </span>
                                )}
                                {delta < 0 && (
                                  <span className="inv-move-chip is-minus" title="Inventarizatsiyadan so‘ng hisobdan chiqarishga">
                                    {delta}
                                  </span>
                                )}
                              </div>
                            </td>
                          )}
                          {canEdit && (
                            <td className="r">
                              <div className="inv-row-acts">
                                <button
                                  type="button"
                                  className={`btn btn-icon ${item.disputed ? "btn-primary" : "btn-ghost"}`}
                                  title="Munozarali deb belgilash"
                                  onClick={() => submitScan({ action: "toggleDisputed", itemId: item.id })}
                                >
                                  <Flag className="ic" size={14} />
                                </button>
                                {(item.isNew || item.scanned) && (
                                  <button
                                    type="button"
                                    className="btn btn-icon btn-danger-soft"
                                    title={item.isNew ? "O‘chirish" : "Skanerni tozalash"}
                                    onClick={() => submitScan({ action: "removeItem", itemId: item.id })}
                                  >
                                    <Trash2 className="ic" size={14} />
                                  </button>
                                )}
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

            <div className="sv-foot">
              <div className="om-foot-start">
                <span className="t-caption">Jami {filteredItems.length} ta pozitsiya</span>
                {pageCount > 1 && (
                  <nav className="pager" aria-label="Sahifalar">
                    <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                      <ChevronLeft className="ic" size={16} />
                    </button>
                    <span className="t-caption mono" style={{ padding: "0 8px" }}>
                      {currentPage} / {pageCount}
                    </span>
                    <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>
                      <ChevronRight className="ic" size={16} />
                    </button>
                  </nav>
                )}
              </div>
              <div className="om-foot-end">
                <button type="button" className="btn btn-outline" onClick={() => exportExcel("with_items")}>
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
          </div>
        </>
      )}

      {/* Activity log accordion */}
      <div className="card sv-card">
        <div className="inv-logs">
          <button
            type="button"
            className="rfm-collapse-h"
            onClick={() => setLogsOpen((v) => !v)}
            aria-expanded={logsOpen}
          >
            <History className="ic" size={18} />
            <b className="rfm-collapse-t">Harakatlar tarixi ({audit.logs.length})</b>
            <ChevronDown className="ic rfm-chev" size={18} />
          </button>
          {logsOpen && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {audit.logs.map((log) => (
                <div key={log.id} className="inv-log-row">
                  <span className="mono t-caption">{formatDate(log.createdAt)} | {formatTime(log.createdAt)}</span>
                  <b>{log.userName}</b>
                  <span>{log.action}</span>
                  {log.detail && <span className="muted">· {log.detail}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Upload Excel/CSV modal */}
      {uploadOpen && (
        <RfModal
          open
          onClose={() => !uploading && setUploadOpen(false)}
          busy={uploading}
          icon={<FileSpreadsheet className="ic" size={20} />}
          title="Fayldan yuklash"
          description="Shtrix-kod va miqdor ustunlari bor Excel yoki CSV faylni yuklang."
          width={560}
          footer={
            <>
              <button type="button" className="btn btn-outline rfm-f-start" onClick={downloadTemplate}>
                <Download className="ic" size={16} />
                Shablonni yuklab olish
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setUploadOpen(false)} disabled={uploading}>
                Bekor qilish
              </button>
              <button
                type="button"
                className={`btn btn-primary${uploading ? " is-loading" : ""}`}
                disabled={uploadRows.length === 0 || uploading}
                onClick={submitUpload}
              >
                Yuklash ({uploadRows.length})
              </button>
            </>
          }
        >
          <label className="upload">
            <span className="up-ic"><Upload className="ic" size={20} /></span>
            <b className="t-label">{uploadFileName || "Faylni bu sohaga torting yoki ko‘rish uchun bosing"}</b>
            <span className="t-caption">.xlsx, .xls, .csv</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="sr"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileSelect(file);
                e.target.value = "";
              }}
            />
          </label>
          {uploadRows.length > 0 && (
            <div className="alert alert-success">
              <p>{uploadRows.length} ta shtrix-kodli qator o‘qildi. Tasdiqlashda skanerlangan miqdorlar yangilanadi.</p>
            </div>
          )}
          {uploadError && (
            <div className="alert alert-danger" role="alert">
              <p>{uploadError}</p>
            </div>
          )}
        </RfModal>
      )}

      {/* Report modal */}
      {reportOpen && (
        <RfModal
          open
          onClose={() => setReportOpen(false)}
          icon={<Printer className="ic" size={20} />}
          title="Hisobot yaratish"
          width={480}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setReportOpen(false)}>
                Bekor qilish
              </button>
              <button type="button" className="btn btn-primary" onClick={handleGenerateReport}>
                Generatsiya qilish
              </button>
            </>
          }
        >
          <RfField label="Hisobot turi" group>
            <RfSegment
              value={reportScope}
              onChange={setReportScope}
              ariaLabel="Hisobot turi"
              options={[
                ["summary", "Mahsulotlarsiz"],
                ["with_items", "Mahsulotlar bilan"],
              ]}
            />
          </RfField>
          <RfField label="Hisobot formati" group>
            <RfSegment
              value={reportFormat}
              onChange={setReportFormat}
              ariaLabel="Hisobot formati"
              options={[
                ["excel", "Excel"],
                ["print", "Chop etish / PDF"],
              ]}
            />
          </RfField>
        </RfModal>
      )}

      {/* Finish confirmation modal */}
      {finishOpen && (
        <RfModal
          open
          onClose={() => !finishing && setFinishOpen(false)}
          busy={finishing}
          icon={<CheckCircle2 className="ic" size={20} />}
          iconTone="info"
          title="Inventarizatsiyani yakunlash"
          description="Yakunlangandan so‘ng skanerlangan ma’lumotlar o‘zgartirilmaydi."
          width={520}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setFinishOpen(false)} disabled={finishing}>
                Bekor qilish
              </button>
              <button
                type="button"
                className={`btn btn-primary${finishing ? " is-loading" : ""}`}
                onClick={handleFinish}
                disabled={finishing}
              >
                Tasdiqlash va yakunlash
              </button>
            </>
          }
        >
          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="t-body-sm">Skanerlangan:</span>
              <b className="mono">{totalText(audit.stats.counted)}</b>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="t-body-sm">Kamomad:</span>
              <b className="mono help is-error">{totalText(audit.stats.shortage)} ({formatSom(audit.stats.shortageCost)})</b>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="t-body-sm">Ortiqcha:</span>
              <b className="mono help is-success">{totalText(audit.stats.surplus)} ({formatSom(audit.stats.surplusCost)})</b>
            </div>
          </div>

          <label className="check">
            <input
              type="checkbox"
              checked={applyToStock}
              onChange={(e) => setApplyToStock(e.target.checked)}
            />
            <span className="box" />
            <span>
              <b>Ombordagi qoldiqlarni skanerlangan miqdorga moslashtirish</b>
              <span className="opt-desc">
                {audit.branchName} filialidagi mahsulot qoldiqlari skanerlangan sonlarga tenglashtiriladi.
              </span>
            </span>
          </label>

          {applyToStock && audit.stats.shortageItemsCount > 0 && (
            <div className="alert alert-warning">
              <AlertTriangle className="ic a-ic" size={18} />
              <p>Skanerlanmagan yoki kam chiqqan {totalText(audit.stats.shortage)} mahsulot ombordan hisobdan chiqariladi.</p>
            </div>
          )}
        </RfModal>
      )}
    </div>
  );
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
