import { redirect } from "next/navigation";
import { getPlatformAdmin } from "@/lib/platformAuth";
import { PlatformHeader } from "@/components/platform/PlatformHeader";
import { PlatformRoot } from "@/components/platform/ui";

// Everything under /platform except the sign-in page needs a platform admin (separate from store accounts).
export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const admin = await getPlatformAdmin();
  if (!admin) redirect("/platform/login");
  return (
    <PlatformRoot>
      <PlatformHeader adminName={admin.name} />
      <main className="content pf-content">{children}</main>
    </PlatformRoot>
  );
}
