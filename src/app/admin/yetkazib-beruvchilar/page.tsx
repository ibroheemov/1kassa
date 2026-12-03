import { getSession } from "@/lib/auth";
import { YetkazibView } from "@/components/refine/YetkazibView";

export default async function NewDesignSuppliersPage() {
  const session = await getSession();
  if (!session) return null;
  return <YetkazibView />;
}
