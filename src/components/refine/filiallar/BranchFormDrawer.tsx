"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, MapPin } from "lucide-react";
import { googleMapsUrl } from "@/lib/mapLinks";
import { GroupedInput } from "../GroupedInput";
import { RfDrawer, RfField } from "../RfModal";
import { readError } from "../xodimlar/shared";
import type { BranchRow } from "./types";

function toNumber(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : NaN;
}

/** Add or edit a branch: name, address, and where employees may check in (a point and a radius). */
export function BranchFormDrawer({
  branch,
  onClose,
  onSaved,
}: {
  /** null = a new branch */
  branch: BranchRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(branch?.name ?? "");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [lat, setLat] = useState(branch?.lat != null ? String(branch.lat) : "");
  const [lng, setLng] = useState(branch?.lng != null ? String(branch.lng) : "");
  const [radius, setRadius] = useState(String(branch?.radius ?? 100));
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState("");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const latNum = toNumber(lat);
  const lngNum = toNumber(lng);
  const hasPlace = latNum != null && lngNum != null;
  const placeError =
    (latNum == null) !== (lngNum == null)
      ? "Kenglik va uzunlikni birga kiriting"
      : Number.isNaN(latNum) || Number.isNaN(lngNum) || (hasPlace && (Math.abs(latNum) > 90 || Math.abs(lngNum) > 180))
        ? "Joylashuv noto‘g‘ri"
        : "";
  const radiusNum = Number(radius);
  const radiusError = hasPlace && (!(radiusNum >= 10) || radiusNum > 100000) ? "Doira kamida 10 metr bo‘lsin" : "";
  const nameMissing = !name.trim();

  function detectLocation() {
    if (!navigator.geolocation) {
      setLocError("Brauzer joylashuvni qo‘llab-quvvatlamaydi");
      return;
    }
    setLocating(true);
    setLocError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setAccuracy(pos.coords.accuracy);
        setLocating(false);
      },
      () => {
        setLocError("Joylashuvga ruxsat berilmadi");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function save() {
    setTried(true);
    setError("");
    if (nameMissing || placeError || radiusError) return;
    setSaving(true);
    const res = await fetch(branch ? `/api/branches/${branch.id}` : "/api/branches", {
      method: branch ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        address: address.trim(),
        lat: hasPlace ? latNum : null,
        lng: hasPlace ? lngNum : null,
        radius: hasPlace ? radiusNum : 100,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      setError(await readError(res));
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <RfDrawer
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      title={branch ? branch.name : "Yangi filial"}
      width={560}
      className="rfm-xl"
      footer={
        <>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary btn-lg${saving ? " is-loading" : ""}`} disabled={saving}>
            {branch ? "Saqlash" : "Qo‘shish"}
          </button>
        </>
      }
    >
      <RfField label="Filial nomi" required error={tried && nameMissing ? "Kiriting" : undefined}>
        <span className={`control${tried && nameMissing ? " is-error" : ""}`}>
          <input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Masalan: Chilonzor filiali"
            maxLength={80}
          />
        </span>
      </RfField>

      <RfField label="Manzil" optional>
        <span className="control">
          <input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="Masalan: Chilonzor tumani, 9-kvartal"
            maxLength={160}
          />
        </span>
      </RfField>

      <div className="fl-place">
        <div className="fl-place-head">
          <div>
            <b>Joylashuv</b>
            <span>
              Xodimlar faqat shu nuqta atrofida kelganini belgilay oladi. Belgilanmasa, joylashuv tekshirilmaydi.
            </span>
          </div>
          <div className="xd-place">
            <button type="button" className="btn btn-secondary" disabled={locating} onClick={detectLocation}>
              {locating ? <Loader2 className="ic xd-spin" size={16} /> : <MapPin className="ic" size={16} />}
              Joylashuvni aniqlash
            </button>
            {(lat || lng) && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setLat("");
                  setLng("");
                  setAccuracy(null);
                }}
              >
                Olib tashlash
              </button>
            )}
          </div>
        </div>

        <div className="rfm-grid-2">
          <RfField label="Kenglik (lat)" error={tried && placeError ? placeError : undefined}>
            <span className={`control${tried && placeError ? " is-error" : ""}`}>
              <input
                className="mono"
                inputMode="decimal"
                value={lat}
                onChange={(event) => setLat(event.target.value)}
                placeholder="41.311081"
              />
            </span>
          </RfField>
          <RfField label="Uzunlik (lng)">
            <span className={`control${tried && placeError ? " is-error" : ""}`}>
              <input
                className="mono"
                inputMode="decimal"
                value={lng}
                onChange={(event) => setLng(event.target.value)}
                placeholder="69.240562"
              />
            </span>
          </RfField>
        </div>

        {hasPlace && !placeError && (
          <>
            <RfField label="Ruxsat doirasi" error={tried && radiusError ? radiusError : undefined}>
              <span className={`control${tried && radiusError ? " is-error" : ""}`}>
                <GroupedInput value={radius} onChange={setRadius} />
                <span className="addon">metr</span>
              </span>
            </RfField>
            <span className="xd-status-line xd-pos">
              <CheckCircle2 className="ic" size={14} /> Joylashuv belgilandi
              {accuracy != null && <> · aniqligi ~{Math.round(accuracy)} metr</>}
              <a
                className="fl-map"
                href={googleMapsUrl(latNum as number, lngNum as number)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Xaritada ochish <ExternalLink className="ic" size={12} />
              </a>
            </span>
          </>
        )}
        {locError && (
          <span className="xd-status-line xd-neg">
            <AlertTriangle className="ic" size={14} /> {locError}
          </span>
        )}
      </div>

      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfDrawer>
  );
}
