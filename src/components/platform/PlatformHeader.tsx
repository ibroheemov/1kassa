"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { KassaLogo } from "@/components/refine/KassaMark";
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
    <Link href={href} className={cn("tab", active && "is-active")} aria-current={active ? "page" : undefined}>
      {label}
    </Link>
  );

  return (
    <header className="topbar pf-top">
      <Link href="/platform" className="pf-brand" aria-label="1kassa platforma">
        <KassaLogo size={30} />
        <small>Platforma</small>
      </Link>
      <nav className="tabs tabs-pill" aria-label="Platforma bo‘limlari">
        {link("/platform", "Do‘konlar", pathname === "/platform" || (pathname.startsWith("/platform/stores/") && pathname !== "/platform/stores/new"))}
        {link("/platform/billing", "To‘lovlar", pathname === "/platform/billing")}
        {link("/platform/stores/new", "Yangi do‘kon", pathname === "/platform/stores/new")}
      </nav>
      <span className="grow" />
      <span className="hdr-user">
        <span>
          <b>{adminName}</b>
          <small>Platforma administratori</small>
        </span>
      </span>
      <button onClick={logout} className="btn btn-ghost btn-sm" type="button">
        <LogOut size={16} /> Chiqish
      </button>
    </header>
  );
}
