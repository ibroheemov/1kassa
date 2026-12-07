"use client";

import { Moon, Sun } from "lucide-react";
import { setDarkTheme, useDarkTheme } from "@/lib/theme";

// Same data-theme attribute and savdo_theme key the dashboard's RefineShell toggle uses, so a
// preference set here or in the admin carries over either way.
export function ThemeToggle({ className }: { className?: string }) {
  const dark = useDarkTheme();
  return (
    <button
      type="button"
      onClick={() => setDarkTheme(!dark)}
      aria-pressed={dark}
      aria-label={dark ? "Yorug‘ rejimga o‘tish" : "Qorong‘i rejimga o‘tish"}
      title={dark ? "Yorug‘ rejimga o‘tish" : "Qorong‘i rejimga o‘tish"}
      className={className}
    >
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
