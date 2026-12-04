import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { KassaView, type KassaTab } from "@/components/refine/kassa/KassaView";

// New design -> Savdo -> Kassa. `?tab=` opens a section directly (the old Kassalar / Smenalar / Smena farqlari links use it).
export default async function NewDesignKassaPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { tab } = await searchParams;
  const initial: KassaTab = tab === "smenalar" || tab === "otkazmalar" || tab === "smena-farqlari" ? tab : "kassalar";
  return <KassaView initialTab={initial} />;
}
