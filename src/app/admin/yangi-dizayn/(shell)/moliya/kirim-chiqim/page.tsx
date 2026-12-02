import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { KirimChiqimView } from "@/components/refine/moliya/KirimChiqimView";

// New design -> Moliya -> Kirim va chiqim. The data comes from /api/finance/breakdown, which follows the active branch.
export default async function NewDesignKirimChiqimPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return <KirimChiqimView />;
}
