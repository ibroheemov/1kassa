"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Product, Category, Customer } from "@prisma/client";
import { ImageLightbox } from "@/components/ui/ImageLightbox";
import { productImages } from "@/lib/productImages";
import { useRouter } from "next/navigation";
import { BarcodeScannerModal } from "./BarcodeScannerModal";
import { ReceiptModal } from "./ReceiptModal";
import { FigmaPosView } from "./FigmaPosView";
import { InstallmentModal, type InstallmentTerms } from "./InstallmentModal";
import { NumberPad } from "./NumberPad";
import { formatNumber } from "@/lib/format";
import { formatDay } from "@/lib/dateRange";
import { useSaleDrafts } from "./useSaleDrafts";
import { sellOffline, serverSilent, tillState, useTill } from "@/lib/till";
import { tillProductByCode, tillProducts } from "@/lib/tillData";
import { dropCart, keepCart, takeLeftCart } from "@/lib/tillCart";
import { newSaleId, rememberUnanswered, sendSale, unansweredSaleId } from "@/lib/saleRequest";
import type { SaleDraftDto } from "@/lib/saleDrafts";
import { resolveFeatures, type Features } from "@/lib/features";
import { notifyScanNotFound } from "@/lib/scanFeedback";
import { playScanBeep } from "@/lib/alertSound";
import { receiptNumber, type ReceiptSettings, type ReceiptSale } from "@/lib/receipt";
import { warnStockLimit } from "./stockToast";
import { lineTotal, roundQty } from "@/lib/qty";
import { roundToUnit, sellableQty, totalOf } from "@/lib/units";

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

