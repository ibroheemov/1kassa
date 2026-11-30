"use client";

import { useState } from "react";
import type { Product } from "@prisma/client";
import { Percent } from "lucide-react";
import { formatSom } from "@/lib/format";
import { GroupedInput } from "../GroupedInput";
import { RfField, RfModal } from "../RfModal";

// "Chegirma qo‘llash" from the product list menu. Only the discount changes (PATCH /api/products/[id]/discount).
export function OmborDiscountModal({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  // Mounted per product, so every opening starts from that product's current discount.
  if (!product) return null;
  return <DiscountForm key={product.id} product={product} onClose={onClose} onSaved={onSaved} />;
}

function DiscountForm({ product, onClose, onSaved }: { product: Product; onClose: () => void; onSaved: () => void }) {
  const [salePrice, setSalePrice] = useState(product.onSale && product.salePrice ? String(product.salePrice) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const sale = Number(salePrice);
  const percent = sale > 0 && sale < product.price ? Math.round(((product.price - sale) / product.price) * 100) : null;

  async function send(onSale: boolean) {
    setError("");
    if (onSale && !(sale > 0 && sale < product.price)) {
      setError("Chegirmali narx sotish narxidan kam bo‘lishi kerak");
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/products/${product.id}/discount`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ onSale, salePrice: onSale ? sale : null }),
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
      onSubmit={() => send(true)}
      title="Chegirma qo‘llash"
      description={`«${product.name}» · sotish narxi ${formatSom(product.price)}`}
      icon={<Percent className="ic" size={20} />}
      width={480}
      className="rfm-xl"
      footer={
        <>
          {product.onSale && (
            <button type="button" className="btn btn-link rfm-f-start" onClick={() => send(false)} disabled={saving}>
              Chegirmani olib tashlash
            </button>
          )}
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
            Saqlash
          </button>
        </>
      }
    >
      <RfField label="Chegirmali narx" required error={error || undefined}>
        <span className={`control${error ? " is-error" : ""}`}>
          <GroupedInput value={salePrice} onChange={setSalePrice} autoFocus />
          <span className="addon">so‘m</span>
        </span>
      </RfField>
      {percent !== null && (
        <span className="om-pf-discount">
          <span className="mono om-price-old">{formatSom(product.price)}</span>
          <span className="mono strong om-price-sale">{formatSom(sale)}</span>
          <span className="badge badge-danger">−{percent}%</span>
        </span>
      )}
    </RfModal>
  );
}
