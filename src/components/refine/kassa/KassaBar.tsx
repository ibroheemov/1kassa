"use client";

import type { ReactNode } from "react";

export type KassaTab = "kassalar" | "smenalar" | "otkazmalar" | "smena-farqlari";

export const KASSA_TABS: [KassaTab, string][] = [
  ["kassalar", "Kassalar"],
  ["smenalar", "Smenalar"],
  ["otkazmalar", "O‘tkazmalar"],
  ["smena-farqlari", "Smena farqlari"],
];

export type KassaTabProps = { tab: KassaTab; onTab: (tab: KassaTab) => void };

/** The toolbar of the Kassa page: the section switch on the left, the section's action button on the right. */
export function KassaBar({
  tab,
  onTab,
  children,
}: KassaTabProps & { children?: ReactNode }) {
  return (
    <div className="tbl-bar sv-bar">
      <div className="seg" role="tablist" aria-label="Kassa bo‘limlari">
        {KASSA_TABS.map(([key, label]) => (
          <button
            type="button"
            key={key}
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? "is-active" : ""}
            onClick={() => onTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {children && <div className="kassa-bar-acts">{children}</div>}
    </div>
  );
}

/** Empty list in the Xodimlar look: a dashed outline filling the free space, a big icon and a grey message. */
export function KassaEmpty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="empty xd-empty">
      <svg className="xd-empty-outline" aria-hidden="true">
        <rect />
      </svg>
      {icon}
      <h4>{title}</h4>
      <p>{text}</p>
    </div>
  );
}
