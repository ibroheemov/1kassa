"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock, Lock, Search, TriangleAlert } from "lucide-react";
import { formatSom } from "@/lib/format";
import type { CurrentShift } from "@/lib/shiftView";
import { useTill, waitingSales, type TillOwner } from "@/lib/till";
import { tillProducts } from "@/lib/tillData";
import { useDeviceCopy } from "@/lib/useDeviceCopy";
import toast from "@/lib/i18n/toast";
import { TillStatus } from "../pos/TillStatus";
import { GroupedInput } from "../refine/GroupedInput";
import { RfField, RfModal, RfSelect } from "../refine/RfModal";
import { IncomingTransfers, NO_TRANSFERS, TransferModal, type TransferData } from "./CashTransfers";
import "./shift.css";

type Mode = "open" | "close";

type ShiftStatusValue = {
  current: CurrentShift;
  transfers: TransferData;
  onClose: () => void;
  onPick: (drawerId: string) => void;
  onTransfer: () => void;
  onIncoming: () => void;
};

/** The shift state, for the status in Kassa's "Tezkor tugmalar" row (see ShiftStatus). */
const ShiftStatusContext = createContext<ShiftStatusValue | null>(null);

const time = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Wraps the Kassa screen with the cashier's shift. Its status (and "Smenani yopish") sits at the right end of
 * Kassa's "Tezkor tugmalar" row (ShiftStatus); when the store requires a shift and there is no usable one, a card
 * over the dimmed sales area opens it (price checks stay possible). The server refuses sales on its own
 * (lib/shift.ts); this only explains why and offers the way out.
 */
