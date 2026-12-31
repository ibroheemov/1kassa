"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Download,
  MessageSquareText,
  Pencil,
  Printer,
  Search,
  Settings2,
  SlidersHorizontal,
} from "lucide-react";
import toast from "@/lib/i18n/toast";
import { formatNumber, formatSom } from "@/lib/format";
import {
  REVALUATION_ROUNDING_OPTIONS,
  REVALUATION_TYPE_LABEL,
  roundByStep,
  type RevaluationDetail,
  type RevaluationItemRow,
  type RevaluationTypeValue,
} from "@/lib/revaluation";
import { RfDrawer, RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import { revaluationStatusBadge } from "./RevaluationsListView";
import "../sotuvlar.css";
import "../ombor.css";
import "./inventarizatsiya.css";
import { formatQty } from "@/lib/qty";

type ColKey = "name" | "sku" | "rate" | "cost" | "sale" | "markup" | "stock";

const ALL_COLS: { key: ColKey; label: string }[] = [
  { key: "name", label: "Nomi" },
  { key: "sku", label: "Shtrix-kod" },
  { key: "rate", label: "Kurs" },
  { key: "cost", label: "Yetkazib beruvchi narxi" },
  { key: "sale", label: "Sotuv narxi" },
  { key: "markup", label: "Ustama" },
  { key: "stock", label: "Miqdori" },
];

const PAGE_SIZES = [5, 10, 20, 30, 50];

function markupPct(cost: number, sale: number) {
  if (!(cost > 0)) return "—";
  return `${Math.round(((sale - cost) / cost) * 100)}%`;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function RevaluationDetailView({
  initialRevaluation,
  storeUsdRate,
}: {
  initialRevaluation: RevaluationDetail;
  storeUsdRate: number | null;
}) {
  const router = useRouter();
  const [rev, setRev] = useState<RevaluationDetail>(initialRevaluation);
  const [showStats, setShowStats] = useState(initialRevaluation.status !== "NEW");
  const [tab, setTab] = useState<"all" | "selected">(
    initialRevaluation.status === "COMPLETED" ? "selected" : "all"
  );
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [colsOpen, setColsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Set<ColKey>>(
    () => new Set(["name", "sku", "rate", "cost", "sale", "markup", "stock"])
  );

  // Edit title/type modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(rev.name);
  const [editType, setEditType] = useState<RevaluationTypeValue>(rev.type);
  const [savingMeta, setSavingMeta] = useState(false);

  // Comment modal
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState(rev.comment ?? "");
  const [savingComment, setSavingComment] = useState(false);

  // Opsiyalar (bulk calculate) drawer
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [calcMode, setCalcMode] = useState<"exact" | "percent" | "delta">("exact");
  const [inputVal, setInputVal] = useState("");
  const [roundingStep, setRoundingStep] = useState<number>(1);
  const [applyingCalc, setApplyingCalc] = useState(false);

  // Apply / Cancel
  const [acting, setActing] = useState(false);
  const [applyConfirmOpen, setApplyConfirmOpen] = useState(false);

  const isDraft = rev.status === "NEW";
  const isCostMode = rev.type === "COST_PRICE" || rev.type === "RETRO_COST_PRICE";
  const isRateMode = rev.type === "EXCHANGE_RATE";

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rev.items.filter((i) => {
      if (tab === "selected" && !i.selected) return false;
      if (q && !i.productName.toLowerCase().includes(q) && !i.sku.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rev.items, tab, query]);

  const pageCount = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const allPageChecked = pageItems.length > 0 && pageItems.every((i) => checkedIds.has(i.id));

  function toggleRow(id: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllPage() {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (allPageChecked) {
        for (const i of pageItems) next.delete(i.id);
      } else {
        for (const i of pageItems) next.add(i.id);
      }
      return next;
    });
  }

  async function patchRev(payload: Record<string, unknown>, msg?: string) {
    const res = await fetch(`/api/revaluations/${rev.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return false;
    }
    if (data.revaluation) setRev(data.revaluation);
    if (msg) toast.success(msg);
    return true;
  }

  async function saveMeta() {
    setSavingMeta(true);
    const ok = await patchRev({ name: editName.trim(), type: editType }, "Saqlandi");
    setSavingMeta(false);
    if (ok) setEditOpen(false);
  }

  async function saveComment() {
    setSavingComment(true);
    const ok = await patchRev({ comment: commentDraft }, "Izoh saqlandi");
    setSavingComment(false);
    if (ok) setCommentOpen(false);
  }

  async function saveInlinePrice(item: RevaluationItemRow, field: "sale" | "cost", raw: string) {
    if (!isDraft) return;
    const trimmed = raw.trim();
    if (trimmed === "") {
      await patchRev({
        items: [
          {
            id: item.id,
            ...(field === "sale" ? { newSalePrice: null } : { newCostPrice: null }),
            selected: false,
          },
        ],
      });
      return;
    }
    const num = Math.max(0, Math.round(Number(trimmed)));
    if (!Number.isFinite(num)) return;
    await patchRev({
      items: [
        {
          id: item.id,
          ...(field === "sale" ? { newSalePrice: num } : { newCostPrice: num }),
          selected: true,
        },
      ],
    });
  }

  async function applyBulkOptions() {
    const num = Number(inputVal);
    if (!Number.isFinite(num) || (isRateMode && num <= 0)) {
      toast.error("To‘g‘ri qiymat kiriting");
      return;
    }

    const targets = rev.items.filter((i) => checkedIds.has(i.id));
    if (targets.length === 0) return;

    setApplyingCalc(true);
    const patches = targets.map((item) => {
      if (isRateMode) {
        const baseRate = item.oldUsdRate ?? storeUsdRate ?? num;
        const ratio = baseRate > 0 ? num / baseRate : 1;
        const newSalePrice = Math.max(0, Math.round(roundByStep(item.oldSalePrice * ratio, roundingStep)));
        const newCostPrice = Math.max(0, Math.round(item.oldCostPrice * ratio));
        return {
          id: item.id,
          newUsdRate: num,
          newSalePrice,
          newCostPrice,
          selected: true,
        };
      }

      const base = isCostMode ? item.oldCostPrice : item.oldSalePrice;
      const rawNext =
        calcMode === "exact"
          ? num
          : calcMode === "percent"
            ? base * (1 + num / 100)
            : base + num;
      const rounded = Math.max(0, Math.round(roundByStep(rawNext, roundingStep)));
      return {
        id: item.id,
        ...(isCostMode ? { newCostPrice: rounded } : { newSalePrice: rounded }),
        selected: true,
      };
    });

    const ok = await patchRev(
      {
        ...(isRateMode ? { newUsdRate: num } : {}),
        items: patches,
      },
      `${patches.length} ta mahsulot hisoblandi`
    );
    setApplyingCalc(false);
    if (ok) {
      setOptionsOpen(false);
      setCheckedIds(new Set());
    }
  }

  async function handleFinalAction(action: "apply" | "cancel") {
    setActing(true);
    const res = await fetch(`/api/revaluations/${rev.id}/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json().catch(() => ({}));
    setActing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    if (data.revaluation) setRev(data.revaluation);
    setApplyConfirmOpen(false);
    toast.success(action === "apply" ? "Qayta baholash qo‘llandi" : "Bekor qilindi");
    router.refresh();
  }

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const rows = filteredItems.map((i) => ({
      Nomi: i.productName,
      "Shtrix-kod": i.sku,
      "Eski kelish narxi": i.oldCostPrice,
      "Yangi kelish narxi": i.newCostPrice ?? "",
      "Eski sotuv narxi": i.oldSalePrice,
      "Yangi sotuv narxi": i.newSalePrice ?? "",
      Miqdori: i.stockQty,
      Birlik: i.unit,
      Tanlangan: i.selected ? "Ha" : "Yo'q",
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [
      { wch: 28 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 10 }, { wch: 8 }, { wch: 10 },
    ];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "QaytaBaholash");
    XLSX.writeFile(book, `qayta-baholash-${rev.code}.xlsx`);
  }

  async function printPriceLabels() {
    const items = rev.items.filter((i) => i.selected);
    if (items.length === 0) {
      toast("Chop etish uchun mahsulotlar yo‘q");
      return;
    }
    const JsBarcode = (await import("jsbarcode")).default;
    const svgNs = "http://www.w3.org/2000/svg";
    const labels: string[] = [];

    for (const item of items) {
      const price = item.newSalePrice ?? item.oldSalePrice;
      const svgEl = document.createElementNS(svgNs, "svg");
      try {
        JsBarcode(svgEl, item.sku, { format: "CODE128", width: 1.8, height: 36, fontSize: 11, margin: 4 });
      } catch {
        continue;
      }
      const svgMarkup = new XMLSerializer().serializeToString(svgEl);
      labels.push(`
        <div class="label">
          <div class="name">${escapeHtml(item.productName)}</div>
          <div class="price">${formatSom(price)}</div>
          ${svgMarkup}
        </div>
      `);
    }

    const win = window.open("", "_blank", "width=840,height=640");
    if (!win) return;
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Narx yorliqlari</title>
          <style>
            body { font-family: sans-serif; margin: 0; padding: 14px; }
            .grid { display: flex; flex-wrap: wrap; gap: 10px; }
            .label { width: 200px; border: 1px dashed #999; border-radius: 6px; padding: 10px; text-align: center; page-break-inside: avoid; }
            .name { font-size: 12px; font-weight: 600; margin-bottom: 4px; }
            .price { font-size: 16px; font-weight: 700; margin-bottom: 6px; }
            svg { max-width: 100%; }
          </style>
        </head>
        <body>
          <div class="grid">${labels.join("")}</div>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  }

  const previewSample = roundByStep(92422.67, roundingStep);
  const actionLabel = isRateMode
    ? "Kursni o‘zgartirish"
    : isCostMode
      ? "Kelish narxini o‘zgartirish"
      : "Sotuv narxini o‘zgartirish";

  return (
    <div className="sv-page inv-page">
      <div className="page-h">
        <div className="ttl">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Link href="/admin/ombor/qayta-baholash" className="btn btn-outline btn-sm">
              <ChevronLeft className="ic" size={16} />
              Orqaga
            </Link>
            <span className="mono t-caption">#{rev.code}</span>
            {revaluationStatusBadge(rev.status)}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h1 className="t-h1">{rev.name}</h1>
            {isDraft && (
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label="Nom va turni tahrirlash"
                onClick={() => {
                  setEditName(rev.name);
                  setEditType(rev.type);
                  setEditOpen(true);
                }}
              >
                <Pencil className="ic" size={16} />
              </button>
            )}
          </div>
          <p className="t-body-sm">Qayta baholash · {rev.branchName}</p>
        </div>

        <div className="acts">
          {isDraft && (
            <>
              <button
                type="button"
                className="btn btn-outline btn-lg"
                onClick={() => setShowStats((v) => !v)}
              >
                <BarChart3 className="ic" size={16} />
                {showStats ? "Statistikani yashirish" : "Statistikani ko‘rsatish"}
              </button>
              <button
                type="button"
                className="btn btn-danger-soft btn-lg"
                disabled={acting}
                onClick={() => handleFinalAction("cancel")}
              >
                Bekor qilish
              </button>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={acting || rev.selectedCount === 0}
                onClick={() => setApplyConfirmOpen(true)}
              >
                <CheckCircle2 className="ic" size={18} />
                Qayta baholash ({rev.selectedCount})
              </button>
            </>
          )}
          {rev.status === "COMPLETED" && (
            <button type="button" className="btn btn-primary btn-lg" onClick={printPriceLabels}>
              <Printer className="ic" size={18} />
              Narx yorliqlarini chop etish
            </button>
          )}
        </div>
      </div>

      {showStats && (
        <div className="sv-kpis">
          <div className="card kpi sv-kpi sv-hero sv-hero-primary">
            <div className="sv-kpi-body">
              <span className="kpi-label">Filial</span>
              <span className="kpi-val" style={{ fontSize: 20 }}>{rev.branchName}</span>
            </div>
          </div>
          <div className="card kpi sv-kpi sv-hero sv-hero-info">
            <div className="sv-kpi-body">
              <span className="kpi-label">{rev.status === "COMPLETED" ? "Yakunladi" : "Yaratdi"}</span>
              <span className="kpi-val" style={{ fontSize: 20 }}>
                {rev.status === "COMPLETED" ? (rev.completedByName ?? rev.createdByName) : rev.createdByName}
              </span>
            </div>
          </div>
          <div className="card kpi sv-kpi sv-hero sv-hero-brand">
            <div className="sv-kpi-body">
              <span className="kpi-label">Nomlar</span>
              <span className="kpi-val">{formatNumber(rev.selectedCount)}<small>xil</small></span>
            </div>
          </div>
          <div className="card kpi sv-kpi sv-hero sv-hero-secondary">
            <div className="sv-kpi-body">
              <span className="kpi-label">Qayta baholash turi</span>
              <span className="kpi-val" style={{ fontSize: 17 }}>{REVALUATION_TYPE_LABEL[rev.type]}</span>
            </div>
          </div>
        </div>
      )}

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          {isDraft && (
            <div className="seg" role="tablist" aria-label="Bo‘limlar">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "all"}
                className={tab === "all" ? "is-active" : ""}
                onClick={() => { setTab("all"); setPage(1); }}
              >
                Barchasi ({rev.items.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "selected"}
                className={tab === "selected" ? "is-active" : ""}
                onClick={() => { setTab("selected"); setPage(1); }}
              >
                Qayta baholash uchun ({rev.selectedCount})
              </button>
            </div>
          )}

          <div className="control control-soft control-lg sv-search">
            <Search className="ic" size={16} />
            <input
              placeholder="Jadval bo‘yicha qidirish"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            />
          </div>

          <span className="grow" />

          {isDraft && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={checkedIds.size === 0}
              onClick={() => {
                setCalcMode("exact");
                setInputVal(isRateMode && storeUsdRate ? String(storeUsdRate) : "");
                setRoundingStep(isRateMode ? 1000 : 1);
                setOptionsOpen(true);
              }}
            >
              <SlidersHorizontal className="ic" size={16} />
              {actionLabel} ({checkedIds.size})
            </button>
          )}

          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setCommentDraft(rev.comment ?? "");
              setCommentOpen(true);
            }}
          >
            <MessageSquareText className="ic" size={16} />
            {rev.status === "COMPLETED" ? "Izohni ko‘rish" : "Izoh"}
          </button>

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
                    onClick={() => setVisibleCols(new Set(ALL_COLS.map((c) => c.key)))}
                  >
                    Barchasini tanlash
                  </button>
                </div>
                <div className="inv-cols-list">
                  {ALL_COLS.map((col) => (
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
            <h4>Mahsulotlar topilmadi</h4>
            <p>Qayta baholash uchun mahsulotlar topilmadi.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  {isDraft && (
                    <th className="w-check">
                      <label className="check">
                        <input type="checkbox" checked={allPageChecked} onChange={toggleAllPage} />
                        <span className="box" />
                      </label>
                    </th>
                  )}
                  {visibleCols.has("name") && <th>Nomi</th>}
                  {visibleCols.has("sku") && <th>Shtrix-kod</th>}
                  {visibleCols.has("rate") && <th className="r">Kurs</th>}
                  {visibleCols.has("cost") && <th className="r">Yetkazib beruvchi narxi</th>}
                  {visibleCols.has("sale") && <th className="r">Sotuv narxi</th>}
                  {visibleCols.has("markup") && <th className="r">Ustama</th>}
                  {visibleCols.has("stock") && <th className="r">Miqdori</th>}
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item) => {
                  const effectiveCost = item.newCostPrice ?? item.oldCostPrice;
                  const effectiveSale = item.newSalePrice ?? item.oldSalePrice;
                  return (
                    <tr key={item.id}>
                      {isDraft && (
                        <td className="w-check">
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={checkedIds.has(item.id)}
                              onChange={() => toggleRow(item.id)}
                            />
                            <span className="box" />
                          </label>
                        </td>
                      )}
                      {visibleCols.has("name") && <td><b>{item.productName}</b></td>}
                      {visibleCols.has("sku") && <td className="mono">{item.sku}</td>}
                      {visibleCols.has("rate") && (
                        <td className="r mono">
                          {item.oldUsdRate || item.newUsdRate
                            ? `${formatNumber(item.oldUsdRate ?? 0)} → ${item.newUsdRate ? formatNumber(item.newUsdRate) : "—"}`
                            : "—"}
                        </td>
                      )}
                      {visibleCols.has("cost") && (
                        <td className="r">
                          <div className="sv-cell sv-amount">
                            <span className="mono">{formatSom(item.oldCostPrice)}</span>
                            {isDraft && isCostMode ? (
                              <input
                                type="number"
                                min={0}
                                placeholder="Belgilanmagan"
                                className="ord-num-in"
                                defaultValue={item.newCostPrice ?? ""}
                                key={`${item.id}-cost-${item.newCostPrice ?? "none"}`}
                                onBlur={(e) => saveInlinePrice(item, "cost", e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                              />
                            ) : (
                              <span className="mono" style={{ color: item.newCostPrice != null ? "var(--primary-text)" : undefined }}>
                                → {item.newCostPrice != null ? formatSom(item.newCostPrice) : "Belgilanmagan"}
                              </span>
                            )}
                          </div>
                        </td>
                      )}
                      {visibleCols.has("sale") && (
                        <td className="r">
                          <div className="sv-cell sv-amount">
                            <span className="mono">{formatSom(item.oldSalePrice)}</span>
                            {isDraft && !isCostMode ? (
                              <input
                                type="number"
                                min={0}
                                placeholder="Belgilanmagan"
                                className="ord-num-in"
                                defaultValue={item.newSalePrice ?? ""}
                                key={`${item.id}-sale-${item.newSalePrice ?? "none"}`}
                                onBlur={(e) => saveInlinePrice(item, "sale", e.target.value)}
                                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                              />
                            ) : (
                              <span className="mono" style={{ color: item.newSalePrice != null ? "var(--primary-text)" : undefined }}>
                                → {item.newSalePrice != null ? formatSom(item.newSalePrice) : "Belgilanmagan"}
                              </span>
                            )}
                          </div>
                        </td>
                      )}
                      {visibleCols.has("markup") && (
                        <td className="r mono">
                          {markupPct(item.oldCostPrice, item.oldSalePrice)} →{" "}
                          {item.selected ? markupPct(effectiveCost, effectiveSale) : "Belgilanmagan"}
                        </td>
                      )}
                      {visibleCols.has("stock") && (
                        <td className="r mono">{formatQty(item.stockQty)} {item.unit}</td>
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
            <span className="t-caption">Jami {filteredItems.length} ta mahsulot</span>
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
                onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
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

      {/* Bulk Opsiyalar Drawer */}
      {optionsOpen && (
        <RfDrawer
          onClose={() => !applyingCalc && setOptionsOpen(false)}
          onSubmit={applyBulkOptions}
          title="Opsiyalar"
          width={480}
          className="rfm-xl"
          busy={applyingCalc}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setOptionsOpen(false)} disabled={applyingCalc}>
                Bekor qilish
              </button>
              <button type="submit" className={`btn btn-primary${applyingCalc ? " is-loading" : ""}`} disabled={applyingCalc || !inputVal}>
                Tanlanganlarni hisoblash
              </button>
            </>
          }
        >
          {!isRateMode && (
            <RfField label="Hisoblash usuli" group>
              <RfSegment
                value={calcMode}
                onChange={setCalcMode}
                ariaLabel="Hisoblash usuli"
                options={[
                  ["exact", "Aniq narx"],
                  ["percent", "Foiz (%)"],
                  ["delta", "+ / - summa"],
                ]}
              />
            </RfField>
          )}

          <RfField
            label={
              isRateMode
                ? "Yangi kurs (1$ = ? so‘m)"
                : calcMode === "percent"
                  ? "Foizga o‘zgartirish (masalan: 10 yoki -15)"
                  : calcMode === "delta"
                    ? "Qo‘shish / ayirish summasi (so‘m)"
                    : "Narx (so‘m)"
            }
            required
          >
            <span className="control">
              <input
                type="number"
                step="any"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder="Qiymatni kiriting"
              />
              <span className="addon">{calcMode === "percent" && !isRateMode ? "%" : "so‘m"}</span>
            </span>
          </RfField>

          <RfField label="Yaxlitlash">
            <RfSelect value={String(roundingStep)} onChange={(v) => setRoundingStep(Number(v))}>
              {REVALUATION_ROUNDING_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </RfSelect>
          </RfField>

          <div className="panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="t-body-sm">Yaxlitlash namunasi</span>
            <b className="mono">92 422.67 UZS → {previewSample.toLocaleString("en-US")} UZS</b>
          </div>
        </RfDrawer>
      )}

      {/* Edit title & type modal */}
      {editOpen && (
        <RfModal
          open
          onClose={() => !savingMeta && setEditOpen(false)}
          onSubmit={saveMeta}
          busy={savingMeta}
          title="Qayta baholashni o‘zgartirish"
          width={480}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setEditOpen(false)} disabled={savingMeta}>
                Bekor qilish
              </button>
              <button
                type="submit"
                className={`btn btn-primary${savingMeta ? " is-loading" : ""}`}
                disabled={savingMeta || (editName.trim() === rev.name && editType === rev.type)}
              >
                Qo‘llash
              </button>
            </>
          }
        >
          <RfField label="Nomi" required>
            <span className="control">
              <input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Nomini kiriting" />
            </span>
          </RfField>
          <RfField label="Qayta baholash turi">
            <RfSelect value={editType} onChange={(v) => setEditType(v as RevaluationTypeValue)}>
              {(Object.keys(REVALUATION_TYPE_LABEL) as RevaluationTypeValue[]).map((t) => (
                <option key={t} value={t}>{REVALUATION_TYPE_LABEL[t]}</option>
              ))}
            </RfSelect>
          </RfField>
        </RfModal>
      )}

      {/* Comment modal */}
      {commentOpen && (
        <RfModal
          open
          onClose={() => !savingComment && setCommentOpen(false)}
          onSubmit={isDraft ? saveComment : undefined}
          busy={savingComment}
          title={isDraft ? "Izohlarni qo‘shish" : "Izoh"}
          width={460}
          footer={
            isDraft ? (
              <>
                <button type="button" className="btn btn-outline" onClick={() => setCommentOpen(false)} disabled={savingComment}>
                  Bekor qilish
                </button>
                <button type="submit" className={`btn btn-primary${savingComment ? " is-loading" : ""}`} disabled={savingComment || !commentDraft.trim()}>
                  Qo‘shish
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => setCommentOpen(false)}>Yopish</button>
            )
          }
        >
          {isDraft ? (
            <RfField label="Izoh">
              <span className="control ta">
                <textarea rows={3} value={commentDraft} onChange={(e) => setCommentDraft(e.target.value)} placeholder="Izoh kiriting" />
              </span>
            </RfField>
          ) : (
            <p className="t-body-sm">{rev.comment || "Izoh kiritilmagan."}</p>
          )}
        </RfModal>
      )}

      {/* Apply confirmation */}
      {applyConfirmOpen && (
        <RfModal
          open
          onClose={() => !acting && setApplyConfirmOpen(false)}
          busy={acting}
          icon={<CheckCircle2 className="ic" size={20} />}
          iconTone="info"
          title="Qayta baholashni tasdiqlash"
          description={`${rev.selectedCount} ta mahsulot uchun yangi narxlar qo‘llaniladi va hujjat yakunlanadi.`}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setApplyConfirmOpen(false)} disabled={acting}>
                Bekor qilish
              </button>
              <button type="button" className={`btn btn-primary${acting ? " is-loading" : ""}`} onClick={() => handleFinalAction("apply")} disabled={acting}>
                Tasdiqlash
              </button>
            </>
          }
        >
          <p className="t-body-sm">Tur: {REVALUATION_TYPE_LABEL[rev.type]}</p>
        </RfModal>
      )}
    </div>
  );
}
