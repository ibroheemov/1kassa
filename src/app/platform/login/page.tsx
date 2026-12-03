import { redirect } from "next/navigation";
import { getPlatformAdmin } from "@/lib/platformAuth";
import { PlatformLoginForm } from "@/components/platform/PlatformLoginForm";

export default async function PlatformLoginPage() {
  if (await getPlatformAdmin()) redirect("/platform");
  return <PlatformLoginForm />;
}
