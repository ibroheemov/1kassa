"use client";

import { useEffect, useRef } from "react";

// USB / Bluetooth barcode scanners act as a keyboard: they type the code very fast (a few milliseconds per
// character) and finish with Enter (some use Tab). A person never types like that, so a run of at least
// MIN_LENGTH characters with tiny gaps, closed by Enter or Tab, is a scan, whatever has focus.
const MAX_GAP_MS = 60;
const MIN_LENGTH = 4;
/** "110,25": typed fast into a quantity it is still an amount, as no barcode looks like this. */
const DECIMAL = /^\d+[.,]\d{1,3}$/;

type Options = {
  /** False while a dialog or drawer is open, so a scan never lands behind it. */
  enabled: boolean;
  /** An element the listener leaves alone: the search field already turns Enter into a scan itself. */
  ignore?: () => Element | null;
  /** Called with the scanned code. */
  onScan: (code: string) => void;
  /**
   * Plain-key shortcuts (like "/" and "m"). They run after a short wait, so the first character of a scan
   * can never trigger one, and the rest of the scan is not typed into the field the shortcut would focus.
   */
  shortcuts?: Record<string, () => void>;
};

function isTextField(target: EventTarget | null): target is HTMLInputElement | HTMLTextAreaElement {
  return (
    (target instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "reset"].includes(target.type)) ||
    target instanceof HTMLTextAreaElement
  );
}

export function useBarcodeScanner(options: Options) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    let buffer = "";
    let last = 0;
    let field: HTMLInputElement | HTMLTextAreaElement | null = null;
    let fieldValue = "";
    let timer: number | undefined;

    function reset() {
      buffer = "";
      field = null;
      fieldValue = "";
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
    }

    // The first characters of a scan may already have been typed into a focused field: put its text back.
    function restoreField() {
      if (!field) return;
      const proto = field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, fieldValue);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }

    function onKeyDown(event: KeyboardEvent) {
      const o = latest.current;
      if (!o.enabled || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Shift" || event.key === "CapsLock") return; // sent around capital letters
      const target = event.target;
      if (target instanceof HTMLSelectElement) return;
      const ignored = o.ignore?.();
      if (ignored && target === ignored) return;

      const now = performance.now();

      // End of a scan.
      if (event.key === "Enter" || event.key === "Tab") {
        const typedAmount = field?.dataset.quantity !== undefined && DECIMAL.test(buffer);
        if (buffer.length >= MIN_LENGTH && now - last <= MAX_GAP_MS && !typedAmount) {
          event.preventDefault();
          event.stopPropagation();
          const code = buffer;
          restoreField();
          reset();
          o.onScan(code);
          return;
        }
        reset();
        return;
      }

      // Any other non-character key (arrows, Backspace, Escape…) breaks a possible scan.
      if (event.key.length !== 1) {
        reset();
        return;
      }
      if (event.repeat) return;

      if (now - last > MAX_GAP_MS) reset();
      const first = buffer.length === 0;
      const editing = isTextField(target);
      if (first) {
        field = editing ? target : null;
        fieldValue = field ? field.value : "";
      }
      buffer += event.key;
      last = now;

      // A plain shortcut key waits to see whether more characters follow.
      if (first && !editing) {
        const run = o.shortcuts?.[event.key];
        if (run) {
          event.preventDefault();
          event.stopPropagation();
          timer = window.setTimeout(() => {
            timer = undefined;
            if (buffer.length === 1) {
              buffer = "";
              run();
            }
          }, MAX_GAP_MS + 20);
          return;
        }
      }

      // Clearly a burst now: keep the characters away from whatever has focus (a button, a field). Not from a quantity:
      // "2,5" typed fast would lose its last digit unseen, and a scan's characters are taken back out when it ends.
      if (editing && target.dataset.quantity !== undefined) return;
      if (buffer.length >= (editing ? 3 : 2)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      reset();
    };
  }, []);
}
