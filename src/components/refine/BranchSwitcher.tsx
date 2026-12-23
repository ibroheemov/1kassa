"use client";

import { tr } from "@/lib/i18n/runtime";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, ChevronDown } from "lucide-react";

export type SwitcherBranch = { id: string; name: string; isMain: boolean };

/** Sidebar branch picker for admins: one branch at a time, or "Barcha filiallar" for read-only totals. */
export function BranchSwitcher({ branches, activeId }: { branches: SwitcherBranch[]; activeId: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(activeId ?? "all");
  const [busy, setBusy] = useState(false);
  const label = value === "all" ? "Barcha filiallar" : branches.find((b) => b.id === value)?.name ?? "Filial";

  async function pick(next: string) {
    const previous = value;
    setValue(next);
    setBusy(true);
    const res = await fetch("/api/branches/active", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branchId: next }),
    });
    setBusy(false);
    if (!res.ok) {
      setValue(previous);
      // The shell has no toast host; a failed switch is rare enough for a plain alert.
      window.alert(tr((await res.json().catch(() => null))?.error ?? "Filialni almashtirib bo‘lmadi"));
      return;
    }
    router.refresh();
  }

  return (
    <label className="sb-item rf-branch-switch" title={`Filial: ${label}`}>
      <Building2 className="ic" size={20} />
      <span className="hide-c rf-branch-switch-body">
        <small>Filial</small>
        <b className="rf-ellipsis">{label}</b>
      </span>
      <ChevronDown className="ic hide-c" size={16} />
      <select aria-label="Filialni tanlash" value={value} disabled={busy} onChange={(event) => pick(event.target.value)}>
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
            {branch.isMain ? " (asosiy)" : ""}
          </option>
        ))}
        <option value="all">Barcha filiallar</option>
      </select>
    </label>
  );
}
