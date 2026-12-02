import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RefineShell } from "@/components/refine/RefineShell";
import { resolveFeatures } from "@/lib/features";
import { getScope } from "@/lib/scope";
import { hasSeveralBranches } from "@/lib/oldDesign";

// Shared Refine shell (sidebar + top bar) for New design pages other than Kassa.
// Kassa (/admin/yangi-dizayn) keeps its own Figma layout and sits outside this route group.
export default async function NewDesignShellLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const isEmployee = session.role === "EMPLOYEE";
  const [store, user] = await Promise.all([
    prisma.store.findUnique({ where: { id: session.storeId } }),
    isEmployee
      ? prisma.employee.findFirst({ where: { id: session.employeeId, active: true }, select: { name: true } })
      : prisma.user.findUnique({ where: { id: session.userId } }),
  ]);
  if (!store || !user) redirect("/login");

  // Admins of a store with several branches pick the branch they work in (shown only when there are several).
  const scope = session.role === "ADMIN" ? await getScope() : null;
  const branches = scope
    ? await prisma.branch.findMany({
        where: { storeId: session.storeId },
        select: { id: true, name: true, isMain: true },
        orderBy: [{ isMain: "desc" }, { name: "asc" }],
      })
    : [];
  const branchSwitcher = scope && branches.length > 1 ? { branches, activeId: scope.branchId } : undefined;
  const severalBranches = await hasSeveralBranches(session.storeId);

  return (
    <RefineShell
      storeName={store.name}
      userName={user.name}
      features={resolveFeatures(store.features)}
      branchSwitcher={branchSwitcher}
      oldDesignLink={!severalBranches}
      kassaOnly={isEmployee}
    >
      {children}
    </RefineShell>
  );
}
