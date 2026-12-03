"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/cn";

export function PlatformHeader({ adminName }: { adminName: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/platform/logout", { method: "POST" });
    router.push("/platform/login");
    router.refresh();
  }

  const link = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      className={cn("rounded-lg px-3 py-1.5 text-sm font-medium", active ? "bg-accent-soft text-accent" : "text-muted hover:text-foreground")}
    >
      {label}
    </Link>
  );

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <span className="flex items-center gap-2 font-bold">
          <ShieldCheck size={18} className="text-accent" /> Savdo platformasi
        </span>
        <nav className="flex gap-1">
          {link("/platform", "Do'konlar", pathname === "/platform" || (pathname.startsWith("/platform/stores/") && pathname !== "/platform/stores/new"))}
          {link("/platform/billing", "To'lovlar", pathname === "/platform/billing")}
          {link("/platform/stores/new", "Yangi do'kon", pathname === "/platform/stores/new")}
        </nav>
        <span className="ml-auto text-sm text-muted">{adminName}</span>
        <button onClick={logout} className="flex items-center gap-1 text-sm text-muted hover:text-foreground" type="button">
          <LogOut size={16} /> Chiqish
        </button>
      </div>
    </header>
  );
}
