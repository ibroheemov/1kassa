"use client";

import { useState } from "react";
import { HandCoins } from "lucide-react";
import { formatSom } from "@/lib/format";
import { GroupedInput } from "../GroupedInput";
import { RfField, RfModal } from "../RfModal";
import { readError } from "../xodimlar/shared";
import "./moliya.css";

type Props = {
  /** Cash that should be in the drawer now. */
  cash: number;
  /** An undecided handover already exists, so the server will refuse a new one. */
  hasPending: boolean;
  onClose: () => void;
  onSaved: () => void;
};

/** Posts a handover; returns the server's message when it is refused. */
async function send(body: Record<string, unknown>) {
  const res = await fetch("/api/handovers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.ok ? "" : await readError(res);
}

function Names({
  from,
  to,
  fromLabel,
  toLabel,
  onFrom,
  onTo,
}: {
  from: string;
  to: string;
  fromLabel: string;
  toLabel: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
}) {
  return (
    <div className="rfm-grid-2">
      <RfField label={fromLabel} required>
        <span className="control">
          <input value={from} onChange={(event) => onFrom(event.target.value)} placeholder="Ism" />
        </span>
      </RfField>
      <RfField label={toLabel} required>
        <span className="control">
          <input value={to} onChange={(event) => onTo(event.target.value)} placeholder="Ism" />
        </span>
      </RfField>
    </div>
  );
}

function Frame({
  title,
  description,
  icon,
  submit,
  saving,
  error,
  hasPending,
  onClose,
  onSave,
  children,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  submit: string;
  saving: boolean;
  error: string;
  hasPending: boolean;
  onClose: () => void;
  onSave: () => void;
  children: React.ReactNode;
}) {
  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={onSave}
      title={title}
      description={description}
      icon={icon}
      width={520}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button
            type="submit"
            className={`btn btn-primary${saving ? " is-loading" : ""}`}
            disabled={saving || hasPending}
          >
            {submit}
          </button>
        </>
      }
    >
      {hasPending && (
        <div className="alert alert-warning rfm-alert">
          <p>Tasdiqlanmagan topshirish bor. Avval uni tasdiqlang yoki rad eting.</p>
        </div>
      )}
      {children}
      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfModal>
  );
}

/** Cash taken out of the till (to the owner, a safe or the bank). */
export function CashRemovalModal({ cash, hasPending, onClose, onSaved }: Props) {
  const [amount, setAmount] = useState(cash > 0 ? String(cash) : "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const left = cash - Number(amount || 0);

  async function save() {
    if (hasPending) return;
    if (!(Number(amount) > 0)) return setError("Summani kiriting");
    if (Number(amount) > cash) return setError("Kassada buncha naqd pul yo‘q");
    if (!from.trim() || !to.trim()) return setError("Kim berayotgani va kim olayotganini kiriting");
    setSaving(true);
    setError("");
    const refused = await send({
      kind: "REMOVAL",
      cashAmount: Number(amount),
      handedOverBy: from,
      receivedBy: to,
      note,
    });
    setSaving(false);
    if (refused) return setError(refused);
    onSaved();
    onClose();
  }

  return (
    <Frame
      title="Kassadan pul olish"
      description="Naqd pul kassadan olinadi. Administrator tasdiqlagandan keyin qoldiqdan ayiriladi."
      icon={<HandCoins className="ic" size={20} />}
      submit="Pul olish"
      saving={saving}
      error={error}
      hasPending={hasPending}
      onClose={onClose}
      onSave={save}
    >
      <div className="mo-handover-sum">
        <div>
          <span>Kassada bor</span>
          <b className="mono">{formatSom(cash)}</b>
        </div>
        <div>
          <span>Kassada qoladi</span>
          <b className={`mono${left < 0 ? " mo-short" : ""}`}>{formatSom(left)}</b>
        </div>
      </div>
      <RfField label="Olinadigan summa" required>
        <span className="control">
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
      <Names from={from} to={to} onFrom={setFrom} onTo={setTo} fromLabel="Kim berdi" toLabel="Kim oldi" />
      <RfField label="Izoh" optional>
        <span className="control">
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </span>
      </RfField>
    </Frame>
  );
}
