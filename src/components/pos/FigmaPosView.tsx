"use client";

import Image from "next/image";
import { openSubscription, useBillingLock } from "@/components/refine/billingLock";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Customer } from "@prisma/client";
import { ShoppingCart, Banknote, CalendarClock, CalendarDays, Check, ChevronDown, ChevronRight, ChevronUp, Clock, CreditCard, MapPin, Minus, Plus, ScanLine, Search, Settings, Tag, Trash2, Wallet, X, NotebookPen, Lock, ArrowLeft, ImageIcon, LayoutGrid } from "lucide-react";
import { NoImageIcon } from "@/components/ui/NoImageIcon";
import { printDraftSlip, type ReceiptSale, type ReceiptSettings } from "@/lib/receipt";
import { formatDraftNumber, type SaleDraftDto } from "@/lib/saleDrafts";
import type { CartLine, PaymentMethod, PriceAdjustment, ProductWithCategory } from "./PosView";
import { KassaMark, KassaWordmark } from "../refine/KassaMark";
import "../refine/refine-tokens.css";
import { PostponeDrawer, SaleDraftsDrawer } from "./SaleDraftsDrawers";
import { NewCustomerDrawer } from "./NewCustomerDrawer";
import { SaleSuccessDialog } from "./SaleSuccessDialog";
import { useBarcodeScanner } from "./useBarcodeScanner";
import { LineFlash, ProductCatalog, setCatalogView, useCatalogView } from "./ProductCatalog";
import { SellerSelect } from "./SellerSelect";
import { warnStockLimit } from "./stockToast";
import { GroupedInput } from "../refine/GroupedInput";
import { addDays } from "@/lib/dateRange";
import { addMonths } from "@/lib/installmentPlan";
import { todayYmd } from "@/lib/debtBook";
import { Toaster } from "react-hot-toast";
import { DatePicker } from "./DatePicker";
import { PaymentMethodsDrawer, type PaymentMethodsState } from "./PaymentMethodsDrawer";
import { orderPaymentMethods } from "@/lib/paymentMethods";
import type { Features } from "@/lib/features";
import { isValidUzPhone } from "@/lib/phone";
import { ShiftStatus } from "../shift/ShiftGate";
import { SwipeCard } from "./SwipeCard";
import { useIsPhone } from "./useIsPhone";
import { cleanQty, lineTotal as lineSum, parseQty } from "@/lib/qty";
import { PerUnit } from "./PerUnit";
import { allowsFractions, qtyText, sellableQty, shownUnit, totalText, type QtyTotal } from "@/lib/units";
import "./FigmaPosView.css";
import "./pos-mobile.css";

const iconFiles = [
  "bd74c.svg",
  "e44b7.svg",
  "b79ee.svg",
  "38c8c.svg",
  "83e46.svg",
  "69218.svg",
  "c9fe5.svg",
  "013e2.svg",
  "70a4d.svg",
  "be0e0.svg",
  "28863.svg",
  "e6535.svg",
  "56ed4.svg",
  "094c0.svg",
  "2f7b7.svg",
  "323ff.svg",
  "be3d0.svg",
  "626b2.svg",
  "f739d.svg",
  "84fd0.svg",
  "2f943.svg",
  "f3014.svg",
  "c0840.svg",
  "9443c.svg",
  "94d11.svg",
  "2bdc4.svg",
  "5132a.svg",
  "ad4cf.svg",
  "97f5e.svg",
  "5cce9.svg",
  "6bc95.svg",
  "87d34.svg",
  "811b8.svg",
  "81772.svg",
  "9da5f.svg",
  "73481.svg",
] as const;

type FigmaPosViewProps = {
  products: ProductWithCategory[];
  customers: Customer[];
  employees?: { id: string; name: string }[];
  defaultSellerName: string;
  /** The server can't be reached: what needs it is put away. */
  offline: boolean;
  /** Reads the page's own data from the server again. */
  refreshPage: () => void;
  query: string;
  loading: boolean;
  cart: CartLine[];
  activeBasketIndex: number;
  subtotal: number;
  total: number;
  cartTotal: QtyTotal;
  discountValue: number;
  discountUnit: "percent" | "amount";
  discountAmount: number;
  selectedCustomer: Customer | null;
  filteredCustomers: Customer[];
  customerMode: "existing" | "new";
  customerId: string;
  customerSearch: string;
  customerDropdownOpen: boolean;
  newCustomerName: string;
  newCustomerPhone: string;
  newCustomerAddress: string;
  newCustomerNote: string;
  customerInfoMissing: boolean;
  employeeId: string;
  needsDelivery: boolean;
  deliveryAddress: string;
  deliveryDate: string;
  deliveryTime: string;
  setNeedsDelivery: (value: boolean) => void;
  setDeliveryAddress: (value: string) => void;
  setDeliveryDate: (value: string) => void;
  setDeliveryTime: (value: string) => void;
  method: PaymentMethod;
  /** False until the cashier picks a payment method (New design has no default). */
  paymentChosen: boolean;
  setPaymentChosen: (value: boolean) => void;
  debtOn: boolean;
  setDebtOn: (value: boolean) => void;
  /** YYYY-MM-DD the debt is to be paid by. */
  debtDue: string;
  setDebtDue: (value: string) => void;
  debtAmount: number;
  standaloneCustomMethod: string | null;
  customPaymentMethods: string[];
  deferredPaymentMethods: Record<string, boolean>;
  enableMixedPayment: boolean;
  mixedCash: number;
  mixedCard: number;
  /** Saved display order of all payment methods. */
  paymentMethodOrder: string[];
  /** Optional features the store has switched on; the rest stay hidden. */
  features: Features;
  /** Amount entered above the total (cash change due), 0 when none. */
  overpaid: number;
  /** Entered payment amounts do not add up to something that can be paid. */
  paymentMismatch: boolean;
  mixedCustomAmounts: Record<string, number>;
  setMixedCash: (value: number) => void;
  setMixedCard: (value: number) => void;
  setMixedCustomAmounts: (value: Record<string, number>) => void;
  hasDeferredSelection: boolean;
  settlementDate: string;
  settlementNote: string;
  error: string;
  success: boolean;
  submitting: boolean;
  receipt?: ReceiptSettings;
  lastSale: ReceiptSale | null;
  setQuery: (value: string) => void;
  setCart: (cart: CartLine[]) => void;
  clearCart: () => void;
  addToCart: (product: ProductWithCategory) => void;
  changeQty: (productId: string, delta: number) => void;
  removeLine: (productId: string) => void;
  unitPrice: (line: CartLine) => number;
  updatePriceAdjustment: (productId: string, adjustment: PriceAdjustment | null) => void;
  setDiscountValue: (value: number) => void;
  setDiscountUnit: (unit: "percent" | "amount") => void;
  setCustomerMode: (mode: "existing" | "new") => void;
  setCustomerId: (id: string) => void;
  setCustomerSearch: (value: string) => void;
  setCustomerDropdownOpen: (open: boolean) => void;
  setNewCustomerName: (value: string) => void;
  setNewCustomerPhone: (value: string) => void;
  setNewCustomerAddress: (value: string) => void;
  setNewCustomerNote: (value: string) => void;
  setEmployeeId: (value: string) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  setStandaloneCustomMethod: (method: string | null) => void;
  setSettlementDate: (value: string) => void;
  setSettlementNote: (value: string) => void;
  checkout: () => void;
  setScannerOpen: (open: boolean) => void;
  setReceiptPreviewOpen: (open: boolean) => void;
  drafts: SaleDraftDto[];
  draftsLoading: boolean;
  activeDraftId: string | null;
  refreshDrafts: () => void;
  postponeSale: (expiresAt: string, note: string) => Promise<SaleDraftDto | null>;
  resumeDraft: (draft: SaleDraftDto) => void | Promise<void>;
  deleteDraft: (id: string) => void | Promise<void>;
  onSearchSubmit: (value: string) => void;
  /** Opens the installment terms for the cart (stores with "Nasiya" on). */
  onInstallment: () => void;
  /** A dialog outside this view is open: scans and shortcuts wait. */
  dialogOpen: boolean;
};

