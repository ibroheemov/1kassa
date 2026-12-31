import { prisma } from "./prisma";
import { orderProgress } from "./units";
import { roundQty } from "./qty";

export function formatOrderNumber(number: number) {
  return `#${String(number).padStart(6, "0")}`;
}

export function defaultOrderName(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Buyurtma ${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export type SupplierOrderListRow = {
  id: string;
  number: number;
  code: string;
  name: string;
  supplierId: string;
  supplierName: string;
  supplierMarkup: number;
  branchId: string;
  branchName: string;
  status: "DRAFT" | "ORDERED" | "PARTIAL" | "RECEIVED" | "CANCELED";
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  currency: "som" | "usd";
  usdRate: number | null;
  expectedDate: string | null;
  receivedAt: string | null;
  fromFile: boolean;
  totalCost: number;
  totalUsd: number;
  paidAmount: number;
  itemCount: number;
  /** "2.5 / 10 kg", or how many kinds have fully come when the units differ. */
  progress: string;
  orderedQty: number;
  receivedQty: number;
  createdByName: string;
  createdAt: string;
};

export async function listSupplierOrders(storeId: string, branchId: string | null): Promise<SupplierOrderListRow[]> {
  const rows = await prisma.supplierOrder.findMany({
    where: { storeId, ...(branchId ? { branchId } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      supplier: { select: { name: true, markupPercent: true } },
      branch: { select: { name: true } },
      items: { select: { unit: true, orderedQty: true, receivedQty: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    code: formatOrderNumber(row.number),
    name: row.name,
    supplierId: row.supplierId,
    supplierName: row.supplier.name,
    supplierMarkup: row.supplier.markupPercent,
    branchId: row.branchId,
    branchName: row.branch.name,
    status: row.status,
    paymentStatus: row.paymentStatus,
    currency: row.currency === "usd" ? "usd" : "som",
    usdRate: row.usdRate,
    expectedDate: row.expectedDate ? row.expectedDate.toISOString() : null,
    receivedAt: row.receivedAt ? row.receivedAt.toISOString() : null,
    fromFile: row.fromFile,
    totalCost: row.totalCost,
    totalUsd: row.totalUsd,
    paidAmount: row.paidAmount,
    itemCount: row.items.length,
    progress: orderProgress(row.items),
    orderedQty: roundQty(row.items.reduce((sum, i) => sum + i.orderedQty, 0)),
    receivedQty: roundQty(row.items.reduce((sum, i) => sum + i.receivedQty, 0)),
    createdByName: row.createdByName,
    createdAt: row.createdAt.toISOString(),
  }));
}

export type SupplierOrderItemDetail = {
  id: string;
  productId: string | null;
  productName: string;
  sku: string | null;
  unit: string;
  orderedQty: number;
  receivedQty: number;
  costPrice: number;
  costUsd: number | null;
  salePrice: number;
  lineTotal: number;
  branchStock: number | null;
};

export type SupplierOrderDetail = {
  id: string;
  number: number;
  code: string;
  name: string;
  supplierId: string;
  supplierName: string;
  supplierPhone: string | null;
  supplierMarkup: number;
  branchId: string;
  branchName: string;
  status: "DRAFT" | "ORDERED" | "PARTIAL" | "RECEIVED" | "CANCELED";
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  currency: "som" | "usd";
  usdRate: number | null;
  expectedDate: string | null;
  receivedAt: string | null;
  note: string | null;
  fromFile: boolean;
  totalCost: number;
  totalUsd: number;
  paidAmount: number;
  orderedQty: number;
  receivedQty: number;
  receiptDebtSom: number;
  createdByName: string;
  createdAt: string;
  items: SupplierOrderItemDetail[];
  receipts: {
    id: string;
    productName: string;
    qty: number;
    totalCost: number;
    paidAmount: number;
    paymentMethod: "CASH" | "CARD" | "CREDIT" | "MIXED" | "CUSTOM" | "EXTERNAL";
    createdAt: string;
  }[];
};

export async function getSupplierOrderDetail(storeId: string, orderId: string): Promise<SupplierOrderDetail | null> {
  const order = await prisma.supplierOrder.findFirst({
    where: { id: orderId, storeId },
    include: {
      supplier: { select: { name: true, phone: true, markupPercent: true } },
      branch: { select: { name: true } },
      items: { orderBy: { id: "asc" } },
      receipts: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) return null;

  const productIds = order.items.map((i) => i.productId).filter((id): id is string => !!id);
  const stockRows = productIds.length
    ? await prisma.branchStock.findMany({
        where: { branchId: order.branchId, productId: { in: productIds } },
        select: { productId: true, qty: true },
      })
    : [];
  const stockMap = new Map(stockRows.map((s) => [s.productId, s.qty]));

  const receiptDebtSom = order.receipts
    .filter((r) => r.paymentMethod === "CREDIT")
    .reduce((sum, r) => sum + Math.max(0, r.totalCost - r.paidAmount), 0);

  return {
    id: order.id,
    number: order.number,
    code: formatOrderNumber(order.number),
    name: order.name,
    supplierId: order.supplierId,
    supplierName: order.supplier.name,
    supplierPhone: order.supplier.phone,
    supplierMarkup: order.supplier.markupPercent,
    branchId: order.branchId,
    branchName: order.branch.name,
    status: order.status,
    paymentStatus: order.paymentStatus,
    currency: order.currency === "usd" ? "usd" : "som",
    usdRate: order.usdRate,
    expectedDate: order.expectedDate ? order.expectedDate.toISOString() : null,
    receivedAt: order.receivedAt ? order.receivedAt.toISOString() : null,
    note: order.note,
    fromFile: order.fromFile,
    totalCost: order.totalCost,
    totalUsd: order.totalUsd,
    paidAmount: order.paidAmount,
    orderedQty: roundQty(order.items.reduce((sum, i) => sum + i.orderedQty, 0)),
    receivedQty: roundQty(order.items.reduce((sum, i) => sum + i.receivedQty, 0)),
    receiptDebtSom,
    createdByName: order.createdByName,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((i) => ({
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
      lineTotal: i.lineTotal,
      branchStock: i.productId ? (stockMap.get(i.productId) ?? 0) : null,
    })),
    receipts: order.receipts.map((r) => ({
      id: r.id,
      productName: r.productName,
      qty: r.qty,
      totalCost: r.totalCost,
      paidAmount: r.paidAmount,
      paymentMethod: r.paymentMethod,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
