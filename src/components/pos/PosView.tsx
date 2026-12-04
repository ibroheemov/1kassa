"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Product, Category, Customer } from "@prisma/client";
import { ImageLightbox } from "@/components/ui/ImageLightbox";
import { productImages } from "@/lib/productImages";
import { useRouter } from "next/navigation";
import { BarcodeScannerModal } from "./BarcodeScannerModal";
import { ReceiptModal } from "./ReceiptModal";
import { MixedPaymentModal } from "./MixedPaymentModal";
import { FigmaPosView } from "./FigmaPosView";
import { defaultInstallmentTerms, type InstallmentState } from "./InstallmentSection";
import { buildSchedule, installmentTotals, isYmd } from "@/lib/installmentPlan";
import { useSaleDrafts } from "./useSaleDrafts";
import type { SaleDraftDto } from "@/lib/saleDrafts";
import { resolveFeatures, type Features } from "@/lib/features";
import { notifyScanNotFound } from "@/lib/scanFeedback";
import { playScanBeep } from "@/lib/alertSound";
import { receiptNumber, type ReceiptSettings, type ReceiptSale } from "@/lib/receipt";

export type ProductWithCategory = Product & { category: Category | null };

export type CartLine = {
  product: ProductWithCategory;
  qty: number;
  adjustment: PriceAdjustment | null;
};

export type PriceAdjustment = {
  direction: "discount" | "increase" | "set";
  unit: "percent" | "amount";
  value: number;
};

export type PaymentMethod = "CASH" | "CARD" | "CREDIT" | "MIXED";

type LastSale = ReceiptSale;

function effectivePrice(p: Product) {
  return p.onSale && p.salePrice ? p.salePrice : p.price;
}

function cartUnitPrice(line: CartLine) {
  const basePrice = effectivePrice(line.product);
  if (!line.adjustment) return basePrice;
  if (line.adjustment.direction === "set") return Math.max(0, Math.round(line.adjustment.value));
  const adjustment =
    line.adjustment.unit === "percent"
      ? (basePrice * line.adjustment.value) / 100
      : line.adjustment.value;
  return Math.round(Math.max(0, basePrice + (line.adjustment.direction === "discount" ? -adjustment : adjustment)));
}

