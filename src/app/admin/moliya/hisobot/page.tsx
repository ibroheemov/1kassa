import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { HisobotView } from "@/components/refine/moliya/HisobotView";

// New design -> Moliya -> Hisobot. The data comes from /api/finance, which follows the active branch.
export default async function NewDesignMoliyaHisobotViewPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return <HisobotView />;
}
