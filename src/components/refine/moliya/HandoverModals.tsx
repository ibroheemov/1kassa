"use client";

import { useEffect, useState } from "react";
import { HandCoins } from "lucide-react";
import { formatSom } from "@/lib/format";
import { GroupedInput } from "../GroupedInput";
import { RfField, RfModal, RfSelect } from "../RfModal";
import { readError } from "../xodimlar/shared";
import "./moliya.css";

export type RemovalDrawer = {
  id: string;
  name: string;
  /** Cash that should be in the drawer now. */
  cash: number;
  /** An undecided removal already exists for it, so the server will refuse a new one. */
  hasPending: boolean;
};

type Props = {
  /** The branch's drawers to take cash from. */
  drawers: RemovalDrawer[];
  /** The drawer picked first. */
  defaultDrawerId: string;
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

type Person = { id: string; name: string };
const OTHER = "__other";

/** Giver and receiver: picked from the staff list; the receiver may also be someone outside ("Boshqa"). */
function Names({
  people,
  fromId,
  toId,
  toOther,
  onFromId,
  onToId,
  onToOther,
}: {
  people: Person[];
  fromId: string;
  toId: string;
  toOther: string;
  onFromId: (value: string) => void;
  onToId: (value: string) => void;
  onToOther: (value: string) => void;
}) {
  return (
    <>
      <div className="rfm-grid-2">
        <RfField label="Kim berdi" required>
          <RfSelect value={fromId} onChange={onFromId} ariaLabel="Kim berdi">
            <option value="">Tanlang</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </RfSelect>
        </RfField>
        <RfField label="Kim oldi" required>
          <RfSelect value={toId} onChange={onToId} ariaLabel="Kim oldi">
            <option value="">Tanlang</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value={OTHER}>Boshqa…</option>
          </RfSelect>
        </RfField>
      </div>
      {toId === OTHER && (
        <RfField label="Olgan shaxs ismi" required>
          <span className="control">
            <input value={toOther} onChange={(event) => onToOther(event.target.value)} placeholder="Ism" />
          </span>
        </RfField>
      )}
    </>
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

/** Cash taken out of a drawer (to the owner, a safe or the bank). */
export function CashRemovalModal({ drawers, defaultDrawerId, onClose, onSaved }: Props) {
  const [drawerId, setDrawerId] = useState(drawers.some((d) => d.id === defaultDrawerId) ? defaultDrawerId : (drawers[0]?.id ?? ""));
  const drawer = drawers.find((d) => d.id === drawerId);
  const cash = drawer?.cash ?? 0;
  const hasPending = drawer?.hasPending ?? false;
  const [amount, setAmount] = useState(cash > 0 ? String(cash) : "");
  const [people, setPeople] = useState<Person[]>([]);
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [toOther, setToOther] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const left = cash - Number(amount || 0);

  useEffect(() => {
    let alive = true;
    fetch("/api/handovers/people")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { people: Person[]; meId: string } | null) => {
        if (!alive || !data) return;
        setPeople(data.people);
        // The giver is most often whoever is logged in.
        setFromId((prev) => prev || (data.people.some((p) => p.id === data.meId) ? data.meId : ""));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  async function save() {
    if (hasPending) return;
    if (!(Number(amount) > 0)) return setError("Summani kiriting");
    if (Number(amount) > cash) return setError("Kassada buncha naqd pul yo‘q");
    if (!fromId) return setError("Kim berayotganini tanlang");
    if (!toId || (toId === OTHER && !toOther.trim())) return setError("Kim olayotganini tanlang yoki ismini kiriting");
    setSaving(true);
    setError("");
    const refused = await send({
      kind: "REMOVAL",
      drawerId,
      cashAmount: Number(amount),
      handedOverById: fromId,
      ...(toId === OTHER ? { receivedBy: toOther.trim() } : { receivedById: toId }),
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
      {drawers.length > 1 && (
        <RfField label="Kassa" required>
          <RfSelect
            value={drawerId}
            onChange={(value) => {
              setDrawerId(value);
              const next = drawers.find((d) => d.id === value);
              setAmount(next && next.cash > 0 ? String(next.cash) : "");
              setError("");
            }}
            ariaLabel="Kassa"
          >
            {drawers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </RfSelect>
        </RfField>
      )}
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
      <Names people={people} fromId={fromId} toId={toId} toOther={toOther} onFromId={setFromId} onToId={setToId} onToOther={setToOther} />
      <RfField label="Izoh" optional>
        <span className="control">
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </span>
      </RfField>
    </Frame>
  );
}
