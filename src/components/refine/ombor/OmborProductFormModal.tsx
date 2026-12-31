"use client";

import { useEffect, useRef, useState } from "react";
import type { Category, Product } from "@prisma/client";
import { Camera, Plus, ScanBarcode, Sparkles, Tag, Truck, Upload, X } from "lucide-react";
import { ProductImage } from "@/components/ui/ProductImage";
import { BarcodeScannerModal } from "@/components/pos/BarcodeScannerModal";
import { CameraCaptureModal } from "@/components/inventory/CameraCaptureModal";
import { LegacyScope } from "../LegacyScope";
import { GroupedInput } from "../GroupedInput";
import { RfDrawer, RfField, RfModal, RfSegment, RfSelect } from "../RfModal";
import "./ombor-modals.css";
import { INSTALLMENT_MONTHS, parseInstallmentMarkups } from "@/lib/installment";
import { imageFileToDataUrl } from "@/lib/resizeImage";
import { generateBarcode } from "@/lib/barcode";
import { compareCategories } from "@/lib/categories";
import { UNITS, normalizeUnit } from "@/lib/units";
import { QtyInput, useFractions } from "../QtyInput";

type Supplier = { id: string; name: string; phone: string | null };
const BASIC_UNITS = ["dona", "litr", "kg", "metr"];
type PaymentMethod = "CASH" | "CARD" | "CREDIT";

// New design version of the Old ProductFormModal, as one drawer with a single step. Optional groups start
// closed; name, cost, price and quantity are required — the barcode is optional and auto-generated on save
// if left blank, so a product can be added by name alone. Same /api/products payloads.
// The camera barcode scanner and photo capture stay the Old full-screen camera views.
export function OmborProductFormModal({
  open,
  onClose,
  onSaved,
  categories,
  product,
  installments = false,
}: {
  /** "Nasiya" is on: the product's markups can be set. */
  installments?: boolean;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  categories: Category[];
  product?: Product | null;
}) {
  // Mounted only while open, so every opening starts with fresh state.
  if (!open) return null;
  return (
    <ProductForm
      key={product?.id ?? "new"}
      onClose={onClose}
      onSaved={onSaved}
      categories={categories}
      product={product}
      installments={installments}
    />
  );
}