export function PosView({
  initialProducts,
  customers,
  employees,
  currentUserName,
  enableMixedPayment = true,
  customPaymentMethods = [],
  paymentMethodOrder = [],
  features,
  deferredPaymentMethods = {},
  receipt,
}: {
  initialProducts: ProductWithCategory[];
  customers: Customer[];
  employees?: { id: string; name: string }[];
  currentUserName?: string;
  enableMixedPayment?: boolean;
  customPaymentMethods?: string[];
  /** Saved display order of all payment methods. */
  paymentMethodOrder?: string[];
  /** Optional features switched on for the store. */
  features?: Features;
  deferredPaymentMethods?: Record<string, boolean>;
  receipt?: ReceiptSettings;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState(initialProducts);
  const [loading, setLoading] = useState(false);
  const [cartBaskets, setCartBaskets] = useState<CartLine[][]>([[]]);
  const [activeBasketIndex] = useState(0);
  const cart = useMemo(
    () => cartBaskets[activeBasketIndex] ?? [],
    [cartBaskets, activeBasketIndex]
  );
  function setCart(next: CartLine[] | ((current: CartLine[]) => CartLine[])) {
    setCartBaskets((current) =>
      current.map((basket, index) =>
        index === activeBasketIndex
          ? typeof next === "function"
            ? next(basket)
            : next
          : basket
      )
    );
  }
  const [employeeId, setEmployeeId] = useState("");
  const [customerMode, setCustomerMode] = useState<"existing" | "new">("existing");
  const [customerId, setCustomerId] = useState<string>("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerAddress, setNewCustomerAddress] = useState("");
  const [newCustomerNote, setNewCustomerNote] = useState("");
  const [needsDelivery, setNeedsDelivery] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryTime, setDeliveryTime] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  // No payment method is selected until the cashier picks one.
  const [paymentChosen, setPaymentChosen] = useState(false);
  const [discountValue, setDiscountValue] = useState(0);
  const [discountUnit, setDiscountUnit] = useState<"percent" | "amount">("percent");
  const [mixedCash, setMixedCash] = useState(0);
  const [mixedCard, setMixedCard] = useState(0);
  const [mixedCredit, setMixedCredit] = useState(0);
  const [mixedCustomAmounts, setMixedCustomAmounts] = useState<Record<string, number>>({});
  const [mixedModalOpen, setMixedModalOpen] = useState(false);
  const [standaloneCustomMethod, setStandaloneCustomMethod] = useState<string | null>(null);
  const [settlementDate, setSettlementDate] = useState("");
  const defaultDueDate = () => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [settlementNote, setSettlementNote] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lightboxProduct, setLightboxProduct] = useState<ProductWithCategory | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lastSale, setLastSale] = useState<LastSale | null>(null);
  const [installmentOn, setInstallmentOn] = useState(false);
  const [installmentTerms, setInstallmentTerms] = useState(defaultInstallmentTerms);
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      // The Kassa only sells what is in stock.
      params.set("status", "available");
      const res = await fetch(`/api/products?${params.toString()}`);
      const data = await res.json();
      setProducts(data.products ?? []);
      setLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const sortedProducts = useMemo(
    () => [...products].sort((a, b) => (a.onSale === b.onSale ? 0 : a.onSale ? -1 : 1)),
    [products]
  );

  function addToCart(product: ProductWithCategory) {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        if (existing.qty >= product.stock) return prev;
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, qty: l.qty + 1 } : l
        );
      }
      return [...prev, { product, qty: 1, adjustment: null }];
    });
  }

  function updatePriceAdjustment(productId: string, adjustment: PriceAdjustment | null) {
    const normalizedAdjustment = adjustment
      ? {
          ...adjustment,
          value: Math.min(
            adjustment.direction === "discount" && adjustment.unit === "percent" ? 100 : Infinity,
            Number.isFinite(adjustment.value) ? Math.max(0, adjustment.value) : 0
          ),
        }
      : null;
    setCart((prev) =>
      prev.map((line) =>
        line.product.id === productId ? { ...line, adjustment: normalizedAdjustment } : line
      )
    );
  }

  function changeQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((l) =>
          l.product.id === productId
            ? { ...l, qty: Math.min(l.product.stock, Math.max(0, l.qty + delta)) }
            : l
        )
        .filter((l) => l.qty > 0)
    );
  }

  function removeLine(productId: string) {
    setCart((prev) => prev.filter((l) => l.product.id !== productId));
  }

  // `fromCamera`: the code came from the camera scanner (the scanner device itself beeps for keyboard scans).
  const handleScanned = useCallback(
    async (code: string, fromCamera = false) => {
      setScannerOpen(false);
      setError("");
      const match = products.find((p) => p.sku.toLowerCase() === code.toLowerCase());
      if (match) {
        if (fromCamera) playScanBeep();
        addToCart(match);
        return;
      }
      const res = await fetch(`/api/products?q=${encodeURIComponent(code)}&take=1`);
      const data = await res.json();
      const found = (data.products ?? [])[0];
      if (found && found.sku.toLowerCase() === code.toLowerCase()) {
        if (fromCamera) playScanBeep();
        addToCart(found);
      } else {
        // Error toast and sound. After a hardware scan the scanner has just beeped on its own, so the error
        // sound waits a moment instead of playing over it.
        notifyScanNotFound(code, fromCamera ? 0 : 300);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [products]
  );

  const subtotal = useMemo(
    () => cart.reduce((sum, l) => sum + cartUnitPrice(l) * l.qty, 0),
    [cart]
  );
  const discountAmount = Math.min(
    subtotal,
    Math.round(discountUnit === "percent" ? (subtotal * Math.min(100, Math.max(0, discountValue))) / 100 : Math.max(0, discountValue))
  );
  const total = Math.max(0, subtotal - discountAmount);
  const totalQty = useMemo(() => cart.reduce((sum, l) => sum + l.qty, 0), [cart]);

  // The active cart is autosaved as a draft; see useSaleDrafts.
  const draftSnapshot = useMemo(
    () => ({
      items: cart.map((l) => ({ productId: l.product.id, qty: l.qty, adjustment: l.adjustment })),
      total,
      discountValue,
      discountUnit,
      customerId: customerMode === "existing" && customerId ? customerId : null,
      employeeId: employeeId || null,
    }),
    [cart, total, discountValue, discountUnit, customerMode, customerId, employeeId]
  );
  const saleDrafts = useSaleDrafts(true, draftSnapshot);

  const mixedCustomTotal = useMemo(
    () => Object.values(mixedCustomAmounts).reduce((s, v) => s + v, 0),
    [mixedCustomAmounts]
  );
  const mixedEntered = mixedCash + mixedCard + mixedCredit + mixedCustomTotal;
  // Paying more than the total is allowed when the extra is handed back as cash change ("Qaytim").
  const overpaid =
    method === "MIXED" && !standaloneCustomMethod && total > 0
      ? Math.max(0, mixedEntered - total)
      : 0;
  const changeCovered = overpaid > 0 && overpaid <= mixedCash;
  const paymentMismatch =
    method === "MIXED" && !standaloneCustomMethod && mixedEntered !== total && !changeCovered;

  const hasDeferredSelection = standaloneCustomMethod
    ? standaloneCustomMethod in deferredPaymentMethods
    : method === "MIXED" &&
      customPaymentMethods.some((m) => m in deferredPaymentMethods && (mixedCustomAmounts[m] ?? 0) > 0);

  const lightboxImages = lightboxProduct ? productImages(lightboxProduct) : [];

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId]
  );
  // A client is optional, except where the sale needs one (Qarz/nasiya is tied to a client's debt, and a
  // delivery order is created from the client's details).
  // "Bo‘lib to‘lash": its own terms replace the payment methods. The server prices it again from the same markups.
  const installment: InstallmentState = (() => {
    const terms = installmentTerms;
    const { base, total } = installmentTotals(
      cart.map((l) => ({ unitPrice: cartUnitPrice(l), qty: l.qty, markups: l.product.installmentMarkups })),
      terms.months,
      discountAmount,
    );
    const financed = total - terms.downPayment;
    const valid = cart.length > 0 && financed >= terms.months && isYmd(terms.firstDueDate);
    return {
      on: Boolean(features?.installments) && installmentOn,
      terms,
      base,
      total,
      schedule: valid ? buildSchedule(financed, terms.months, terms.firstDueDate) : [],
    };
  })();
  const hasCreditPart = !standaloneCustomMethod && (method === "CREDIT" || (method === "MIXED" && mixedCredit > 0));
  const customerRequiredReason: string | null = installment.on
    ? "Bo‘lib to‘lash uchun mijozni tanlang"
    : hasCreditPart
    ? "Nasiya (qarz) uchun mijozni tanlang"
    : needsDelivery
      ? "Yetkazib berish uchun mijozni tanlang"
      : null;
  const customerChosen = customerMode === "existing" ? !!customerId : !!newCustomerName.trim();
  const customerInfoMissing = customerRequiredReason !== null && !customerChosen;
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone?.toLowerCase().includes(q))
      .slice(0, 8);
  }, [customers, customerSearch]);

  // Back to an empty sale: cart, customer, discount, delivery and payment choices.
  function resetSale() {
    setCart([]);
    setDiscountValue(0);
    setDiscountUnit("percent");
    setCustomerMode("existing");
    setCustomerId("");
    setCustomerSearch("");
    setNewCustomerName("");
    setNewCustomerPhone("");
    setNewCustomerAddress("");
    setNewCustomerNote("");
    setNeedsDelivery(false);
    setDeliveryAddress("");
    setDeliveryDate("");
    setDeliveryTime("");
    setMethod("CASH");
    setPaymentChosen(false);
    setMixedCash(0);
    setMixedCard(0);
    setMixedCredit(0);
    setMixedCustomAmounts({});
    setStandaloneCustomMethod(null);
    setInstallmentOn(false);
    setInstallmentTerms(defaultInstallmentTerms());
    setSettlementDate("");
    setDueDate(defaultDueDate());
    setSettlementNote("");
  }

  async function resumeDraft(draft: SaleDraftDto) {
    // Keep what is in the cart now: it stays in the list as a draft.
    await saleDrafts.save();
    const lines = draft.lines
      .map((line) => ({ ...line, qty: Math.min(line.qty, line.product.stock) }))
      .filter((line) => line.qty > 0);
    resetSale();
    setError(
      lines.length < draft.lines.length || draft.lines.length < draft.itemCount
        ? "Ayrim tovarlar omborda qolmagan yoki o'chirilgan, ular savatga qo'shilmadi"
        : ""
    );
    setCart(lines);
    setDiscountValue(draft.discountValue);
    setDiscountUnit(draft.discountUnit);
    setCustomerMode("existing");
    setCustomerId(draft.customerId ?? "");
    setEmployeeId(draft.employeeId ?? "");
    await saleDrafts.markResumed(draft.id, {
      items: lines.map((l) => ({ productId: l.product.id, qty: l.qty, adjustment: l.adjustment })),
      total: draft.total,
      discountValue: draft.discountValue,
      discountUnit: draft.discountUnit,
      customerId: draft.customerId,
      employeeId: draft.employeeId,
    });
  }

  async function postponeSale(expiresAt: string, note: string) {
    const postponed = await saleDrafts.postpone(expiresAt, note);
    resetSale();
    return postponed;
  }

  /** The picked customer's id, saving a newly typed one first. */
  async function resolveCustomer(): Promise<{ id: string | undefined } | { error: string }> {
    if (customerMode !== "new" || !newCustomerName.trim()) return { id: customerId || undefined };
    const res = await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newCustomerName.trim(),
        phone: newCustomerPhone.trim(),
        address: newCustomerAddress.trim(),
        note: newCustomerNote.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok) return { error: data.error ?? "Mijozni saqlab bo'lmadi" };
    // Picked from now on, so a refused sale doesn't save the same customer twice.
    setCustomerMode("existing");
    setCustomerId(data.customer.id);
    return { id: data.customer.id };
  }

  /** Sells the cart as an installment contract; resolves to the refusal, or "" once saved. */
  async function sellInstallment() {
    const { terms, schedule } = installment;
    if (!cart.length) return "Savatcha bo'sh";
    if (!schedule.length) return "Boshlang‘ich to‘lov jami summadan kam bo‘lishi kerak";
    if (customerMode === "new" ? !newCustomerName.trim() : !customerId) return "Bo‘lib to‘lash uchun mijozni tanlang";
    if (needsDelivery && (!deliveryDate || !deliveryTime)) return "Yetkazib berish sanasi va vaqtini tanlang";
    const name = customerMode === "new" ? newCustomerName.trim() : (selectedCustomer?.name ?? null);
    const resolved = await resolveCustomer();
    if ("error" in resolved) return resolved.error;
    const res = await fetch("/api/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: cart.map((l) => ({ productId: l.product.id, qty: l.qty, unitPrice: cartUnitPrice(l) })),
        discountAmount,
        paymentMethod: "CREDIT",
        customerId: resolved.id,
        employeeId: employeeId || undefined,
        cashAmount: terms.downMethod === "CASH" ? terms.downPayment : 0,
        cardAmount: terms.downMethod === "CARD" ? terms.downPayment : 0,
        installment: { months: terms.months, firstDueDate: terms.firstDueDate },
        needsDelivery,
        deliveryAddress: deliveryAddress.trim(),
        deliveryDate: needsDelivery ? new Date(`${deliveryDate}T${deliveryTime}`).toISOString() : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return (data.error as string) ?? "Xatolik yuz berdi";
    await finishSale({
      items: data.items,
      total: data.total,
      discountAmount,
      method: `Bo‘lib to‘lash · ${terms.months} oy`,
      customerName: name,
      createdAt: new Date(),
      number: receiptNumber(data.saleId),
      soldByName: employees?.find((e) => e.id === employeeId)?.name ?? currentUserName ?? null,
      cashierName: currentUserName ?? null,
    });
    return "";
  }

  /** Shows the receipt of a saved sale and clears the till. */
  async function finishSale(completed: LastSale) {
    setLastSale(completed);
    // Printing (and auto-print) happens in the success dialog (see SaleSuccessDialog).
    resetSale();
    setSuccess(true);
    setTimeout(() => setSuccess(false), 15000);
    router.refresh();
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("status", "available");
    const refreshed = await fetch(`/api/products?${params.toString()}`);
    const refreshedData = await refreshed.json();
    setProducts(refreshedData.products ?? []);
  }

  async function checkout() {
    setError("");
    if (installment.on) {
      setSubmitting(true);
      const refused = await sellInstallment();
      setSubmitting(false);
      setError(refused);
      return;
    }
    if (!cart.length) {
      setError("Savatcha bo'sh");
      return;
    }
    if (customerMode === "existing" && !customerId && customerRequiredReason) {
      setError(customerRequiredReason);
      return;
    }
    if (customerMode === "new" && !newCustomerName.trim()) {
      setError("Mijoz ismini kiriting");
      return;
    }
    if (!paymentChosen) {
      setError("To'lov usulini tanlang");
      return;
    }
    if (needsDelivery && (!deliveryDate || !deliveryTime)) {
      setError("Yetkazib berish sanasi va vaqtini tanlang");
      return;
    }
    setSubmitting(true);

    const resolved = await resolveCustomer();
    if ("error" in resolved) {
      setSubmitting(false);
      setError(resolved.error);
      return;
    }
    const resolvedCustomerId = resolved.id;

    if (paymentMismatch) {
      setError(overpaid > mixedCash ? "Qaytim faqat naqd to'lovdan beriladi" : "Aralash to'lov summalari jami summaga teng bo'lishi kerak");
      return;
    }
    if (hasDeferredSelection && !settlementDate) {
      setError("Pul kelish sanasini tanlang");
      return;
    }

    const cashAmount = standaloneCustomMethod ? 0 : method === "CASH" ? total : method === "MIXED" ? mixedCash - (changeCovered ? overpaid : 0) : 0;
    const cardAmount = standaloneCustomMethod ? 0 : method === "CARD" ? total : method === "MIXED" ? mixedCard : 0;
    const creditAmount =
      standaloneCustomMethod ? 0 : method === "CREDIT" ? total : method === "MIXED" ? mixedCredit : 0;
    const customAmounts = standaloneCustomMethod
      ? { [standaloneCustomMethod]: total }
      : method === "MIXED"
        ? mixedCustomAmounts
        : {};

    const res = await fetch("/api/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: cart.map((l) => ({
          productId: l.product.id,
          qty: l.qty,
          unitPrice: cartUnitPrice(l),
        })),
        discountAmount,
        paymentMethod: standaloneCustomMethod ? "CUSTOM" : method,
        customerId: resolvedCustomerId,
        employeeId: employeeId || undefined,
        cashAmount,
        cardAmount,
        creditAmount,
        customAmounts,
        needsDelivery,
        deliveryAddress: deliveryAddress.trim(),
        // ISO with the browser's UTC offset: a bare local time would be read in the server's time zone.
        deliveryDate: needsDelivery ? new Date(`${deliveryDate}T${deliveryTime}`).toISOString() : undefined,
        settlementDate: hasDeferredSelection ? settlementDate : undefined,
        dueDate: creditAmount > 0 ? dueDate : undefined,
        settlementNote: hasDeferredSelection ? settlementNote.trim() : undefined,
      }),
    });
    setSubmitting(false);
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    const completedSale: LastSale = {
      items: cart.map((l) => ({ name: l.product.name, qty: l.qty, price: cartUnitPrice(l) })),
      total,
      discountAmount,
      method: standaloneCustomMethod ?? method,
      customerName: customerMode === "new" ? newCustomerName.trim() || null : selectedCustomer?.name ?? null,
      createdAt: new Date(),
      number: typeof data.saleId === "string" ? receiptNumber(data.saleId) : undefined,
      soldByName: employees?.find((e) => e.id === employeeId)?.name ?? currentUserName ?? null,
      cashierName: currentUserName ?? null,
    };
    await finishSale(completedSale);
  }

  const posOverlays = (
    <>
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => void handleScanned(code, true)}
        beep
      />

      {receipt && (
        <ReceiptModal
          open={receiptPreviewOpen}
          onClose={() => setReceiptPreviewOpen(false)}
          sale={lastSale}
          settings={receipt}
        />
      )}

      <MixedPaymentModal
        open={mixedModalOpen}
        onClose={() => setMixedModalOpen(false)}
        total={total}
        cash={mixedCash}
        card={mixedCard}
        credit={mixedCredit}
        customMethods={customPaymentMethods}
        customAmounts={mixedCustomAmounts}
        onChangeCash={setMixedCash}
        onChangeCard={setMixedCard}
        onChangeCredit={setMixedCredit}
        onChangeCustom={(name, v) => setMixedCustomAmounts((prev) => ({ ...prev, [name]: v }))}
        onConfirm={() => setMixedModalOpen(false)}
      />

      {lightboxProduct && lightboxImages.length > 0 && (
        <ImageLightbox
          title={lightboxProduct.name}
          images={lightboxImages}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxProduct(null)}
        />
      )}
    </>
  );

  return (
    <>
      <FigmaPosView
        products={sortedProducts}
        customers={customers}
        employees={employees}
        currentUserName={currentUserName ?? "Men"}
        query={query}
        loading={loading}
        cart={cart}
        activeBasketIndex={activeBasketIndex}
        subtotal={subtotal}
        total={total}
        totalQty={totalQty}
        discountValue={discountValue}
        discountUnit={discountUnit}
        discountAmount={discountAmount}
        selectedCustomer={selectedCustomer}
        filteredCustomers={filteredCustomers}
        customerMode={customerMode}
        customerId={customerId}
        customerSearch={customerSearch}
        customerDropdownOpen={customerDropdownOpen}
        newCustomerName={newCustomerName}
        newCustomerPhone={newCustomerPhone}
        newCustomerAddress={newCustomerAddress}
        newCustomerNote={newCustomerNote}
        customerInfoMissing={customerInfoMissing}
        employeeId={employeeId}
        needsDelivery={needsDelivery}
        deliveryAddress={deliveryAddress}
        deliveryDate={deliveryDate}
        deliveryTime={deliveryTime}
        setNeedsDelivery={setNeedsDelivery}
        setDeliveryAddress={setDeliveryAddress}
        setDeliveryDate={setDeliveryDate}
        setDeliveryTime={setDeliveryTime}
        method={method}
        paymentChosen={paymentChosen}
        setPaymentChosen={setPaymentChosen}
        standaloneCustomMethod={standaloneCustomMethod}
        customPaymentMethods={customPaymentMethods}
        paymentMethodOrder={paymentMethodOrder}
        features={features ?? resolveFeatures(null)}
        deferredPaymentMethods={deferredPaymentMethods}
        enableMixedPayment={enableMixedPayment}
        mixedCash={mixedCash}
        mixedCard={mixedCard}
        mixedCredit={mixedCredit}
        overpaid={overpaid}
        paymentMismatch={paymentMismatch}
        mixedCustomAmounts={mixedCustomAmounts}
        setMixedCash={setMixedCash}
        setMixedCard={setMixedCard}
        setMixedCredit={setMixedCredit}
        setMixedCustomAmounts={setMixedCustomAmounts}
        hasDeferredSelection={hasDeferredSelection}
        settlementDate={settlementDate}
        settlementNote={settlementNote}
        dueDate={dueDate}
        error={error}
        success={success}
        submitting={submitting}
        receipt={receipt}
        lastSale={lastSale}
        setQuery={setQuery}
        setCart={(nextCart) => setCart(nextCart)}
        clearCart={() => setCart([])}
        addToCart={addToCart}
        changeQty={changeQty}
        removeLine={removeLine}
        unitPrice={cartUnitPrice}
        updatePriceAdjustment={updatePriceAdjustment}
        setDiscountValue={setDiscountValue}
        setDiscountUnit={setDiscountUnit}
        setCustomerMode={setCustomerMode}
        setCustomerId={setCustomerId}
        setCustomerSearch={setCustomerSearch}
        setCustomerDropdownOpen={setCustomerDropdownOpen}
        setNewCustomerName={setNewCustomerName}
        setNewCustomerPhone={setNewCustomerPhone}
        setNewCustomerAddress={setNewCustomerAddress}
        setNewCustomerNote={setNewCustomerNote}
        setEmployeeId={setEmployeeId}
        setPaymentMethod={setMethod}
        setStandaloneCustomMethod={setStandaloneCustomMethod}
        setSettlementDate={setSettlementDate}
        setSettlementNote={setSettlementNote}
        setDueDate={setDueDate}
        checkout={checkout}
        installment={installment}
        setInstallmentOn={setInstallmentOn}
        setInstallmentTerms={setInstallmentTerms}
        setScannerOpen={setScannerOpen}
        setReceiptPreviewOpen={setReceiptPreviewOpen}
        drafts={saleDrafts.drafts}
        draftsLoading={saleDrafts.loading}
        activeDraftId={saleDrafts.activeId}
        refreshDrafts={() => void saleDrafts.refresh()}
        postponeSale={postponeSale}
        resumeDraft={resumeDraft}
        deleteDraft={saleDrafts.remove}
        onSearchSubmit={(value) => {
          void handleScanned(value);
          setQuery("");
        }}
      />
      {posOverlays}
    </>
  );
}
