"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronLeft,
  Download,
  FileSpreadsheet,
  PackageCheck,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
  Upload,
  Wallet,
  XCircle,
} from "lucide-react";
import toast from "@/lib/i18n/toast";
import { formatDate, formatDateTime, formatNumber, formatSom } from "@/lib/format";
import type { SupplierOrderDetail } from "@/lib/supplierOrder";
import { RfField, RfModal, RfSelect } from "../RfModal";
import { paymentBadge, statusBadge } from "./SupplierOrdersListView";
import { formatQty, lineTotal, roundQty } from "@/lib/qty";
import "../sotuvlar.css";
import "../ombor.css";
import "./inventarizatsiya.css";
import { SHEET_OPTIONS, sheetNumber } from "@/lib/sheetNumber";
import { UNITS, lineQty, normalizeUnit, orderProgress, totalOf, totalText } from "@/lib/units";
import { QtyInput, QtyNumberInput, useFractions } from "../QtyInput";

type CatalogProduct = {
  id: string;
  name: string;
  sku: string;
  unit: string;
  costPrice: number;
  price: number;
  stock: number;
};

type EditableLine = {
  key: string;
  id?: string;
  productId: string | null;
  productName: string;
  sku: string | null;
  unit: string;
  orderedQty: number;
  receivedQty: number;
  costPrice: number;
  costUsd: number | null;
  salePrice: number;
  branchStock: number | null;
};

type ReceiveDraft = {
  itemId: string;
  productName: string;
  sku: string | null;
  unit: string;
  remainingQty: number;
  qty: string;
  costPrice: string;
  costUsd: string;
  salePrice: string;
};

