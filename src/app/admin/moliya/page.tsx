import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { MoliyaKassaView } from "@/components/refine/moliya/MoliyaKassaView";

// New design -> Moliya -> Kassa. The data comes from /api/ledger and /api/handovers, which follow the active branch.
export default async function NewDesignMoliyaKassaPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return <MoliyaKassaView canAdjust={session.role === "ADMIN"} />;
}
