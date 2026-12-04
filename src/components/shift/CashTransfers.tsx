"use client";

import { useState } from "react";
import { ArrowLeftRight, Check, X } from "lucide-react";
import { formatDateTime, formatSom } from "@/lib/format";
import { GroupedInput } from "../refine/GroupedInput";
import { RfField, RfModal, RfSelect } from "../refine/RfModal";

/** What GET /api/transfers answers (lib/cashTransfer.ts). */
export type TransferData = {
  transfers: Transfer[];
  drawers: { id: string; name: string }[];
  /** Drawers this person may send from. */
  sources: string[];
};

export type Transfer = {
  id: string;
  amount: number;
  note: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  createdByName: string;
  decidedByName: string | null;
  from: string;
  to: string;
  /** Sent to the drawer of this person's own shift. */
  incoming: boolean;
  canDecide: boolean;
};

export const NO_TRANSFERS: TransferData = { transfers: [], drawers: [], sources: [] };

const errorOf = async (res: Response) => (await res.json().catch(() => ({}))).error ?? "Xatolik yuz berdi";

/** Confirm or reject buttons of one waiting transfer. */
export function TransferDecide({ id, onDone, onError }: { id: string; onDone: () => void; onError: (error: string) => void }) {
  const [busy, setBusy] = useState(false);

  async function decide(status: "APPROVED" | "REJECTED") {
    setBusy(true);
    onError("");
    const res = await fetch(`/api/transfers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setBusy(false);
    if (!res.ok) onError(await errorOf(res));
    // Reload either way: a refusal usually means the list on screen is out of date.
    onDone();
  }

  return (
    <div className="sh-decide">
      <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => decide("REJECTED")}>
        <X className="ic" size={14} />
        Rad etish
      </button>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => decide("APPROVED")}>
        <Check className="ic" size={14} />
        Qabul qilish
      </button>
    </div>
  );
}

/** Sends cash from one drawer to another. `cash` is shown only to those who may see it; a cashier counts blind. */
export function TransferModal({
  data,
  defaultFrom,
  cash,
  onClose,
  onSaved,
}: {
  data: TransferData;
  defaultFrom?: string;
  cash?: Record<string, number>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const sources = data.drawers.filter((d) => data.sources.includes(d.id));
  const [from, setFrom] = useState(sources.some((d) => d.id === defaultFrom) ? defaultFrom! : (sources[0]?.id ?? ""));
  const targets = data.drawers.filter((d) => d.id !== from);
  const [picked, setPicked] = useState("");
  const to = targets.some((d) => d.id === picked) ? picked : (targets[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);

  async function save() {
    if (waiting) return onClose();
    if (!(Number(amount) > 0)) return setError("Summani kiriting");
    setSaving(true);
    setError("");
    const res = await fetch("/api/transfers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fromDrawerId: from, toDrawerId: to, amount: Number(amount), note }),
    });
    setSaving(false);
    if (!res.ok) return setError(await errorOf(res));
    const { status } = await res.json();
    onSaved();
    if (status === "PENDING") return setWaiting(true);
    onClose();
  }

  const options = (list: TransferData["drawers"]) =>
    list.map((d) => (
      <option key={d.id} value={d.id}>
        {d.name}
        {cash?.[d.id] !== undefined ? ` · ${formatSom(cash[d.id])}` : ""}
      </option>
    ));

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      title="Kassalar o‘rtasida o‘tkazish"
      description={waiting ? undefined : "Naqd pul bir kassadan ikkinchisiga o‘tadi. Daromad yoki xarajat hisoblanmaydi."}
      icon={<ArrowLeftRight className="ic" size={20} />}
      width={480}
      className="rfm-xl"
      footer={
        waiting ? (
          <button key="done" type="submit" className="btn btn-primary" autoFocus>
            Tushunarli
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
              Bekor qilish
            </button>
            <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving || !from || !to}>
              O‘tkazish
            </button>
          </>
        )
      }
    >
      {waiting ? (
        <p role="status">Pul yuborildi. Qabul qiluvchi kassir yoki administrator tasdiqlashi kutilmoqda.</p>
      ) : (
        <>
          <RfField label="Qaysi kassadan" required>
            <RfSelect value={from} onChange={setFrom} ariaLabel="Qaysi kassadan">
              {options(sources)}
            </RfSelect>
          </RfField>
          <RfField label="Qaysi kassaga" required>
            <RfSelect value={to} onChange={setPicked} ariaLabel="Qaysi kassaga">
              {options(targets)}
            </RfSelect>
          </RfField>
          <RfField label="Summa" required error={error || undefined}>
            <span className={`control${error ? " is-error" : ""}`}>
              <GroupedInput
                value={amount}
                onChange={(value) => {
                  setAmount(value);
                  setError("");
                }}
                autoFocus
              />
              <span className="addon">so‘m</span>
            </span>
          </RfField>
          <RfField label="Izoh" optional>
            <span className="control">
              <input value={note} onChange={(event) => setNote(event.target.value)} />
            </span>
          </RfField>
        </>
      )}
    </RfModal>
  );
}

/** The transfers waiting for the cashier of the receiving drawer, opened from the Kassa screen's shift status. */
export function IncomingTransfers({ transfers, onClose, onChanged }: { transfers: Transfer[]; onClose: () => void; onChanged: () => void }) {
  const [error, setError] = useState("");
  return (
    <RfModal
      open
      onClose={onClose}
      title="Kiruvchi o‘tkazmalar"
      description="Pulni sanab, to‘g‘ri bo‘lsa qabul qiling."
      icon={<ArrowLeftRight className="ic" size={20} />}
      width={480}
    >
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {transfers.length === 0 ? (
        <p>Kutilayotgan o‘tkazma yo‘q.</p>
      ) : (
        <ul className="sh-transfers">
          {transfers.map((t) => (
            <li key={t.id} className="panel">
              <div>
                <b className="mono">{formatSom(t.amount)}</b>
                <span>
                  {t.from} → {t.to} · {t.createdByName} · {formatDateTime(t.createdAt)}
                </span>
                {t.note && <span>{t.note}</span>}
              </div>
              <TransferDecide id={t.id} onDone={onChanged} onError={setError} />
            </li>
          ))}
        </ul>
      )}
    </RfModal>
  );
}
