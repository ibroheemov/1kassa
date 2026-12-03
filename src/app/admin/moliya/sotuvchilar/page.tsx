import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { SotuvchilarView } from "@/components/refine/moliya/SotuvchilarView";

// New design -> Moliya -> Sotuvchilar. The data comes from /api/finance, which follows the active branch.
export default async function NewDesignMoliyaSotuvchilarViewPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return <SotuvchilarView />;
}
