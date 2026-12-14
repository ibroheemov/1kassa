"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, GripVertical, Plus, Trash2, X } from "lucide-react";
import { isBuiltInPaymentMethod } from "@/lib/paymentMethods";
import "./sale-drafts.css";
import "./payment-methods.css";

const RESERVED = ["qarz", "nasiya", "aralash"];
const MAX_LENGTH = 24;

export type PaymentMethodsState = {
  /** Every method in display order (built-in and custom). */
  order: string[];
  /** Custom methods only, in the same relative order. */
  custom: string[];
  deferred: Record<string, boolean>;
};

type PaymentMethodsDrawerProps = {
  open: boolean;
  onClose: () => void;
  /** All methods in display order. */
  methods: string[];
  deferred: Record<string, boolean>;
  /** Persists the new state; throws a user-facing Error when it fails. */
  onSave: (next: PaymentMethodsState) => Promise<void>;
  /** Called right before a method is deleted, so the sale in progress can drop it. */
  onRemoved: (name: string) => void;
};

// Mounted only while open, so the list starts from the saved state and the key handler lives just as long.
export function PaymentMethodsDrawer({ open, ...rest }: PaymentMethodsDrawerProps) {
  return open ? <PaymentMethodsBody {...rest} /> : null;
}

function PaymentMethodsBody({ onClose, methods, deferred: initialDeferred, onSave, onRemoved }: Omit<PaymentMethodsDrawerProps, "open">) {
  const [items, setItems] = useState(methods);
  const [deferred, setDeferred] = useState(initialDeferred);
  const [name, setName] = useState("");
  const [addError, setAddError] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  // Saves run one after another so the last change always wins.
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onCloseRef.current();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  function commit(nextItems: string[], nextDeferred: Record<string, boolean>) {
    const previous = { items, deferred };
    setItems(nextItems);
    setDeferred(nextDeferred);
    setError("");
    setStatus("saving");
    const next: PaymentMethodsState = {
      order: nextItems,
      custom: nextItems.filter((item) => !isBuiltInPaymentMethod(item)),
      deferred: nextDeferred,
    };
    queueRef.current = queueRef.current
      .then(() => onSave(next))
      .then(() => setStatus("saved"))
      .catch((err: unknown) => {
        setItems(previous.items);
        setDeferred(previous.deferred);
        setError(err instanceof Error ? err.message : "Saqlab bo‘lmadi");
        setStatus("idle");
      });
  }

  function add() {
    const value = name.trim();
    if (!value) {
      setAddError("To‘lov usuli nomini kiriting");
      return;
    }
    const lower = value.toLowerCase();
    if (RESERVED.includes(lower) || items.some((item) => item.toLowerCase() === lower)) {
      setAddError("Bunday to‘lov usuli allaqachon bor");
      return;
    }
    setName("");
    setAddError("");
    commit([...items, value], deferred);
  }

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    commit(next, deferred);
  }

  function toggleDeferred(target: string, on: boolean) {
    const nextDeferred = { ...deferred };
    if (on) nextDeferred[target] = true;
    else delete nextDeferred[target];
    commit(items, nextDeferred);
  }

  function remove(target: string) {
    onRemoved(target);
    const nextDeferred = { ...deferred };
    delete nextDeferred[target];
    setConfirming(null);
    commit(
      items.filter((item) => item !== target),
      nextDeferred
    );
  }

  return (
    <div className="sd-overlay" role="presentation" onMouseDown={onClose}>
      <aside
        className="sd-drawer sd-drawer-narrow"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pm-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="sd-head">
          <div>
            <h2 id="pm-title">To‘lov usullari</h2>
            {status !== "idle" && (
              <p className="sd-sub pm-status" role="status">
                {status === "saving" ? "Saqlanmoqda…" : "Saqlandi"}
                {status === "saved" && <Check className="ic" size={14} aria-hidden="true" />}
              </p>
            )}
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Yopish">
            <X className="ic" size={18} />
          </button>
        </header>

        <div className="sd-body nc-form">
          <form
            className="field"
            onSubmit={(event) => {
              event.preventDefault();
              add();
            }}
          >
            <label className="label" htmlFor="pm-name">
              Yangi to‘lov usuli
            </label>
            <div className="pm-add">
              <input
                id="pm-name"
                className={`control control-soft control-lg nc-input${addError ? " is-error" : ""}`}
                value={name}
                maxLength={MAX_LENGTH}
                onChange={(event) => {
                  setName(event.target.value);
                  if (addError) setAddError("");
                }}
                placeholder="Masalan, Click, Payme, Uzum"
                autoComplete="off"
                aria-invalid={!!addError}
              />
              <button type="submit" className="btn btn-primary btn-lg">
                <Plus className="ic" size={18} />
                Qo‘shish
              </button>
            </div>
            {addError && <p className="nc-error">{addError}</p>}
          </form>

          {error && <p className="nc-error">{error}</p>}

          <ul className="pm-list" aria-label="To‘lov usullari ro‘yxati">
            {items.map((item, index) => {
              const builtIn = isBuiltInPaymentMethod(item);
              if (confirming === item) {
                return (
                  <li key={item} className="pm-row pm-confirm">
                    <span>
                      <b>{item}</b> o‘chirilsinmi?
                    </span>
                    <div className="pm-confirm-actions">
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirming(null)}>
                        Bekor qilish
                      </button>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(item)}>
                        O‘chirish
                      </button>
                    </div>
                  </li>
                );
              }
              return (
                <li
                  key={item}
                  className={`pm-row${dragIndex === index ? " is-dragging" : ""}${overIndex === index && dragIndex !== index ? " is-over" : ""}`}
                  draggable
                  onDragStart={(event) => {
                    setDragIndex(index);
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", item);
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setOverIndex(index);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragIndex !== null) move(dragIndex, index);
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                >
                  <GripVertical className="ic pm-grip" size={18} aria-hidden="true" />
                  <div className="pm-info">
                    <b className="rf-ellipsis">{item}</b>
                    {builtIn && <span className="badge badge-sm badge-outline">Standart</span>}
                    {!builtIn && (
                      <label className="check pm-deferred" title="Pulni do‘konga keyinroq boshqa tashkilot to‘laydi">
                        <input type="checkbox" checked={item in deferred} onChange={(event) => toggleDeferred(item, event.target.checked)} />
                        <span className="box">
                          <Check className="ic" size={14} strokeWidth={3} />
                        </span>
                        Kechiktirilgan (uchinchi tomon)
                      </label>
                    )}
                  </div>
                  <div className="pm-actions">
                    <button
                      type="button"
                      className="row-act"
                      onClick={() => move(index, index - 1)}
                      disabled={index === 0}
                      aria-label={`${item}ni yuqoriga`}
                      title="Yuqoriga"
                    >
                      <ChevronUp className="ic" size={16} />
                    </button>
                    <button
                      type="button"
                      className="row-act"
                      onClick={() => move(index, index + 1)}
                      disabled={index === items.length - 1}
                      aria-label={`${item}ni pastga`}
                      title="Pastga"
                    >
                      <ChevronDown className="ic" size={16} />
                    </button>
                    {!builtIn && (
                      <button
                        type="button"
                        className="row-act pm-delete"
                        onClick={() => setConfirming(item)}
                        aria-label={`${item}ni o‘chirish`}
                        title="O‘chirish"
                      >
                        <Trash2 className="ic" size={16} />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>
    </div>
  );
}