export function ShiftGate({
  initial,
  owner,
  sellsOffline,
  children,
}: {
  initial: CurrentShift;
  /** Who works at this till, for the sales made while the server can't be reached. */
  owner: TillOwner;
  sellsOffline: boolean;
  children: React.ReactNode;
}) {
  const [current, setCurrent] = useState(initial);
  const [dialog, setDialog] = useState<Mode | null>(null);
  const [priceMode, setPriceMode] = useState(false);
  /** "Smena ochish" turns the card itself into the count form, instead of opening a second dialog. */
  const [opening, setOpening] = useState(false);
  const [transfers, setTransfers] = useState<TransferData>(NO_TRANSFERS);
  const [transferDialog, setTransferDialog] = useState<"send" | "incoming" | null>(null);
  const several = current.drawers.length > 1;
  useDeviceCopy(owner, sellsOffline, `${current.shift?.id}|${current.shift?.drawerId}`, initial);

  const loadTransfers = useCallback(async () => {
    const res = await fetch("/api/transfers").catch(() => null);
    if (res?.ok) setTransfers(await res.json());
  }, []);

  const refresh = useCallback(async () => {
    const [res] = await Promise.all([fetch("/api/shifts/current").catch(() => null), loadTransfers()]);
    if (res?.ok) setCurrent(await res.json());
  }, [loadTransfers]);

  // Another tab or an admin may have opened or closed the shift meanwhile.
  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  // Cash can be sent to this drawer at any moment, so with several drawers the list is re-read now and then.
  useEffect(() => {
    if (!several) return;
    const first = setTimeout(loadTransfers, 0);
    const timer = setInterval(loadTransfers, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [several, loadTransfers, current.shift?.id]);

  const { shift, required, hasBranch, drawers, needsPick } = current;
  const blocked = required && (!hasBranch || !shift || !shift.usable);
  const multi = drawers.length > 1;
  const freeDrawers = drawers.filter((d) => !d.shift);
  const openDrawers = drawers.filter((d) => d.shift);

  /** Staff work in the drawer they pick when several shifts are open. */
  const pick = useCallback(
    async (drawerId: string) => {
      await fetch("/api/drawers/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ drawerId }),
      });
      await refresh();
    },
    [refresh],
  );

  return (
    <ShiftStatusContext.Provider
      value={{
        current,
        transfers,
        onClose: () => setDialog("close"),
        onPick: pick,
        onTransfer: () => setTransferDialog("send"),
        onIncoming: () => setTransferDialog("incoming"),
      }}
    >
      <div className="sh-wrap">
        <TillStatus />
        <div className="sh-body">
          <div className="sh-content" inert={blocked}>
            {children}
          </div>
          {blocked && (
            <div className="sh-block">
              {priceMode ? (
                <PriceCheck onBack={() => setPriceMode(false)} />
              ) : opening && hasBranch && !shift ? (
                <OpenShiftCard
                  drawers={freeDrawers}
                  onCancel={() => setOpening(false)}
                  onDone={() => {
                    setOpening(false);
                    refresh();
                  }}
                />
              ) : (
                <div className="sh-card">
                  <span className="sh-ic">
                    <Lock className="ic" size={28} />
                  </span>
                  <h2 className="t-h2">
                    {!hasBranch
                      ? "Filialni tanlang"
                      : needsPick
                        ? "Qaysi kassada ishlaysiz?"
                        : freeDrawers.length === 0
                          ? multi
                            ? "Barcha kassalarda smena ochiq"
                            : `Smena ${openDrawers[0]?.shift?.openedByName ?? ""} nomida ochiq`
                          : "Smena ochilmagan"}
                  </h2>
                  <p>
                    {!hasBranch
                      ? "Sotuv uchun yon paneldan bitta filialni tanlang."
                      : needsPick
                        ? "Bir nechta kassada smena ochiq. Ishlaydigan kassangizni tanlang."
                        : freeDrawers.length === 0
                          ? multi
                            ? "Kassalardan biri bo‘shaguncha kuting: smenasi ochiq xodim uni yopishi kerak."
                            : "Sotishdan oldin u o‘z smenasini yopishi kerak. Shundan so‘ng o‘zingiz smena ochasiz."
                          : multi
                            ? "Kassani tanlab, undagi naqd pulni sanang va smena oching."
                            : "Sotishni boshlash uchun kassadagi naqd pulni sanab, smena oching."}
                  </p>
                  {needsPick && (
                    <div className="sh-picks">
                      {openDrawers.map((d) => (
                        <button key={d.id} type="button" className="btn btn-outline btn-lg" onClick={() => pick(d.id)}>
                          {d.name} · {d.shift?.openedByName}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="sh-acts">
                    {hasBranch && !shift && freeDrawers.length > 0 && (
                      <button type="button" className="btn btn-primary btn-lg" onClick={() => setOpening(true)}>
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

        {transferDialog === "send" && (
          <TransferModal data={transfers} defaultFrom={shift?.drawerId} onClose={() => setTransferDialog(null)} onSaved={loadTransfers} />
        )}
        {transferDialog === "incoming" && (
          <IncomingTransfers
            transfers={transfers.transfers.filter((t) => t.incoming && t.status === "PENDING")}
            onClose={() => setTransferDialog(null)}
            onChanged={loadTransfers}
          />
        )}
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
    </ShiftStatusContext.Provider>
  );
}

/** Shift status for the end of Kassa's "Tezkor tugmalar" row; renders nothing outside ShiftGate or without a branch. */
export function ShiftStatus() {
  const value = useContext(ShiftStatusContext);
  const till = useTill();
  if (!value || !value.current.hasBranch) return null;
  const { shift, drawers } = value.current;
  const multi = drawers.length > 1;
  // Staff may switch between drawers that have a shift open; an employee works in their own.
  const switchable = drawers.filter((d) => d.shift);
  const { transfers } = value;
  const incoming = transfers.transfers.filter((t) => t.incoming && t.status === "PENDING").length;
  return (
    <span className="sh-status" role="status">
      <span className={`sh-dot${shift ? " is-on" : ""}`} aria-hidden="true" />
      <span className="sh-status-text">
        {shift ? (
          <>
            <b>Smena ochiq</b> · {multi && <>{shift.drawerName} · </>}
            {shift.openedByName}
            <span className="sh-status-since" title="Smena ochilgan vaqt"> · {time(shift.openedAt)} dan</span>
          </>
        ) : (
          <b>Smena ochilmagan</b>
        )}
      </span>
      {shift && switchable.length > 1 && value.current.canPick && (
        <span className="control control-sm sh-status-pick">
          <select
            value={shift.drawerId}
            aria-label="Kassa"
            onChange={(event) => value.onPick(event.target.value)}
          >
            {switchable.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </span>
      )}
      {incoming > 0 && (
        <button type="button" className="sh-status-close sh-status-incoming" onClick={value.onIncoming}>
          Kiruvchi pul: {incoming}
        </button>
      )}
      {!till.offline && multi && shift?.canClose && transfers.sources.includes(shift.drawerId) && (
        <button type="button" className="sh-status-close" onClick={value.onTransfer}>
          O‘tkazish
        </button>
      )}
      {!till.offline && shift?.canClose && (
        <button
          type="button"
          className="sh-status-close"
          onClick={() => {
            // Their cash is in the drawer but not in the books yet, so the count would come out wrong.
            if (waitingSales(till).length) toast.error("Avval yuborilmagan savdolar yuborilishi kerak");
            else value.onClose();
          }}
        >
          Smenani yopish
        </button>
      )}
    </span>
  );
}

/** Blind count shared by the inline opening card and the closing dialog: the expected figure is never shown. */
function useCount(mode: Mode, shiftId?: string, drawers: { id: string; name: string }[] = []) {
  const [drawerId, setDrawerId] = useState(drawers[0]?.id ?? "");
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [difference, setDifference] = useState<number | null>(null);

  /** Resolves true once the server has accepted the count. */
  async function submit() {
    if (counted === "") {
      setError("Sanalgan naqd pulni kiriting");
      return false;
    }
    setSaving(true);
    setError("");
    const res = await fetch(mode === "open" ? "/api/shifts" : `/api/shifts/${shiftId}/close`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ countedCash: Number(counted), note, drawerId: mode === "open" ? drawerId || undefined : undefined }),
    }).catch(() => null);
    if (!res) {
      setSaving(false);
      setError("Server bilan aloqa yo'q");
      return false;
    }
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Xatolik yuz berdi");
      return false;
    }
    setDifference(data.difference);
    return true;
  }

  return { mode, drawers, drawerId, setDrawerId, counted, setCounted, note, setNote, saving, error, setError, difference, done: difference !== null, submit };
}

type Count = ReturnType<typeof useCount>;

function CountFields({ count }: { count: Count }) {
  return (
    <>
      {count.mode === "open" && count.drawers.length > 1 && (
        <RfField label="Kassa" required>
          <RfSelect value={count.drawerId} onChange={count.setDrawerId} size="lg" ariaLabel="Kassa">
            {count.drawers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </RfSelect>
        </RfField>
      )}
      <RfField label="Sanalgan naqd pul" required error={count.error || undefined}>
        <span className={`control control-lg${count.error ? " is-error" : ""}`}>
          <GroupedInput
            value={count.counted}
            onChange={(value) => {
              count.setCounted(value);
              count.setError("");
            }}
            autoFocus
          />
          <span className="addon">so‘m</span>
        </span>
      </RfField>
      {count.mode === "close" && (
        <RfField label="Izoh" optional>
          <span className="control">
            <input value={count.note} onChange={(event) => count.setNote(event.target.value)} />
          </span>
        </RfField>
      )}
    </>
  );
}

function CountResult({ count }: { count: Count }) {
  const { difference } = count;
  return (
    <div className={`sh-result${difference ? " is-diff" : ""}`} role="status">
      {difference ? <TriangleAlert className="ic" size={22} /> : <CheckCircle2 className="ic" size={22} />}
      <div>
        <b>{count.mode === "open" ? "Smena ochildi" : "Smena yopildi"}</b>
        <span>
          {difference
            ? `${difference < 0 ? "Kamomad" : "Ortiqcha"}: ${formatSom(Math.abs(difference))}. Administrator ko‘rib chiqadi.`
            : "Sanalgan pul to‘g‘ri chiqdi."}
        </span>
      </div>
    </div>
  );
}

/** The "Smena ochilmagan" card, turned into the opening count. Sales unlock once the result is dismissed. */
function OpenShiftCard({
  drawers,
  onCancel,
  onDone,
}: {
  drawers: { id: string; name: string }[];
  onCancel: () => void;
  onDone: () => void;
}) {
  const count = useCount("open", undefined, drawers);

  return (
    <form
      className="sh-card sh-count"
      onSubmit={async (event) => {
        event.preventDefault();
        if (count.done) return onDone();
        await count.submit();
      }}
      onKeyDown={(event) => event.key === "Escape" && !count.saving && !count.done && onCancel()}
    >
      <span className="sh-ic">
        <Clock className="ic" size={28} />
      </span>
      <h2 className="t-h2">Smena ochish</h2>
      {count.done ? (
        <CountResult count={count} />
      ) : (
        <>
          <p>Kassadagi naqd pulni sanab, summasini kiriting. Pul kassada qoladi.</p>
          <div className="sh-count-fields">
            <CountFields count={count} />
          </div>
        </>
      )}
      <div className="sh-acts">
        {count.done ? (
          // Takes over the focus the count field had, so Enter dismisses the result.
          <button key="done" type="submit" className="btn btn-primary btn-lg" autoFocus>
            Sotishni boshlash
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-outline btn-lg" onClick={onCancel} disabled={count.saving}>
              Orqaga
            </button>
            <button type="submit" className={`btn btn-primary btn-lg${count.saving ? " is-loading" : ""}`} disabled={count.saving}>
              Smena ochish
            </button>
          </>
        )}
      </div>
    </form>
  );
}

/** Closing count, from "Smenani yopish" in the status (no card is on screen while a shift is open). */
function CountDialog({
  mode,
  shiftId,
  onSaved,
  onClose,
}: {
  mode: Mode;
  shiftId?: string;
  /** The shift changed on the server: update the status behind the result straight away. */
  onSaved: () => void;
  onClose: () => void;
}) {
  const count = useCount(mode, shiftId);
  const title = mode === "open" ? "Smena ochish" : "Smenani yopish";

  async function save() {
    if (count.done) return onClose();
    if (await count.submit()) onSaved();
  }

  return (
    <RfModal
      open
      onClose={onClose}
      busy={count.saving}
      onSubmit={save}
      title={title}
      description={count.done ? undefined : "Kassadagi naqd pulni sanab, summasini kiriting. Pul kassada qoladi."}
      icon={<Clock className="ic" size={20} />}
      width={480}
      className="rfm-xl"
      footer={
        count.done ? (
          // Takes over the focus the count field had, so Enter dismisses the result.
          <button key="done" type="submit" className="btn btn-primary" autoFocus>
            Tushunarli
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={count.saving}>
              Bekor qilish
            </button>
            <button type="submit" className={`btn btn-primary${count.saving ? " is-loading" : ""}`} disabled={count.saving}>
              {title}
            </button>
          </>
        )
      }
    >
      {count.done ? <CountResult count={count} /> : <CountFields count={count} />}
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
        setResult({ query: q, products: await tillProducts(q, { take: 8, signal: controller.signal }) });
      } catch {
        // Superseded by the next keystroke, or neither the server nor a copy is at hand.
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
