import { redirect } from "next/navigation";
import { prisma } from "./prisma";

// Old design pages read the whole store's data, so a store with several branches uses the New design, where every
// page follows the branch being worked in. Kassa (/admin, the page employees use) and Moliya (no New design page yet)
// stay: both work per branch.

/** True when the store has more than one branch. */
export async function hasSeveralBranches(storeId: string) {
  return (await prisma.branch.count({ where: { storeId } })) > 1;
}

/** Sends an Old design page to its New design replacement once the store has several branches. */
export async function retireForBranches(storeId: string, newDesignPath: string) {
  if (await hasSeveralBranches(storeId)) redirect(newDesignPath);
}
