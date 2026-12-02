import { cache } from "react";
import { cookies } from "next/headers";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { getSession, type SessionPayload } from "./auth";
import { getMainBranchId } from "./branches";

// Branch separation: which store and branch the current request works in, and a Prisma client that filters by it.
//
// - Cashiers and employees always work in their own branch (Employee.branchId / User.branchId, else the main one).
// - Admins pick a branch with the switcher (cookie below), or "all" for read-only totals across branches.
//
// Phase 1 only adds these pieces; routes move onto `scopedDb` area by area in Phase 2.

export const BRANCH_COOKIE = "savdo_branch";
export const ALL_BRANCHES = "all";

/**
 * Shows the admin's branch switcher. Off in production until every area reads per-branch data; set
 * BRANCH_SWITCHER=1 (e.g. in .env) to try the areas that are already separated.
 */
export const BRANCH_SWITCHER_LIVE = process.env.BRANCH_SWITCHER === "1";

export type Scope = {
  session: SessionPayload;
  storeId: string;
  /** The branch the request works in; null when an admin is looking at all branches (read only). */
  branchId: string | null;
  mainBranchId: string;
  /** True for admins, who may switch branches; staff are locked to their own. */
  canSwitch: boolean;
};

/** Tables that belong to one branch. Everything else with a storeId is shared by the whole store. */
export const BRANCH_MODELS = [
  "Sale",
  "LedgerEntry",
  "SaleDraft",
  "LayawayOrder",
  "CashHandover",
  "GoodsReceipt",
  "SupplierPayment",
  "SalaryPayment",
  "ThirdPartySettlement",
  "OnlineOrder",
  "CreditLedger",
  "DebtEntry",
] as const satisfies readonly Prisma.ModelName[];

const branchModels = new Set<string>(BRANCH_MODELS);

/** Resolves the current request's scope, or null when nobody is signed in. Cached per request. */
export const getScope = cache(async (): Promise<Scope | null> => {
  const session = await getSession();
  if (!session) return null;
  const mainBranchId = await getMainBranchId(session.storeId);

  // Staff: their own branch, read fresh so a move to another branch applies without signing in again.
  if (session.role !== "ADMIN") {
    const own =
      session.role === "EMPLOYEE"
        ? await prisma.employee.findFirst({ where: { id: session.employeeId, storeId: session.storeId }, select: { branchId: true } })
        : await prisma.user.findFirst({ where: { id: session.userId, storeId: session.storeId }, select: { branchId: true } });
    return { session, storeId: session.storeId, branchId: own?.branchId ?? mainBranchId, mainBranchId, canSwitch: false };
  }

  // Admin: the branch picked in the switcher, if it still belongs to this store; the main branch otherwise.
  const picked = (await cookies()).get(BRANCH_COOKIE)?.value;
  let branchId: string | null = mainBranchId;
  if (BRANCH_SWITCHER_LIVE && picked === ALL_BRANCHES) branchId = null;
  else if (BRANCH_SWITCHER_LIVE && picked && picked !== mainBranchId) {
    const branch = await prisma.branch.findFirst({ where: { id: picked, storeId: session.storeId }, select: { id: true } });
    if (branch) branchId = branch.id;
  }
  return { session, storeId: session.storeId, branchId, mainBranchId, canSwitch: true };
});

export class BranchRequiredError extends Error {
  constructor() {
    super("Avval filialni tanlang");
  }
}

/** The branch to write into. Throws when an admin is in the read-only "all branches" view. */
export function requireBranch(scope: Scope): string {
  if (!scope.branchId) throw new BranchRequiredError();
  return scope.branchId;
}

const READ_OPS = new Set(["findMany", "findFirst", "findFirstOrThrow", "findUnique", "findUniqueOrThrow", "count", "aggregate", "groupBy"]);
const WHERE_WRITE_OPS = new Set(["update", "updateMany", "updateManyAndReturn", "delete", "deleteMany"]);

function andWhere(where: unknown, extra: Record<string, unknown>) {
  return where && Object.keys(where as object).length ? { AND: [where, extra] } : extra;
}

