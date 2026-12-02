import { prisma } from "./prisma";

export type TransferLineInput = { productId: string; qty: number };

export type TransferRow = {
  id: string;
  number: number;
  createdAt: string;
  fromBranch: { id: string; name: string };
  toBranch: { id: string; name: string };
  note: string | null;
  createdByName: string;
  items: { productId: string | null; name: string; qty: number }[];
  totalQty: number;
};

export function formatTransferNumber(number: number) {
  return `#${String(number).padStart(6, "0")}`;
}

/** Reads `{ toBranchId, note, items: [{ productId, qty }] }`, merging repeated products. */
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
    if (!Number.isInteger(qty) || qty <= 0) return { error: "Soni butun musbat son bo‘lsin" };
    merged.set(productId, (merged.get(productId) ?? 0) + qty);
  }
  if (merged.size === 0) return { error: "Kamida bitta mahsulot qo‘shing" };
  return { toBranchId, note, items: [...merged].map(([productId, qty]) => ({ productId, qty })) };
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
      items: { select: { productId: true, name: true, qty: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    createdAt: row.createdAt.toISOString(),
    fromBranch: row.fromBranch,
    toBranch: row.toBranch,
    note: row.note,
    createdByName: row.createdByName,
    items: row.items,
    totalQty: row.items.reduce((sum, item) => sum + item.qty, 0),
  }));
}
