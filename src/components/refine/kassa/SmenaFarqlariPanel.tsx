"use client";

import { useState, type ReactNode } from "react";
import { Check, Scale, X } from "lucide-react";
import { formatDateTime, formatSom } from "@/lib/format";
import { readError } from "../xodimlar/shared";
import { KassaBar, KassaEmpty, type KassaTabProps } from "./KassaBar";

export type Handover = {
  id: string;
  handedOverBy: string;
  receivedBy: string;
  note: string | null;
  cashAmount: number;
  cardAmount: number;
  totalAmount: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  kind: "REMOVAL" | "SHIFT";
  drawerId: string;
  drawer?: { name: string };
  difference: number;
  countedCash: number | null;
  createdAt: string;
};

const HANDOVER_STATUS: Record<Handover["status"], [string, string]> = {
  PENDING: ["Kutilmoqda", "badge-warning"],
  APPROVED: ["Tasdiqlangan", "badge-success"],
  REJECTED: ["Rad etilgan", "badge-danger"],
};

/** Kassa -> Smena farqlari tab: cash taken out of drawers and shift count differences, waiting for approval. */
export function SmenaFarqlariPanel({
  tab,
  onTab,
  actions,
  handovers,
  canDecide,
  loaded,
  onChanged,
}: KassaTabProps & { actions: ReactNode; handovers: Handover[]; canDecide: boolean; loaded: boolean; onChanged: () => void }) {
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  // Name the drawer only when the records come from more than one.
  const severalDrawers = new Set(handovers.map((h) => h.drawerId)).size > 1;

  async function decide(handover: Handover, status: "APPROVED" | "REJECTED") {
    setDecidingId(handover.id);
    setActionError("");
    const res = await fetch(`/api/handovers/${handover.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setDecidingId(null);
    if (!res.ok) setActionError(await readError(res));
    // Reload either way: a refusal usually means the list on screen is out of date.
    onChanged();
  }

  return (
    <>
      <div className="card sv-card">
        <KassaBar tab={tab} onTab={onTab}>
          {actions}
        </KassaBar>

        {actionError && <div className="alert alert-danger sv-error">{actionError}</div>}

        {!loaded ? null : handovers.length === 0 ? (
          <KassaEmpty
            icon={<Scale className="xd-empty-ic" size={48} strokeWidth={1.75} aria-hidden="true" />}
            title="Hali yozuv yo‘q"
            text="Kassadan olingan pul va smena farqlari tasdiqlash uchun shu yerda ko‘rinadi."
          />
        ) : (
          <div className="tbl-wrap">
            <table className="tbl sv-tbl">
              <thead>
                <tr>
                  <th>Sana</th>
                  <th>Turi</th>
                  <th>Kimdan → kimga</th>
                  <th className="r">Summa</th>
                  <th>Holat</th>
                  <th className="r" aria-label="Amallar" />
                </tr>
              </thead>
              <tbody>
                {handovers.map((h) => (
                  <tr key={h.id}>
                    <td className="mono">{formatDateTime(h.createdAt)}</td>
                    <td>
                      <div className="sv-cell">
                        <b>{h.kind === "SHIFT" ? "Smena farqi" : "Pul olish"}</b>
                        {severalDrawers && h.drawer && <span>{h.drawer.name}</span>}
                      </div>
                    </td>
                    <td>
                      <div className="sv-cell">
                        <b className="rf-ellipsis">
                          {h.handedOverBy} → {h.receivedBy}
                        </b>
                        {h.note && <span className="rf-ellipsis">{h.note}</span>}
                      </div>
                    </td>
                    <td className="r">
                      <div className="sv-cell sv-amount">
                        <b className="mono">{formatSom(h.kind === "SHIFT" ? (h.countedCash ?? 0) : h.cashAmount)}</b>
                        {h.kind === "SHIFT" &&
                          (h.difference === 0 ? (
                            <span>Farq yo‘q</span>
                          ) : (
                            <span className={h.difference < 0 ? "mo-short" : "mo-over"}>
                              {h.difference < 0 ? "Kamomad −" : "Ortiqcha +"}
                              {formatSom(Math.abs(h.difference))}
                            </span>
                          ))}
                        {h.kind === "REMOVAL" && h.cardAmount > 0 && <span>karta {formatSom(h.cardAmount)}</span>}
                      </div>
                    </td>
                    <td>
                      <span className={`badge badge-sm ${HANDOVER_STATUS[h.status][1]}`}>{HANDOVER_STATUS[h.status][0]}</span>
                    </td>
                    <td className="r">
                      {h.status === "PENDING" && canDecide && (
                        <div className="mo-decide">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={decidingId === h.id}
                            onClick={() => decide(h, "REJECTED")}
                          >
                            <X className="ic" size={14} />
                            Rad etish
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={decidingId === h.id}
                            onClick={() => decide(h, "APPROVED")}
                          >
                            <Check className="ic" size={14} />
                            Tasdiqlash
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