function FigmaIcon({ index, size = 20 }: { index: number; size?: number }) {
  return (
    <Image
      src={`/figma-pos/${iconFiles[index]}`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
    />
  );
}

function Shortcut({ children }: { children: string }) {
  return <kbd className="figma-kbd">{children}</kbd>;
}

function formatFigmaAmount(value: number) {
  return Math.round(value).toLocaleString("en-US");
}

/**
 * A cart line's sum, typed over in place. Enter or leaving the field saves it as the line's price per unit, Escape
 * keeps the old one, and an emptied field goes back to the product's own price.
 */
function LineTotal({
  name,
  qty,
  unitPrice,
  listPrice,
  adjusted,
  onPrice,
}: {
  name: string;
  qty: number;
  unitPrice: number;
  listPrice: number;
  adjusted: boolean;
  onPrice: (price: number | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  const total = lineSum(unitPrice, qty);

  if (draft === null) {
    return (
      <button
        type="button"
        className="figma-line-total figma-mono"
        onClick={() => {
          cancelled.current = false;
          setDraft(String(total));
        }}
        title="Summani o‘zgartirish"
        aria-label={`${name} summasini o‘zgartirish`}
      >
        {formatFigmaAmount(total)}
        {adjusted && <small className="figma-price-adjusted">Moslangan</small>}
      </button>
    );
  }

  function save() {
    if (!cancelled.current && draft !== null) {
      if (draft === "") onPrice(null);
      else if (Number(draft) !== total) {
        const price = Math.round(Number(draft) / qty);
        onPrice(price === listPrice ? null : price);
      }
    }
    setDraft(null);
  }

  return (
    <GroupedInput
      className="figma-line-total-input"
      aria-label={`${name} summasi`}
      value={draft}
      onChange={setDraft}
      autoFocus
      onFocus={(event) => event.currentTarget.select()}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        cancelled.current = event.key === "Escape";
        event.currentTarget.blur();
      }}
    />
  );
}

/**
 * A cart line's quantity, typed as well as stepped. Enter or leaving the field saves it (never above the stock),
 * Escape or an empty or zero entry keeps the old one: a line is removed with its own button.
 */
function QuantityInput({
  name,
  qty,
  stock,
  unit,
  fractions,
  onQty,
  onOverStock,
}: {
  name: string;
  qty: number;
  stock: number;
  unit: string;
  /** The store's “Kasr miqdorlar” switch. */
  fractions: boolean;
  onQty: (qty: number) => void;
  onOverStock: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  /** What the field held when it was entered: a product scanned meanwhile changes `qty`, which must not be put back. */
  const before = useRef("");
  const decimals = fractions && allowsFractions(unit);
  const shown = shownUnit(unit);
  const value = draft ?? String(qty);

  function save() {
    const typed = parseQty(draft ?? "") ?? 0;
    if (!cancelled.current && draft !== before.current && typed > 0 && typed !== qty) {
      if (typed > stock) onOverStock();
      onQty(Math.min(typed, stock));
    }
    setDraft(null);
  }

  const input = (
    <input
      className="mono"
      style={shown ? { width: `${Math.max(value.length, 1) + 0.5}ch` } : undefined}
      inputMode={decimals ? "decimal" : "numeric"}
      value={value}
      aria-label={`${name} miqdori`}
      data-quantity=""
      onFocus={(event) => {
        cancelled.current = false;
        before.current = String(qty);
        setDraft(String(qty));
        event.currentTarget.select();
      }}
      onChange={(event) => setDraft(fractions ? cleanQty(event.target.value, decimals) : event.target.value.replace(/\D/g, ""))}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        cancelled.current = event.key === "Escape";
        event.currentTarget.blur();
      }}
    />
  );

  // The unit stands beside the number, out of the typed text; a tap anywhere between the buttons starts typing.
  return shown ? (
    <label className="figma-quantity-field">
      {input}
      <span>{shown}</span>
    </label>
  ) : (
    input
  );
}

/** As long as the phone cart's way down in pos-mobile.css. */
const SHEET_CLOSE_MS = 240;

/** How long a debt is given for, in one tap. */
const DEBT_TERMS: [string, (today: string) => string][] = [
  ["1 hafta", (today) => addDays(today, 7)],
  ["2 hafta", (today) => addDays(today, 14)],
  ["1 oy", (today) => addMonths(today, 1)],
];

function SectionHeading({
  children,
  shortcut,
  action,
}: {
  children: string;
  shortcut?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="figma-section-heading">
      <div className="figma-heading-label">
        <h2>{children}</h2>
        {shortcut && <Shortcut>{shortcut}</Shortcut>}
      </div>
      {action}
    </div>
  );
}

const AVATAR_TONES = ["av-1", "av-2", "av-3", "av-4"];

