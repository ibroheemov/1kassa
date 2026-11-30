"use client";

import type { Category } from "@prisma/client";
import { Check, SlidersHorizontal } from "lucide-react";
import { emptyInventoryFilters, type InventoryFilters } from "@/components/inventory/InventoryFilterModal";
import { RfField, RfModal, RfSelect } from "../RfModal";

// New design version of the Old InventoryFilterModal: filters apply as you type, like the Old one.
export function OmborFilterModal({
  open,
  onClose,
  categories,
  value,
  sortKey,
  sortOptions,
  onSortChange,
  onlyDiscount,
  onOnlyDiscountChange,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  value: InventoryFilters;
  sortKey: string;
  sortOptions: [string, string][];
  onSortChange: (next: string) => void;
  onlyDiscount: boolean;
  onOnlyDiscountChange: (next: boolean) => void;
  onApply: (next: InventoryFilters) => void;
}) {
  function set<K extends keyof InventoryFilters>(key: K, next: InventoryFilters[K]) {
    onApply({ ...value, [key]: next });
  }

  function numberInput(key: keyof InventoryFilters, placeholder: string) {
    return (
      <span className="control">
        <input
          type="number"
          inputMode="numeric"
          value={value[key]}
          onChange={(event) => set(key, event.target.value)}
          placeholder={placeholder}
        />
      </span>
    );
  }

  return (
    <RfModal
      open={open}
      onClose={onClose}
      title="Filter va saralash"
      description="Tartibni tanlang, kategoriya, narx va qoldiq bo‘yicha toraytiring."
      icon={<SlidersHorizontal className="ic" size={20} />}
      width={480}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={() => {
              onApply(emptyInventoryFilters);
              onOnlyDiscountChange(false);
              onSortChange("default");
            }}
          >
            Tozalash
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Qo‘llash
          </button>
        </>
      }
    >
      <RfField label="Saralash">
        <RfSelect value={sortKey} onChange={onSortChange}>
          {sortOptions.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </RfSelect>
      </RfField>
      <RfField label="Kategoriya">
        <RfSelect value={value.categoryId} onChange={(next) => set("categoryId", next)}>
          <option value="">Barchasi</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </RfSelect>
      </RfField>
      <div className="rfm-grid-2">
        <RfField label="Narx (dan)">{numberInput("minPrice", "0")}</RfField>
        <RfField label="Narx (gacha)">{numberInput("maxPrice", "∞")}</RfField>
      </div>
      <div className="rfm-grid-2">
        <RfField label="Qoldiq (dan)">{numberInput("minStock", "0")}</RfField>
        <RfField label="Qoldiq (gacha)">{numberInput("maxStock", "∞")}</RfField>
      </div>
      <label className="check">
        <input type="checkbox" checked={onlyDiscount} onChange={(event) => onOnlyDiscountChange(event.target.checked)} />
        <span className="box">
          <Check className="ic" size={14} strokeWidth={3} />
        </span>
        Faqat chegirmadagi mahsulotlar
      </label>
    </RfModal>
  );
}