export function SupplierOrderDetailView({
  initialOrder,
  catalogProducts,
}: {
  initialOrder: SupplierOrderDetail;
  catalogProducts: CatalogProduct[];
}) {
  const router = useRouter();
  const [order, setOrder] = useState<SupplierOrderDetail>(initialOrder);
  const [lines, setLines] = useState<EditableLine[]>(() =>
    initialOrder.items.map((i) => ({
      key: i.id,
      id: i.id,
      productId: i.productId,
      productName: i.productName,
      sku: i.sku,
      unit: i.unit,
      orderedQty: i.orderedQty,
      receivedQty: i.receivedQty,
      costPrice: i.costPrice,
      costUsd: i.costUsd,
      salePrice: i.salePrice,
      branchStock: i.branchStock,
    }))
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add product bar
  const [pickerQuery, setPickerQuery] = useState("");
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customSku, setCustomSku] = useState("");
  const fractions = useFractions();
  const [customQty, setCustomQty] = useState("1");
  const [customUnit, setCustomUnit] = useState("dona");
  const [customCost, setCustomCost] = useState("");
  const [customSale, setCustomSale] = useState("");

  // Excel import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<EditableLine[]>([]);
  const [importFileName, setImportFileName] = useState("");
  const [importError, setImportError] = useState("");

  // Receive modal
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveLines, setReceiveLines] = useState<ReceiveDraft[]>([]);
  const [receiveMethod, setReceiveMethod] = useState<"CASH" | "CARD" | "CREDIT">("CREDIT");
  const [updatePrices, setUpdatePrices] = useState(true);
  const [receiving, setReceiving] = useState(false);

  // Pay modal
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  // "Boshqa manba": paid from the owner's own pocket; counted as an expense but the till and card stay as they are.
  const [payMethod, setPayMethod] = useState<"CASH" | "CARD" | "EXTERNAL">("CASH");
  const [paying, setPaying] = useState(false);

  // Cancel modal
  const [cancelOpen, setCancelOpen] = useState(false);
  const [canceling, setCanceling] = useState(false);

  const isEditable = order.status === "DRAFT" || order.status === "ORDERED" || order.status === "PARTIAL";
  const canReceive = order.status !== "RECEIVED" && order.status !== "CANCELED" && lines.length > 0;
  const usdRate = order.usdRate ?? 0;

  const suggestions = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return [];
    return catalogProducts
      .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .slice(0, 8);
  }, [pickerQuery, catalogProducts]);

  const draftTotals = useMemo(() => {
    const goods = totalOf(lines.map((l) => ({ qty: l.orderedQty, unit: l.unit })));
    const totalCost = lines.reduce((sum, l) => sum + lineTotal(l.costPrice, l.orderedQty), 0);
    const totalUsd =
      order.currency === "usd"
        ? Math.round(lines.reduce((sum, l) => sum + (l.costUsd ?? 0) * l.orderedQty, 0) * 100) / 100
        : 0;
    return { goods, totalCost, totalUsd };
  }, [lines, order.currency]);

  function syncFromOrder(next: SupplierOrderDetail) {
    setOrder(next);
    setLines(
      next.items.map((i) => ({
        key: i.id,
        id: i.id,
        productId: i.productId,
        productName: i.productName,
        sku: i.sku,
        unit: i.unit,
        orderedQty: i.orderedQty,
        receivedQty: i.receivedQty,
        costPrice: i.costPrice,
        costUsd: i.costUsd,
        salePrice: i.salePrice,
        branchStock: i.branchStock,
      }))
    );
    setDirty(false);
  }

  function addCatalogProduct(p: CatalogProduct) {
    const existingIdx = lines.findIndex((l) => l.productId === p.id);
    if (existingIdx >= 0) {
      setLines((prev) =>
        prev.map((l, idx) => (idx === existingIdx ? { ...l, orderedQty: roundQty(l.orderedQty + 1) } : l))
      );
    } else {
      const defaultCostSom = p.costPrice;
      const defaultCostUsd = order.currency === "usd" && usdRate > 0 ? Math.round((p.costPrice / usdRate) * 100) / 100 : null;
      const suggestedSale =
        p.price > 0
          ? p.price
          : order.supplierMarkup > 0 && defaultCostSom > 0
            ? Math.round(defaultCostSom * (1 + order.supplierMarkup / 100))
            : 0;
      setLines((prev) => [
        ...prev,
        {
          key: `new-${p.id}-${Date.now()}`,
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          unit: p.unit || "dona",
          orderedQty: 1,
          receivedQty: 0,
          costPrice: defaultCostSom,
          costUsd: defaultCostUsd,
          salePrice: suggestedSale,
          branchStock: p.stock,
        },
      ]);
    }
    setPickerQuery("");
    setDirty(true);
  }

  function addCustomLine() {
    const name = customName.trim();
    if (!name) return;
    const qty = lineQty(customQty, customUnit, fractions);
    const costInput = Math.max(0, Number(customCost) || 0);
    const costUsd = order.currency === "usd" ? costInput : null;
    const costPrice =
      order.currency === "usd" && usdRate > 0 ? Math.round(costInput * usdRate) : Math.round(costInput);
    const salePrice = Math.max(0, Math.round(Number(customSale) || 0));

    setLines((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}`,
        productId: null,
        productName: name,
        sku: customSku.trim() || null,
        unit: customUnit,
        orderedQty: qty,
        receivedQty: 0,
        costPrice,
        costUsd,
        salePrice,
        branchStock: null,
      },
    ]);
    setCustomName("");
    setCustomSku("");
    setCustomQty("1");
    setCustomUnit("dona");
    setCustomCost("");
    setCustomSale("");
    setCustomModalOpen(false);
    setDirty(true);
  }

  function updateLine(key: string, patch: Partial<EditableLine>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    setDirty(true);
  }

  function removeLine(key: string) {
    setLines((prev) => prev.filter((l) => l.key !== key));
    setDirty(true);
  }

  async function saveChanges(nextStatus?: "ORDERED") {
    setSaving(true);
    const res = await fetch(`/api/supplier-orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(nextStatus ? { status: nextStatus } : {}),
        items: lines.map((l) => ({
          id: l.id,
          productId: l.productId,
          productName: l.productName,
          sku: l.sku,
          unit: l.unit,
          orderedQty: l.orderedQty,
          costPrice: l.costPrice,
          costUsd: l.costUsd,
          salePrice: l.salePrice,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      toast.error(data.error ?? "Saqlashda xatolik");
      return false;
    }
    if (data.order) syncFromOrder(data.order);
    toast.success(nextStatus === "ORDERED" ? "Buyurtma yetkazib beruvchiga yuborildi" : "Buyurtma saqlandi");
    router.refresh();
    return true;
  }

  async function openReceiveModal() {
    if (dirty) {
      const ok = await saveChanges();
      if (!ok) return;
    }
    // Use latest order items after save
    const res = await fetch(`/api/supplier-orders/${order.id}`);
    const latest: SupplierOrderDetail = res.ok ? (await res.json()).order : order;
    syncFromOrder(latest);

    const drafts = latest.items
      .filter((i) => i.orderedQty > i.receivedQty)
      .map((i) => ({
        itemId: i.id,
        productName: i.productName,
        sku: i.sku,
        unit: i.unit,
        remainingQty: roundQty(i.orderedQty - i.receivedQty),
        qty: String(roundQty(i.orderedQty - i.receivedQty)),
        costPrice: String(i.costPrice),
        costUsd: String(i.costUsd ?? 0),
        salePrice: String(i.salePrice),
      }));

    if (drafts.length === 0) {
      toast("Barcha mahsulotlar qabul qilib bo‘lingan");
      return;
    }
    setReceiveLines(drafts);
    setReceiveMethod("CREDIT");
    setUpdatePrices(true);
    setReceiveOpen(true);
  }

  async function submitReceive() {
    setReceiving(true);
    const res = await fetch(`/api/supplier-orders/${order.id}/receive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentMethod: receiveMethod,
        updateProductPrices: updatePrices,
        items: receiveLines.map((r) => ({
          itemId: r.itemId,
          qty: Number(r.qty) || 0,
          costPrice: Number(r.costPrice) || 0,
          costUsd: order.currency === "usd" ? Number(r.costUsd) || 0 : undefined,
          salePrice: Number(r.salePrice) || 0,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setReceiving(false);
    if (!res.ok) {
      toast.error(data.error ?? "Qabul qilishda xatolik");
      return;
    }
    setReceiveOpen(false);
    if (data.order) syncFromOrder(data.order);
    toast.success("Mahsulotlar omborga qabul qilindi");
    router.refresh();
  }

  async function submitPay() {
    const amount = Math.round(Number(payAmount) || 0);
    if (amount <= 0) return;
    setPaying(true);
    const res = await fetch(`/api/supplier-orders/${order.id}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount, method: payMethod }),
    });
    const data = await res.json().catch(() => ({}));
    setPaying(false);
    if (!res.ok) {
      toast.error(data.error ?? "To‘lovda xatolik");
      return;
    }
    setPayOpen(false);
    if (data.order) syncFromOrder(data.order);
    toast.success("To‘lov qayd etildi");
    router.refresh();
  }

  async function confirmCancel() {
    setCanceling(true);
    const res = await fetch(`/api/supplier-orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CANCELED" }),
    });
    const data = await res.json().catch(() => ({}));
    setCanceling(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setCancelOpen(false);
    if (data.order) syncFromOrder(data.order);
    toast.success("Buyurtma bekor qilindi");
    router.refresh();
  }

  async function handleImportFile(file: File) {
    setImportError("");
    setImportFileName(file.name);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, SHEET_OPTIONS);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (json.length === 0) {
        setImportError("Fayl bo‘sh");
        return;
      }
      const headers = Object.keys(json[0]);
      const skuKey = headers.find((h) => /shtrix|barcode|sku|kod/i.test(h));
      const nameKey = headers.find((h) => /nom|name|mahsulot/i.test(h)) ?? headers[0];
      const qtyKey = headers.find((h) => /miqdor|soni|qty|count/i.test(h)) ?? headers[1];
      const unitKey = headers.find((h) => /birlik|o.?lcha?ov|unit|единиц|ед\.?\s*изм/i.test(h));
      const costKey = headers.find((h) => /kelish|tan|cost|xarid/i.test(h));
      const saleKey = headers.find((h) => /sotuv|sale|price/i.test(h));

      const bySku = new Map(catalogProducts.map((p) => [p.sku.toLowerCase(), p]));
      const parsed: EditableLine[] = [];
      for (let i = 0; i < json.length; i++) {
        const r = json[i];
        const sku = skuKey ? String(r[skuKey] ?? "").trim() : "";
        const matched = sku ? bySku.get(sku.toLowerCase()) : undefined;
        const name = String(r[nameKey] ?? "").trim() || matched?.name || "";
        const unit = matched?.unit || (fractions && unitKey && normalizeUnit(String(r[unitKey] ?? ""))) || "dona";
        const qty = lineQty(sheetNumber(r[qtyKey]), unit, fractions);
        if (!name) continue;
        const rawCost = costKey ? Math.max(0, sheetNumber(r[costKey])) : 0;
        const costUsd = order.currency === "usd" ? rawCost : null;
        const costPrice =
          order.currency === "usd" && usdRate > 0
            ? Math.round(rawCost * usdRate)
            : Math.round(rawCost || matched?.costPrice || 0);
        const salePrice = Math.max(0, Math.round((saleKey ? sheetNumber(r[saleKey]) : 0) || matched?.price || 0));

        parsed.push({
          key: `imp-${i}-${Date.now()}`,
          productId: matched?.id ?? null,
          productName: matched?.name ?? name,
          sku: sku || matched?.sku || null,
          unit,
          orderedQty: qty,
          receivedQty: 0,
          costPrice,
          costUsd,
          salePrice,
          branchStock: matched?.stock ?? null,
        });
      }
      if (parsed.length === 0) {
        setImportError("Fayldan mahsulotlar topilmadi");
        return;
      }
      setImportRows(parsed);
    } catch {
      setImportError("Faylni o‘qib bo‘lmadi");
    }
  }

  async function exportOrderExcel() {
    const XLSX = await import("xlsx");
    const rows = lines.map((l) => ({
      Nomi: l.productName,
      "Shtrix-kod": l.sku ?? "",
      "Buyurtma miqdori": l.orderedQty,
      "Qabul qilingan": l.receivedQty,
      "Kelish narxi (so'm)": l.costPrice,
      "Sotuv narxi (so'm)": l.salePrice,
      "Jami (so'm)": lineTotal(l.costPrice, l.orderedQty),
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Buyurtma");
    XLSX.writeFile(book, `buyurtma-${order.number}.xlsx`);
  }

  const receivedPct =
    order.orderedQty > 0 ? Math.min(100, Math.round((order.receivedQty / order.orderedQty) * 100)) : 0;

  return (
    <div className="sv-page inv-page">
      <div className="page-h">
        <div className="ttl">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Link href="/admin/ombor/buyurtmalar" className="btn btn-outline btn-sm">
              <ChevronLeft className="ic" size={16} />
              Orqaga
            </Link>
            <span className="mono t-caption">{order.code}</span>
            {statusBadge(order.status)}
            {paymentBadge(order.paymentStatus)}
          </div>
          <h1 className="t-h1">{order.name}</h1>
          <p className="t-body-sm">
            {order.supplierName} · {order.branchName}
            {order.expectedDate ? ` · Qabul sanasi: ${formatDate(order.expectedDate)}` : ""}
          </p>
        </div>

        <div className="acts">
          {isEditable && dirty && (
            <button type="button" className={`btn btn-secondary btn-lg${saving ? " is-loading" : ""}`} onClick={() => saveChanges()} disabled={saving}>
              <Save className="ic" size={18} />
              Saqlash
            </button>
          )}
          {order.status === "DRAFT" && lines.length > 0 && (
            <button type="button" className="btn btn-outline btn-lg" onClick={() => saveChanges("ORDERED")} disabled={saving}>
              <Send className="ic" size={16} />
              Buyurtma berish
            </button>
          )}
          {canReceive && (
            <button type="button" className="btn btn-primary btn-lg" onClick={openReceiveModal}>
              <PackageCheck className="ic" size={18} />
              Qabul qilish
            </button>
          )}
          {order.receiptDebtSom > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={() => {
                setPayAmount(String(order.receiptDebtSom));
                setPayMethod("CASH");
                setPayOpen(true);
              }}
            >
              <Wallet className="ic" size={18} />
              To‘lov ({formatSom(order.receiptDebtSom)})
            </button>
          )}
          {(order.status === "DRAFT" || order.status === "ORDERED") && (
            <button type="button" className="btn btn-danger-soft btn-lg" onClick={() => setCancelOpen(true)}>
              <XCircle className="ic" size={18} />
              Bekor qilish
            </button>
          )}
        </div>
      </div>

      <div className="sv-kpis">
        <div className="card kpi sv-kpi sv-hero sv-hero-primary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Pozitsiyalar</span>
            <span className="kpi-val">{formatNumber(lines.length)}<small>xil</small></span>
            <span className="kpi-foot">{draftTotals.goods.unit === null ? "Turli birliklarda" : <>{totalText(draftTotals.goods)} buyurtma</>}</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-secondary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Umumiy summa</span>
            <span className="kpi-val">{formatNumber(draftTotals.totalCost)}<small>UZS</small></span>
            <span className="kpi-foot">
              {order.currency === "usd" && draftTotals.totalUsd > 0
                ? `$${draftTotals.totalUsd.toLocaleString("en-US")} (1$=${formatNumber(usdRate)})`
                : "So‘mda hisoblangan"}
            </span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-info">
          <div className="sv-kpi-body">
            <span className="kpi-label">Qabul qilingan</span>
            <span className="kpi-val">{receivedPct}<small>%</small></span>
            <span className="kpi-foot">{orderProgress(order.items)} omborda</span>
          </div>
        </div>
        <div className={`card kpi sv-kpi sv-hero ${order.receiptDebtSom > 0 ? "sv-hero-danger" : "sv-hero-info"}`}>
          <div className="sv-kpi-body">
            <span className="kpi-label">To‘langan</span>
            <span className="kpi-val">{formatNumber(order.paidAmount)}<small>UZS</small></span>
            <span className="kpi-foot">
              {order.receiptDebtSom > 0 ? `Qoldiq qarz: ${formatSom(order.receiptDebtSom)}` : "Nasiya qarzi yo‘q"}
            </span>
          </div>
        </div>
      </div>

      {isEditable && (
        <div className="inv-scan-bar">
          <div className="inv-scan-input">
            <span className="control control-lg">
              <Search className="ic" size={16} />
              <input
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && suggestions[0]) {
                    e.preventDefault();
                    addCatalogProduct(suggestions[0]);
                  }
                }}
                placeholder="Ombordan mahsulot qidirish (nomi yoki shtrix-kodi)"
              />
            </span>
            {suggestions.length > 0 && (
              <div className="inv-scan-suggest" role="listbox">
                {suggestions.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    className="menu-item"
                    onClick={() => addCatalogProduct(p)}
                  >
                    <div className="sv-cell" style={{ flex: 1 }}>
                      <b>{p.name}</b>
                      <span className="mono">{p.sku} · Qoldiq: {p.stock} · Kelish: {formatSom(p.costPrice)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="btn btn-secondary btn-lg" onClick={() => setCustomModalOpen(true)}>
            <Plus className="ic" size={18} />
            Yangi qator
          </button>
          <button
            type="button"
            className="btn btn-outline btn-lg"
            onClick={() => {
              setImportRows([]);
              setImportFileName("");
              setImportError("");
              setImportOpen(true);
            }}
          >
            <FileSpreadsheet className="ic" size={18} />
            Fayldan yuklash
          </button>
        </div>
      )}

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <b className="t-label">Buyurtma tarkibi</b>
          <span className="grow" />
          <button type="button" className="btn btn-outline" onClick={exportOrderExcel} disabled={lines.length === 0}>
            <Download className="ic" size={16} />
            Excelga yuklash
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="empty">
            <h4>Hali mahsulot qo‘shilmagan</h4>
            <p>Yuqoridagi qidiruvdan ombor mahsulotlarini tanlang yoki Excel fayldan yuklang.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Mahsulot</th>
                  <th>Shtrix-kod</th>
                  <th className="r">Miqdori</th>
                  <th className="r">Qabul</th>
                  <th className="r">Kelish narxi ({order.currency === "usd" ? "$" : "so‘m"})</th>
                  <th className="r">Sotuv narxi (so‘m)</th>
                  <th className="r">Jami (so‘m)</th>
                  {isEditable && <th className="r">Amal</th>}
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.key}>
                    <td>
                      <div className="sv-cell">
                        <b>{line.productName}</b>
                        {line.branchStock != null && <span>Omborda: {line.branchStock} {line.unit}</span>}
                      </div>
                    </td>
                    <td className="mono">{line.sku ?? "—"}</td>
                    <td className="r">
                      {isEditable ? (
                        <QtyNumberInput
                          min={line.receivedQty}
                          className="ord-num-in ord-num-qty"
                          unit={line.unit}
                          value={line.orderedQty}
                          onChange={(orderedQty) => updateLine(line.key, { orderedQty })}
                        />
                      ) : (
                        <span className="mono">{formatQty(line.orderedQty)}</span>
                      )}
                    </td>
                    <td className="r mono">
                      {formatQty(line.receivedQty)} / {formatQty(line.orderedQty)}
                    </td>
                    <td className="r">
                      {isEditable ? (
                        order.currency === "usd" ? (
                          <input
                            type="number"
                            step="any"
                            min={0}
                            className="ord-num-in"
                            value={line.costUsd ?? 0}
                            onChange={(e) => {
                              const usdVal = Math.max(0, Number(e.target.value) || 0);
                              updateLine(line.key, {
                                costUsd: usdVal,
                                costPrice: usdRate > 0 ? Math.round(usdVal * usdRate) : line.costPrice,
                              });
                            }}
                          />
                        ) : (
                          <input
                            type="number"
                            min={0}
                            className="ord-num-in"
                            value={line.costPrice}
                            onChange={(e) => updateLine(line.key, { costPrice: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                          />
                        )
                      ) : (
                        <span className="mono">
                          {order.currency === "usd" && line.costUsd != null
                            ? `$${line.costUsd.toLocaleString("en-US")}`
                            : formatNumber(line.costPrice)}
                        </span>
                      )}
                    </td>
                    <td className="r">
                      {isEditable ? (
                        <input
                          type="number"
                          min={0}
                          className="ord-num-in"
                          value={line.salePrice}
                          onChange={(e) => updateLine(line.key, { salePrice: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                        />
                      ) : (
                        <span className="mono">{formatNumber(line.salePrice)}</span>
                      )}
                    </td>
                    <td className="r mono strong">{formatSom(lineTotal(line.costPrice, line.orderedQty))}</td>
                    {isEditable && (
                      <td className="r">
                        <button
                          type="button"
                          className="btn btn-icon btn-danger-soft"
                          disabled={line.receivedQty > 0}
                          onClick={() => removeLine(line.key)}
                          title="Qatorni o‘chirish"
                        >
                          <Trash2 className="ic" size={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {order.receipts.length > 0 && (
        <div className="card sv-card">
          <div className="tbl-bar sv-bar">
            <b className="t-label">Qabul qilingan kirimlar ({order.receipts.length})</b>
          </div>
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Sana</th>
                  <th>Mahsulot</th>
                  <th className="r">Miqdor</th>
                  <th>To‘lov usuli</th>
                  <th className="r">Summa</th>
                  <th className="r">To‘langan</th>
                </tr>
              </thead>
              <tbody>
                {order.receipts.map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{formatDateTime(r.createdAt)}</td>
                    <td><b>{r.productName}</b></td>
                    <td className="r mono">{formatQty(r.qty)}</td>
                    <td>
                      <span className="badge badge-sm">
                        {r.paymentMethod === "CASH" ? "Naqd" : r.paymentMethod === "CARD" ? "Karta" : "Nasiya"}
                      </span>
                    </td>
                    <td className="r mono">{formatSom(r.totalCost)}</td>
                    <td className="r mono">{formatSom(r.paidAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Custom line modal */}
      {customModalOpen && (
        <RfModal
          open
          onClose={() => setCustomModalOpen(false)}
          onSubmit={addCustomLine}
          title="Yangi qator qo‘shish"
          width={500}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setCustomModalOpen(false)}>Bekor qilish</button>
              <button type="submit" className="btn btn-primary" disabled={!customName.trim()}>Qo‘shish</button>
            </>
          }
        >
          <RfField label="Mahsulot nomi" required>
            <span className="control">
              <input value={customName} onChange={(e) => setCustomName(e.target.value)} />
            </span>
          </RfField>
          <div className="rfm-grid-2">
            <RfField label="Shtrix-kod" optional>
              <span className="control">
                <input value={customSku} onChange={(e) => setCustomSku(e.target.value)} />
              </span>
            </RfField>
            <RfField label="Miqdori" required>
              <span className="control">
                <QtyInput min={1} unit={customUnit} value={customQty} onChange={setCustomQty} />
              </span>
            </RfField>
          </div>
          {fractions && (
            <RfField label="O‘lchov birligi">
              <RfSelect value={customUnit} onChange={setCustomUnit}>
                {UNITS.map((known) => (
                  <option key={known.value} value={known.value}>
                    {known.label}
                  </option>
                ))}
              </RfSelect>
            </RfField>
          )}
          <div className="rfm-grid-2">
            <RfField label={`Kelish narxi (${order.currency === "usd" ? "$" : "so‘m"})`}>
              <span className="control">
                <input type="number" step="any" min={0} value={customCost} onChange={(e) => setCustomCost(e.target.value)} />
              </span>
            </RfField>
            <RfField label="Sotuv narxi (so‘m)">
              <span className="control">
                <input type="number" min={0} value={customSale} onChange={(e) => setCustomSale(e.target.value)} />
              </span>
            </RfField>
          </div>
        </RfModal>
      )}

      {/* Import modal */}
      {importOpen && (
        <RfModal
          open
          onClose={() => setImportOpen(false)}
          icon={<FileSpreadsheet className="ic" size={20} />}
          title="Fayldan mahsulot yuklash"
          width={540}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setImportOpen(false)}>Bekor qilish</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={importRows.length === 0}
                onClick={() => {
                  setLines((prev) => [...prev, ...importRows]);
                  setDirty(true);
                  setImportOpen(false);
                  toast.success(`${importRows.length} ta qator qo‘shildi`);
                }}
              >
                Qo‘shish ({importRows.length})
              </button>
            </>
          }
        >
          <label className="upload">
            <span className="up-ic"><Upload className="ic" size={20} /></span>
            <b className="t-label">{importFileName || "Excel / CSV fayl tanlang"}</b>
            <span className="t-caption">.xlsx, .xls, .csv</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="sr"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportFile(f);
                e.target.value = "";
              }}
            />
          </label>
          {importRows.length > 0 && (
            <div className="alert alert-success"><p>{importRows.length} ta qator tayyor</p></div>
          )}
          {importError && <div className="alert alert-danger"><p>{importError}</p></div>}
        </RfModal>
      )}

      {/* Receive modal */}
      {receiveOpen && (
        <RfModal
          open
          onClose={() => !receiving && setReceiveOpen(false)}
          busy={receiving}
          onSubmit={submitReceive}
          icon={<PackageCheck className="ic" size={20} />}
          iconTone="success"
          title="Buyurtmani qabul qilish"
          description="Qabul qilingan miqdorlar ombor qoldig‘iga va yetkazib beruvchi hisob-kitobiga yoziladi."
          width={760}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setReceiveOpen(false)} disabled={receiving}>
                Bekor qilish
              </button>
              <button type="submit" className={`btn btn-primary${receiving ? " is-loading" : ""}`} disabled={receiving}>
                <CheckCircle2 className="ic" size={18} />
                Omborga qabul qilish
              </button>
            </>
          }
        >
          <div className="tbl-wrap" style={{ maxHeight: 300, overflowY: "auto" }}>
            <table className="tbl tbl-compact">
              <thead>
                <tr>
                  <th>Mahsulot</th>
                  <th className="r">Qolgan</th>
                  <th className="r">Qabul soni</th>
                  <th className="r">Kelish ({order.currency === "usd" ? "$" : "so‘m"})</th>
                </tr>
              </thead>
              <tbody>
                {receiveLines.map((rl, idx) => (
                  <tr key={rl.itemId}>
                    <td><b>{rl.productName}</b></td>
                    <td className="r mono">{rl.remainingQty} {rl.unit}</td>
                    <td className="r">
                      <QtyInput
                        min={0}
                        className="ord-num-in ord-num-qty"
                        unit={rl.unit}
                        value={rl.qty}
                        onChange={(qty) =>
                          setReceiveLines((prev) => prev.map((x, i) => (i === idx ? { ...x, qty } : x)))
                        }
                      />
                    </td>
                    <td className="r">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        className="ord-num-in"
                        value={order.currency === "usd" ? rl.costUsd : rl.costPrice}
                        onChange={(e) =>
                          setReceiveLines((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? order.currency === "usd"
                                  ? { ...x, costUsd: e.target.value }
                                  : { ...x, costPrice: e.target.value }
                                : x
                            )
                          )
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <RfField label="To‘lov usuli">
            <RfSelect value={receiveMethod} onChange={(v) => setReceiveMethod(v as "CASH" | "CARD" | "CREDIT")}>
              <option value="CREDIT">Nasiya (qarzga)</option>
              <option value="CASH">Naqd</option>
              <option value="CARD">Karta</option>
            </RfSelect>
          </RfField>

          <label className="check">
            <input type="checkbox" checked={updatePrices} onChange={(e) => setUpdatePrices(e.target.checked)} />
            <span className="box" />
            <span>Sotuv va kelish narxlarini mahsulot kartasida yangilash</span>
          </label>
        </RfModal>
      )}

      {/* Pay modal */}
      {payOpen && (
        <RfModal
          open
          onClose={() => !paying && setPayOpen(false)}
          busy={paying}
          onSubmit={submitPay}
          icon={<Wallet className="ic" size={20} />}
          title="Buyurtma bo‘yicha to‘lov"
          description={`Qolgan qarz: ${formatSom(order.receiptDebtSom)}`}
          width={440}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setPayOpen(false)} disabled={paying}>
                Bekor qilish
              </button>
              <button type="submit" className={`btn btn-primary${paying ? " is-loading" : ""}`} disabled={paying}>
                To‘lash
              </button>
            </>
          }
        >
          <RfField label="Summa (so‘m)" required>
            <span className="control">
              <input type="number" min={1} max={order.receiptDebtSom} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              <span className="addon">so‘m</span>
            </span>
          </RfField>
          <RfField
            label="Qayerdan to‘landi"
            help={
              payMethod === "EXTERNAL"
                ? "O‘z cho‘ntagingizdan yoki boshqa hisobdan: xarajat sifatida yoziladi, kassa va karta qoldig‘i o‘zgarmaydi."
                : undefined
            }
          >
            <RfSelect value={payMethod} onChange={(v) => setPayMethod(v as "CASH" | "CARD" | "EXTERNAL")}>
              <option value="CASH">Kassadan (naqd)</option>
              <option value="CARD">Kartadan</option>
              <option value="EXTERNAL">Boshqa manba</option>
            </RfSelect>
          </RfField>
        </RfModal>
      )}

      {/* Cancel modal */}
      {cancelOpen && (
        <RfModal
          open
          onClose={() => !canceling && setCancelOpen(false)}
          busy={canceling}
          icon={<XCircle className="ic" size={20} />}
          iconTone="danger"
          title="Buyurtmani bekor qilish"
          description="Buyurtma bekor qilingan holatga o‘tadi."
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setCancelOpen(false)} disabled={canceling}>
                Yo‘q, qaytish
              </button>
              <button type="button" className={`btn btn-danger${canceling ? " is-loading" : ""}`} onClick={confirmCancel} disabled={canceling}>
                Ha, bekor qilish
              </button>
            </>
          }
        >
          <p className="t-body-sm">{order.name}</p>
        </RfModal>
      )}
    </div>
  );
}
