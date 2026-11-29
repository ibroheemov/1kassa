"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { formatUzLocalInput, isValidUzPhone } from "@/lib/phone";
import "./sale-drafts.css";

type NewCustomerDrawerProps = {
  open: boolean;
  /** Closes the drawer and keeps whatever was typed (the new client is saved together with the sale). */
  onClose: () => void;
  /** Throws the typed values away and goes back to picking an existing client. */
  onCancel: () => void;
  name: string;
  phone: string;
  address: string;
  note: string;
  setName: (value: string) => void;
  setPhone: (value: string) => void;
  setAddress: (value: string) => void;
  setNote: (value: string) => void;
};

// Mounted only while open, so it focuses the first field and listens for Escape just while it is on screen.
export function NewCustomerDrawer({ open, ...rest }: NewCustomerDrawerProps) {
  return open ? <NewCustomerDrawerBody {...rest} /> : null;
}

function NewCustomerDrawerBody({
  onClose,
  onCancel,
  name,
  phone,
  address,
  note,
  setName,
  setPhone,
  setAddress,
  setNote,
}: Omit<NewCustomerDrawerProps, "open">) {
  const nameRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Focus the name field only once, when the drawer opens (not on every keystroke).
  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onCloseRef.current();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // The phone error waits until the field is left or a save is attempted, not while typing.
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneValid = isValidUzPhone(phone);
  const showPhoneError = phoneTouched && !phoneValid;

  return (
    <div className="sd-overlay" role="presentation" onMouseDown={onClose}>
      <aside
        className="sd-drawer sd-drawer-narrow"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nc-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="sd-head">
          <h2 id="nc-title">Yangi mijoz</h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Yopish">
            <X className="ic" size={18} />
          </button>
        </header>

        <form
          className="sd-body nc-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) {
              nameRef.current?.focus();
              setPhoneTouched(true);
              return;
            }
            if (!phoneValid) {
              setPhoneTouched(true);
              document.getElementById("nc-phone")?.focus();
              return;
            }
            onClose();
          }}
        >
          <div className="field">
            <label className="label" htmlFor="nc-name">
              Ism familiya <span className="req">*</span>
            </label>
            <input
              id="nc-name"
              ref={nameRef}
              className="control control-soft control-lg nc-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Masalan, Aziz Karimov"
              autoComplete="off"
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="nc-phone">
              Telefon raqami <span className="req">*</span>
            </label>
            <div className={`control control-soft control-lg nc-input nc-phone${showPhoneError ? " is-invalid" : ""}`}>
              <span className="nc-prefix" aria-hidden="true">+998</span>
              <input
                id="nc-phone"
                type="tel"
                inputMode="tel"
                value={phone.replace(/^\+998\s?/, "")}
                onChange={(event) => setPhone(formatUzLocalInput(event.target.value))}
                onBlur={() => setPhoneTouched(true)}
                placeholder="90 123 45 67"
                maxLength={14}
                autoComplete="off"
                aria-invalid={showPhoneError}
                aria-describedby={showPhoneError ? "nc-phone-error" : undefined}
              />
            </div>
            {showPhoneError && (
              <p id="nc-phone-error" className="nc-error">
                Telefon raqamini to‘liq kiriting: +998 XX XXX XX XX
              </p>
            )}
          </div>

          <div className="field">
            <label className="label" htmlFor="nc-address">
              MFY (Manzil) <span className="opt">ixtiyoriy</span>
            </label>
            <input
              id="nc-address"
              className="control control-soft control-lg nc-input"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Mahalla, ko‘cha, uy"
              autoComplete="off"
            />
          </div>

          <div className="field">
            <label className="label" htmlFor="nc-note">
              Izoh <span className="opt">ixtiyoriy</span>
            </label>
            <textarea
              id="nc-note"
              className="control control-soft sd-note nc-note"
              rows={4}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Mijoz haqida qo‘shimcha ma’lumot"
            />
          </div>

          <p className="muted sd-hint">Yangi mijoz sotuv bilan birga saqlanadi.</p>

          <div className="nc-actions">
            <button type="button" className="btn btn-secondary btn-lg" onClick={onCancel}>
              Bekor qilish
            </button>
            <button type="submit" className="btn btn-primary btn-lg">
              Qo‘shish
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
