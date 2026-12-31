import { prisma } from "./prisma";
import { totalOf, type QtyTotal } from "./units";
import { lineTotal, roundQty } from "./qty";

export type TransferLineInput = { productId: string; qty: number };

export type TransferStatusValue = "NEW" | "PENDING" | "VERIFYING" | "COMPLETED" | "CANCELED";

export type TransferRow = {
  id: string;
  number: number;
  code: string;
  name: string;
  status: TransferStatusValue;
  fromFile: boolean;
  createdAt: string;
  sentAt: string | null;
  receivedAt: string | null;
  fromBranch: { id: string; name: string };
  toBranch: { id: string; name: string };
  note: string | null;
  createdByName: string;
  receivedByName: string | null;
  items: {
    id: string;
    productId: string | null;
    name: string;
    sku: string | null;
    unit: string;
    qty: number;
    receivedQty: number;
    costPrice: number;
    salePrice: number;
  }[];
  total: QtyTotal;
  totalAmount: number;
};

export function formatTransferNumber(number: number) {
  return `#${String(number).padStart(6, "0")}`;
}

export function defaultTransferName(date = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `Transfer ${date.getFullYear()}.${p(date.getMonth() + 1)}.${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

/** Reads `{ toBranchId, note, items: [{ productId, qty }] }`, merging repeated products. The caller checks each quantity against its unit. */
export function parseTransferBody(raw: unknown): { error: string } | { toBranchId: string; note: string | null; items: TransferLineInput[] } {
  const body = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const toBranchId = typeof body.toBranchId === "string" ? body.toBranchId : "";
  if (!toBranchId) return { error: "Qaysi filialga o‘tkazishni tanlang" };
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null;

  const merged = new Map<string, number>();
  for (const line of Array.isArray(body.items) ? body.items : []) {
    const productId = line && typeof line === "object" ? (line as Record<string, unknown>).productId : null;
    const qty = Number(line && typeof line === "object" ? (line as Record<string, unknown>).qty : 0);
    if (typeof productId !== "string" || !productId) continue;
    if (!Number.isFinite(qty) || qty <= 0) return { error: "Soni musbat son bo‘lsin" };
    const before = merged.get(productId);
    merged.set(productId, before === undefined ? qty : roundQty(before + qty));
  }
  if (merged.size === 0) return { error: "Kamida bitta mahsulot qo‘shing" };
  return { toBranchId, note, items: [...merged].map(([productId, qty]) => ({ productId, qty })) };
}

function mapTransferRow(row: {
  id: string;
  number: number;
  name: string | null;
  status: TransferStatusValue;
  fromFile: boolean;
  createdAt: Date;
  sentAt: Date | null;
  receivedAt: Date | null;
  fromBranch: { id: string; name: string };
  toBranch: { id: string; name: string };
  note: string | null;
  createdByName: string;
  receivedByName: string | null;
  totalAmount: number;
  items: {
    id: string;
    productId: string | null;
    name: string;
    sku: string | null;
    unit: string;
    qty: number;
    receivedQty: number;
    costPrice: number;
    salePrice: number;
  }[];
}): TransferRow {
  const computedAmount = row.items.reduce((sum, item) => sum + lineTotal(item.salePrice || item.costPrice, item.qty), 0);
  return {
    id: row.id,
    number: row.number,
    code: formatTransferNumber(row.number),
    name: row.name || `Transfer ${formatTransferNumber(row.number)}`,
    status: row.status,
    fromFile: row.fromFile,
    createdAt: row.createdAt.toISOString(),
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    receivedAt: row.receivedAt ? row.receivedAt.toISOString() : null,
    fromBranch: row.fromBranch,
    toBranch: row.toBranch,
    note: row.note,
    createdByName: row.createdByName,
    receivedByName: row.receivedByName,
    items: row.items,
    total: totalOf(row.items),
    totalAmount: row.totalAmount || computedAmount,
  };
}

/** Transfers that left or reached the branch (every transfer of the store when `branchId` is null), newest first. */
export async function listTransfers(storeId: string, branchId: string | null, take = 200): Promise<TransferRow[]> {
  const rows = await prisma.stockTransfer.findMany({
    where: { storeId, ...(branchId ? { OR: [{ fromBranchId: branchId }, { toBranchId: branchId }] } : {}) },
    orderBy: { createdAt: "desc" },
    take,
    include: {
      fromBranch: { select: { id: true, name: true } },
      toBranch: { select: { id: true, name: true } },
      items: {
        select: {
          id: true,
          productId: true,
          name: true,
          sku: true,
          unit: true,
          qty: true,
          receivedQty: true,
          costPrice: true,
          salePrice: true,
        },
      },
    },
  });
  return rows.map(mapTransferRow);
}

export async function getTransferDetail(storeId: string, transferId: string): Promise<TransferRow | null> {
  const row = await prisma.stockTransfer.findFirst({
    where: { id: transferId, storeId },
    include: {
      fromBranch: { select: { id: true, name: true } },
      toBranch: { select: { id: true, name: true } },
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          productId: true,
          name: true,
          sku: true,
          unit: true,
          qty: true,
          receivedQty: true,
          costPrice: true,
          salePrice: true,
        },
      },
    },
  });
  return row ? mapTransferRow(row) : null;
}
