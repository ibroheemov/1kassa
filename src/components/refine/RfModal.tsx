"use client";

import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";
import { ChevronDown, X } from "lucide-react";
import "./rf-modal.css";

// Escape closes only the top-most open modal (product form -> "Yangi kategoriya" etc.).
const openStack: string[] = [];

/**
 * Refine Design System modal: overlay + .modal with header (icon tile, title, description),
 * scrollable body and footer. `nested` puts it above another RfModal.
 * Old design camera/scanner overlays (z-50) still open above both levels.
 */
export function RfModal({
  open,
  onClose,
  title,
  description,
  icon,
  iconTone,
  width = 520,
  className,
  nested = false,
  busy = false,
  footer,
  onSubmit,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  iconTone?: "success" | "warning" | "danger" | "info";
  width?: number;
  /** Extra class on the .modal, e.g. "rfm-xl" for the roomy form sizing. */
  className?: string;
  nested?: boolean;
  /** While true, clicking the overlay or pressing Escape does not close the modal. */
  busy?: boolean;
  footer?: ReactNode;
  /** Renders the modal as a <form>, so Enter in a field submits it. */
  onSubmit?: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const titleId = `${id}-title`;
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    if (!open) return;
    openStack.push(id);
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || openStack[openStack.length - 1] !== id) return;
      event.stopPropagation();
      if (!busyRef.current) closeRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const index = openStack.lastIndexOf(id);
      if (index >= 0) openStack.splice(index, 1);
    };
  }, [open, id]);

  if (!open) return null;

  const content = (
    <>
      <div className="modal-h">
        {icon && <span className={`ic-tile${iconTone ? ` ${iconTone}` : ""}`}>{icon}</span>}
        <div className="rfm-h-text">
          <h3 id={titleId}>{title}</h3>
          {description && <p>{description}</p>}
        </div>
        <button type="button" className="x-btn" onClick={onClose} disabled={busy} aria-label="Yopish">
          <X className="ic" size={18} />
        </button>
      </div>
      <div className="modal-b">{children}</div>
      {footer && <div className="modal-f">{footer}</div>}
    </>
  );

  const shared = {
    className: `modal rfm-modal${className ? ` ${className}` : ""}`,
    role: "dialog",
    "aria-modal": true,
    "aria-labelledby": titleId,
    style: { maxWidth: width },
    onClick: (event: React.MouseEvent) => event.stopPropagation(),
  } as const;

  return (
    <div className={`rfm-overlay${nested ? " is-nested" : ""}`} onClick={() => !busy && onClose()}>
      {onSubmit ? (
        <form
          {...shared}
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          {content}
        </form>
      ) : (
        <div {...shared}>{content}</div>
      )}
    </div>
  );
}

/** .field wrapper. Use `group` when the field holds buttons (a <label> would forward clicks to them). */
export function RfField({
  label,
  required,
  optional,
  help,
  error,
  group,
  children,
}: {
  label: ReactNode;
  required?: boolean;
  optional?: boolean;
  help?: ReactNode;
  error?: ReactNode;
  group?: boolean;
  children: ReactNode;
}) {
  const inner = (
    <>
      <span className="label">
        {label}
        {required && <span className="req">*</span>}
        {optional && <span className="opt">(ixtiyoriy)</span>}
      </span>
      {children}
      {error ? (
        <span className="help is-error" role="alert">
          {error}
        </span>
      ) : (
        help && <span className="help">{help}</span>
      )}
    </>
  );
  return group ? (
    <div className="field" role="group">
      {inner}
    </div>
  ) : (
    <label className="field">{inner}</label>
  );
}

/** Native <select> styled as a Refine .control with a chevron. */
export function RfSelect({
  value,
  onChange,
  children,
  size,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  size?: "sm" | "lg";
  ariaLabel?: string;
}) {
  return (
    <span className={`control rfm-select${size ? ` control-${size}` : ""}`}>
      <select value={value} onChange={(event) => onChange(event.target.value)} aria-label={ariaLabel}>
        {children}
      </select>
      <ChevronDown className="ic" size={16} />
    </span>
  );
}

/** Full-width segmented control (So'm / Dollar, Naqd / Karta / Nasiya). */
export function RfSegment<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (value: T) => void;
  options: [T, string][];
  ariaLabel?: string;
}) {
  return (
    <div className="seg rfm-seg" role="radiogroup" aria-label={ariaLabel}>
      {options.map(([key, label]) => (
        <button
          type="button"
          key={key}
          role="radio"
          aria-checked={value === key}
          className={value === key ? "is-active" : ""}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Optional group that starts closed: a title row with "ixtiyoriy" or "N ta to'ldirilgan", opens to show its fields. */
export function RfCollapse({
  title,
  count = 0,
  open,
  onToggle,
  children,
}: {
  title: ReactNode;
  count?: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className={`rfm-collapse${open ? " is-open" : ""}`}>
      <button type="button" className="rfm-collapse-h" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <b className="rfm-collapse-t">{title}</b>
        {count > 0 ? (
          <span className="badge badge-sm badge-primary">{count} ta to‘ldirilgan</span>
        ) : (
          <span className="rfm-collapse-opt">ixtiyoriy</span>
        )}
        <ChevronDown className="ic rfm-chev" size={18} aria-hidden="true" />
      </button>
      {open && (
        <div className="rfm-collapse-b" id={id}>
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * Right-hand drawer with the same Escape and busy behaviour as RfModal (and the same openStack, so a nested
 * RfModal opened from inside it closes first). Renders as a <form> when `onSubmit` is given.
 */
export function RfDrawer({
  onClose,
  title,
  width = 640,
  className,
  busy = false,
  footer,
  onSubmit,
  children,
}: {
  onClose: () => void;
  title: ReactNode;
  width?: number;
  className?: string;
  busy?: boolean;
  footer?: ReactNode;
  onSubmit?: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const titleId = `${id}-title`;
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    openStack.push(id);
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || openStack[openStack.length - 1] !== id) return;
      event.stopPropagation();
      if (!busyRef.current) closeRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const index = openStack.lastIndexOf(id);
      if (index >= 0) openStack.splice(index, 1);
    };
  }, [id]);

  const content = (
    <>
      <div className="drawer-h">
        <div className="sv-drawer-title">
          <b id={titleId}>{title}</b>
        </div>
        <button type="button" className="x-btn" onClick={onClose} disabled={busy} aria-label="Yopish">
          <X className="ic" size={18} />
        </button>
      </div>
      <div className="drawer-b">{children}</div>
      {footer && <div className="drawer-f rfm-drawer-f">{footer}</div>}
    </>
  );

  const shared = {
    className: `drawer rfm-drawer${className ? ` ${className}` : ""}`,
    role: "dialog",
    "aria-modal": true,
    "aria-labelledby": titleId,
    style: { width },
    onClick: (event: React.MouseEvent) => event.stopPropagation(),
  } as const;

  return (
    <div className="rfm-drawer-overlay" onClick={() => !busy && onClose()}>
      {onSubmit ? (
        <form
          {...shared}
          noValidate
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          {content}
        </form>
      ) : (
        <aside {...shared}>{content}</aside>
      )}
    </div>
  );
}