/** For findUnique/update/delete the filter must stay at the top level of a unique where (Prisma allows extra fields there). */
function mergeWhere(operation: string, where: unknown, extra: Record<string, unknown>) {
  const unique = ["findUnique", "findUniqueOrThrow", "update", "delete", "upsert"].includes(operation);
  return unique ? { ...(where as object), ...extra } : andWhere(where, extra);
}

function withData(data: unknown, storeId: string, branchId: string | null, isBranchModel: boolean, model: string) {
  const row = { ...(data as Record<string, unknown>) };
  if ("storeId" in row && row.storeId !== storeId) throw new Error(`${model}: boshqa do‘kon ma’lumoti`);
  row.storeId = storeId;
  if (isBranchModel) {
    if (!branchId) throw new BranchRequiredError();
    if (row.branchId != null && row.branchId !== branchId) throw new Error(`${model}: boshqa filial ma’lumoti`);
    row.branchId = branchId;
  }
  return row;
}

/** Store-scoped models: those whose table has a storeId column. */
const storeModels = new Set(
  Prisma.dmmf.datamodel.models.filter((model) => model.fields.some((field) => field.name === "storeId")).map((model) => model.name)
);

/**
 * A Prisma client limited to the scope: every query on a store table is filtered by the store, every query on a
 * branch table also by the branch (when one is picked), and new rows get both ids. Writes to a branch table need a
 * branch. BranchStock is filtered through its branch. Tables reached only through a parent (SaleItem, Attendance...)
 * are not touched: load them through their parent.
 */
export function scopedDb(scope: Pick<Scope, "storeId" | "branchId">) {
  const { storeId, branchId } = scope;
  return prisma.$extends({
    name: "branch-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const a = (args ?? {}) as Record<string, unknown>;

          if (model === "BranchStock") {
            const filter = branchId ? { branchId } : { branch: { storeId } };
            if (READ_OPS.has(operation) || WHERE_WRITE_OPS.has(operation)) a.where = mergeWhere(operation, a.where, filter);
            if (operation === "create" || operation === "upsert" || operation.startsWith("createMany")) {
              if (!branchId) throw new BranchRequiredError();
              if (operation === "upsert") {
                a.where = mergeWhere(operation, a.where, { branchId });
                a.create = { ...(a.create as object), branchId };
              } else if (operation === "create") a.data = { ...(a.data as object), branchId };
              else a.data = (Array.isArray(a.data) ? a.data : [a.data]).map((row) => ({ ...(row as object), branchId }));
            }
            return query(a);
          }

          if (!storeModels.has(model)) return query(a);
          const isBranchModel = branchModels.has(model);
          const filter: Record<string, unknown> = { storeId };
          if (isBranchModel && branchId) filter.branchId = branchId;

          if (READ_OPS.has(operation)) {
            a.where = mergeWhere(operation, a.where, filter);
          } else if (WHERE_WRITE_OPS.has(operation)) {
            if (isBranchModel && !branchId) throw new BranchRequiredError();
            a.where = mergeWhere(operation, a.where, filter);
          } else if (operation === "create") {
            a.data = withData(a.data, storeId, branchId, isBranchModel, model);
          } else if (operation === "createMany" || operation === "createManyAndReturn") {
            a.data = (Array.isArray(a.data) ? a.data : [a.data]).map((row) => withData(row, storeId, branchId, isBranchModel, model));
          } else if (operation === "upsert") {
            if (isBranchModel && !branchId) throw new BranchRequiredError();
            a.where = mergeWhere(operation, a.where, filter);
            a.create = withData(a.create, storeId, branchId, isBranchModel, model);
          }
          return query(a);
        },
      },
    },
  });
}

export type ScopedDb = ReturnType<typeof scopedDb>;

/** Where-filter for a branch table: the scope's branch, or nothing extra in the admin's "all branches" view. */
export function branchWhere(scope: Pick<Scope, "branchId">): { branchId?: string } {
  return scope.branchId ? { branchId: scope.branchId } : {};
}
