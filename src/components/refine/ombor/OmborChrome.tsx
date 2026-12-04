"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { MoreHorizontal, Search, type LucideIcon } from "lucide-react";
import { HeroCardsIcon } from "../xodimlar/shared";
import "../sotuvlar.css";
import "../yetkazib.css";
import "../xodimlar/xodimlar.css";
import "./ombor-chrome.css";

/*
 * Shared page chrome for the Ombor subpages, in the Xodimlar look: hero cards that fold away (remembered per page on
 * this device), a toolbar of a full-width search, square icon buttons and the page's one primary button, a dashed
 * empty state and a "…" menu per row.
 */

const CARDS_EVENT = "savdo-ombor-cards";

function subscribeCards(onChange: () => void) {
  window.addEventListener(CARDS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CARDS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Whether this page's hero cards are folded away, and a toggle. Kept in localStorage under `key`. */
export function useCardsHidden(key: string): [boolean, () => void] {
  const storageKey = `savdo_ombor_cards_hidden:${key}`;
  const hidden = useSyncExternalStore(subscribeCards, () => localStorage.getItem(storageKey) === "1", () => false);
  const toggle = () => {
    localStorage.setItem(storageKey, hidden ? "0" : "1");
    window.dispatchEvent(new Event(CARDS_EVENT));
  };
  return [hidden, toggle];
}

/** The hero card row that folds up (same animation as Xodimlar). */
export function HeroRow({ id, hidden, children }: { id: string; hidden: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Animate only after the first paint, so a page that opens folded doesn't play the collapse.
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => ref.current?.setAttribute("data-ready", ""));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div ref={ref} id={id} className={`xd-kpis${hidden ? " is-hidden" : ""}`} inert={hidden}>
      <div className="xd-kpis-inner">
        <div className="sv-kpis">{children}</div>
      </div>
    </div>
  );
}

/** A 52px square toolbar button with a tooltip. */
export function ToolBtn({
  label,
  onClick,
  children,
  active,
  dot,
  expanded,
  controls,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
  dot?: boolean;
  expanded?: boolean;
  controls?: string;
}) {
  return (
    <button
      type="button"
      className={`xd-tool-btn${active ? " is-active" : ""}`}
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={controls}
    >
      {children}
      {dot && <span className="om-tool-dot" aria-hidden="true" />}
      <span className="xd-tool-tip" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}

/** Toolbar button that folds the hero cards away and back. */
export function CardsToggle({ hidden, onToggle, controls }: { hidden: boolean; onToggle: () => void; controls: string }) {
  return (
    <ToolBtn
      label={hidden ? "Kartalarni ko‘rsatish" : "Kartalarni yashirish"}
      onClick={onToggle}
      expanded={!hidden}
      controls={controls}
    >
      <HeroCardsIcon open={!hidden} size={42} />
    </ToolBtn>
  );
}

/** Full-width soft search in the toolbar. */
export function ToolSearch({
  value,
  onChange,
  placeholder,
  label,
  onEnter,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  onEnter?: () => void;
}) {
  return (
    <label className="control control-soft control-lg sv-search xd-search">
      <Search size={24} strokeWidth={1.6} aria-hidden="true" />
      <input
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && onEnter) {
            event.preventDefault();
            onEnter();
          } else if (event.key === "Escape") onChange("");
        }}
        aria-label={label}
      />
    </label>
  );
}

/** Dashed empty state with no buttons: the toolbar's primary button is the way forward. */
export function EmptyState({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div className="empty xd-empty">
      <svg className="xd-empty-outline" aria-hidden="true">
        <rect />
      </svg>
      <Icon className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />
      <h4>{title}</h4>
      <p>{text}</p>
    </div>
  );
}

export type RowMenuItem = {
  label: string;
  icon: LucideIcon;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
  disabled?: boolean;
  /** Draws a separator line above this item. */
  sep?: boolean;
};

const MENU_ITEM_HEIGHT = 40;

/** A row's "…" button and its menu (fixed-positioned, so the table scroller can't clip it). */
export function RowMenu({ label, items }: { label: string; items: (RowMenuItem | false | null | undefined)[] }) {
  const shown = items.filter(Boolean) as RowMenuItem[];
  const [pos, setPos] = useState<{ right: number; top?: number; bottom?: number } | null>(null);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [pos]);

  if (shown.length === 0) return null;

  return (
    <>
      <button
        type="button"
        className="row-act"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!pos}
        onClick={(event) => {
          event.stopPropagation();
          if (pos) {
            setPos(null);
            return;
          }
          const rect = event.currentTarget.getBoundingClientRect();
          const right = window.innerWidth - rect.right;
          const below = window.innerHeight - rect.bottom;
          const height = shown.length * MENU_ITEM_HEIGHT + 16;
          setPos(
            below >= height || below >= rect.top
              ? { top: rect.bottom + 4, right }
              : { bottom: window.innerHeight - rect.top + 4, right },
          );
        }}
      >
        <MoreHorizontal className="ic" size={18} />
      </button>
      {pos && (
        <div
          className="menu xd-menu"
          role="menu"
          style={{ top: pos.top, bottom: pos.bottom, right: pos.right }}
          onClick={(event) => event.stopPropagation()}
        >
          {shown.map((item) => {
            const Icon = item.icon;
            const body = (
              <>
                <Icon className="ic" size={16} />
                {item.label}
              </>
            );
            const cls = `menu-item${item.danger ? " is-danger" : ""}`;
            return (
              <div key={item.label} style={{ display: "contents" }}>
                {item.sep && <div className="menu-sep" />}
                {item.href ? (
                  <Link role="menuitem" className={cls} href={item.href} onClick={() => setPos(null)}>
                    {body}
                  </Link>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    className={cls}
                    disabled={item.disabled}
                    onClick={() => {
                      setPos(null);
                      item.onClick?.();
                    }}
                  >
                    {body}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/** A toolbar menu button ("…" or any icon) that drops a menu below it. */
export function ToolMenu({ label, icon, items }: { label: string; icon: ReactNode; items: (RowMenuItem | false | null | undefined)[] }) {
  const shown = items.filter(Boolean) as RowMenuItem[];
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (shown.length === 0) return null;

  return (
    <div className="om-tool-menu" ref={wrapRef}>
      <ToolBtn label={label} onClick={() => setOpen((v) => !v)} expanded={open} active={open}>
        {icon}
      </ToolBtn>
      {open && (
        <div className="menu om-tool-pop" role="menu">
          {shown.map((item) => {
            const Icon = item.icon;
            const cls = `menu-item${item.danger ? " is-danger" : ""}`;
            return (
              <div key={item.label} style={{ display: "contents" }}>
                {item.sep && <div className="menu-sep" />}
                {item.href ? (
                  <Link role="menuitem" className={cls} href={item.href} onClick={() => setOpen(false)}>
                    <Icon className="ic" size={16} />
                    {item.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    className={cls}
                    disabled={item.disabled}
                    onClick={() => {
                      setOpen(false);
                      item.onClick?.();
                    }}
                  >
                    <Icon className="ic" size={16} />
                    {item.label}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
