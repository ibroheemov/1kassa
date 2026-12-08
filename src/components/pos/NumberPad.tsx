"use client";

import { useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";
import "./number-pad.css";

// An on-screen number keyboard for tills that have only a touch screen. It appears by itself while a number or phone
// field has the focus and types into that field, so the screens it serves stay as they are. A real keyboard keeps
// working alongside it.

const WIDTH = 296;
const HEIGHT = 296;
const GAP = 12;

function isNumberField(target: EventTarget | null): target is HTMLInputElement {
  if (!(target instanceof HTMLInputElement) || target.readOnly || target.disabled) return false;
  // `data-pad` keeps the field's own keyboard type while the pad has switched the device's keyboard off.
  const mode = target.dataset.pad ?? target.inputMode;
  return target.type === "number" || target.type === "tel" || mode === "numeric" || mode === "decimal";
}

const takesPoint = (field: HTMLInputElement) => field.type === "number" || (field.dataset.pad ?? field.inputMode) === "decimal";

/** Beside the field when there is room, else under or over it, so the field being typed into stays in view. */
function place(field: HTMLInputElement) {
  const box = field.getBoundingClientRect();
  const { innerWidth, innerHeight } = window;
  if (innerWidth < 560) return null; // a phone: docked to the bottom by the stylesheet
  const clamp = (value: number, max: number) => Math.max(GAP, Math.min(value, max - GAP));
  // A cart row's sum keeps its row readable. Everything else gets the pad at its side: outside the whole payment panel
  // for a field in it, so the other amounts there stay visible.
  const edge = field.closest(".figma-checkout")?.getBoundingClientRect().left ?? box.left - GAP * 2;
  if (!field.closest(".figma-cart-row") && edge - WIDTH - GAP >= 0) {
    return { left: edge - WIDTH - GAP, top: clamp(box.top + box.height / 2 - HEIGHT / 2, innerHeight - HEIGHT) };
  }
  const top = box.bottom + GAP + HEIGHT <= innerHeight ? box.bottom + GAP : box.top - GAP - HEIGHT;
  return { left: clamp(box.right - WIDTH, innerWidth - WIDTH), top: clamp(top, innerHeight - HEIGHT) };
}

export function NumberPad() {
  const [open, setOpen] = useState<{ field: HTMLInputElement; at: { left: number; top: number } | null } | null>(null);
  // The first key replaces what the field held; later ones add to it.
  const fresh = useRef(true);
  // What has been typed, which a field may not show yet (a trailing point, or a zero it displays as empty).
  const typed = useRef("");

  useEffect(() => {
    function show(field: HTMLInputElement) {
      if (field.dataset.pad === undefined) field.dataset.pad = field.inputMode;
      field.inputMode = "none"; // no second, system keyboard on a tablet
      fresh.current = true;
      typed.current = "";
      setOpen({ field, at: place(field) });
    }
    function release(field: HTMLInputElement) {
      if (field.dataset.pad === undefined) return;
      field.inputMode = field.dataset.pad as HTMLInputElement["inputMode"];
      delete field.dataset.pad;
    }
    function onFocusIn(event: FocusEvent) {
      if (isNumberField(event.target)) show(event.target);
    }
    function onFocusOut(event: FocusEvent) {
      if (!(event.target instanceof HTMLInputElement) || event.target.dataset.pad === undefined) return;
      release(event.target);
      // Moving straight to another number field reopens it in the same tick.
      window.setTimeout(() => setOpen((current) => (current && current.field !== document.activeElement ? null : current)), 0);
    }
    const move = () => setOpen((current) => (current?.field.isConnected ? { ...current, at: place(current.field) } : null));

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    window.addEventListener("resize", move);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("resize", move);
    };
  }, []);

  if (!open) return null;
  const { field, at } = open;

  /** Writes through the native setter and an input event, so the field's own React handler takes it as typing. */
  function write(value: string) {
    typed.current = value;
    // A number field refuses "12." outright; the point goes in with the next digit.
    if (field.type === "number" && value.endsWith(".")) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }

  /** What the next key adds to. */
  function current() {
    const plain = (text: string) => (field.type === "tel" ? text : text.replace(/,/g, ""));
    const shown = plain(field.value);
    // Typed on a real keyboard since the last tap: take the field's text.
    if (field.type !== "tel" && typed.current && Number(shown || 0) === Number(typed.current)) return typed.current;
    return shown;
  }

  function press(key: string) {
    // A phone number is added to, never replaced: it usually starts with the country code already.
    const base = fresh.current && field.type !== "tel" ? "" : current();
    fresh.current = false;
    if (key === ".") {
      if (!base.includes(".")) write(`${base || "0"}.`);
      return;
    }
    const next = base === "0" && field.type !== "tel" ? key.replace(/^0+(?=\d)/, "") : base + key;
    write(field.maxLength > 0 ? next.slice(0, field.maxLength) : next);
  }

  function erase() {
    const base = current();
    fresh.current = false;
    write(base.slice(0, -1));
  }

  const digit = (key: string) => (
    <button key={key} type="button" onClick={() => press(key)}>
      {key}
    </button>
  );

  return (
    <div
      className="num-pad"
      role="group"
      aria-label="Raqamli klaviatura"
      style={at ? { left: at.left, top: at.top } : undefined}
      // A tap must not take the focus from the field being typed into.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
    >
      {["7", "8", "9"].map(digit)}
      <button type="button" className="is-tool" onClick={erase} aria-label="Bittasini o‘chirish">
        <Delete size={24} aria-hidden="true" />
      </button>
      {["4", "5", "6"].map(digit)}
      <button
        type="button"
        className="is-tool"
        onClick={() => {
          fresh.current = false;
          write("");
        }}
        aria-label="Tozalash"
      >
        C
      </button>
      {["1", "2", "3"].map(digit)}
      <button type="button" className="is-done" onClick={() => field.blur()}>
        OK
      </button>
      {digit("000")}
      {digit("0")}
      <button type="button" onClick={() => press(".")} disabled={!takesPoint(field)} aria-label="Nuqta">
        .
      </button>
    </div>
  );
}
