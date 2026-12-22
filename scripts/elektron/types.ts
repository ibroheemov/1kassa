// The parts of elektron-savdo.uz's API answers that the import reads. A snapshot (snapshot.ts) is one JSON file of
// these plus an images/ folder.

export type OldProduct = {
  id: string;
  name: string;
  barcode: string;
  price: number;
  costPrice: number;
  barcodePrice?: number | null;
  wholesalePrice?: number | null;
  stock: number;
  unit: string;
  category: string;
  supplier?: string | null;
  supplierCurrency?: string | null;
  supplierCurrencyRate?: number | null;
  supplierOriginalPrice?: number | null;
  description?: string | null;
  image?: string | null;
};

export type OldItem = {
  /** The product as it was when sold. A few old lines carry only productId / productName / price. */
  product?: OldProduct;
  productId?: string;
  productName?: string;
  price?: number;
  quantity: number;
  /** For the whole line, not per unit. Negative for a markup. */
  discount?: number;
};

export type OldTransaction = {
  id: string;
  date: string;
  items: OldItem[];
  totalAmount: number;
  totalProfit: number;
  /** "cash", "card", "nasiya", "mixed", or a custom method's id such as "yuksalish_1779777304156". */
  paymentMethod: string;
  paymentSplits?: { method: string; amount: number }[] | null;
  status: "completed" | "voided" | string;
  voidedAt?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  customerInfo?: { address?: string | null; note?: string | null } | null;
  dueDate?: string | null;
  paidAmount: number;
};

export type OldPayment = { amount: number; date: string; note?: string | null; paymentMethod?: string | null };

export type Snapshot = {
  takenAt: string;
  settings: {
    name: string;
    logo?: string | null;
    paymentMethods?: { id: string; name: string }[] | null;
  };
  categories: { name: string; sortOrder?: number; isPinned?: boolean }[];
  products: OldProduct[];
  suppliers: { name: string; phone?: string | null; address?: string | null; note?: string | null; createdAt?: string }[];
  customers: { id: string; name: string; phone?: string | null; notes?: string | null; createdAt?: string }[];
  transactions: OldTransaction[];
  /** By transaction id: payments made later on a credit sale. */
  debtPayments: Record<string, OldPayment[]>;
  independentDebts: {
    id: string;
    debtorName: string;
    phone?: string | null;
    itemDescription: string;
    totalAmount: number;
    paidAmount: number;
    dueDate: string;
    status: string;
    note?: string | null;
    createdAt: string;
    updatedAt?: string;
    payments: OldPayment[];
  }[];
  expenses: {
    amount: number;
    categoryId: string;
    description?: string | null;
    date: string;
    createdAt?: string;
    paymentMethod?: string | null;
    classification?: "operating" | "principal" | "unclassified" | string;
    voidedAt?: string | null;
  }[];
  expenseCategories: { id: string; name: string }[];
  cashEntries: {
    source: string;
    type: string;
    amount: number;
    paymentType: string;
    note?: string | null;
    date: string;
    voidedAt?: string | null;
  }[];
  staff: {
    name: string;
    phone?: string | null;
    username?: string | null;
    hourlyRate?: number | null;
    isCourier?: boolean;
    isActive?: boolean;
    faceDescriptor?: number[] | null;
    facePhoto?: string | null;
    locationLat?: string | null;
    locationLng?: string | null;
    locationRadius?: number | null;
    locationName?: string | null;
    createdAt?: string;
    id: string;
  }[];
  attendance: { staffId: string; type: string; date: string; createdAt?: string; faceVerified?: boolean; locationVerified?: boolean; locationLat?: string | null; locationLng?: string | null }[];
  couriers: { id: string; name: string; phone?: string | null; isActive?: boolean }[];
  orders: {
    customerName: string;
    customerPhone: string;
    address?: string | null;
    items: { productId: string; productName: string; price: number; quantity: number }[];
    totalAmount: number;
    status: string;
    paymentMethod: string;
    courierId?: string | null;
    createdAt: string;
  }[];
  /** Kept in the file for reference; 1kassa has nowhere to put it. */
  auditLogs?: unknown[];
  /** Product image path or URL -> file name under images/. */
  imageFiles: Record<string, string>;
};