function avatarTone(id: string) {
  let sum = 0;
  for (let index = 0; index < id.length; index++) sum += id.charCodeAt(index);
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

function customerInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function FigmaPosView(props: FigmaPosViewProps) {
  const { refreshPage } = props;
  // Subscription ran out: the server refuses sales, so say so here instead of failing on "To'lash".
  const billingLock = useBillingLock();
  const searchRef = useRef<HTMLInputElement>(null);
  const customerRef = useRef<HTMLInputElement>(null);
  const discountRef = useRef<HTMLInputElement>(null);
  const [saleType, setSaleType] = useState<"retail" | "wholesale">("retail");
  const [discountOpen, setDiscountOpen] = useState(false);
  // A bottom drawer: two shortcuts show in its bar, the rest open upward from the chevron.
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState(0);
  const [paymentLineMethods, setPaymentLineMethods] = useState(["Naqd"]);
  // A method just added, whose amount field takes the cursor once it is on screen.
  const addedPaymentRef = useRef<string | null>(null);
  // Non-cash methods whose amount the cashier typed: typing the cash amount leaves those as they are.
  const typedMethods = useRef(new Set<string>());
  useEffect(() => {
    const method = addedPaymentRef.current;
    if (!method) return;
    const input = Array.from(document.querySelectorAll<HTMLInputElement>("input[data-payment]")).find((i) => i.dataset.payment === method);
    if (!input) return;
    addedPaymentRef.current = null;
    // Selected, so typing replaces the filled-in amount.
    input.focus();
    input.select();
  });
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [postponeOpen, setPostponeOpen] = useState(false);
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  // On a phone the cart and the payment are two screens. "back" is the cart reached from payment, which slides in.
  const isPhone = useIsPhone();
  const [step, setStep] = useState<"cart" | "pay" | "back">("cart");
  const payStep = isPhone && step === "pay" && props.cart.length > 0;

  // The product view: products fill the middle, the cart takes the right panel, and payment is one step further.
  const catalog = useCatalogView();
  const [paying, setPaying] = useState(false);
  if (paying && !props.cart.length) setPaying(false);
  // The cart slides back in only when returning from payment, not when the view first appears.
  const [returned, setReturned] = useState(false);
  if (returned && (paying || !props.cart.length)) setReturned(false);
  // On a phone the cart is a sheet that comes up over the products.
  const [phoneCart, setPhoneCart] = useState(false);
  // It stays on screen while it slides back down, also when its last line was taken out.
  const [sheetClosing, setSheetClosing] = useState(false);
  if (step === "pay" && !props.cart.length) {
    // Paid: the payment screen covers the sheet, so there is nothing to slide.
    setStep("back");
    setPhoneCart(false);
  } else if (phoneCart && !props.cart.length && !sheetClosing) setSheetClosing(true);
  useEffect(() => {
    if (!sheetClosing) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(
      () => {
        setPhoneCart(false);
        setSheetClosing(false);
      },
      still ? 0 : SHEET_CLOSE_MS
    );
    return () => clearTimeout(timer);
  }, [sheetClosing]);
  const showCatalog = catalog;
  const cartSheet = catalog && isPhone && phoneCart && !payStep;
  const [categorySlot, setCategorySlot] = useState<HTMLDivElement | null>(null);
  const partialSearchRef = useRef<((value: string) => boolean) | null>(null);
  // The right panel's cart, which is also what the phone's sheet holds.
  const sideCart = cartSheet || (catalog && !isPhone && !paying);

  // The phone's back button or back swipe returns from payment to the cart instead of leaving the page.
  useEffect(() => {
    if (!payStep) return;
    const at = window.location.pathname;
    let popped = false;
    window.history.pushState(null, "", window.location.href);
    function onPop() {
      popped = true;
      setStep("back");
    }
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // Left the payment screen some other way (sale done, cart cleared): drop the entry it added.
      if (!popped && window.location.pathname === at) window.history.back();
    };
  }, [payStep]);

  useEffect(() => {
    if (!clearConfirmOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setClearConfirmOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [clearConfirmOpen]);

  // Number on the toolbar button: drafts and postponed sales waiting in the list (the cart on screen is excluded).
  const waitingDrafts = props.drafts.filter((draft) => draft.id !== props.activeDraftId).length;

  const openDrafts = useCallback(() => {
    if (props.offline) return;
    props.refreshDrafts();
    setDraftsOpen(true);
  }, [props]);

  // "Kechiktirish": postpone the cart on screen (asks for the return date); with an empty cart it shows the list instead.
  const openPostpone = useCallback(() => {
    if (props.offline) return;
    if (props.cart.length) setPostponeOpen(true);
    else openDrafts();
  }, [props.offline, props.cart.length, openDrafts]);

  // Saves the store-wide payment methods (list, order, deferred flags) and refreshes the page data.
  const savePaymentMethods = useCallback(
    async (next: PaymentMethodsState) => {
      const res = await fetch("/api/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customPaymentMethods: next.custom,
          deferredPaymentMethods: next.deferred,
          paymentMethodOrder: next.order,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "To‘lov usullarini saqlab bo‘lmadi");
      }
      refreshPage();
    },
    [refreshPage]
  );

  // A completed payment opens the success dialog with its receipt.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (props.lastSale) setSuccessOpen(true);
  }, [props.lastSale]);

  // "Yangi mijoz" opens the right-hand drawer; a name already typed in the search box is carried over.
  const openNewCustomer = useCallback(() => {
    if (props.customerMode !== "new" && !props.newCustomerName.trim() && props.customerSearch.trim()) {
      props.setNewCustomerName(props.customerSearch.trim());
    }
    props.setCustomerMode("new");
    props.setCustomerDropdownOpen(false);
    setNewCustomerOpen(true);
  }, [props]);

  const cancelNewCustomer = useCallback(() => {
    props.setNewCustomerName("");
    props.setNewCustomerPhone("");
    props.setNewCustomerAddress("");
    props.setNewCustomerNote("");
    props.setCustomerMode("existing");
    setNewCustomerOpen(false);
  }, [props]);

  // Closing the drawer without a name and a full phone number means there is no new client, so go back to picking an existing one.
  const closeNewCustomer = useCallback(() => {
    setNewCustomerOpen(false);
    if (!props.newCustomerName.trim() || !isValidUzPhone(props.newCustomerPhone)) props.setCustomerMode("existing");
  }, [props]);

  // A barcode scanner works wherever the cursor is, not only in the search field.
  const focusCustomer = () => {
    if (props.customerMode === "new") setNewCustomerOpen(true);
    else customerRef.current?.focus();
  };
  useBarcodeScanner({
    enabled: !(props.dialogOpen || draftsOpen || postponeOpen || newCustomerOpen || clearConfirmOpen || successOpen || paymentModalOpen),
    ignore: () => searchRef.current,
    onScan: (code) => props.onSearchSubmit(code),
    shortcuts: {
      "/": () => searchRef.current?.focus(),
      m: focusCustomer,
      M: focusCustomer,
    },
  });

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      const target = event.target;
      // Checkboxes and radios aren't text fields, so shortcuts like "/" still work while one has focus.
      const isEditing =
        (target instanceof HTMLInputElement && !["checkbox", "radio", "button"].includes(target.type)) ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;

      if (event.key === "F2") {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "/" && !isEditing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        // The "/" key is the advertised search shortcut (F2 keeps working too).
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "F3" || ((event.key === "m" || event.key === "M") && !isEditing && !event.ctrlKey && !event.metaKey && !event.altKey)) {
        // "M" (and F3) jump to the client field; with a new client pending there is no field, so it reopens the drawer.
        if (props.dialogOpen || draftsOpen || postponeOpen || newCustomerOpen || clearConfirmOpen || successOpen || paymentModalOpen) return;
        event.preventDefault();
        setPaying(true);
        if (props.customerMode === "new") setNewCustomerOpen(true);
        else window.setTimeout(() => customerRef.current?.focus(), 0);
      } else if (event.key === "F4") {
        event.preventDefault();
        setPaying(true);
        setDiscountOpen(true);
        window.setTimeout(() => discountRef.current?.focus(), 0);
      } else if (event.key === "F6" || event.key === "F8") {
        event.preventDefault();
        openDrafts();
      } else if (!isEditing && props.cart.length) {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setSelectedRow((row) => Math.min(props.cart.length - 1, row + 1));
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          setSelectedRow((row) => Math.max(0, row - 1));
        } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          const line = props.cart[selectedRow];
          if (line) props.changeQty(line.product.id, event.key === "ArrowRight" ? 1 : -1);
        } else if (event.key === "Delete") {
          event.preventDefault();
          const line = props.cart[selectedRow];
          if (line) props.removeLine(line.product.id);
        }
      }
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [props, openDrafts, openPostpone, selectedRow, draftsOpen, postponeOpen, newCustomerOpen, clearConfirmOpen, successOpen, paymentModalOpen]);

  function paymentAmount(method: string) {
    if (props.method !== "MIXED" || props.standaloneCustomMethod) {
      if (method === "Naqd" && props.method === "CASH" && !props.standaloneCustomMethod) return props.total;
      if (method === "Karta" && props.method === "CARD" && !props.standaloneCustomMethod) return props.total;
      if (method === props.standaloneCustomMethod) return props.total;
      return 0;
    }
    if (method === "Naqd") return props.mixedCash;
    if (method === "Karta") return props.mixedCard;
    return props.mixedCustomAmounts[method] ?? 0;
  }

  function updatePaymentAmount(method: string, value: number) {
    if (props.method !== "MIXED" || props.standaloneCustomMethod) {
      props.setMixedCash(0);
      props.setMixedCard(0);
      props.setMixedCustomAmounts({});
      props.setStandaloneCustomMethod(null);
      props.setPaymentMethod("MIXED");
    }
    const amounts: Record<string, number> = { [method]: value };
    // A split payment adds up to the total: what is typed for one method comes off another. Not on debt, where
    // the rest is what stays owed.
    if (!props.debtOn && props.method === "MIXED" && !props.standaloneCustomMethod) {
      if (method !== "Naqd") typedMethods.current.add(method);
      const others = visiblePaymentMethods.filter((item) => item !== method);
      // Cash takes up the difference. Cash itself may be more than its share (change is given back), so it
      // only moves an amount the cashier hasn't typed, such as a card payment already taken.
      const balance =
        method === "Naqd"
          ? others.findLast((item) => !typedMethods.current.has(item))
          : others.includes("Naqd")
            ? "Naqd"
            : others.at(-1);
      if (balance) {
        const rest = others.filter((item) => item !== balance).reduce((sum, item) => sum + paymentAmount(item), value);
        amounts[balance] = Math.max(0, props.total - rest);
      }
    }
    if ("Naqd" in amounts) props.setMixedCash(amounts.Naqd);
    if ("Karta" in amounts) props.setMixedCard(amounts.Karta);
    const custom = Object.entries(amounts).filter(([name]) => name !== "Naqd" && name !== "Karta");
    if (custom.length) props.setMixedCustomAmounts({ ...props.mixedCustomAmounts, ...Object.fromEntries(custom) });
  }

  function addPaymentMethod(method: string) {
    const currentPaymentMethods = visiblePaymentMethods;
    if (currentPaymentMethods.includes(method)) return;

    const currentAmounts = currentPaymentMethods.reduce((sum, item) => sum + paymentAmount(item), 0);
    if (props.method !== "MIXED" || props.standaloneCustomMethod) {
      props.setMixedCash(0);
      props.setMixedCard(0);
      props.setMixedCustomAmounts({});
      if (props.method === "CASH" && !props.standaloneCustomMethod) props.setMixedCash(props.total);
      else if (props.method === "CARD" && !props.standaloneCustomMethod) props.setMixedCard(props.total);
      else if (props.standaloneCustomMethod) {
        props.setMixedCustomAmounts({ [props.standaloneCustomMethod]: props.total });
      }
      props.setStandaloneCustomMethod(null);
      props.setPaymentMethod("MIXED");
    }
    const remaining = Math.max(0, props.total - currentAmounts);
    if (method === "Naqd") props.setMixedCash(remaining);
    else if (method === "Karta") props.setMixedCard(remaining);
    else {
      props.setMixedCustomAmounts({ ...props.mixedCustomAmounts, [method]: remaining });
    }
    typedMethods.current.delete(method);
    setPaymentLineMethods([...currentPaymentMethods, method]);
  }

  function removePaymentMethod(method: string) {
    typedMethods.current.delete(method);
    if (visiblePaymentMethods.length === 1) {
      setPaymentLineMethods(["Naqd"]);
      props.setPaymentChosen(false);
      props.setPaymentMethod("CASH");
      props.setStandaloneCustomMethod(null);
      props.setMixedCash(0);
      props.setMixedCard(0);
      props.setMixedCustomAmounts({});
      return;
    }
    setPaymentLineMethods(visiblePaymentMethods.filter((item) => item !== method));
    if (method === "Naqd") props.setMixedCash(0);
    else if (method === "Karta") props.setMixedCard(0);
    else {
      props.setMixedCustomAmounts(
        Object.fromEntries(Object.entries(props.mixedCustomAmounts).filter(([name]) => name !== method))
      );
    }
  }

  function printDraft(draft: SaleDraftDto) {
    printDraftSlip(
      {
        title: draft.kind === "POSTPONED" ? "Kechiktirish" : "Qoralama",
        number: formatDraftNumber(draft.number),
        items: draft.lines.map((line) => ({ name: line.product.name, qty: line.qty, unit: line.product.unit, price: props.unitPrice(line) })),
        total: draft.total,
        customerName: draft.customerName,
        note: draft.note,
        createdAt: draft.createdAt,
        expiresAt: draft.expiresAt,
      },
      { storeName: props.receipt?.storeName ?? "", phone: props.receipt?.phone ?? null }
    );
  }

  async function submitPostpone(expiresAt: string, note: string, print: boolean) {
    const postponed = await props.postponeSale(expiresAt, note);
    setPostponeOpen(false);
    setFeedback("Savdo kechiktirildi");
    setTimeout(() => setFeedback(""), 2500);
    if (print && postponed) printDraft(postponed);
  }

  const amountValue = props.discountValue;
  const selectedEmployeeName =
    props.employees?.find((employee) => employee.id === props.employeeId)?.name ??
    props.defaultSellerName;
  const allPaymentMethods = orderPaymentMethods(props.customPaymentMethods, props.paymentMethodOrder);
  const paymentOptions = allPaymentMethods.map((label) => ({
    label,
    // A method whose money arrives later gets the clock.
    Icon: label === "Naqd" ? Banknote : label === "Karta" ? CreditCard : label in props.deferredPaymentMethods ? Clock : Wallet,
  }));
  const visiblePaymentMethods = !props.paymentChosen
    ? []
    : props.method === "MIXED" && !props.standaloneCustomMethod
      ? paymentLineMethods
      : [props.standaloneCustomMethod ??
        (props.method === "CARD" ? "Karta" : "Naqd")];

  // Replaces the whole selection with a single payment method (the full amount goes to it).
  function selectSingleMethod(method: string) {
    typedMethods.current.clear();
    setPaymentLineMethods([method]);
    props.setMixedCash(0);
    props.setMixedCard(0);
    props.setMixedCustomAmounts({});
    if (method === "Naqd") {
      props.setStandaloneCustomMethod(null);
      props.setPaymentMethod("CASH");
    } else if (method === "Karta") {
      props.setStandaloneCustomMethod(null);
      props.setPaymentMethod("CARD");
    } else {
      props.setStandaloneCustomMethod(method);
      props.setPaymentMethod("MIXED");
    }
    props.setPaymentChosen(true);
  }

  /** "Qarzga" on: a method that was to take the whole total is dropped, typed part payments stay. */
  function toggleDebt() {
    const turningOn = !props.debtOn;
    props.setDebtOn(turningOn);
    if (turningOn) {
      const today = todayYmd();
      props.setDebtDue(addMonths(today, 1));
      if (!props.paymentChosen || props.method !== "MIXED" || props.standaloneCustomMethod) {
        setPaymentLineMethods([]);
        props.setPaymentChosen(false);
        props.setPaymentMethod("MIXED");
        props.setStandaloneCustomMethod(null);
        props.setMixedCash(0);
        props.setMixedCard(0);
        props.setMixedCustomAmounts({});
      }
    } else if (!props.paymentChosen) {
      props.setPaymentMethod("CASH");
    }
  }

  function handlePaymentOption(method: string) {
    if (visiblePaymentMethods.includes(method)) return;
    // On a phone the only method takes the whole total, so no keyboard is opened over it.
    if (!isPhone || props.debtOn || props.paymentChosen) addedPaymentRef.current = method;
    // On debt a method starts empty: the cashier types what is paid now, the rest stays owed.
    if (props.debtOn) {
      const keep = props.enableMixedPayment ? visiblePaymentMethods : [];
      setPaymentLineMethods([...keep, method]);
      if (!keep.length) {
        props.setMixedCash(0);
        props.setMixedCard(0);
        props.setMixedCustomAmounts({});
      }
      props.setStandaloneCustomMethod(null);
      props.setPaymentMethod("MIXED");
      props.setPaymentChosen(true);
      return;
    }
    // Nothing selected yet: the first tap picks that method on its own.
    if (!props.paymentChosen) {
      selectSingleMethod(method);
      return;
    }
    if (!props.enableMixedPayment) {
      if (visiblePaymentMethods.length !== 1 || props.method === "MIXED") {
        addedPaymentRef.current = null;
        return;
      }
      selectSingleMethod(method);
      return;
    }
    addPaymentMethod(method);
  }

  function quantityStepper(line: CartLine) {
    return (
      <div className="control control-lg figma-quantity-stepper">
        <button
          type="button"
          className="spin"
          onClick={() => props.changeQty(line.product.id, -1)}
          aria-label={`${line.product.name} miqdorini kamaytirish`}
        >
          <Minus className="ic" size={16} aria-hidden="true" />
        </button>
        <QuantityInput
          name={line.product.name}
          qty={line.qty}
          stock={sellableQty(line.product, props.features.fractionalQty)}
          unit={line.product.unit}
          fractions={props.features.fractionalQty}
          onQty={(qty) => props.changeQty(line.product.id, qty - line.qty)}
          onOverStock={() => warnStockLimit(line.product)}
        />
        <button
          type="button"
          className="spin"
          onClick={() => props.changeQty(line.product.id, 1)}
          aria-label={`${line.product.name} miqdorini oshirish`}
        >
          <Plus className="ic" size={16} aria-hidden="true" />
        </button>
      </div>
    );
  }

  /** "18,000 so‘m / kg" under a name in the cart; pieces have none, as before. */
  function unitPriceNote(line: CartLine) {
    return shownUnit(line.product.unit) ? (
      <small className="figma-unit-price">
        {formatFigmaAmount(props.unitPrice(line))} so‘m <PerUnit unit={line.product.unit} />
      </small>
    ) : null;
  }

  function lineTotal(line: CartLine) {
    return (
      <LineTotal
        name={line.product.name}
        qty={line.qty}
        unitPrice={props.unitPrice(line)}
        listPrice={line.product.onSale && line.product.salePrice ? line.product.salePrice : line.product.price}
        adjusted={Boolean(line.adjustment)}
        onPrice={(price) =>
          props.updatePriceAdjustment(
            line.product.id,
            price === null ? null : { direction: "set", unit: "amount", value: price }
          )
        }
      />
    );
  }

  return (
    <div
      className={`figma-pos${isPhone && showCatalog && !payStep ? " is-catalog" : ""}${props.cart.length ? "" : " is-empty-cart"}${payStep ? " is-pay-step" : step === "back" && props.cart.length ? " is-back" : ""}`}
    >
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 3500,
          style: {
            background: "var(--surface-raised, #fff)",
            color: "var(--text-strong, #0f1729)",
            border: "1px solid var(--line, #e3e7ee)",
            borderRadius: "12px",
            padding: "12px 16px",
            fontSize: "15px",
            fontWeight: 500,
            boxShadow: "var(--sh-lg, 0 8px 24px rgba(16,24,40,.12))",
          },
          error: { iconTheme: { primary: "#e5484d", secondary: "#fff" } },
        }}
      />
      <div className="figma-main">
        <div className="m-head">
          <button type="button" className="figma-toolbar-button figma-icon-button" onClick={() => setStep("back")} aria-label="Savatga qaytish">
            <ArrowLeft size={24} strokeWidth={1.6} aria-hidden="true" />
          </button>
          <h1>To‘lov</h1>
        </div>
        <header className="figma-topbar">
          <div className="figma-topbar-left">
            <div className="figma-toolbar">
              <div className="figma-search-wrap">
                <label className="figma-search control control-soft control-lg">
                  <Search size={24} strokeWidth={1.6} aria-hidden="true" />
                  <input
                    ref={searchRef}
                    value={props.query}
                    onChange={(event) => props.setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && props.query.trim()) {
                        event.preventDefault();
                        // In the product view a part of a name is already showing its cards; only a code is added.
                        if (showCatalog && partialSearchRef.current?.(props.query.trim())) return;
                        props.onSearchSubmit(props.query.trim());
                      }
                    }}
                    placeholder={isPhone ? "Shtrix-kod yoki nom" : "Shtrix-kod yoki nom kiriting"}
                    aria-label="Mahsulot qidirish"
                  />
                  <Shortcut>/</Shortcut>
                </label>
                {props.query && !showCatalog && (
                  <div className="figma-search-results">
                    {props.loading ? (
                      <p className="figma-search-empty">Qidirilmoqda...</p>
                    ) : props.products.length ? (
                      props.products.slice(0, 8).map((product) => (
                        <button
                          type="button"
                          key={product.id}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            props.addToCart(product);
                            props.setQuery("");
                          }}
                        >
                          <span className="figma-search-result-icon">
                            {product.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={product.imageUrl} alt="" />
                            ) : (
                              <ImageIcon size={22} strokeWidth={1.6} aria-hidden="true" />
                            )}
                          </span>
                          <span className="figma-search-result-info">
                            <strong>{product.name}</strong>
                            <small>{product.sku}</small>
                          </span>
                          <span className="figma-search-price figma-mono">
                            {product.onSale && product.salePrice ? (
                              <>
                                <s>{formatFigmaAmount(product.price)}</s>
                                {formatFigmaAmount(product.salePrice)}
                              </>
                            ) : (
                              formatFigmaAmount(product.price)
                            )}
                          </span>
                        </button>
                      ))
                    ) : (
                      <p className="figma-search-empty">Mahsulot topilmadi</p>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="figma-toolbar-button figma-icon-button figma-scanner-button"
                onClick={() => props.setScannerOpen(true)}
                aria-label="Kamera bilan skanerlash"
              >
                <ScanLine size={24} strokeWidth={1.6} />
                <span className="figma-toolbar-tooltip">Skaner</span>
              </button>
              <button
                type="button"
                className="figma-toolbar-button figma-icon-button figma-view-button"
                onClick={() => {
                  setCatalogView(!catalog);
                  setPaying(false);
                  setPhoneCart(false);
                }}
                aria-label="Mahsulotlar ko‘rinishi"
                aria-pressed={catalog}
              >
                <LayoutGrid size={24} strokeWidth={1.6} aria-hidden="true" />
                <span className="figma-toolbar-tooltip">Mahsulotlar ko‘rinishi</span>
              </button>
              <button
                type="button"
                className="figma-toolbar-button figma-icon-button figma-deferred-button"
                disabled={props.offline}
                onClick={openDrafts}
                aria-label={`Qoralamalar va kechiktirilganlar, ${waitingDrafts}`}
              >
                <Clock size={24} strokeWidth={1.6} aria-hidden="true" />
                {waitingDrafts > 0 && <b>{waitingDrafts}</b>}
                <span className="figma-toolbar-tooltip">Qoralamalar / Kechiktirilganlar<Shortcut>F6</Shortcut></span>
              </button>
              {isPhone && showCatalog && <div className="figma-category-slot" ref={setCategorySlot} />}
            </div>
          </div>
        </header>

        <div className="figma-work-area">
          <section className="figma-cart-workspace" aria-label={showCatalog ? "Mahsulotlar" : "Savat"}>
            {showCatalog ? (
              <>
                <div className="figma-catalog-area">
                  <ProductCatalog
                    cart={props.cart}
                    refreshKey={props.lastSale}
                    query={props.query}
                    partialSearchRef={partialSearchRef}
                    categorySlot={isPhone ? categorySlot : null}
                    onAdd={(product) => {
                      props.addToCart(product);
                      props.setQuery("");
                    }}
                  />
                  {!isPhone && (
                    <div className="figma-seller-float">
                      <SellerSelect
                        large
                        value={props.employeeId}
                        onChange={props.setEmployeeId}
                        defaultName={props.defaultSellerName}
                        employees={props.employees}
                        tone={avatarTone}
                        initials={customerInitials}
                      />
                    </div>
                  )}
                </div>
                {isPhone && props.cart.length > 0 && (
                  <button type="button" className="figma-catalog-bar" onClick={() => setPhoneCart(true)}>
                    <span>Savat: {totalText(props.cartTotal)}</span>
                    <strong>{formatFigmaAmount(props.total)} so‘m</strong>
                  </button>
                )}
              </>
            ) : (
            <div className={`figma-cart-panel${props.cart.length ? "" : " is-empty"}`}>
              {props.cart.length > 0 && (
                <button type="button" className="btn btn-danger-soft figma-clear-cart" onClick={() => setClearConfirmOpen(true)}>
                  <Trash2 className="ic" size={18} aria-hidden="true" />
                  Savatni tozalash
                </button>
              )}
              {props.cart.length > 0 && (
                <div className="figma-cart-header">
                  <div className="figma-cart-summary">
                    <SellerSelect
                      value={props.employeeId}
                      onChange={props.setEmployeeId}
                      defaultName={props.defaultSellerName}
                      employees={props.employees}
                      tone={avatarTone}
                      initials={customerInitials}
                    />
                    <strong>{props.cartTotal.unit === null ? totalText(props.cartTotal) : `${props.cart.length} pozitsiya · ${totalText(props.cartTotal)}`}</strong>
                    <span className="figma-receipt-id">Savat #{String(props.activeBasketIndex + 1).padStart(2, "0")}</span>
                  </div>
                </div>
              )}

              <div className="figma-table-scroll">
                {!props.cart.length ? (
                  <div className="figma-empty-state">
                    <svg className="figma-empty-outline" aria-hidden="true">
                      <rect />
                    </svg>
                    <div className="figma-empty-icon figma-empty-logo">
                      <KassaMark mono size={48} />
                      <span className="figma-empty-wordmark">
                        <KassaWordmark size={48} />
                      </span>
                    </div>
                    <p>
                      {isPhone ? (
                        "Shtrix-kodni skanerlang yoki mahsulot nomini yozing"
                      ) : (
                        <>Tovarlarni qidirish uchun <Shortcut>/</Shortcut> tugmasini bosing yoki tovarlarni skanerlang</>
                      )}
                    </p>
                  </div>
                ) : (
                <>
                <div className="figma-cart-table">
                  <div className="figma-cart-table-header">
                    <span>№</span>
                    <span>Mahsulot</span>
                    <span>Shtrix-kod</span>
                    <span>Miqdor</span>
                    <span>Summa</span>
                    <span />
                  </div>
                  {props.cart.map((line, index) => {
                    return (
                      <div
                        key={line.product.id}
                        className={`figma-cart-row${selectedRow === index ? " is-selected" : ""}`}
                        onMouseEnter={() => setSelectedRow(index)}
                      >
                        <span className="figma-row-number">{index + 1}</span>
                        <div className="figma-product-cell">
                          <span className="figma-product-icon">
                            {line.product.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={line.product.imageUrl} alt="" />
                            ) : (
                              <NoImageIcon />
                            )}
                          </span>
                          <span className="figma-product-info">
                            <strong title={line.product.name}>{line.product.name}</strong>
                            {unitPriceNote(line)}
                            <small>
                              <FigmaIcon index={18} size={13} />
                              {selectedEmployeeName}
                              <i />
                              {line.product.unit.toLowerCase() === "xizmat"
                                ? "Xizmat"
                                : `Omborda: ${qtyText(line.product.stock, line.product.unit)}`}
                            </small>
                          </span>
                        </div>
                        <span className="figma-product-sku">
                          <strong>{line.product.sku || "—"}</strong>
                          <small>{line.product.sku || "—"}</small>
                        </span>
                        {quantityStepper(line)}
                        {lineTotal(line)}
                        <button
                          type="button"
                          className="figma-remove-line"
                          onClick={() => props.removeLine(line.product.id)}
                          aria-label={`${line.product.name}ni savatdan olib tashlash`}
                        >
                          <FigmaIcon index={21} size={22} />
                        </button>
                      </div>
                    );
                  })}
                </div>
                {isPhone && (
                  <div className="m-cards">
                    {props.cart.map((line) => (
                      <SwipeCard key={line.product.id} onRemove={() => props.removeLine(line.product.id)}>
                        {(remove) => (
                          <>
                            <span className="m-pill">
                              {line.product.unit.toLowerCase() === "xizmat" ? "Xizmat" : qtyText(line.product.stock, line.product.unit)}
                            </span>
                            <div className="m-img">
                              {line.product.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={line.product.imageUrl} alt="" />
                              ) : (
                                <NoImageIcon className="m-noimg" />
                              )}
                              <div className="m-name">{line.product.name}</div>
                            </div>
                            <button type="button" className="m-remove" onClick={remove} aria-label={`${line.product.name}ni o‘chirish`}>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
                              </svg>
                            </button>
                            <div className="m-meta">
                              {formatFigmaAmount(props.unitPrice(line))} so‘m <PerUnit unit={line.product.unit} /> · {selectedEmployeeName}
                            </div>
                            {lineTotal(line)}
                            {quantityStepper(line)}
                          </>
                        )}
                      </SwipeCard>
                    ))}
                  </div>
                )}
                </>
                )}
              </div>
            </div>

            )}

            <div className={`figma-shortcuts-slot${showCatalog ? " is-catalog-bar" : ""}`}>
            <div className={`figma-shortcuts${shortcutsOpen ? " is-open" : ""}`}>
              <div className="figma-shortcuts-bar">
                <span className="figma-shortcuts-group">
                  Savatchada harakatlanish <Shortcut>↑</Shortcut>
                  <Shortcut>↓</Shortcut>
                </span>
                <span className="figma-shortcuts-group">
                  Miqdorni o&apos;zgartirish <Shortcut>←</Shortcut>
                  <Shortcut>→</Shortcut>
                </span>
                <ShiftStatus />
                <button
                  type="button"
                  className="figma-shortcuts-toggle"
                  aria-expanded={shortcutsOpen}
                  aria-controls="figma-shortcuts-more"
                  aria-label={shortcutsOpen ? "Tezkor tugmalarni yig‘ish" : "Barcha tezkor tugmalar"}
                  onClick={() => setShortcutsOpen((open) => !open)}
                >
                  <ChevronUp size={20} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              {/* The rest of the shortcuts open upward from the bar; `inert` keeps them out of reach while closed. */}
              <div className="figma-shortcuts-more" id="figma-shortcuts-more" inert={!shortcutsOpen}>
                <div className="figma-shortcuts-list">
                  {/* The bar's two hints, listed here when the shift status needs the whole bar. */}
                  <span className="figma-shortcuts-group is-moved">
                    Savatchada harakatlanish <Shortcut>↑</Shortcut>
                    <Shortcut>↓</Shortcut>
                  </span>
                  <span className="figma-shortcuts-group is-moved">
                    Miqdorni o&apos;zgartirish <Shortcut>←</Shortcut>
                    <Shortcut>→</Shortcut>
                  </span>
                  <span className="figma-shortcuts-group">
                    Mahsulotni o&apos;chirish <Shortcut>Del</Shortcut>
                  </span>
                  <span className="figma-shortcuts-group">
                    Mahsulot qidirish <Shortcut>/</Shortcut>
                  </span>
                  <span className="figma-shortcuts-group">
                    Chegirma <Shortcut>F4</Shortcut>
                  </span>
                </div>
              </div>
            </div>
            </div>
          </section>

          {cartSheet && <div className={`figma-sheet-scrim${sheetClosing ? " is-closing" : ""}`} onClick={() => setSheetClosing(true)} aria-hidden="true" />}

          <aside className={`figma-checkout${cartSheet ? ` is-sheet${sheetClosing ? " is-closing" : ""}` : ""}${sideCart ? " is-side-cart" : ""}${catalog && !isPhone && paying ? " is-side-pay" : ""}${sideCart && returned ? " is-returned" : ""}`}>
            {sideCart && (
              <div className="figma-side-cart">
                <div className="figma-side-head">
                  <h2>Savat{props.cart.length > 0 && <small>{totalText(props.cartTotal)}</small>}</h2>
                  {props.cart.length > 0 && (
                    <button type="button" className="figma-side-clear" onClick={() => setClearConfirmOpen(true)}>
                      <Trash2 size={16} aria-hidden="true" />
                      Tozalash
                    </button>
                  )}
                  {cartSheet && (
                    <>
                      <button type="button" className="figma-sheet-close" onClick={() => setSheetClosing(true)} aria-label="Savatni yopish">
                        <ChevronDown size={22} aria-hidden="true" />
                      </button>
                      <SellerSelect
                        value={props.employeeId}
                        onChange={props.setEmployeeId}
                        defaultName={props.defaultSellerName}
                        employees={props.employees}
                        tone={avatarTone}
                        initials={customerInitials}
                      />
                    </>
                  )}
                </div>
                {!props.cart.length && (
                  <div className="figma-side-empty">
                    <ShoppingCart size={44} strokeWidth={1.5} aria-hidden="true" />
                    <p>Mahsulotni bosing, u shu yerga tushadi</p>
                  </div>
                )}
                <ul className="figma-side-lines">
                  {props.cart.map((line, index) => (
                    <li key={line.product.id} className={selectedRow === index ? "is-selected" : ""} onMouseEnter={() => setSelectedRow(index)}>
                      <LineFlash key={line.qty} />
                      <strong>{line.product.name}</strong>
                      <button type="button" className="figma-remove-line" onClick={() => props.removeLine(line.product.id)} aria-label={`${line.product.name}ni savatdan olib tashlash`}>
                        <X size={18} aria-hidden="true" />
                      </button>
                      {unitPriceNote(line)}
                      {quantityStepper(line)}
                      {lineTotal(line)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {catalog && !isPhone && paying && (
              <button type="button" className="figma-side-back"
                onClick={() => {
                  setPaying(false);
                  setReturned(true);
                }}
              >
                <ArrowLeft size={20} aria-hidden="true" />
                Savatga qaytish
              </button>
            )}
            <div className="figma-checkout-body">
              <section className="figma-checkout-section figma-customer-section">
                <SectionHeading
                  shortcut="M"
                  action={
                    !props.offline && <button
                      type="button"
                      className="figma-quiet-action has-label"
                      onClick={openNewCustomer}
                    >
                      <Plus size={16} strokeWidth={1.8} aria-hidden="true" />
                      Yangi mijoz
                    </button>
                  }
                >
                  Mijoz
                </SectionHeading>
                {props.customerMode === "existing" ? (
                  <div className="figma-customer-search-wrap">
                    <label className="figma-customer-search control control-soft control-lg">
                      <FigmaIcon index={28} size={18} />
                      <input
                        ref={customerRef}
                        value={props.selectedCustomer?.name ?? props.customerSearch}
                        onChange={(event) => {
                          props.setCustomerId("");
                          props.setCustomerSearch(event.target.value);
                          props.setCustomerDropdownOpen(true);
                        }}
                        onFocus={() => props.setCustomerDropdownOpen(true)}
                        onBlur={() => setTimeout(() => props.setCustomerDropdownOpen(false), 150)}
                        placeholder="Ism, telefon yoki bonus karta"
                        aria-label="Mijoz qidirish"
                      />
                      {props.selectedCustomer && (
                        <button
                          type="button"
                          className="figma-customer-clear"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            props.setCustomerId("");
                            props.setCustomerSearch("");
                          }}
                          aria-label="Mijozni olib tashlash"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </label>
                    {props.customerDropdownOpen && !props.selectedCustomer && (
                      <div className="figma-customer-results menu" role="listbox" aria-label="Mijozlar">
                        {props.filteredCustomers.length ? (
                          props.filteredCustomers.map((customer) => (
                            <button
                              type="button"
                              role="option"
                              aria-selected={false}
                              key={customer.id}
                              className="menu-item"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => {
                                props.setCustomerId(customer.id);
                                props.setCustomerSearch("");
                                props.setCustomerDropdownOpen(false);
                              }}
                            >
                              <span className={`av av-xs ${avatarTone(customer.id)}`} aria-hidden="true">
                                {customerInitials(customer.name)}
                              </span>
                              <span className="rf-ellipsis">{customer.name}</span>
                              {customer.phone ? <span className="end mono">{customer.phone}</span> : null}
                            </button>
                          ))
                        ) : (
                          <div className="menu-item is-empty">
                            {props.offline ? "Mijoz topilmadi" : <>Mijoz topilmadi —
                            <button
                              type="button"
                              className="menu-item-link"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={openNewCustomer}
                            >
                              yangi mijoz qo‘shish
                            </button></>}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="figma-new-customer-card">
                    <span className="av av-sm av-1" aria-hidden="true">
                      {customerInitials(props.newCustomerName || "?")}
                    </span>
                    <div className="figma-new-customer-info">
                      <strong className="rf-ellipsis">{props.newCustomerName || "Ism kiritilmagan"}</strong>
                      <span className="rf-ellipsis">
                        {[props.newCustomerPhone, props.newCustomerAddress].filter(Boolean).join(" · ") ||
                          "Yangi mijoz sotuv bilan saqlanadi"}
                      </span>
                    </div>
                    <button type="button" className="figma-text-action" onClick={() => setNewCustomerOpen(true)}>
                      Tahrirlash
                    </button>
                    <button
                      type="button"
                      className="figma-customer-clear"
                      onClick={cancelNewCustomer}
                      aria-label="Yangi mijozni bekor qilish"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </section>

              <section className="figma-checkout-section figma-payment-section">
                <SectionHeading
                  action={
                    !props.offline && <button
                      type="button"
                      className="figma-quiet-action"
                      onClick={() => setPaymentModalOpen(true)}
                      aria-label="To‘lov usullarini boshqarish"
                      title="To‘lov usullarini boshqarish"
                    >
                      <Settings size={20} strokeWidth={1.5} absoluteStrokeWidth />
                    </button>
                  }
                >
                  To‘lov usuli
                </SectionHeading>
                <div className="figma-payment-tiles">
                  {paymentOptions.map(({ label, Icon }) => {
                    const active = visiblePaymentMethods.includes(label);
                    const isDeferred = label in props.deferredPaymentMethods;
                    // Offline takes cash and card only. One picked before stays in sight, to be taken off.
                    if (props.offline && !active && label !== "Naqd" && label !== "Karta") return null;
                    return (
                      <button
                        type="button"
                        key={label}
                        className={`figma-payment-tile${active ? " is-current" : ""}`}
                        onClick={() => handlePaymentOption(label)}
                        title={isDeferred ? `${label} — to'lov keyinroq tushadi (uchinchi tomon)` : label}
                        aria-pressed={active}
                        disabled={!active && !props.enableMixedPayment && props.method === "MIXED"}
                      >
                        <span className="figma-payment-icon"><Icon size={24} strokeWidth={1.6} /></span>
                        <span>{label}</span>
                        {active ? <Check className="figma-payment-status" size={18} /> : <Plus className="figma-payment-status" size={18} />}
                      </button>
                    );
                  })}
                  {props.features.debtBook && (!props.offline || props.debtOn) && (
                    <button
                      type="button"
                      className={`figma-payment-tile${props.debtOn ? " is-current" : ""}`}
                      onClick={toggleDebt}
                      aria-pressed={props.debtOn}
                    >
                      <span className="figma-payment-icon"><NotebookPen size={24} strokeWidth={1.6} /></span>
                      <span>Qarzga</span>
                      {props.debtOn ? <Check className="figma-payment-status" size={18} /> : <Plus className="figma-payment-status" size={18} />}
                    </button>
                  )}
                  {props.features.installments && !props.offline && (
                    <button
                      type="button"
                      className="figma-payment-tile"
                      onClick={props.onInstallment}
                      disabled={billingLock.readOnly || props.submitting || props.cart.length === 0 || props.total <= 0}
                      aria-haspopup="dialog"
                    >
                      <span className="figma-payment-icon"><CalendarClock size={24} strokeWidth={1.6} /></span>
                      <span>Nasiya</span>
                      <ChevronRight className="figma-payment-status" size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="figma-payment-lines">
                  {Array.from({ length: Math.max(paymentOptions.length, visiblePaymentMethods.length) }, (_, index) => {
                    const method = visiblePaymentMethods[index];
                    return method ? (
                      <div className="figma-payment-line" key={method}>
                        <div>
                          <span>{method}</span>
                          <button
                            type="button"
                            onClick={() => removePaymentMethod(method)}
                            aria-label={`${method} to'lovini o'chirish`}
                          >
                            <Trash2 size={16} strokeWidth={1.6} />
                          </button>
                        </div>
                        <input
                          data-payment={method}
                          inputMode="numeric"
                          value={formatFigmaAmount(paymentAmount(method))}
                          onChange={(event) =>
                            updatePaymentAmount(
                              method,
                              Number(event.target.value.replace(/\D/g, "")) || 0
                            )
                          }
                          aria-label={`${method} summasi`}
                        />
                      </div>
                    ) : <div className="figma-payment-slot" key={`slot-${index}`} />;
                  })}
                </div>
                {props.debtOn && (
                  <div className="figma-debt">
                    <div className="figma-debt-sum">
                      <span>Qarzga yoziladi</span>
                      <strong>{formatFigmaAmount(props.debtAmount)} <small>UZS</small></strong>
                    </div>
                    <div className="figma-debt-due" role="group" aria-label="Qaytarish muddati">
                      {DEBT_TERMS.map(([label, due]) => (
                        <button
                          type="button"
                          key={label}
                          className={props.debtDue === due(todayYmd()) ? "is-current" : ""}
                          aria-pressed={props.debtDue === due(todayYmd())}
                          onClick={() => props.setDebtDue(due(todayYmd()))}
                        >
                          {label}
                        </button>
                      ))}
                      <DatePicker floating value={props.debtDue} onChange={props.setDebtDue} min={todayYmd()} max={addMonths(todayYmd(), 12)} />
                    </div>
                    {/* Why "To‘lash" is off, said where the cashier is looking. */}
                    {!(props.customerMode === "existing" ? props.selectedCustomer : props.newCustomerName.trim()) && (
                      <p className="figma-debt-warn" role="alert">Qarzga berish uchun avval mijozni tanlang</p>
                    )}
                    {props.total > 0 && props.debtAmount === 0 && (
                      <p className="figma-debt-warn" role="alert">Qarz qolmadi: to‘lov summasini kamaytiring</p>
                    )}
                  </div>
                )}
                {props.hasDeferredSelection && (
                  <div className="figma-settlement nc-form">
                    <p>To‘lov keyinroq tushadi.</p>
                    <div className="field">
                      <label className="label" htmlFor="settlement-date">
                        Kutilayotgan sana <span className="req">*</span>
                      </label>
                      <DatePicker floating id="settlement-date" value={props.settlementDate} onChange={props.setSettlementDate} min={todayYmd()} />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="settlement-note">
                        Izoh
                      </label>
                      <input
                        id="settlement-note"
                        className="control control-soft control-lg nc-input"
                        value={props.settlementNote}
                        onChange={(event) => props.setSettlementNote(event.target.value)}
                        placeholder="Ixtiyoriy"
                        autoComplete="off"
                      />
                    </div>
                  </div>
                )}
              </section>

              <section className={`figma-checkout-section figma-discount-section${discountOpen ? " is-open" : ""}`}>
                <div className="figma-discount-heading">
                  <button
                    type="button"
                    className="figma-discount-toggle"
                    aria-expanded={discountOpen}
                    aria-controls="figma-discount-body"
                    onClick={() => setDiscountOpen((open) => !open)}
                  >
                    <h2>Chegirma</h2>
                    {!discountOpen && props.discountAmount > 0 && (
                      <span className="figma-discount-chip">
                        − {props.discountUnit === "percent"
                          ? `${props.discountValue}%`
                          : `${formatFigmaAmount(props.discountAmount)} UZS`}
                      </span>
                    )}
                  </button>
                  <div className="figma-discount-actions">
                    {discountOpen && (
                      <button
                        type="button"
                        className="figma-quiet-action has-label"
                        onClick={() => discountRef.current?.focus()}
                      >
                        <Tag size={15} strokeWidth={1.7} />
                        Promokod
                      </button>
                    )}
                    <button
                      type="button"
                      className="figma-discount-chevron"
                      aria-label={discountOpen ? "Chegirmani yopish" : "Chegirmani ochish"}
                      onClick={() => setDiscountOpen((open) => !open)}
                    >
                      <ChevronDown size={20} strokeWidth={1.5} absoluteStrokeWidth />
                    </button>
                  </div>
                </div>
                <div
                  className="figma-discount-collapse"
                  id="figma-discount-body"
                  inert={!discountOpen}
                >
                  <div className="figma-discount-collapse-inner">
                    <div className="figma-discount-input">
                      <input
                        ref={discountRef}
                        type="number"
                        min="0"
                        max={props.discountUnit === "percent" ? 100 : undefined}
                        step={props.discountUnit === "percent" ? "0.1" : "1000"}
                        value={amountValue || ""}
                        placeholder="0"
                        onChange={(event) => props.setDiscountValue(Math.max(0, Number(event.target.value) || 0))}
                        aria-label="Chegirma miqdori"
                      />
                      <div className="figma-discount-units" role="group" aria-label="Chegirma birligi">
                        <button
                          type="button"
                          className={props.discountUnit === "percent" ? "is-current" : ""}
                          onClick={() => props.setDiscountUnit("percent")}
                        >
                          %
                        </button>
                        <button
                          type="button"
                          className={props.discountUnit === "amount" ? "is-current" : ""}
                          onClick={() => props.setDiscountUnit("amount")}
                        >
                          UZS
                        </button>
                      </div>
                    </div>
                    <div className="figma-discount-presets">
                      {[5, 10, 15, 20].map((value) => (
                        <button
                          type="button"
                          key={value}
                          className={props.discountUnit === "percent" && props.discountValue === value ? "is-current" : ""}
                          onClick={() => {
                            props.setDiscountUnit("percent");
                            props.setDiscountValue(value);
                          }}
                        >
                          {value}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {props.features.wholesale && (
              <section className="figma-checkout-section figma-toggle-section">
                <label className="check figma-toggle-row">
                  <input
                    type="checkbox"
                    checked={saleType === "wholesale"}
                    onChange={(event) => setSaleType(event.target.checked ? "wholesale" : "retail")}
                  />
                  <span className="box">
                    <Check size={14} strokeWidth={3} aria-hidden="true" />
                  </span>
                  <span className="figma-toggle-title">Ulgurji</span>
                </label>
              </section>
              )}

              {props.features.delivery && (!props.offline || props.needsDelivery) && (
              <section className="figma-checkout-section figma-toggle-section figma-delivery-section">
                <label className="check figma-toggle-row">
                  <input
                    type="checkbox"
                    checked={props.needsDelivery}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      props.setNeedsDelivery(checked);
                      if (checked && !props.deliveryAddress) {
                        props.setDeliveryAddress(
                          (props.customerMode === "existing"
                            ? props.selectedCustomer?.address
                            : props.newCustomerAddress) || ""
                        );
                      }
                    }}
                  />
                  <span className="box">
                    <Check size={14} strokeWidth={3} aria-hidden="true" />
                  </span>
                  <span className="figma-toggle-title">Yetkazib berish kerak</span>
                </label>
                {props.needsDelivery && (
                  <div className="figma-delivery-fields">
                    <div className="field">
                      <label className="label" htmlFor="figma-delivery-address">
                        Yetkazib berish manzili <span className="opt">(ixtiyoriy)</span>
                      </label>
                      <div className="control">
                        <MapPin className="ic" size={16} aria-hidden="true" />
                        <input
                          id="figma-delivery-address"
                          value={props.deliveryAddress}
                          onChange={(event) => props.setDeliveryAddress(event.target.value)}
                          placeholder="Manzilni kiriting"
                        />
                      </div>
                    </div>
                    <div className="figma-delivery-datetime">
                      <div className="field">
                        <label className="label" htmlFor="figma-delivery-date">
                          Sana <span className="req">*</span>
                        </label>
                        <div className="control">
                          <CalendarDays className="ic" size={16} aria-hidden="true" />
                          <input
                            id="figma-delivery-date"
                            type="date"
                            className="mono"
                            min={new Date().toISOString().slice(0, 10)}
                            value={props.deliveryDate}
                            onChange={(event) => props.setDeliveryDate(event.target.value)}
                          />
                        </div>
                      </div>
                      <div className="field">
                        <span className="label" id="figma-delivery-time-label">
                          Vaqt <span className="req">*</span>
                        </span>
                        <div className="control" role="group" aria-labelledby="figma-delivery-time-label">
                          <Clock className="ic" size={16} aria-hidden="true" />
                          <select
                            className="mono"
                            aria-label="Soat"
                            value={props.deliveryTime.split(":")[0] ?? ""}
                            onChange={(event) =>
                              props.setDeliveryTime(`${event.target.value}:${props.deliveryTime.split(":")[1] || "00"}`)
                            }
                          >
                            <option value="" disabled>Soat</option>
                            {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0")).map((hour) => (
                              <option key={hour} value={hour}>{hour}</option>
                            ))}
                          </select>
                          <span className="figma-time-sep">:</span>
                          <select
                            className="mono"
                            aria-label="Daqiqa"
                            value={props.deliveryTime.split(":")[1] ?? ""}
                            onChange={(event) =>
                              props.setDeliveryTime(`${props.deliveryTime.split(":")[0] || "00"}:${event.target.value}`)
                            }
                          >
                            <option value="" disabled>Daqiqa</option>
                            {Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0")).map((minute) => (
                              <option key={minute} value={minute}>{minute}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </section>
              )}

            </div>

            <div className="figma-checkout-footer">
              <div className="figma-summary-row">
                <span>Oraliq jami <small>{totalText(props.cartTotal)}</small></span>
                <strong>{formatFigmaAmount(props.subtotal)} UZS</strong>
              </div>
              <div className="figma-summary-row">
                <span>Chegirma</span>
                <strong className={props.discountAmount ? "is-discount" : ""}>
                  {props.discountAmount ? `-${formatFigmaAmount(props.discountAmount)} UZS` : "0 UZS"}
                </strong>
              </div>
              <div className="figma-summary-total">
                <span>Jami</span>
                <strong>{formatFigmaAmount(props.total)} <small>UZS</small></strong>
              </div>
              {props.overpaid > 0 && (
                <div className="figma-summary-row is-change">
                  <span>Qaytim</span>
                  <strong>{formatFigmaAmount(props.overpaid)} UZS</strong>
                </div>
              )}
              {props.overpaid > props.mixedCash && (
                <p className="figma-checkout-error" role="alert">Qaytim faqat naqd to‘lovdan beriladi</p>
              )}
              {props.error && <p className="figma-checkout-error" role="alert">{props.error}</p>}
              {feedback && <p className="figma-checkout-feedback" role="status">{feedback}</p>}
              {billingLock.readOnly && (
                <div className="figma-readonly" role="alert">
                  <span className="figma-readonly-ic" aria-hidden="true">
                    <Lock size={18} strokeWidth={2} />
                  </span>
                  <span className="figma-readonly-text">
                    <b>Sotuv to‘xtatilgan</b>
                    <small>
                      {billingLock.isOwner
                        ? "Obuna to‘lanmagan. To‘lov qilinsa, darhol qayta ishlaydi."
                        : "Obuna to‘lanmagan. Do‘kon egasiga xabar bering."}
                    </small>
                  </span>
                  {billingLock.isOwner && (
                    <button type="button" className="figma-readonly-pay" onClick={openSubscription}>
                      To‘lash
                    </button>
                  )}
                </div>
              )}
              {/* Phone, on the cart: the way to the payment screen. */}
              <button
                type="button"
                className="figma-pay-button m-next-button"
                onClick={() => setStep("pay")}
                disabled={billingLock.readOnly || props.cart.length === 0 || props.total <= 0}
              >
                <span>To‘lovga o‘tish</span>
              </button>
              {sideCart && (
                <button
                  type="button"
                  className="figma-pay-button figma-side-next"
                  onClick={() => (isPhone ? setStep("pay") : setPaying(true))}
                  disabled={billingLock.readOnly || props.cart.length === 0 || props.total <= 0}
                >
                  <span>Keyingi</span>
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="figma-pay-button"
                onClick={props.checkout}
                disabled={
                  billingLock.readOnly ||
                  props.submitting ||
                  (!props.paymentChosen && !props.debtOn) ||
                  props.cart.length === 0 ||
                  props.total <= 0 ||
                  props.customerInfoMissing ||
                  props.paymentMismatch ||
                  (props.hasDeferredSelection && !props.settlementDate)
                }
              >
                <span>{props.submitting ? "Saqlanmoqda..." : "To‘lash"}</span>
              </button>
              <button
                type="button"
                className="figma-postpone-button"
                onClick={openPostpone}
                disabled={props.offline || billingLock.readOnly || props.submitting || props.cart.length === 0}
              >
                <span>Kechiktirish</span>
              </button>
            </div>
          </aside>
        </div>
      </div>

      {clearConfirmOpen && (
        <div className="figma-confirm-overlay" onClick={() => setClearConfirmOpen(false)}>
          <div
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="figma-clear-title"
            style={{ maxWidth: 440 }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-b figma-confirm-body">
              <span className="ic-tile lg danger">
                <Trash2 className="ic" size={22} aria-hidden="true" />
              </span>
              <h3 className="t-h3" id="figma-clear-title">
                Savatni tozalaysizmi?
              </h3>
              <p className="t-body-sm">
                Savatdagi {props.cart.length} ta pozitsiya olib tashlanadi. Bu amalni ortga qaytarib bo‘lmaydi.
              </p>
            </div>
            <div className="modal-f">
              <button type="button" className="btn btn-outline" autoFocus onClick={() => setClearConfirmOpen(false)}>
                Bekor qilish
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setClearConfirmOpen(false);
                  props.clearCart();
                }}
              >
                Tozalash
              </button>
            </div>
          </div>
        </div>
      )}
      <SaleDraftsDrawer
        open={draftsOpen}
        onClose={() => setDraftsOpen(false)}
        drafts={props.drafts}
        loading={props.draftsLoading}
        activeDraftId={props.activeDraftId}
        customers={props.customers}
        storeName={props.receipt?.storeName ?? ""}
        unitPrice={props.unitPrice}
        onResume={props.resumeDraft}
        onDelete={props.deleteDraft}
        onPrint={printDraft}
      />
      <NewCustomerDrawer
        open={newCustomerOpen}
        onClose={closeNewCustomer}
        onCancel={cancelNewCustomer}
        name={props.newCustomerName}
        phone={props.newCustomerPhone}
        address={props.newCustomerAddress}
        note={props.newCustomerNote}
        setName={props.setNewCustomerName}
        setPhone={props.setNewCustomerPhone}
        setAddress={props.setNewCustomerAddress}
        setNote={props.setNewCustomerNote}
      />
      {props.receipt && (
        <SaleSuccessDialog
          open={successOpen}
          onClose={() => setSuccessOpen(false)}
          sale={props.lastSale}
          settings={props.receipt}
          autoPrint={props.receipt.autoPrint}
        />
      )}
      <PaymentMethodsDrawer
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        methods={allPaymentMethods}
        deferred={props.deferredPaymentMethods}
        onSave={savePaymentMethods}
        onRemoved={(name) => {
          if (visiblePaymentMethods.includes(name)) removePaymentMethod(name);
        }}
      />
      <PostponeDrawer open={postponeOpen} onClose={() => setPostponeOpen(false)} onSubmit={submitPostpone} />
    </div>
  );
}
