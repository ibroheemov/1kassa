"use client";

import { useEffect, useState } from "react";
import { Menu, LogOut } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { ThemeToggle } from "./ThemeToggle";
import { useRouter, usePathname } from "next/navigation";
import { pageTitles } from "@/lib/page-titles";
import { DeliveryBell, DeliveryReminders } from "@/components/orders/DeliveryReminders";

export function AdminShell({
  storeName,
  userName,
  restricted = false,
  children,
}: {
  storeName: string;
  userName: string;
  /** Employee accounts only see the Kassa page. */
  restricted?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const page = pageTitles[pathname];

  // Remember the desktop collapsed state between visits (read after mount to keep SSR markup stable).
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("admin-sidebar-collapsed") === "1");
    } catch {
      /* storage unavailable */
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((value) => {
      const next = !value;
      try {
        localStorage.setItem("admin-sidebar-collapsed", next ? "1" : "0");
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }

  // New design pages bring their own layout (Kassa: Figma rail, others: Refine shell).
  if (pathname.startsWith("/admin/yangi-dizayn")) {
    return <>{children}</>;
  }

  async function logout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { redirect?: string };
    router.push(data.redirect ?? "/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar
        restricted={restricted}
        storeName={storeName}
        open={open}
        onClose={() => setOpen(false)}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/80 px-4 backdrop-blur lg:px-6">
          <button
            className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-foreground lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Menyu"
          >
            <Menu size={18} />
          </button>
          <div className="min-w-0 flex-1">
            {page && (
              <>
                <h1 className="truncate text-base font-bold leading-tight">{page.title}</h1>
                <p className="hidden truncate text-xs text-muted sm:block">{page.subtitle}</p>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!restricted && <DeliveryBell />}
            <ThemeToggle />
            <div className="hidden items-center gap-2 rounded-full bg-surface-muted py-1 pl-1 pr-3 sm:flex">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                {userName.slice(0, 1).toUpperCase()}
              </span>
              <span className="text-sm font-medium">{userName}</span>
            </div>
            <button
              onClick={logout}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-foreground hover:text-danger"
              aria-label="Chiqish"
              title="Chiqish"
            >
              <LogOut size={16} />
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-6">{children}</main>
        {!restricted && <DeliveryReminders />}
      </div>
    </div>
  );
}
