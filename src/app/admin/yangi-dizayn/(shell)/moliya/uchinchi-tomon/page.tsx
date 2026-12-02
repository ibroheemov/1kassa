import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { SettlementsView } from "@/components/refine/moliya/SettlementsView";

// New design -> Moliya -> Uchinchi tomon to‘lovlari. The data comes from /api/finance, which follows the active branch.
export default async function NewDesignMoliyaSettlementsViewPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return <SettlementsView />;
}
