"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock, Lock, Search, TriangleAlert } from "lucide-react";
import { formatSom } from "@/lib/format";
import type { CurrentShift } from "@/lib/shiftView";
import { GroupedInput } from "../refine/GroupedInput";
import { RfField, RfModal } from "../refine/RfModal";
import "./shift.css";

type Mode = "open" | "close";

const time = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Wraps the Kassa screen with the cashier's shift: a bar to open and close it and, when the store requires a shift
 * and there is no usable one, a screen over the sales area (price checks stay possible). The server refuses sales
 * on its own (lib/shift.ts); this only explains why and offers the way out.
 */
export function ShiftGate({ initial, children }: { initial: CurrentShift; children: React.ReactNode }) {
  const [current, setCurrent] = useState(initial);
  const [dialog, setDialog] = useState<Mode | null>(null);
  const [priceMode, setPriceMode] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/shifts/current");
    if (res.ok) setCurrent(await res.json());
  }, []);

  // Another tab or an admin may have opened or closed the shift meanwhile.
  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  const { shift, required, hasBranch } = current;
  const blocked = required && (!hasBranch || !shift || !shift.usable);

  return (
    <div className="sh-wrap">
      {hasBranch && (
        <div className="sh-bar">
          <span className={`sh-dot${shift ? " is-on" : ""}`} aria-hidden="true" />
          <span className="sh-bar-text">
            {shift ? (
              <>
                <b>Smena ochiq</b> · {shift.openedByName} · {time(shift.openedAt)} dan
              </>
            ) : (
              <b>Smena ochilmagan</b>
            )}
          </span>
          {shift?.canClose && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog("close")}>
              Smenani yopish
            </button>
          )}
          {!shift && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog("open")}>
              Smena ochish
            </button>
          )}
        </div>
      )}

      <div className="sh-body">
        <div className="sh-content" inert={blocked}>
          {children}
        </div>
        {blocked && (
          <div className="sh-block">
            {priceMode ? (
              <PriceCheck onBack={() => setPriceMode(false)} />
            ) : (
              <div className="sh-card">
                <span className="sh-ic">
                  <Lock className="ic" size={28} />
                </span>
                <h2 className="t-h2">
                  {!hasBranch
                    ? "Filialni tanlang"
                    : shift
                      ? `Smena ${shift.openedByName} nomida ochiq`
                      : "Smena ochilmagan"}
                </h2>
                <p>
                  {!hasBranch
                    ? "Sotuv uchun yon paneldan bitta filialni tanlang."
                    : shift
                      ? "Sotishdan oldin u o‘z smenasini yopishi kerak. Shundan so‘ng o‘zingiz smena ochasiz."
                      : "Sotishni boshlash uchun kassadagi naqd pulni sanab, smena oching."}
                </p>
                <div className="sh-acts">
                  {hasBranch && !shift && (
                    <button type="button" className="btn btn-primary btn-lg" onClick={() => setDialog("open")}>
                      Smena ochish
                    </button>
                  )}
                  <button type="button" className="btn btn-outline btn-lg" onClick={() => setPriceMode(true)}>
                    Faqat narx ko‘rish
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {dialog && (
        <CountDialog
          mode={dialog}
          shiftId={shift?.id}
          onSaved={refresh}
          onClose={() => {
            setDialog(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

/** Blind count: the cashier enters what is in the drawer without being shown the expected figure. */
function CountDialog({
  mode,
  shiftId,
  onSaved,
  onClose,
}: {
  mode: Mode;
  shiftId?: string;
  /** The shift changed on the server: update the bar behind the result straight away. */
  onSaved: () => void;
  onClose: () => void;
}) {
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [difference, setDifference] = useState<number | null>(null);
  const title = mode === "open" ? "Smena ochish" : "Smenani yopish";
  const done = difference !== null;

  async function save() {
    if (done) return onClose();
    if (counted === "") return setError("Sanalgan naqd pulni kiriting");
    setSaving(true);
    setError("");
    const res = await fetch(mode === "open" ? "/api/shifts" : `/api/shifts/${shiftId}/close`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ countedCash: Number(counted), note }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return setError(data.error ?? "Xatolik yuz berdi");
    setDifference(data.difference);
    onSaved();
  }

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      title={title}
      description={done ? undefined : "Kassadagi naqd pulni sanab, summasini kiriting. Pul kassada qoladi."}
      icon={<Clock className="ic" size={20} />}
      width={480}
      className="rfm-xl"
      footer={
        done ? (
          // Takes over the focus the count field had, so Enter dismisses the result.
          <button key="done" type="submit" className="btn btn-primary" autoFocus>
            Tushunarli
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
              Bekor qilish
            </button>
            <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
              {title}
            </button>
          </>
        )
      }
    >
      {done ? (
        <div className={`sh-result${difference ? " is-diff" : ""}`} role="status">
          {difference ? <TriangleAlert className="ic" size={22} /> : <CheckCircle2 className="ic" size={22} />}
          <div>
            <b>{mode === "open" ? "Smena ochildi" : "Smena yopildi"}</b>
            <span>
              {difference
                ? `${difference < 0 ? "Kamomad" : "Ortiqcha"}: ${formatSom(Math.abs(difference))}. Administrator ko‘rib chiqadi.`
                : "Sanalgan pul to‘g‘ri chiqdi."}
            </span>
          </div>
        </div>
      ) : (
        <>
          <RfField label="Sanalgan naqd pul" required error={error || undefined}>
            <span className={`control${error ? " is-error" : ""}`}>
              <GroupedInput
                value={counted}
                onChange={(value) => {
                  setCounted(value);
                  setError("");
                }}
                autoFocus
              />
              <span className="addon">so‘m</span>
            </span>
          </RfField>
          {mode === "close" && (
            <RfField label="Izoh" optional>
              <span className="control">
                <input value={note} onChange={(event) => setNote(event.target.value)} />
              </span>
            </RfField>
          )}
        </>
      )}
    </RfModal>
  );
}

type Found = {
  id: string;
  name: string;
  sku: string;
  price: number;
  onSale?: boolean;
  salePrice?: number | null;
  stock: number;
};

function PriceCheck({ onBack }: { onBack: () => void }) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ query: string; products: Found[] } | null>(null);
  const q = query.trim();

  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products?q=${encodeURIComponent(q)}&take=8`, { signal: controller.signal });
        const data = await res.json();
        setResult({ query: q, products: data.products ?? [] });
      } catch {
        // Superseded by the next keystroke.
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const products = q && result?.query === q ? result.products : null;

  return (
    <div className="sh-card sh-price">
      <button type="button" className="btn btn-ghost btn-sm sh-back" onClick={onBack}>
        <ArrowLeft className="ic" size={16} />
        Orqaga
      </button>
      <div className="control control-soft control-lg">
        <Search className="ic" size={16} />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nomi yoki shtrix kodi"
          aria-label="Mahsulot qidirish"
        />
      </div>
      {products && products.length === 0 && <p>Mahsulot topilmadi.</p>}
      {products && products.length > 0 && (
        <ul className="sh-list">
          {products.map((p) => (
            <li key={p.id}>
              <div>
                <b>{p.name}</b>
                <span>
                  {p.sku} · qoldiq {p.stock}
                </span>
              </div>
              <b className="mono">{formatSom(p.onSale && p.salePrice ? p.salePrice : p.price)}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