function ProductForm({
  onClose,
  onSaved,
  categories,
  product,
  installments,
}: {
  installments: boolean;
  onClose: () => void;
  onSaved: () => void;
  categories: Category[];
  product?: Product | null;
}) {
  const isEdit = Boolean(product);
  // A dollar-pegged product (usdRate set) shows its cost back in USD, so editing keeps the peg.
  const pegRate = product?.usdRate ?? null;

  const [scannerOpen, setScannerOpen] = useState(false);

  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [costPrice, setCostPrice] = useState(
    pegRate && product
      ? String(Math.round((product.costPrice / pegRate) * 100) / 100)
      : product
        ? String(product.costPrice)
        : "",
  );
  const [currency, setCurrency] = useState<"SOM" | "USD">(pegRate ? "USD" : "SOM");
  const [usdRateInput, setUsdRateInput] = useState(pegRate ? String(pegRate) : "");
  const [usdRateHint, setUsdRateHint] = useState("");
  const [stock, setStock] = useState(product ? String(product.stock) : "");
  const fractions = useFractions();
  const savedUnit = product?.unit || "dona";
  const [unit, setUnit] = useState(fractions ? normalizeUnit(savedUnit) : savedUnit);
  const units = UNITS.filter((known) => fractions || BASIC_UNITS.includes(known.value));
  const [lowStockAt, setLowStockAt] = useState(product ? String(product.lowStockAt) : "3");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? "");
  const [categoryList, setCategoryList] = useState<Category[]>(categories);
  const [newCategoryModalOpen, setNewCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState("");
  const [images, setImages] = useState<string[]>(() =>
    Array.isArray(product?.images) && product.images.length
      ? (product.images as string[])
      : product?.imageUrl
        ? [product.imageUrl]
        : [],
  );
  const [cameraOpen, setCameraOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState(product?.supplierId ?? "");
  const [wholesalePrice, setWholesalePrice] = useState(product?.wholesalePrice != null ? String(product.wholesalePrice) : "");
  const [newSupplierModalOpen, setNewSupplierModalOpen] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierPhone, setNewSupplierPhone] = useState("");
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [supplierError, setSupplierError] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  // No longer edited here (discounts are set from the product list menu); kept so saving an edit leaves them as they were.
  const [barcodePrice] = useState(product?.barcodePrice != null ? String(product.barcodePrice) : "");
  const [onSale] = useState(product?.onSale ?? false);
  const [salePrice] = useState(product?.salePrice != null ? String(product.salePrice) : "");
  const [markups, setMarkups] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(parseInstallmentMarkups(product?.installmentMarkups)).map(([m, pct]) => [m, String(pct)])),
  );
  const [error, setError] = useState("");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/suppliers")
      .then((r) => r.json())
      .then((d) => setSuppliers(d.suppliers ?? []))
      .catch(() => {});
    // Live CBU rate (falls back to the store's manual rate).
    fetch("/api/usd-rate")
      .then((r) => r.json())
      .then((d) => {
        const info = d.rate as {
          rate: number;
          source: "telegram" | "cbu" | "manual";
          date?: string;
        } | null;
        if (!info) return;
        setUsdRateInput((prev) => prev || String(info.rate));
        setUsdRateHint(
          info.source === "cbu"
            ? `CBU kursi (${info.date})`
            : info.source === "telegram"
              ? "Bozor kursi (Telegram)"
              : "Qo'lda kiritilgan kurs",
        );
      })
      .catch(() => {});
  }, []);

  function handleScanned(code: string) {
    setSku(code);
    setScannerOpen(false);
  }

  function pickImages(files: FileList) {
    Array.from(files).forEach((file) => {
      void imageFileToDataUrl(file).then((dataUrl) => setImages((prev) => [...prev, dataUrl]));
    });
  }

  function removeImage(index: number) {
    setImages((prev) => prev.filter((_, i) => i !== index));
  }

  async function addCategory() {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    setSavingCategory(true);
    setCategoryError("");
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    const data = await res.json().catch(() => ({}));
    setSavingCategory(false);
    if (!res.ok) {
      setCategoryError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setCategoryList((prev) => [...prev, data.category].sort(compareCategories));
    setCategoryId(data.category.id);
    setNewCategoryName("");
    setNewCategoryModalOpen(false);
  }

  async function addSupplier() {
    const trimmed = newSupplierName.trim();
    if (!trimmed) return;
    setSavingSupplier(true);
    setSupplierError("");
    const res = await fetch("/api/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: trimmed,
        phone: newSupplierPhone.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSavingSupplier(false);
    if (!res.ok) {
      setSupplierError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    setSuppliers((prev) => [...prev, data.supplier].sort((a, b) => a.name.localeCompare(b.name)));
    setSupplierId(data.supplier.id);
    setNewSupplierName("");
    setNewSupplierPhone("");
    setNewSupplierModalOpen(false);
  }

  const parsedUsdRate = Number(usdRateInput || 0);
  const effectiveCostPrice =
    currency === "USD" && parsedUsdRate > 0
      ? Math.round(Number(costPrice || 0) * parsedUsdRate)
      : Number(costPrice || 0);

  const filled = (value: string) => value.trim() !== "";
  const missing = {
    name: !name.trim(),
    cost: !filled(costPrice),
    price: !filled(price),
    stock: !filled(stock),
    rate: currency === "USD" && !(parsedUsdRate > 0),
  };
  const showErr = (bad: boolean) => (tried && bad ? "Kiriting" : undefined);

  async function save() {
    setError("");
    setTried(true);
    if (missing.name || missing.cost || missing.price || missing.stock || missing.rate) {
      return;
    }
    // Shtrix kod is optional: a product left without one still needs a real code behind the scenes (it's how
    // Kassa/the barcode scanner look it up), so one is generated silently instead of blocking the save.
    const finalSku = sku.trim() || generateBarcode();
    setSku(finalSku);
    setSaving(true);
    const payload = {
      name: name.trim(),
      sku: finalSku,
      price,
      costPrice: effectiveCostPrice,
      stock,
      unit,
      lowStockAt,
      categoryId,
      images,
      barcodePrice: barcodePrice || null,
      wholesalePrice: wholesalePrice || null,
      supplierId,
      onSale,
      salePrice: onSale ? salePrice : null,
      // Sent only when the fields were on screen, so saving never wipes markups set earlier.
      ...(installments ? { installmentMarkups: markups } : {}),
      // Sent on create and edit, so switching a product into or out of Dollar mode takes effect.
      currency: currency === "USD" ? "usd" : "som",
      usdRate: currency === "USD" ? parsedUsdRate : null,
      ...(isEdit
        ? {}
        : {
            paymentMethod,
            costUsd: currency === "USD" ? Number(costPrice || 0) : undefined,
          }),
    };
    const res = await fetch(product ? `/api/products/${product.id}` : "/api/products", {
      method: product ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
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

  function num(value: string, set: (v: string) => void, addon?: string, extra?: { step?: string; invalid?: boolean }) {
    return (
      <span className={`control${tried && extra?.invalid ? " is-error" : ""}`}>
        <GroupedInput value={value} onChange={set} decimal={Boolean(extra?.step)} />
        {addon && <span className="addon">{addon}</span>}
      </span>
    );
  }

  // GroupedInput drops a typed comma, so "2,5" would become 25.
  function qtyInput(value: string, set: (v: string) => void, invalid = false) {
    if (!fractions) return num(value, set, undefined, { invalid });
    return (
      <span className={`control${tried && invalid ? " is-error" : ""}`}>
        <QtyInput value={value} onChange={set} unit={unit} />
      </span>
    );
  }

  const detailsStep = (
    <RfDrawer
      onClose={onClose}
      busy={saving || cameraOpen}
      onSubmit={save}
      title={isEdit ? "Mahsulotni tahrirlash" : "Yangi tovar"}
      width={640}
      className="rfm-xl"
      footer={
        <>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary btn-lg${saving ? " is-loading" : ""}`} disabled={saving}>
            {isEdit ? "Saqlash" : "Yaratish"}
          </button>
        </>
      }
    >
      <RfField label="Rasmlar" optional group>
        <div className="om-pf-photos">
          {images.length > 0 && (
            <div className="om-pf-images">
              {images.map((img, idx) => (
                <div key={idx} className="om-pf-thumb">
                  <LegacyScope>
                    <ProductImage src={img} name={name || "?"} className="om-pf-thumb-img" />
                  </LegacyScope>
                  <button
                    type="button"
                    className="om-pf-thumb-x"
                    onClick={() => removeImage(idx)}
                    aria-label={`${idx + 1}-rasmni olib tashlash`}
                  >
                    <X className="ic" size={12} strokeWidth={3} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="om-pf-photo-actions">
            <button type="button" className="om-pf-action" onClick={() => fileRef.current?.click()}>
              <Upload className="ic" size={20} />
              <span>Rasm yuklash</span>
            </button>
            <button type="button" className="om-pf-action" onClick={() => setCameraOpen(true)}>
              <Camera className="ic" size={20} />
              <span>Kamera</span>
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="sr"
            tabIndex={-1}
            onChange={(event) => {
              if (event.target.files?.length) pickImages(event.target.files);
              event.target.value = "";
            }}
          />
        </div>
      </RfField>

      <RfField label="Tovar nomi" required error={showErr(missing.name)}>
        <span className={`control${tried && missing.name ? " is-error" : ""}`}>
          <input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Masalan: Dazmol Beltop 3502"
          />
        </span>
      </RfField>

      <RfField label="Shtrix kod">
        <span className="control">
          <input
            className="mono"
            value={sku}
            onChange={(event) => setSku(event.target.value)}
            placeholder="Ixtiyoriy — bo‘sh qoldirsangiz, avtomatik beriladi"
          />
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setSku(generateBarcode())}
            aria-label="Kod yaratish"
            title="Avtomatik shtrix kod yaratish"
          >
            <Sparkles className="ic" size={20} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setScannerOpen(true)}
            aria-label="Skanerlash"
            title="Kamera bilan skanerlash"
          >
            <ScanBarcode className="ic" size={20} />
          </button>
        </span>
      </RfField>

      <div className="rfm-grid-2">
        <RfField label={currency === "USD" ? "Tan narxi ($)" : "Tan narxi"} required error={showErr(missing.cost)}>
          {num(costPrice, setCostPrice, currency === "USD" ? "$" : "so‘m", {
            step: currency === "USD" ? "any" : undefined,
            invalid: missing.cost,
          })}
        </RfField>
        <RfField label="Sotish narxi" required error={showErr(missing.price)}>
          {num(price, setPrice, "so‘m", { invalid: missing.price })}
        </RfField>
      </div>

      <RfField label="Ulgurji narx" optional>
        {num(wholesalePrice, setWholesalePrice, "so‘m")}
      </RfField>

      <RfField label="Narx valyutasi (tan narxi uchun)" group>
        <RfSegment
          value={currency}
          onChange={setCurrency}
          ariaLabel="Narx valyutasi"
          options={[
            ["SOM", "So‘m"],
            ["USD", "Dollar"],
          ]}
        />
      </RfField>

      {currency === "USD" && (
        <div className="rfm-grid-2">
          <RfField label="Kurs (1$ = ? so‘m)" help={usdRateHint || undefined} error={showErr(missing.rate)}>
            {num(usdRateInput, setUsdRateInput, undefined, { step: "any", invalid: missing.rate })}
          </RfField>
          <RfField label="Tan narxi jami (so‘m)">
            <span className="control is-disabled">
              <input
                className="mono"
                type="text"
                value={effectiveCostPrice ? effectiveCostPrice.toLocaleString("en-US") : ""}
                readOnly
                disabled
              />
            </span>
          </RfField>
        </div>
      )}

      <div className="rfm-grid-2">
        <RfField label="Miqdori" required error={showErr(missing.stock)}>
          {qtyInput(stock, setStock, missing.stock)}
        </RfField>
        <RfField label="O‘lchov birligi">
          <RfSelect value={unit} onChange={setUnit}>
            {/* An imported unit we don't know stays, and can be chosen back. */}
            {[unit, savedUnit].filter((own, i, all) => all.indexOf(own) === i && !units.some((known) => known.value === own)).map((own) => (
              <option key={own} value={own}>
                {own}
              </option>
            ))}
            {units.map((known) => (
              <option key={known.value} value={known.value}>
                {known.label}
              </option>
            ))}
          </RfSelect>
        </RfField>
      </div>

      {installments && (
        <RfField label="Nasiya ustamasi (%)" help="Nasiyaga sotilganda narx shu foizga oshadi. Bo‘sh qolsa, ustama yo‘q." group>
          <div className="rfm-grid-3">
            {INSTALLMENT_MONTHS.map((months) => (
              <span className="control" key={months}>
                <input
                  inputMode="decimal"
                  value={markups[months] ?? ""}
                  onChange={(event) => setMarkups((prev) => ({ ...prev, [months]: event.target.value.replace(/[^\d.]/g, "") }))}
                  placeholder="0"
                  aria-label={`${months} oyga ustama`}
                />
                <span className="addon">{months} oy</span>
              </span>
            ))}
          </div>
        </RfField>
      )}

      <RfField label="Kategoriya" group>
        <div className="rfm-inline">
          <RfSelect value={categoryId} onChange={setCategoryId} ariaLabel="Kategoriya">
            <option value="">Tanlang</option>
            {categoryList.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </RfSelect>
          <button
            type="button"
            className="btn btn-outline btn-icon"
            onClick={() => setNewCategoryModalOpen(true)}
            aria-label="Yangi kategoriya"
            title="Yangi kategoriya"
          >
            <Plus className="ic" size={18} />
          </button>
        </div>
      </RfField>

      <RfField label="Tovar beruvchi" group>
        <div className="rfm-inline">
          <RfSelect value={supplierId} onChange={setSupplierId} ariaLabel="Tovar beruvchi">
            <option value="">Tanlanmagan</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </RfSelect>
          <button
            type="button"
            className="btn btn-outline btn-icon"
            onClick={() => setNewSupplierModalOpen(true)}
            aria-label="Yangi tovar beruvchi"
            title="Yangi tovar beruvchi"
          >
            <Plus className="ic" size={18} />
          </button>
        </div>
      </RfField>
      {/* How this first intake is paid; later intakes are recorded under Yetkazib beruvchilar. */}
      {!isEdit && supplierId && (
        <RfField label="To‘lov usuli" group>
          <RfSegment
            value={paymentMethod}
            onChange={setPaymentMethod}
            ariaLabel="To‘lov usuli"
            options={[
              ["CASH", "Naqd"],
              ["CARD", "Karta"],
              ["CREDIT", "Nasiya"],
            ]}
          />
        </RfField>
      )}
      <RfField label="Kam qoldi chegarasi" help="Qoldiq shu songa tushganda “Kam qolgan” deb belgilanadi.">
        {qtyInput(lowStockAt, setLowStockAt)}
      </RfField>

      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfDrawer>
  );

  return (
    <>
      {detailsStep}

      <RfModal
        open={newCategoryModalOpen}
        onClose={() => setNewCategoryModalOpen(false)}
        nested
        busy={savingCategory}
        onSubmit={addCategory}
        title="Yangi kategoriya"
        icon={<Tag className="ic" size={20} />}
        width={440}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setNewCategoryModalOpen(false)}
              disabled={savingCategory}
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className={`btn btn-primary${savingCategory ? " is-loading" : ""}`}
              disabled={savingCategory || !newCategoryName.trim()}
            >
              Qo‘shish
            </button>
          </>
        }
      >
        <RfField label="Kategoriya nomi" required error={categoryError || undefined}>
          <span className={`control${categoryError ? " is-error" : ""}`}>
            <input
              autoFocus
              value={newCategoryName}
              onChange={(event) => setNewCategoryName(event.target.value)}
              placeholder="Masalan: Telefonlar"
            />
          </span>
        </RfField>
      </RfModal>

      <RfModal
        open={newSupplierModalOpen}
        onClose={() => setNewSupplierModalOpen(false)}
        nested
        busy={savingSupplier}
        onSubmit={addSupplier}
        title="Yangi tovar beruvchi"
        icon={<Truck className="ic" size={20} />}
        width={440}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setNewSupplierModalOpen(false)}
              disabled={savingSupplier}
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              className={`btn btn-primary${savingSupplier ? " is-loading" : ""}`}
              disabled={savingSupplier || !newSupplierName.trim()}
            >
              Qo‘shish
            </button>
          </>
        }
      >
        <RfField label="Nomi" required>
          <span className="control">
            <input autoFocus value={newSupplierName} onChange={(event) => setNewSupplierName(event.target.value)} />
          </span>
        </RfField>
        <RfField label="Telefon" optional error={supplierError || undefined}>
          <span className="control">
            <input
              type="tel"
              value={newSupplierPhone}
              onChange={(event) => setNewSupplierPhone(event.target.value)}
              placeholder="+998"
            />
          </span>
        </RfField>
      </RfModal>

      <LegacyScope>
        <BarcodeScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} onDetected={handleScanned} />
        <CameraCaptureModal
          open={cameraOpen}
          onClose={() => setCameraOpen(false)}
          onCapture={(dataUrl) => setImages((prev) => [...prev, dataUrl])}
        />
      </LegacyScope>
    </>
  );
}
