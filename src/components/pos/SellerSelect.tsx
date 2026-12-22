"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, User } from "lucide-react";

/** The sale's seller, picked from a list drawn like the customer search's. */
export function SellerSelect({
  value,
  onChange,
  defaultName,
  employees = [],
  large,
  tone,
  initials,
}: {
  value: string;
  onChange: (id: string) => void;
  /** Shown while no seller is picked: the account's owner. */
  defaultName: string;
  employees?: { id: string; name: string }[];
  large?: boolean;
  tone: (id: string) => string;
  initials: (name: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = [{ id: "", name: defaultName }, ...employees];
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
        className={`figma-seller-select control control-soft ${large ? "control-lg" : "control-sm"}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        // Safari does not focus a clicked button, and without focus there is no blur to close the list.
        onClick={(event) => {
          event.currentTarget.focus();
          setOpen((was) => !was);
        }}
      >
        <User className="ic" size={18} aria-hidden="true" />
        <span className="addon">Sotuvchi:</span>
        <span className="figma-seller-name rf-ellipsis">{selected.name}</span>
        <ChevronDown className="ic" size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="figma-customer-results menu" role="listbox" aria-label="Sotuvchilar">
          {options.map((option) => (
            <button
              type="button"
              role="option"
              aria-selected={option.id === selected.id}
              key={option.id}
              className="menu-item"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange(option.id);
                close();
              }}
            >
              <span className={`av av-xs ${option.id ? tone(option.id) : "av-6"}`} aria-hidden="true">
                {initials(option.name)}
              </span>
              <span className="rf-ellipsis">{option.name}</span>
              {option.id === selected.id && (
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
