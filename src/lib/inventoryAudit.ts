import { prisma } from "./prisma";
import { lineTotal, roundQty } from "./qty";
import { totalOf, type QtyTotal } from "./units";

export type AuditStats = {
  totalDeclared: number;
  scannedDeclared: number;
  expected: QtyTotal;
  scannedItemsCount: number;
  counted: QtyTotal;
  matchedCount: number;
  shortageItemsCount: number;
  shortage: QtyTotal;
  surplusItemsCount: number;
  surplus: QtyTotal;
  newItemsCount: number;
  shortageCost: number;
  shortageSale: number;
  surplusCost: number;
  surplusSale: number;
  diffCost: number;
  progressPct: number;
};

export type AuditItemLike = {
  unit: string;
  expectedQty: number;
  countedQty: number;
  scanned: boolean;
  costPrice: number;
  salePrice: number;
  isNew: boolean;
};

export function formatAuditNumber(number: number) {
  return String(1_000_000 + number);
}

export function defaultAuditName(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Inventarizatsiya ${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

type AuditQty = { qty: number; unit: string };

export function computeAuditStats(items: AuditItemLike[]): AuditStats {
  let totalDeclared = 0;
  let scannedDeclared = 0;
  const expected: AuditQty[] = [];
  let scannedItemsCount = 0;
  const counted: AuditQty[] = [];
  let matchedCount = 0;
  let shortageItemsCount = 0;
  const shortage: AuditQty[] = [];
  let surplusItemsCount = 0;
  const surplus: AuditQty[] = [];
  let newItemsCount = 0;
  let shortageCost = 0;
  let shortageSale = 0;
  let surplusCost = 0;
  let surplusSale = 0;

  for (const item of items) {
    if (item.scanned) {
      scannedItemsCount += 1;
      counted.push({ qty: item.countedQty, unit: item.unit });
    }

    if (item.isNew) {
      newItemsCount += 1;
      continue;
    }

    totalDeclared += 1;
    expected.push({ qty: item.expectedQty, unit: item.unit });
    if (item.scanned) scannedDeclared += 1;

    const delta = roundQty(item.countedQty - item.expectedQty);
    if (delta === 0) {
      if (item.scanned) matchedCount += 1;
    } else if (delta < 0) {
      const missing = -delta;
      shortageItemsCount += 1;
      shortage.push({ qty: missing, unit: item.unit });
      shortageCost += lineTotal(item.costPrice, missing);
      shortageSale += lineTotal(item.salePrice, missing);
    } else {
      surplusItemsCount += 1;
      surplus.push({ qty: delta, unit: item.unit });
      surplusCost += lineTotal(item.costPrice, delta);
      surplusSale += lineTotal(item.salePrice, delta);
    }
  }

  const progressPct =
    totalDeclared > 0
      ? Math.round((scannedDeclared / totalDeclared) * 100)
      : scannedItemsCount > 0
        ? 100
        : 0;

  return {
    totalDeclared,
    scannedDeclared,
    expected: totalOf(expected),
    scannedItemsCount,
    counted: totalOf(counted),
    matchedCount,
    shortageItemsCount,
    shortage: totalOf(shortage),
    surplusItemsCount,
    surplus: totalOf(surplus),
    newItemsCount,
    shortageCost,
    shortageSale,
    surplusCost,
    surplusSale,
    diffCost: surplusCost - shortageCost,
    progressPct,
  };
}

export type AuditListRow = {
  id: string;
  number: number;
  code: string;
  name: string;
  type: "FULL" | "PARTIAL";
  status: "IN_PROGRESS" | "FINISHED" | "CANCELED";
  locked: boolean;
  lockedById: string | null;
  lockedByName: string | null;
  appliedToStock: boolean;
  branchId: string;
  branchName: string;
  createdByName: string;
  finishedByName: string | null;
  createdAt: string;
  finishedAt: string | null;
  stats: AuditStats;
};

export async function listInventoryAudits(storeId: string, branchId: string | null): Promise<AuditListRow[]> {
  const rows = await prisma.inventoryAudit.findMany({
    where: { storeId, ...(branchId ? { branchId } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      branch: { select: { name: true } },
      items: {
        select: {
          unit: true,
          expectedQty: true,
          countedQty: true,
          scanned: true,
          costPrice: true,
          salePrice: true,
          isNew: true,
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    code: formatAuditNumber(row.number),
    name: row.name,
    type: row.type,
    status: row.status,
    locked: row.locked,
    lockedById: row.lockedById,
    lockedByName: row.lockedByName,
    appliedToStock: row.appliedToStock,
    branchId: row.branchId,
    branchName: row.branch.name,
    createdByName: row.createdByName,
    finishedByName: row.finishedByName,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    stats: computeAuditStats(row.items),
  }));
}

export type AuditDetailItem = {
  id: string;
  productId: string | null;
  productName: string;
  sku: string;
  unit: string;
  categoryName: string | null;
  imageUrl: string | null;
  expectedQty: number;
  countedQty: number;
  scanned: boolean;
  costPrice: number;
  salePrice: number;
  isNew: boolean;
  disputed: boolean;
  soldDuringAudit: number;
  transferDuringAudit: number;
};

export type AuditDetailPayload = {
  id: string;
  number: number;
  code: string;
  name: string;
  type: "FULL" | "PARTIAL";
  status: "IN_PROGRESS" | "FINISHED" | "CANCELED";
  locked: boolean;
  lockedById: string | null;
  lockedByName: string | null;
  appliedToStock: boolean;
  branchId: string;
  branchName: string;
  createdById: string;
  createdByName: string;
  finishedByName: string | null;
  createdAt: string;
  finishedAt: string | null;
  stats: AuditStats;
  items: AuditDetailItem[];
  logs: { id: string; userName: string; action: string; detail: string | null; createdAt: string }[];
};

export async function getInventoryAuditDetail(storeId: string, auditId: string): Promise<AuditDetailPayload | null> {
  const audit = await prisma.inventoryAudit.findFirst({
    where: { id: auditId, storeId },
    include: {
      branch: { select: { name: true } },
      items: { orderBy: [{ isNew: "asc" }, { productName: "asc" }] },
      logs: { orderBy: { createdAt: "desc" }, take: 100 },
    },
  });
  if (!audit) return null;

  const endWindow = audit.finishedAt ?? new Date();
  const productIds = audit.items.map((i) => i.productId).filter((id): id is string => !!id);

  const soldMap = new Map<string, number>();
  const transferMap = new Map<string, number>();

  if (productIds.length > 0) {
    const [saleItems, transferItems] = await Promise.all([
      prisma.saleItem.findMany({
        where: {
          productId: { in: productIds },
          sale: {
            storeId,
            branchId: audit.branchId,
            canceled: false,
            createdAt: { gte: audit.createdAt, lte: endWindow },
          },
        },
        select: { productId: true, qty: true },
      }),
      prisma.stockTransferItem.findMany({
        where: {
          productId: { in: productIds },
          transfer: {
            storeId,
            createdAt: { gte: audit.createdAt, lte: endWindow },
            OR: [{ fromBranchId: audit.branchId }, { toBranchId: audit.branchId }],
          },
        },
        select: { productId: true, qty: true, transfer: { select: { fromBranchId: true } } },
      }),
    ]);

    for (const s of saleItems) {
      soldMap.set(s.productId, roundQty((soldMap.get(s.productId) ?? 0) + s.qty));
    }
    for (const t of transferItems) {
      if (!t.productId) continue;
      const sign = t.transfer.fromBranchId === audit.branchId ? -t.qty : t.qty;
      transferMap.set(t.productId, roundQty((transferMap.get(t.productId) ?? 0) + sign));
    }
  }

  return {
    id: audit.id,
    number: audit.number,
    code: formatAuditNumber(audit.number),
    name: audit.name,
    type: audit.type,
    status: audit.status,
    locked: audit.locked,
    lockedById: audit.lockedById,
    lockedByName: audit.lockedByName,
    appliedToStock: audit.appliedToStock,
    branchId: audit.branchId,
    branchName: audit.branch.name,
    createdById: audit.createdById,
    createdByName: audit.createdByName,
    finishedByName: audit.finishedByName,
    createdAt: audit.createdAt.toISOString(),
    finishedAt: audit.finishedAt ? audit.finishedAt.toISOString() : null,
    stats: computeAuditStats(audit.items),
    items: audit.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      unit: item.unit,
      categoryName: item.categoryName,
      imageUrl: item.imageUrl,
      expectedQty: item.expectedQty,
      countedQty: item.countedQty,
      scanned: item.scanned,
      costPrice: item.costPrice,
      salePrice: item.salePrice,
      isNew: item.isNew,
      disputed: item.disputed,
      soldDuringAudit: item.productId ? (soldMap.get(item.productId) ?? 0) : 0,
      transferDuringAudit: item.productId ? (transferMap.get(item.productId) ?? 0) : 0,
    })),
    logs: audit.logs.map((log) => ({
      id: log.id,
      userName: log.userName,
      action: log.action,
      detail: log.detail,
      createdAt: log.createdAt.toISOString(),
    })),
  };
}
