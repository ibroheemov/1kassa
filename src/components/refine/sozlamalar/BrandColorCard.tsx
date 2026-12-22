"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Palette, Pipette } from "lucide-react";
import { DEFAULT_PRIMARY, PRIMARY_PRESETS, parseColor, solidColor } from "@/lib/primaryColor";

/** The store's brand colour. Saved on the store, so every cashier sees it on every device. */
export function BrandColorCard({ initialColor }: { initialColor: string | null }) {
  const router = useRouter();
  const [saved, setSaved] = useState(parseColor(initialColor) ?? DEFAULT_PRIMARY);
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isPreset = PRIMARY_PRESETS.some((preset) => preset.value === draft);
  const darkened = solidColor(draft) !== draft;

  async function save() {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ primaryColor: draft === DEFAULT_PRIMARY ? null : draft }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Saqlab bo‘lmadi");
      }
      setSaved(draft);
      // Re-render the layout, which carries the colour to the whole dashboard.
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Saqlab bo‘lmadi");
    }
    setSaving(false);
  }

  return (
    <div className="card sz-card">
      <div className="sz-head">
        <span className="ic-tile">
          <Palette className="ic" size={20} />
        </span>
        <div className="sz-head-text">
          <h3>Ilova rangi</h3>
          <p>Tugmalar va belgilar shu rangda bo‘ladi. Do‘kondagi barcha xodimlarga ko‘rinadi.</p>
        </div>
      </div>

      <div className="sz-colors" role="radiogroup" aria-label="Ilova rangi">
        {PRIMARY_PRESETS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            role="radio"
            aria-checked={draft === preset.value}
            className="sz-color"
            onClick={() => setDraft(preset.value)}
          >
            <span className="sz-swatch" style={{ background: preset.value }}>
              {draft === preset.value && <Check size={22} />}
            </span>
            {preset.label}
          </button>
        ))}
        <label className={`sz-color${isPreset ? "" : " is-checked"}`}>
          <span className="sz-swatch" style={{ background: isPreset ? "var(--field-hover)" : solidColor(draft) }}>
            <Pipette size={20} color={isPreset ? "var(--text-2)" : "#fff"} />
            <input type="color" value={draft} onChange={(event) => setDraft(event.target.value.toUpperCase())} aria-label="Boshqa rang" />
          </span>
          Boshqa
        </label>
      </div>

      <div className="sz-color-preview" style={{ background: solidColor(draft) }}>
        Tugma shunday ko‘rinadi
      </div>
      {darkened && <p className="sz-color-note">Yozuv o‘qilishi uchun tanlangan rang biroz to‘qroq qilinadi.</p>}

      {error && <div className="alert alert-danger">{error}</div>}

      <div>
        <button type="button" className="btn btn-primary" onClick={save} disabled={saving || draft === saved}>
          {saving && <Loader2 className="ic sz-spin" size={16} />}
          Saqlash
        </button>
      </div>
    </div>
  );
}
