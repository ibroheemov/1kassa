"use client";

import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import toast from "@/lib/i18n/toast";
import { PIN_AFTER, PIN_LENGTH, removePin, setPin, setPinMinutes, usePinMinutes } from "@/lib/pin";
import "../pin-lock.css";

/** Sozlamalar -> PIN kod: asked for on this device on every page but the sale screen (lib/pin.ts). */
export function PinCard({ userId }: { userId: string }) {
  const minutes = usePinMinutes(userId);
  const [chosen, setChosen] = useState<number>(5);
  const [pin, setPinText] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (pin.length !== PIN_LENGTH) return setError(`${PIN_LENGTH} ta raqam kiriting`);
    if (pin !== again) return setError("PIN kodlar bir xil emas");
    setSaving(true);
    try {
      await setPin(userId, pin, chosen);
      toast.success("PIN kod o‘rnatildi");
      setPinText("");
      setAgain("");
      setError("");
    } catch {
      setError("PIN kod saqlanmadi");
    }
    setSaving(false);
  }

  const field = (label: string, value: string, set: (text: string) => void) => (
    <label className="field">
      <span className="label">{label}</span>
      <span className="control control-lg">
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={PIN_LENGTH}
          value={value}
          onChange={(event) => {
            set(event.target.value.replace(/\D/g, ""));
            setError("");
          }}
        />
      </span>
    </label>
  );
  const after = (value: number, pick: (value: number) => void) => (
    <>
      <span className="pn-label">Qancha vaqt ishlatilmasa, qayta so‘ralsin</span>
      <div className="pn-after" role="group" aria-label="Qancha vaqt ishlatilmasa, qayta so‘ralsin">
        {PIN_AFTER.map((m) => (
          <button type="button" key={m} aria-pressed={m === value} onClick={() => pick(m)}>
            {m} daqiqa
          </button>
        ))}
      </div>
    </>
  );

  return (
    <div className="card sz-card">
      <div className="sz-head">
        <span className="ic-tile">
          <LockKeyhole className="ic" size={20} />
        </span>
        <div className="sz-head-text">
          <h3>PIN kod</h3>
          <p>Shu qurilmada “Yangi sotuv”dan boshqa hamma bo‘lim PIN so‘raydi. Sotuvchilar sotishda davom etaveradi.</p>
        </div>
      </div>
      {minutes === null ? (
        <form className="pn-form" onSubmit={save}>
          {field("Yangi PIN kod", pin, setPinText)}
          {field("PIN kodni takrorlang", again, setAgain)}
          {after(chosen, setChosen)}
          {error && (
            <p className="pn-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className={`btn btn-primary btn-lg${saving ? " is-loading" : ""}`} disabled={saving}>
            PIN kodni yoqish
          </button>
        </form>
      ) : (
        <div className="pn-form">
          {after(minutes, (m) => setPinMinutes(userId, m))}
          <button type="button" className="btn btn-outline btn-lg" onClick={removePin}>
            PIN kodni o‘chirish
          </button>
        </div>
      )}
      <p className="pn-note">PIN o‘tkinchilardan himoya qiladi. Kompyuterning o‘ziga ham parol qo‘ying. PIN esdan chiqsa, parol bilan qayta kirasiz.</p>
    </div>
  );
}
