"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";

/**
 * The app's select: a soft field with an icon, opening a list drawn like the customer search's. Use it instead of a
 * native <select>.
 */
export function ListSelect({
  value,
  onChange,
  options,
  icon: Icon,
  label,
  ariaLabel,
  large,
}: {
  value: string;
  onChange: (id: string) => void;
  options: { id: string; name: string; lead?: ReactNode }[];
  icon: LucideIcon;
  /** Written before the chosen name, e.g. "Sotuvchi:". */
  label?: string;
  ariaLabel: string;
  large?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = options.find((option) => option.id === value) ?? options[0];

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  // The sale screen's own arrow, Enter and Escape shortcuts must not act while the list is in use.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter" || event.key === " ") return event.stopPropagation();
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      return close();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    event.stopPropagation();
    if (!open) return setOpen(true);
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]')];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = at < 0 ? 0 : (at + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }

  return (
    <div
      className="figma-seller"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={`figma-seller-select control ${large ? "control-lg" : "control-sm"}`}
        aria-haspopup="listbox"
        aria-label={`${ariaLabel}: ${selected?.name ?? ""}`}
        aria-expanded={open}
        // Safari does not focus a clicked button, and without focus there is no blur to close the list.
        onClick={(event) => {
          event.currentTarget.focus();
          setOpen((was) => !was);
        }}
      >
        <Icon className="ic" size={18} aria-hidden="true" />
        {label && <span className="addon">{label}</span>}
        <span className="figma-seller-name rf-ellipsis">{selected?.name}</span>
        <ChevronDown className="ic" size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="figma-customer-results menu" role="listbox" aria-label={ariaLabel}>
          {options.map((option) => (
            <button
              type="button"
              role="option"
              aria-selected={option.id === selected?.id}
              key={option.id}
              className="menu-item"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange(option.id);
                close();
              }}
            >
              {option.lead}
              <span className="rf-ellipsis">{option.name}</span>
              {option.id === selected?.id && (
                <span className="end">
                  <Check size={16} aria-hidden="true" />
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
