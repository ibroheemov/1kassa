"use client";

import { useState, type ReactNode } from "react";
import { formatSom } from "@/lib/format";
import { RfField, RfModal } from "../RfModal";
import { readError } from "../xodimlar/shared";
import { KassaBar, type KassaTabProps } from "../kassa/KassaBar";

export type DrawerRow = {
  id: string;
  name: string;
  isMain: boolean;
  active: boolean;
  /** Cash the drawer should hold now; null when the viewer may not see it. */
  cash: number | null;
  shift: { id: string; openedByName: string; openedAt: string } | null;
};

export type DrawerEditing = { mode: "add" } | { mode: "rename"; drawer: DrawerRow };

/** The branch's cash drawers: what each holds and who has it open. Admins rename and turn drawers off. */
export function DrawersCard({
  drawers,
  canManage,
  onChanged,
  onRename,
  actions,
  loaded,
  tab,
  onTab,
}: KassaTabProps & {
  loaded: boolean;
  drawers: DrawerRow[];
  canManage: boolean;
  onChanged: () => void;
  onRename: (drawer: DrawerRow) => void;
  actions: ReactNode;
}) {
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  async function setActive(drawer: DrawerRow, active: boolean) {
    setBusyId(drawer.id);
    setError("");
    const res = await fetch(`/api/drawers/${drawer.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active }),
    });
    setBusyId("");
    if (!res.ok) return setError(await readError(res));
    onChanged();
  }

  const showCash = drawers.some((d) => d.cash !== null);

  return (
    <div className="card sv-card">
      <KassaBar tab={tab} onTab={onTab}>
        {actions}
      </KassaBar>
      {error && <div className="alert alert-danger sv-error">{error}</div>}
      {loaded && (
      <div className="tbl-wrap">
        <table className="tbl sv-tbl">
          <thead>
            <tr>
              <th>Kassa</th>
              <th>Smena</th>
              {showCash && <th className="r">Naqd</th>}
              {canManage && <th className="r" aria-label="Amallar" />}
            </tr>
          </thead>
          <tbody>
            {drawers.map((d) => (
              <tr key={d.id} className={d.active ? undefined : "is-muted"}>
                <td>
                  <div className="sv-cell">
                    <b className="rf-ellipsis">{d.name}</b>
                    {(d.isMain || !d.active) && <span>{d.isMain ? "Asosiy" : "O‘chirilgan"}</span>}
                  </div>
                </td>
                <td>
                  {d.shift ? (
                    <span className="badge badge-sm badge-success">{d.shift.openedByName}</span>
                  ) : (
                    <span className="t-caption">Smena ochiq emas</span>
                  )}
                </td>
                {showCash && <td className="r mono">{d.cash === null ? "" : formatSom(d.cash)}</td>}
                {canManage && (
                  <td className="r">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRename(d)}>
                      Nomini o‘zgartirish
                    </button>
                    {!d.isMain && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busyId === d.id}
                        onClick={() => setActive(d, !d.active)}
                      >
                        {d.active ? "O‘chirish" : "Yoqish"}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}

/** Add or rename a drawer. Lives on the page (not in the Kassalar tab) so "Kassa qo‘shish" works from every tab. */
export function DrawerModal({
  editing,
  onClose,
  onSaved,
}: {
  editing: DrawerEditing | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  // Remount per opening so the field starts from the right name.
  return editing ? <DrawerForm key={editing.mode === "rename" ? editing.drawer.id : "add"} editing={editing} onClose={onClose} onSaved={onSaved} /> : null;
}

function DrawerForm({ editing, onClose, onSaved }: { editing: DrawerEditing; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(editing.mode === "rename" ? editing.drawer.name : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (!name.trim()) return setError("Kassa nomini kiriting");
    setSaving(true);
    setError("");
    const res =
      editing.mode === "add"
        ? await fetch("/api/drawers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          })
        : await fetch(`/api/drawers/${editing.drawer.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          });
    setSaving(false);
    if (!res.ok) return setError(await readError(res));
    onSaved();
    onClose();
  }

  return (
    <RfModal
      open
      onClose={onClose}
      busy={saving}
      onSubmit={save}
      width={440}
      title={editing.mode === "add" ? "Yangi kassa" : "Kassa nomi"}
      description={editing.mode === "add" ? "Masalan: 2-kassa. Kassada naqd pul va smena alohida yuritiladi." : undefined}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
            Bekor qilish
          </button>
          <button type="submit" className={`btn btn-primary${saving ? " is-loading" : ""}`} disabled={saving}>
            Saqlash
          </button>
        </>
      }
    >
      <RfField label="Nomi" required>
        <span className="control">
          <input autoFocus value={name} onChange={(event) => setName(event.target.value)} maxLength={60} />
        </span>
      </RfField>
      {error && (
        <div className="alert alert-danger rfm-alert" role="alert">
          <p>{error}</p>
        </div>
      )}
    </RfModal>
  );
}
