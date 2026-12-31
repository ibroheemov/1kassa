"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  Download,
  PackageCheck,
  Save,
  Search,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import toast from "@/lib/i18n/toast";
import { totalOf, totalText } from "@/lib/units";
import { formatDateTime, formatNumber, formatSom } from "@/lib/format";
import type { TransferRow } from "@/lib/transfers";
import { RfModal } from "../RfModal";
import { transferStatusBadge } from "./TransfersView";
import { formatQty, lineTotal, roundQty } from "@/lib/qty";
import "../sotuvlar.css";
import "../ombor.css";
import "./inventarizatsiya.css";
import { QtyInput, QtyNumberInput } from "../QtyInput";

type BranchProduct = {
  id: string;
  name: string;
  sku: string;
  unit: string;
  costPrice: number;
  price: number;
  stock: number;
};

type EditableTransferItem = {
  productId: string;
  name: string;
  sku: string | null;
  unit: string;
  qty: number;
  costPrice: number;
  salePrice: number;
  availableStock: number;
};

export function TransferDetailView({
  initialTransfer,
  fromBranchProducts,
}: {
  initialTransfer: TransferRow;
  fromBranchProducts: BranchProduct[];
}) {
  const router = useRouter();
  const [transfer, setTransfer] = useState<TransferRow>(initialTransfer);
  const stockById = useMemo(() => new Map(fromBranchProducts.map((p) => [p.id, p])), [fromBranchProducts]);

  const [items, setItems] = useState<EditableTransferItem[]>(() =>
    initialTransfer.items
      .filter((i) => i.productId)
      .map((i) => ({
        productId: i.productId!,
        name: i.name,
        sku: i.sku,
        unit: i.unit,
        qty: i.qty,
        costPrice: i.costPrice,
        salePrice: i.salePrice,
        availableStock: stockById.get(i.productId!)?.stock ?? 0,
      }))
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState(false);
  const [query, setQuery] = useState("");

  // Receive modal
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveCounts, setReceiveCounts] = useState<Record<string, string>>({});
  const [cancelOpen, setCancelOpen] = useState(false);

  const isNew = transfer.status === "NEW";
  const canVerifyOrReceive = transfer.status === "PENDING" || transfer.status === "VERIFYING";
  const canCancel = transfer.status === "NEW" || transfer.status === "PENDING" || transfer.status === "VERIFYING";

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return fromBranchProducts
      .filter((p) => p.stock > 0 && (p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [query, fromBranchProducts]);

  function addProduct(p: BranchProduct) {
    const idx = items.findIndex((i) => i.productId === p.id);
    if (idx >= 0) {
      setItems((prev) =>
        prev.map((i, k) => (k === idx ? { ...i, qty: Math.min(p.stock, roundQty(i.qty + 1)) } : i))
      );
    } else {
      setItems((prev) => [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          unit: p.unit || "dona",
          qty: Math.min(1, p.stock),
          costPrice: p.costPrice,
          salePrice: p.price,
          availableStock: p.stock,
        },
      ]);
    }
    setQuery("");
    setDirty(true);
  }

  async function saveDraft() {
    setSaving(true);
    const res = await fetch(`/api/stock-transfers/${transfer.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      toast.error(data.error ?? "Saqlashda xatolik");
      return false;
    }
    if (data.transfer) setTransfer(data.transfer);
    setDirty(false);
    toast.success("Transfer saqlandi");
    router.refresh();
    return true;
  }

  async function runAction(action: "send" | "verify" | "receive" | "cancel", extra?: Record<string, unknown>) {
    if (action === "send" && dirty) {
      const ok = await saveDraft();
      if (!ok) return;
    }
    setActing(true);
    const res = await fetch(`/api/stock-transfers/${transfer.id}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const data = await res.json().catch(() => ({}));
    setActing(false);
    if (!res.ok) {
      toast.error(data.error ?? "Xatolik yuz berdi");
      return;
    }
    if (data.transfer) setTransfer(data.transfer);
    setReceiveOpen(false);
    setCancelOpen(false);
    toast.success(
      action === "send"
        ? "Transfer jo‘natildi"
        : action === "verify"
          ? "Tekshiruvga olindi"
          : action === "receive"
            ? "Transfer qabul qilindi"
            : "Transfer bekor qilindi"
    );
    router.refresh();
  }

  function openReceive() {
    const initial: Record<string, string> = {};
    for (const item of transfer.items) {
      initial[item.id] = String(item.qty);
    }
    setReceiveCounts(initial);
    setReceiveOpen(true);
  }

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const rows = (isNew ? items : transfer.items).map((i) => ({
      Nomi: i.name,
      "Shtrix-kod": i.sku ?? "",
      Miqdori: i.qty,
      Birlik: i.unit,
      "Sotuv narxi": i.salePrice,
      Jami: lineTotal(i.salePrice, i.qty),
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 12 }, { wch: 8 }, { wch: 16 }, { wch: 16 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Transfer");
    XLSX.writeFile(book, `transfer-${transfer.number}.xlsx`);
  }

  const goods = totalOf(isNew ? items : transfer.items);
  const totalAmount = (isNew ? items : transfer.items).reduce((s, i) => s + lineTotal(i.salePrice || i.costPrice, i.qty), 0);

  return (
    <div className="sv-page inv-page">
      <div className="page-h">
        <div className="ttl">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Link href="/admin/ombor/otkazmalar" className="btn btn-outline btn-sm">
              <ChevronLeft className="ic" size={16} />
              Orqaga
            </Link>
            <span className="mono t-caption">{transfer.code}</span>
            {transferStatusBadge(transfer.status)}
          </div>
          <h1 className="t-h1">{transfer.name}</h1>
          <p className="t-body-sm" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span>{transfer.fromBranch.name}</span>
            <ArrowRight className="ic" size={14} />
            <span>{transfer.toBranch.name}</span>
            <span>· {transfer.createdByName}</span>
            {transfer.sentAt && <span>· Jo‘natilgan: {formatDateTime(transfer.sentAt)}</span>}
          </p>
        </div>

        <div className="acts">
          {isNew && dirty && (
            <button type="button" className={`btn btn-secondary btn-lg${saving ? " is-loading" : ""}`} onClick={saveDraft} disabled={saving}>
              <Save className="ic" size={18} />
              Saqlash
            </button>
          )}
          {isNew && (
            <button
              type="button"
              className={`btn btn-primary btn-lg${acting ? " is-loading" : ""}`}
              disabled={acting || items.length === 0}
              onClick={() => runAction("send")}
            >
              <Send className="ic" size={18} />
              Jo‘natish
            </button>
          )}
          {transfer.status === "PENDING" && (
            <button type="button" className="btn btn-outline btn-lg" disabled={acting} onClick={() => runAction("verify")}>
              Tekshirishga olish
            </button>
          )}
          {canVerifyOrReceive && (
            <button type="button" className="btn btn-primary btn-lg" disabled={acting} onClick={openReceive}>
              <PackageCheck className="ic" size={18} />
              Qabul qilish
            </button>
          )}
          {canCancel && (
            <button type="button" className="btn btn-danger-soft btn-lg" disabled={acting} onClick={() => setCancelOpen(true)}>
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
            <span className="kpi-val">{formatNumber(isNew ? items.length : transfer.items.length)}<small>xil</small></span>
            <span className="kpi-foot">{goods.unit === null ? "Turli birliklarda" : <>{totalText(goods)} mahsulot</>}</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-secondary">
          <div className="sv-kpi-body">
            <span className="kpi-label">Umumiy summa</span>
            <span className="kpi-val">{formatNumber(totalAmount)}<small>UZS</small></span>
            <span className="kpi-foot">Sotuv narxi bo‘yicha</span>
          </div>
        </div>
        <div className="card kpi sv-kpi sv-hero sv-hero-info">
          <div className="sv-kpi-body">
            <span className="kpi-label">Yo‘nalish</span>
            <span className="kpi-val" style={{ fontSize: 18 }}>{transfer.fromBranch.name} → {transfer.toBranch.name}</span>
          </div>
        </div>
      </div>

      {isNew && (
        <div className="inv-scan-bar">
          <div className="inv-scan-input">
            <span className="control control-lg">
              <Search className="ic" size={16} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && suggestions[0]) {
                    e.preventDefault();
                    addProduct(suggestions[0]);
                  }
                }}
                placeholder={`«${transfer.fromBranch.name}» filialidan mahsulot qo‘shish (nomi yoki shtrix-kodi)`}
              />
            </span>
            {suggestions.length > 0 && (
              <div className="inv-scan-suggest" role="listbox">
                {suggestions.map((p) => (
                  <button type="button" key={p.id} className="menu-item" onClick={() => addProduct(p)}>
                    <div className="sv-cell" style={{ flex: 1 }}>
                      <b>{p.name}</b>
                      <span className="mono">{p.sku} · Mavjud: {p.stock} {p.unit}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card sv-card">
        <div className="tbl-bar sv-bar">
          <b className="t-label">Transfer mahsulotlari</b>
          <span className="grow" />
          <button type="button" className="btn btn-outline" onClick={exportExcel}>
            <Download className="ic" size={16} />
            Excelga yuklash
          </button>
        </div>

        {(isNew ? items : transfer.items).length === 0 ? (
          <div className="empty">
            <h4>Hali mahsulot qo‘shilmagan</h4>
            <p>Yuqoridagi qidiruvdan «{transfer.fromBranch.name}» omboridagi mahsulotlarni qo‘shing.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Mahsulot</th>
                  <th>Shtrix-kod</th>
                  <th className="r">Miqdori</th>
                  {!isNew && <th className="r">Qabul qilingan</th>}
                  <th className="r">Sotuv narxi</th>
                  <th className="r">Summa</th>
                  {isNew && <th className="r">Amal</th>}
                </tr>
              </thead>
              <tbody>
                {isNew
                  ? items.map((item) => (
                      <tr key={item.productId}>
                        <td>
                          <div className="sv-cell">
                            <b>{item.name}</b>
                            <span>Mavjud: {item.availableStock} {item.unit}</span>
                          </div>
                        </td>
                        <td className="mono">{item.sku ?? "—"}</td>
                        <td className="r">
                          <QtyNumberInput
                            max={Math.max(1, item.availableStock)}
                            className="ord-num-in ord-num-qty"
                            unit={item.unit}
                            value={item.qty}
                            onChange={(nextQty) => {
                              setItems((prev) =>
                                prev.map((x) => (x.productId === item.productId ? { ...x, qty: nextQty } : x))
                              );
                              setDirty(true);
                            }}
                          />
                        </td>
                        <td className="r mono">{formatSom(item.salePrice)}</td>
                        <td className="r mono strong">{formatSom(lineTotal(item.salePrice, item.qty))}</td>
                        <td className="r">
                          <button
                            type="button"
                            className="btn btn-icon btn-danger-soft"
                            onClick={() => {
                              setItems((prev) => prev.filter((x) => x.productId !== item.productId));
                              setDirty(true);
                            }}
                          >
                            <Trash2 className="ic" size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  : transfer.items.map((item) => (
                      <tr key={item.id}>
                        <td><b>{item.name}</b></td>
                        <td className="mono">{item.sku ?? "—"}</td>
                        <td className="r mono">{formatQty(item.qty)} {item.unit}</td>
                        <td className="r mono">{formatQty(item.receivedQty)} {item.unit}</td>
                        <td className="r mono">{formatSom(item.salePrice)}</td>
                        <td className="r mono strong">{formatSom(lineTotal(item.salePrice || item.costPrice, item.qty))}</td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {receiveOpen && (
        <RfModal
          open
          onClose={() => !acting && setReceiveOpen(false)}
          busy={acting}
          icon={<PackageCheck className="ic" size={20} />}
          iconTone="success"
          title="Transferni qabul qilish"
          description={`Mahsulotlar «${transfer.toBranch.name}» filiali omboriga qo‘shiladi.`}
          width={640}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setReceiveOpen(false)} disabled={acting}>
                Bekor qilish
              </button>
              <button
                type="button"
                className={`btn btn-primary${acting ? " is-loading" : ""}`}
                disabled={acting}
                onClick={() =>
                  runAction("receive", {
                    items: transfer.items.map((i) => ({
                      itemId: i.id,
                      receivedQty: Number(receiveCounts[i.id] ?? i.qty),
                    })),
                  })
                }
              >
                <CheckCircle2 className="ic" size={18} />
                Qabul qilishni tasdiqlash
              </button>
            </>
          }
        >
          <div className="tbl-wrap" style={{ maxHeight: 300, overflowY: "auto" }}>
            <table className="tbl tbl-compact">
              <thead>
                <tr>
                  <th>Mahsulot</th>
                  <th className="r">Jo‘natilgan</th>
                  <th className="r">Qabul soni</th>
                </tr>
              </thead>
              <tbody>
                {transfer.items.map((item) => (
                  <tr key={item.id}>
                    <td><b>{item.name}</b></td>
                    <td className="r mono">{item.qty} {item.unit}</td>
                    <td className="r">
                      <QtyInput
                        min={0}
                        max={item.qty}
                        className="ord-num-in ord-num-qty"
                        unit={item.unit}
                        value={receiveCounts[item.id] ?? String(item.qty)}
                        onChange={(text) => setReceiveCounts((prev) => ({ ...prev, [item.id]: text }))}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </RfModal>
      )}

      {cancelOpen && (
        <RfModal
          open
          onClose={() => !acting && setCancelOpen(false)}
          busy={acting}
          icon={<XCircle className="ic" size={20} />}
          iconTone="danger"
          title="Transferni bekor qilish"
          description={
            transfer.status === "NEW"
              ? "Transfer bekor qilinadi."
              : `«${transfer.fromBranch.name}» filialidan yechilgan qoldiqlar qaytariladi.`
          }
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setCancelOpen(false)} disabled={acting}>
                Yo‘q, qaytish
              </button>
              <button
                type="button"
                className={`btn btn-danger${acting ? " is-loading" : ""}`}
                disabled={acting}
                onClick={() => runAction("cancel")}
              >
                Ha, bekor qilish
              </button>
            </>
          }
        >
          <p className="t-body-sm">{transfer.name}</p>
        </RfModal>
      )}
    </div>
  );
}
