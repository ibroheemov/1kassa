import { redirect } from "next/navigation";
import { getPlatformAdmin } from "@/lib/platformAuth";
import { PlatformHeader } from "@/components/platform/PlatformHeader";

// Everything under /platform except the sign-in page needs a platform admin (separate from store accounts).
export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const admin = await getPlatformAdmin();
  if (!admin) redirect("/platform/login");
  return (
    <div className="min-h-screen bg-background">
      <PlatformHeader adminName={admin.name} />
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
