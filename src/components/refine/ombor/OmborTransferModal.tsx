"use client";

import { useState } from "react";
import { ArrowLeftRight, Info, Plus, Trash2 } from "lucide-react";
import { RfField, RfModal, RfSelect } from "../RfModal";
import { fitsUnit, totalOf, totalText } from "@/lib/units";
import { QtyInput, useFractions } from "../QtyInput";

export type TransferBranch = { id: string; name: string };
type StockProduct = { id: string; name: string; stock: number; unit?: string | null };
type Line = { key: number; productId: string; qty: string };

/** "Filialga o'tkazish": moves stock from the branch being worked in to another branch, in one step. */
export function OmborTransferModal({
  open,
  onClose,
  onSaved,
  products,
  fromBranch,
  branches,
  initialProductId,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  /** Products with this branch's stock. */
  products: StockProduct[];
  fromBranch: TransferBranch;
  /** The other branches of the store. */
  branches: TransferBranch[];
  initialProductId?: string;
}) {
  // Mounted only while open, so every opening starts with fresh state.
  if (!open) return null;
  return (
    <TransferForm
      key={initialProductId ?? "new"}
      onClose={onClose}
      onSaved={onSaved}
      products={products}
      fromBranch={fromBranch}
      branches={branches}
      initialProductId={initialProductId}
    />
  );
}

function TransferForm({
  onClose,
  onSaved,
  products,
  fromBranch,
  branches,
  initialProductId,
}: {
  onClose: () => void;
  onSaved: () => void;
  products: StockProduct[];
  fromBranch: TransferBranch;
  branches: TransferBranch[];
  initialProductId?: string;
}) {
  const fractions = useFractions();
  const inStock = products.filter((p) => p.stock > 0);
  const byId = new Map(products.map((p) => [p.id, p]));
  const [toBranchId, setToBranchId] = useState(branches.length === 1 ? branches[0].id : "");
  const [lines, setLines] = useState<Line[]>([{ key: 0, productId: initialProductId ?? "", qty: "1" }]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function update(key: number, patch: Partial<Line>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  const chosen = lines.filter((line) => line.productId);
  const goods = totalOf(chosen.map((line) => ({ qty: Number(line.qty) || 0, unit: byId.get(line.productId)?.unit })));

  async function save() {
    if (!toBranchId) return setError("Qaysi filialga o‘tkazishni tanlang");
    if (chosen.length === 0) return setError("Kamida bitta mahsulot tanlang");
    for (const line of chosen) {
      const qty = Number(line.qty);
      const product = byId.get(line.productId);
      if (!(qty > 0)) return setError("Sonini kiriting");
      if (!fitsUnit(qty, product?.unit || "dona", fractions)) return setError("Soni butun musbat son bo‘lsin");
      if (product && qty > product.stock) return setError(`${product.name}: bu filialda ${product.stock} ${product.unit || "dona"} bor`);
    }
    setSaving(true);
    setError("");
    const res = await fetch("/api/stock-transfers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toBranchId,
        note,
        items: chosen.map((line) => ({ productId: line.productId, qty: Number(line.qty) })),
      }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      title="Filialga o‘tkazish"
      description={`Tovar «${fromBranch.name}» filialidan boshqa filialga o‘tkaziladi.`}
      icon={<ArrowLeftRight className="ic" size={20} />}
      width={580}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
            <ArrowLeftRight className="ic" size={18} />
            O‘tkazish{goods.qty > 0 ? ` · ${totalText(goods)}` : ""}
          </button>
        </>
      }
    >
      <div className="rfm-grid-2">
        <RfField label="Qayerdan">
          <span className="control is-disabled">
            <input value={fromBranch.name} readOnly disabled />
          </span>
        </RfField>
        <RfField label="Qayerga" required>
          <RfSelect value={toBranchId} onChange={setToBranchId}>
            <option value="">Filialni tanlang</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </RfSelect>
        </RfField>
      </div>

      {lines.map((line, index) => {
        const product = byId.get(line.productId);
        return (
          <div className="om-transfer-line" key={line.key}>
            <RfField
              label={index === 0 ? "Mahsulot" : <span className="om-sr-only">Mahsulot</span>}
              required={index === 0}
              help={product ? `Bu filialda: ${product.stock} ${product.unit || "dona"}` : undefined}
            >
              <RfSelect value={line.productId} onChange={(productId) => update(line.key, { productId })}>
                <option value="">Mahsulotni tanlang</option>
                {/* A product already picked stays listed even if it shows 0 after a refresh. */}
                {(product && product.stock <= 0 ? [product, ...inStock] : inStock).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.stock} {p.unit || "dona"}
                  </option>
                ))}
              </RfSelect>
            </RfField>
            <RfField label={index === 0 ? "Soni" : <span className="om-sr-only">Soni</span>} required={index === 0}>
              <span className="control">
                <QtyInput
                  min={1}
                  max={product?.stock}
                  unit={product?.unit || "dona"}
                  value={line.qty}
                  onChange={(qty) => update(line.key, { qty })}
                />
              </span>
            </RfField>
            <button
              type="button"
              className="btn btn-ghost btn-icon om-transfer-remove"
              aria-label="Qatorni o‘chirish"
              disabled={lines.length === 1}
              onClick={() => setLines((current) => current.filter((l) => l.key !== line.key))}
            >
              <Trash2 className="ic" size={16} />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="btn btn-outline btn-sm om-transfer-add"
        onClick={() => setLines((current) => [...current, { key: Math.max(...current.map((l) => l.key)) + 1, productId: "", qty: "1" }])}
      >
        <Plus className="ic" size={16} />
        Yana mahsulot
      </button>

      <RfField label="Izoh" optional>
        <span className="control">
          <input value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder="Masalan: haftalik to‘ldirish" />
        </span>
      </RfField>

      <div className="alert alert-info rfm-alert">
        <Info className="ic a-ic" size={18} />
        <p>Tovar shu zahoti bu filialdan ayriladi va tanlangan filialga qo‘shiladi. Umumiy qoldiq o‘zgarmaydi.</p>
      </div>
      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfModal>
  );
}