export type PaymentMethod = "CASH" | "CARD" | "MIXED";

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
  defaultSellerName,
  enableMixedPayment = true,
  customPaymentMethods = [],
  paymentMethodOrder = [],
  features,
  deferredPaymentMethods = {},
  receipt,
  onIdle,
}: {
  initialProducts: ProductWithCategory[];
  customers: Customer[];
  employees?: { id: string; name: string }[];
  currentUserName?: string;
  defaultSellerName: string;
  enableMixedPayment?: boolean;
  customPaymentMethods?: string[];
  /** Saved display order of all payment methods. */
  paymentMethodOrder?: string[];
  /** Optional features switched on for the store. */
  features?: Features;
  deferredPaymentMethods?: Record<string, boolean>;
  receipt?: ReceiptSettings;
  /** For the page opened from the device (OfflineTill): told whether the till is between sales, so that the usual page may take over. */
  onIdle?: (idle: boolean) => void;
}) {
  const router = useRouter();
  // The device's own page has nothing from the server in it, and a refresh that fails loads the whole page again.
  const fromDevice = Boolean(onIdle);
  const refreshPage = useCallback(() => {
    if (!fromDevice) router.refresh();
  }, [fromDevice, router]);
  const till = useTill();
  const { offline } = till;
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
  // "Qarzga": what the payment methods don't cover goes into Qarz daftari, to be paid by `debtDue`.
  const [debtOn, setDebtOn] = useState(false);
  const [debtDue, setDebtDue] = useState("");
  const [discountValue, setDiscountValue] = useState(0);
  const [discountUnit, setDiscountUnit] = useState<"percent" | "amount">("percent");
  const [mixedCash, setMixedCash] = useState(0);
  const [mixedCard, setMixedCard] = useState(0);
  const [mixedCustomAmounts, setMixedCustomAmounts] = useState<Record<string, number>>({});
  const [standaloneCustomMethod, setStandaloneCustomMethod] = useState<string | null>(null);
  const [settlementDate, setSettlementDate] = useState("");
  const [settlementNote, setSettlementNote] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lightboxProduct, setLightboxProduct] = useState<ProductWithCategory | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lastSale, setLastSale] = useState<LastSale | null>(null);
  const [installmentOpen, setInstallmentOpen] = useState(false);
  const [receiptPreviewOpen, setReceiptPreviewOpen] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        // The Kassa only sells what is in stock.
        setProducts(await tillProducts(query, { inStock: true, signal: abort.signal }));
      } catch {
        // The search went on to something else, or nothing answers: a search must not show what was found before it.
        if (abort.signal.aborted) return;
        if (query) setProducts([]);
      }
      setLoading(false);
    }, 250);
    return () => {
      clearTimeout(t);
      abort.abort();
    };
    // Read again when the server is lost or back: each side has its own stock counts.
  }, [query, offline]);

  const sortedProducts = useMemo(
    // Search results keep their best-match order.
    () => (query ? products : [...products].sort((a, b) => (a.onSale === b.onSale ? 0 : a.onSale ? -1 : 1))),
    [products, query]
  );

  const fractions = features?.fractionalQty ?? false;

  function addToCart(product: ProductWithCategory) {
    const most = sellableQty(product, fractions);
    if (most <= 0) return;
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        if (existing.qty >= most) {
          warnStockLimit(product);
          return prev;
        }
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, qty: roundQty(Math.min(most, l.qty + 1)) } : l
        );
      }
      return [...prev, { product, qty: Math.min(most, 1), adjustment: null }];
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
    setCart((prev) => {
      const line = prev.find((l) => l.product.id === productId);
      if (line && delta > 0 && roundQty(line.qty + delta) > sellableQty(line.product, fractions)) warnStockLimit(line.product);
      return prev
        .map((l) =>
          l.product.id === productId
            ? { ...l, qty: Math.min(sellableQty(l.product, fractions), Math.max(0, roundQty(l.qty + delta))) }
            : l
        )
        .filter((l) => l.qty > 0);
    });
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
      const found = await tillProductByCode(code).catch(() => null);
      if (found) {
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
    () => cart.reduce((sum, l) => sum + lineTotal(cartUnitPrice(l), l.qty), 0),
    [cart]
  );
  const discountAmount = Math.min(
    subtotal,
    Math.round(discountUnit === "percent" ? (subtotal * Math.min(100, Math.max(0, discountValue))) / 100 : Math.max(0, discountValue))
  );
  const total = Math.max(0, subtotal - discountAmount);
  const cartTotal = useMemo(() => totalOf(cart.map((l) => ({ qty: l.qty, unit: l.product.unit }))), [cart]);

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

  // The id the current cart is sold under. It stays the same until the sale is done, so trying again never sells twice.
  const saleIdRef = useRef<string | null>(null);
  // Set while the server's answer about the current cart is missing.
  const [unanswered, setUnanswered] = useState<string | null>(null);
  const activeDraftId = saleDrafts.activeId;
  useEffect(() => {
    if (unanswered && activeDraftId) rememberUnanswered(activeDraftId, unanswered);
  }, [unanswered, activeDraftId]);
  // An emptied cart is the end of that sale: what is added next is another one.
  const cartEmpty = cart.length === 0;
  useEffect(() => {
    if (cartEmpty) saleIdRef.current = null;
  }, [cartEmpty]);

  // While the server is away the cart is kept on the device; once it is back the draft on the server takes over.
  const keptCart = useRef(false);
  /** Keeps the last change, not yet written, when the screen is left for another page. */
  const keepNow = useRef<(() => void) | null>(null);
  useEffect(() => () => keepNow.current?.(), []);
  const { owner } = till;
  const { save: saveDraft } = saleDrafts;
  useEffect(() => {
    if (!till.on || !owner) return;
    if (cart.length && offline) {
      keptCart.current = true;
      const keep = () => {
        keepNow.current = null;
        void keepCart({
          owner, lines: cart, discountValue, discountUnit, customerId, employeeId, saleId: saleIdRef.current, draftId: activeDraftId,
        });
      };
      keepNow.current = keep;
      const timer = setTimeout(keep, 200);
      return () => clearTimeout(timer);
    }
    keepNow.current = null;
    if (!keptCart.current) return;
    if (!cart.length) {
      keptCart.current = false;
      void dropCart();
      return;
    }
    let stale = false;
    void saveDraft().then((saved) => {
      if (!saved || stale) return;
      keptCart.current = false;
      void dropCart();
    });
    return () => {
      stale = true;
    };
  }, [till.on, owner, offline, cart, discountValue, discountUnit, customerId, employeeId, activeDraftId, saveDraft]);

  // A cart left on the device by a closed or crashed tab comes back, unless another has been started already.
  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  });
  const lookedForCart = useRef(false);
  useEffect(() => {
    if (!till.on || !owner || lookedForCart.current) return;
    lookedForCart.current = true;
    void takeLeftCart(owner).then(async (left) => {
      if (!left?.lines.length) return;
      if (cartRef.current.length) return;
      keptCart.current = true;
      saleIdRef.current = left.saleId;
      setCart(left.lines);
      setDiscountValue(left.discountValue);
      setDiscountUnit(left.discountUnit);
      setCustomerId(left.customerId);
      setEmployeeId(left.employeeId);
      if (left.draftId) {
        await saleDrafts.markResumed(left.draftId, {
          items: left.lines.map((l) => ({ productId: l.product.id, qty: l.qty, adjustment: l.adjustment })),
          total: 0,
          discountValue: left.discountValue,
          discountUnit: left.discountUnit,
          customerId: left.customerId || null,
          employeeId: left.employeeId || null,
        });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [till.on, owner]);

  // The page's own data is as old as the outage: read again once the server is back and has the unsent sales.
  const behind = useRef(false);
  const unsentCount = till.sales.length;
  useEffect(() => {
    if (offline || till.sending) {
      behind.current = true;
    } else if (behind.current) {
      behind.current = false;
      void saleDrafts.refresh();
      refreshPage();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline, till.sending, unsentCount]);

  const idle = cart.length === 0 && !success && !receiptPreviewOpen && !submitting && !query;
  useEffect(() => onIdle?.(idle), [idle, onIdle]);

  async function submitSale(sale: Record<string, unknown>) {
    const id = (saleIdRef.current ??= newSaleId());
    const answer = await sendSale(id, sale, till.on);
    setUnanswered(!answer.ok && answer.lost ? id : null);
    if (!answer.ok && answer.saved) saleIdRef.current = null;
    return answer;
  }

  const mixedCustomTotal = useMemo(
    () => Object.values(mixedCustomAmounts).reduce((s, v) => s + v, 0),
    [mixedCustomAmounts]
  );
  const mixedEntered = mixedCash + mixedCard + mixedCustomTotal;
  // Paying more than the total is allowed when the extra is handed back as cash change ("Qaytim").
  const overpaid =
    method === "MIXED" && !standaloneCustomMethod && total > 0
      ? Math.max(0, mixedEntered - total)
      : 0;
  const changeCovered = overpaid > 0 && overpaid <= mixedCash;
  // With a debt, the payment lines are only what is paid now.
  const debtAmount = debtOn ? Math.max(0, total - (paymentChosen ? mixedEntered : 0)) : 0;
  const paymentMismatch = debtOn
    ? debtAmount <= 0
    : method === "MIXED" && !standaloneCustomMethod && mixedEntered !== total && !changeCovered;

  const hasDeferredSelection = standaloneCustomMethod
    ? standaloneCustomMethod in deferredPaymentMethods
    : method === "MIXED" &&
      customPaymentMethods.some((m) => m in deferredPaymentMethods && (mixedCustomAmounts[m] ?? 0) > 0);

  const lightboxImages = lightboxProduct ? productImages(lightboxProduct) : [];

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId]
  );
  // A client is optional, except where the sale needs one (a delivery order is created from the client's
  // details).
  const customerRequiredReason: string | null = debtOn
    ? "Qarzga berish uchun mijozni tanlang"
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
    saleIdRef.current = null;
    setUnanswered(null);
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
    setDebtOn(false);
    setMixedCash(0);
    setMixedCard(0);
    setMixedCustomAmounts({});
    setStandaloneCustomMethod(null);
    setSettlementDate("");
    setSettlementNote("");
  }

  async function resumeDraft(draft: SaleDraftDto) {
    // Keep what is in the cart now: it stays in the list as a draft.
    await saleDrafts.save();
    const lines = draft.lines
      .map((line) => ({ ...line, qty: Math.min(roundToUnit(line.qty, line.product.unit, fractions), sellableQty(line.product, fractions)) }))
      .filter((line) => line.qty > 0);
    resetSale();
    saleIdRef.current = unansweredSaleId(draft.id);
    setError(
      lines.length < draft.positions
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
    let res: Response;
    try {
      res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCustomerName.trim(),
          phone: newCustomerPhone.trim(),
          address: newCustomerAddress.trim(),
          note: newCustomerNote.trim(),
        }),
      });
    } catch {
      return { error: "Mijozni saqlab bo'lmadi" };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { error: data.error ?? "Mijozni saqlab bo'lmadi" };
    // Picked from now on, so a refused sale doesn't save the same customer twice.
    setCustomerMode("existing");
    setCustomerId(data.customer.id);
    return { id: data.customer.id };
  }

  /** Sells the cart as an installment contract; resolves to the refusal, or "" once saved. */
  async function checkoutInstallment(terms: InstallmentTerms) {
    if (needsDelivery && (!deliveryDate || !deliveryTime)) return "Yetkazib berish sanasi va vaqtini tanlang";
    const name = customerMode === "new" ? newCustomerName.trim() : (selectedCustomer?.name ?? null);
    const resolved = await resolveCustomer();
    if ("error" in resolved) return resolved.error;
    const answer = await submitSale({
      items: cart.map((l) => ({ productId: l.product.id, qty: l.qty, unitPrice: cartUnitPrice(l) })),
      discountAmount,
      paymentMethod: "CREDIT",
      customerId: resolved.id,
      employeeId: employeeId || undefined,
      cashAmount: terms.downMethod === "CASH" ? terms.downPayment : 0,
      cardAmount: terms.downMethod === "CARD" ? terms.downPayment : 0,
      installment: { months: terms.months, firstDueDate: terms.firstDueDate, markupPercent: terms.markupPercent },
      needsDelivery,
      deliveryAddress: deliveryAddress.trim(),
      deliveryDate: needsDelivery ? new Date(`${deliveryDate}T${deliveryTime}`).toISOString() : undefined,
    });
    if (!answer.ok) return answer.error;
    const { data } = answer;
    await finishSale({
      items: data.items ?? [],
      total: data.total ?? 0,
      discountAmount,
      method: `Nasiya · ${terms.months} oy`,
      customerName: name,
      createdAt: new Date(),
      number: receiptNumber(data.saleId),
      soldByName: employees?.find((e) => e.id === employeeId)?.name ?? defaultSellerName,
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
    try {
      setProducts(await tillProducts(query, { inStock: true }));
    } catch {
      // The sale is saved; only the product list is a little old.
    }
    // With no server behind it, a refresh would end in the browser loading the page anew, and failing.
    if (!tillState().offline) refreshPage();
  }

  async function checkout() {
    setError("");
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
    if (!paymentChosen && !debtOn) {
      setError("To'lov usulini tanlang");
      return;
    }
    if (needsDelivery && (!deliveryDate || !deliveryTime)) {
      setError("Yetkazib berish sanasi va vaqtini tanlang");
      return;
    }
    // What can only be settled with the server.
    const needsServer =
      debtOn || standaloneCustomMethod || (method === "MIXED" && mixedCustomTotal > 0)
        ? "Oflayn faqat naqd va karta bilan sotish mumkin"
        : needsDelivery
          ? "Oflayn yetkazib berishni rasmiylashtirib bo'lmaydi"
          : offline && customerMode === "new"
            ? "Oflayn yangi mijoz qo'shib bo'lmaydi: mijozsiz soting yoki ro'yxatdan tanlang"
            : null;
    if (offline && needsServer) {
      setError(needsServer);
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
      setSubmitting(false);
      setError(debtOn ? "Qarz summasi qolmadi: to'lov jami summani qoplagan" : overpaid > mixedCash ? "Qaytim faqat naqd to'lovdan beriladi" : "Aralash to'lov summalari jami summaga teng bo'lishi kerak");
      return;
    }
    if (hasDeferredSelection && !settlementDate) {
      setSubmitting(false);
      setError("Pul kelish sanasini tanlang");
      return;
    }

    // With a debt only the payment lines count as paid, and none may have been chosen at all.
    const paidInLines = debtOn && paymentChosen;
    const cashAmount = debtOn ? (paidInLines ? mixedCash : 0) : standaloneCustomMethod ? 0 : method === "CASH" ? total : method === "MIXED" ? mixedCash - (changeCovered ? overpaid : 0) : 0;
    const cardAmount = debtOn ? (paidInLines ? mixedCard : 0) : standaloneCustomMethod ? 0 : method === "CARD" ? total : method === "MIXED" ? mixedCard : 0;
    const customAmounts = debtOn
      ? paidInLines
        ? mixedCustomAmounts
        : {}
      : standaloneCustomMethod
        ? { [standaloneCustomMethod]: total }
        : method === "MIXED"
          ? mixedCustomAmounts
          : {};

    const items = cart.map((l) => ({ productId: l.product.id, qty: l.qty, unitPrice: cartUnitPrice(l) }));
    /** Keeps the sale on the device under the same id, so it counts once even if the server did save it. */
    const keepForLater = () =>
      sellOffline({
        id: (saleIdRef.current ??= newSaleId()),
        items,
        discountAmount,
        cashAmount,
        cardAmount,
        customerId: resolvedCustomerId,
        employeeId: employeeId || undefined,
        names: cart.map((l) => l.product.name),
        total,
        draftId: activeDraftId,
      });
    let unsent = offline;
    if (offline) {
      const problem = await keepForLater();
      if (problem) {
        setSubmitting(false);
        setError(problem);
        return;
      }
    }

    const answer = offline ? null : await submitSale({
      items,
      discountAmount,
      paymentMethod: debtOn ? "CREDIT" : standaloneCustomMethod ? "CUSTOM" : method,
      debt: debtOn ? { dueDate: debtDue } : undefined,
      customerId: resolvedCustomerId,
      employeeId: employeeId || undefined,
      cashAmount,
      cardAmount,
      customAmounts,
      needsDelivery,
      deliveryAddress: deliveryAddress.trim(),
      // ISO with the browser's UTC offset: a bare local time would be read in the server's time zone.
      deliveryDate: needsDelivery ? new Date(`${deliveryDate}T${deliveryTime}`).toISOString() : undefined,
      settlementDate: hasDeferredSelection ? settlementDate : undefined,
      settlementNote: hasDeferredSelection ? settlementNote.trim() : undefined,
    });
    if (answer && !answer.ok) {
      if (answer.lost) serverSilent();
      unsent = Boolean(answer.lost && till.on && !needsServer && !(await keepForLater()));
      if (!unsent) {
        setSubmitting(false);
        setError(answer.error);
        return;
      }
    }
    setSubmitting(false);
    const completedSale: LastSale = {
      items: cart.map((l) => ({ name: l.product.name, qty: l.qty, unit: l.product.unit, price: cartUnitPrice(l) })),
      total,
      discountAmount,
      method: debtOn ? `Qarzga ${formatNumber(debtAmount)} so‘m · ${formatDay(debtDue)}` : (standaloneCustomMethod ?? method),
      customerName: customerMode === "new" ? newCustomerName.trim() || null : selectedCustomer?.name ?? null,
      createdAt: new Date(),
      number: receiptNumber(answer?.ok ? answer.data.saleId : saleIdRef.current!),
      soldByName: employees?.find((e) => e.id === employeeId)?.name ?? defaultSellerName,
      cashierName: currentUserName ?? null,
      unsent,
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

      <NumberPad />

      {installmentOpen && (
        <InstallmentModal
          lines={cart.map((l) => ({ unitPrice: cartUnitPrice(l), qty: l.qty, markups: l.product.installmentMarkups }))}
          discount={discountAmount}
          customerName={customerMode === "new" ? newCustomerName.trim() || null : (selectedCustomer?.name ?? null)}
          onClose={() => setInstallmentOpen(false)}
          onSubmit={checkoutInstallment}
        />
      )}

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
        refreshPage={refreshPage}
        products={sortedProducts}
        customers={customers}
        employees={employees}
        defaultSellerName={defaultSellerName}
        offline={offline}
        query={query}
        loading={loading}
        cart={cart}
        activeBasketIndex={activeBasketIndex}
        subtotal={subtotal}
        total={total}
        cartTotal={cartTotal}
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
        debtOn={debtOn}
        setDebtOn={setDebtOn}
        debtDue={debtDue}
        setDebtDue={setDebtDue}
        debtAmount={debtAmount}
        standaloneCustomMethod={standaloneCustomMethod}
        customPaymentMethods={customPaymentMethods}
        paymentMethodOrder={paymentMethodOrder}
        features={features ?? resolveFeatures(null)}
        deferredPaymentMethods={deferredPaymentMethods}
        enableMixedPayment={enableMixedPayment}
        mixedCash={mixedCash}
        mixedCard={mixedCard}
        overpaid={overpaid}
        paymentMismatch={paymentMismatch}
        mixedCustomAmounts={mixedCustomAmounts}
        setMixedCash={setMixedCash}
        setMixedCard={setMixedCard}
        setMixedCustomAmounts={setMixedCustomAmounts}
        hasDeferredSelection={hasDeferredSelection}
        settlementDate={settlementDate}
        settlementNote={settlementNote}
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
        checkout={checkout}
        onInstallment={() => setInstallmentOpen(true)}
        dialogOpen={installmentOpen}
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
