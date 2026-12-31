import { prisma } from "./prisma";
import { lineTotal } from "./qty";

export type WriteOffStatusValue = "NEW" | "COMPLETED" | "CANCELED";
export type WriteOffReasonValue = "DAMAGED" | "LOST" | "CATALOG" | "REGRADE" | "OTHER";

// The same reasons as Billz (Дефект, Потеря, Списание с каталога, Исправление пересорта, Другое).
export const WRITE_OFF_REASONS: { value: WriteOffReasonValue; label: string }[] = [
  { value: "DAMAGED", label: "Nuqson (brak)" },
  { value: "LOST", label: "Yo‘qotish" },
  { value: "CATALOG", label: "Katalogdan chiqarish" },
  { value: "REGRADE", label: "Navlar aralashuvini tuzatish" },
  { value: "OTHER", label: "Boshqa" },
];

export const WRITE_OFF_REASON_LABEL = Object.fromEntries(WRITE_OFF_REASONS.map((r) => [r.value, r.label])) as Record<
  WriteOffReasonValue,
  string
>;

export const WRITE_OFF_STATUS_LABEL: Record<WriteOffStatusValue, string> = {
  NEW: "Yangi",
  COMPLETED: "Yakunlangan",
  CANCELED: "Rad etilgan",
};

export function isWriteOffReason(value: unknown): value is WriteOffReasonValue {
  return WRITE_OFF_REASONS.some((r) => r.value === value);
}

export function formatWriteOffNumber(number: number) {
  return String(1_000_000 + number);
}

export function defaultWriteOffName(date = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `Hisobdan chiqarish ${date.getFullYear()}.${p(date.getMonth() + 1)}.${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

export type WriteOffItemRow = {
  id: string;
  productId: string | null;
  name: string;
  sku: string | null;
  unit: string;
  qty: number;
  costPrice: number;
  salePrice: number;
};

export type WriteOffRow = {
  id: string;
  number: number;
  code: string;
  name: string;
  branchId: string;
  branchName: string;
  status: WriteOffStatusValue;
  reason: WriteOffReasonValue;
  comment: string | null;
  /** Its goods, for adding several documents up. */
  goods: { key: string; qty: number; unit: string }[];
  totalCost: number;
  totalSale: number;
  itemCount: number;
  createdByName: string;
  completedByName: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type WriteOffDetail = WriteOffRow & { items: WriteOffItemRow[] };

type DbWriteOff = {
  id: string;
  number: number;
  name: string;
  branchId: string;
  branch: { name: string };
  status: WriteOffStatusValue;
  reason: WriteOffReasonValue;
  comment: string | null;
  createdByName: string;
  completedByName: string | null;
  completedAt: Date | null;
  createdAt: Date;
  items: WriteOffItemRow[];
};

function toRow(row: DbWriteOff): WriteOffRow {
  return {
    id: row.id,
    number: row.number,
    code: formatWriteOffNumber(row.number),
    name: row.name,
    branchId: row.branchId,
    branchName: row.branch.name,
    status: row.status,
    reason: row.reason,
    comment: row.comment,
    goods: row.items.map((i) => ({ key: i.productId ?? i.name, qty: i.qty, unit: i.unit })),
    totalCost: row.items.reduce((s, i) => s + lineTotal(i.costPrice, i.qty), 0),
    totalSale: row.items.reduce((s, i) => s + lineTotal(i.salePrice, i.qty), 0),
    itemCount: row.items.length,
    createdByName: row.createdByName,
    completedByName: row.completedByName,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

const ITEM_SELECT = {
  id: true,
  productId: true,
  name: true,
  sku: true,
  unit: true,
  qty: true,
  costPrice: true,
  salePrice: true,
} as const;

/** Write-offs of the branch (every branch's in the admin's "all branches" view), newest first. */
export async function listWriteOffs(storeId: string, branchId: string | null, take = 300): Promise<WriteOffRow[]> {
  const rows = await prisma.stockWriteOff.findMany({
    where: { storeId, ...(branchId ? { branchId } : {}) },
    orderBy: { createdAt: "desc" },
    take,
    include: { branch: { select: { name: true } }, items: { select: ITEM_SELECT } },
  });
  return rows.map(toRow);
}

export async function getWriteOffDetail(storeId: string, id: string): Promise<WriteOffDetail | null> {
  const row = await prisma.stockWriteOff.findFirst({
    where: { id, storeId },
    include: { branch: { select: { name: true } }, items: { select: ITEM_SELECT, orderBy: { name: "asc" } } },
  });
  if (!row) return null;
  return { ...toRow(row), items: row.items };
}
