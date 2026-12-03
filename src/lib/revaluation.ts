import { prisma } from "./prisma";

export type RevaluationTypeValue = "EXCHANGE_RATE" | "SALE_PRICE" | "COST_PRICE" | "RETRO_COST_PRICE";
export type RevaluationStatusValue = "NEW" | "COMPLETED" | "CANCELED";

export const REVALUATION_TYPE_LABEL: Record<RevaluationTypeValue, string> = {
  EXCHANGE_RATE: "Kursni o‘zgartirish",
  SALE_PRICE: "Sotuv narxini o‘zgartirish",
  COST_PRICE: "Yetkazib berish narxini o‘zgartirish",
  RETRO_COST_PRICE: "Yetkazib berish narxini retrospektiv qayta baholash",
};

export const REVALUATION_ROUNDING_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: "Butun (1)" },
  { value: 0.1, label: "O‘nlik (.0)" },
  { value: 0.01, label: "Yuzlik (.00)" },
  { value: 10, label: "O‘nliklar (10)" },
  { value: 100, label: "Yuzliklar (100)" },
  { value: 1000, label: "Mingliklar (1000)" },
];

export function roundByStep(value: number, step: number): number {
  if (!Number.isFinite(value)) return 0;
  if (step <= 0) return Math.round(value);
  return Math.round(value / step) * step;
}

export function formatRevaluationNumber(number: number) {
  return String(1_000_000 + number);
}

export function defaultRevaluationName(date = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `Qayta baholash ${date.getFullYear()}.${p(date.getMonth() + 1)}.${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

export type RevaluationListRow = {
  id: string;
  number: number;
  code: string;
  name: string;
  branchId: string | null;
  branchName: string;
  type: RevaluationTypeValue;
  status: RevaluationStatusValue;
  fromFile: boolean;
  selectedCount: number;
  totalItems: number;
  createdByName: string;
  completedByName: string | null;
  completedAt: string | null;
  createdAt: string;
};

export async function listRevaluations(storeId: string, branchId: string | null): Promise<RevaluationListRow[]> {
  const rows = await prisma.productRevaluation.findMany({
    where: {
      storeId,
      ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      branch: { select: { name: true } },
      items: { select: { selected: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    code: formatRevaluationNumber(row.number),
    name: row.name,
    branchId: row.branchId,
    branchName: row.branch?.name ?? "Barcha filiallar",
    type: row.type,
    status: row.status,
    fromFile: row.fromFile,
    selectedCount: row.items.filter((i) => i.selected).length,
    totalItems: row.items.length,
    createdByName: row.createdByName,
    completedByName: row.completedByName,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export type RevaluationItemRow = {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  stockQty: number;
  oldUsdRate: number | null;
  newUsdRate: number | null;
  oldCostPrice: number;
  newCostPrice: number | null;
  oldSalePrice: number;
  newSalePrice: number | null;
  selected: boolean;
};

export type RevaluationDetail = {
  id: string;
  number: number;
  code: string;
  name: string;
  branchId: string | null;
  branchName: string;
  type: RevaluationTypeValue;
  status: RevaluationStatusValue;
  fromFile: boolean;
  newUsdRate: number | null;
  comment: string | null;
  createdByName: string;
  completedByName: string | null;
  completedAt: string | null;
  createdAt: string;
  selectedCount: number;
  items: RevaluationItemRow[];
};

export async function getRevaluationDetail(storeId: string, id: string): Promise<RevaluationDetail | null> {
  const row = await prisma.productRevaluation.findFirst({
    where: { id, storeId },
    include: {
      branch: { select: { name: true } },
      items: { orderBy: [{ selected: "desc" }, { productName: "asc" }] },
    },
  });
  if (!row) return null;

  return {
    id: row.id,
    number: row.number,
    code: formatRevaluationNumber(row.number),
    name: row.name,
    branchId: row.branchId,
    branchName: row.branch?.name ?? "Barcha filiallar",
    type: row.type,
    status: row.status,
    fromFile: row.fromFile,
    newUsdRate: row.newUsdRate,
    comment: row.comment,
    createdByName: row.createdByName,
    completedByName: row.completedByName,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    selectedCount: row.items.filter((i) => i.selected).length,
    items: row.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      productName: i.productName,
      sku: i.sku,
      unit: i.unit,
      stockQty: i.stockQty,
      oldUsdRate: i.oldUsdRate,
      newUsdRate: i.newUsdRate,
      oldCostPrice: i.oldCostPrice,
      newCostPrice: i.newCostPrice,
      oldSalePrice: i.oldSalePrice,
      newSalePrice: i.newSalePrice,
      selected: i.selected,
    })),
  };
}
