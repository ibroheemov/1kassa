"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeftRight, HandCoins, Plus } from "lucide-react";
import { KassalarPanel } from "./KassalarPanel";
import { SmenalarPanel } from "./SmenalarPanel";
import { SmenaFarqlariPanel, type Handover } from "./SmenaFarqlariPanel";
import { OtkazmalarPanel } from "./OtkazmalarPanel";
import { NO_TRANSFERS, TransferModal, type TransferData } from "../../shift/CashTransfers";
import type { KassaTab } from "./KassaBar";
import { DrawerModal, type DrawerEditing, type DrawerRow } from "../moliya/DrawersCard";
import { CashRemovalModal } from "../moliya/HandoverModals";
import type { Shift } from "../moliya/ShiftsCard";
import "../sotuvlar.css";
import "../xodimlar/xodimlar.css";
import "../moliya/moliya.css";

export type { KassaTab };

/** New design -> Savdo -> Kassa: the drawers, the cashier shifts, transfers and shift differences, switched in the toolbar. */
export function KassaView({ initialTab }: { initialTab: KassaTab }) {
  const [tab, setTab] = useState<KassaTab>(initialTab);
  // Bumped after any change so every tab reloads its figures.
  const [version, setVersion] = useState(0);
  const [drawers, setDrawers] = useState<DrawerRow[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [canDecide, setCanDecide] = useState(false);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [canForceClose, setCanForceClose] = useState(false);
  // False until the first load finishes, so a tab shows nothing (not its empty message) while the data is on its way.
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<DrawerEditing | null>(null);
  const [removalOpen, setRemovalOpen] = useState(false);
  const [transfers, setTransfers] = useState<TransferData>(NO_TRANSFERS);
  const [transferOpen, setTransferOpen] = useState(false);

  // All the tabs' data is loaded here, once, so switching tabs is instant.
  const load = useCallback(async () => {
    const [drawerRes, handoverRes, shiftRes, transferRes] = await Promise.all([
      fetch("/api/drawers"),
      fetch("/api/handovers"),
      fetch("/api/shifts"),
      fetch("/api/transfers"),
    ]);
    setTransfers(transferRes.ok ? await transferRes.json() : NO_TRANSFERS);
    const drawerData = drawerRes.ok ? await drawerRes.json() : null;
    setDrawers(drawerData?.drawers ?? []);
    setCanManage(Boolean(drawerData?.canManage));
    const handoverData = handoverRes.ok ? await handoverRes.json() : null;
    setHandovers(handoverData?.handovers ?? []);
    setCanDecide(Boolean(handoverData?.canDecide));
    const shiftData = shiftRes.ok ? await shiftRes.json() : null;
    setShifts(shiftData?.shifts ?? []);
    setCanForceClose(Boolean(shiftData?.canForceClose));
    setLoaded(true);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the drawers on open and after any change
    load();
  }, [load, version]);

  const changed = useCallback(() => setVersion((v) => v + 1), []);

  const activeDrawers = drawers.filter((d) => d.active);
  // An administrator (canManage) may take cash from any drawer; others only from one with an open shift. With none
  // open the whole list stays, and the server says what is missing.
  const openDrawers = activeDrawers.filter((d) => d.shift);
  const removalDrawers = (canManage || openDrawers.length === 0 ? activeDrawers : openDrawers).map((d) => ({
    id: d.id,
    name: d.name,
    cash: d.cash ?? 0,
    hasPending: handovers.some((h) => h.status === "PENDING" && h.kind === "REMOVAL" && h.drawerId === d.id),
  }));

  // The same buttons on every tab: the secondary ones on the left of the primary one.
  const actions = (
    <>
      {activeDrawers.length > 1 && transfers.sources.length > 0 && (
        <button type="button" className="btn btn-secondary btn-lg" onClick={() => setTransferOpen(true)}>
          <ArrowLeftRight className="ic" size={18} />
          O‘tkazish
        </button>
      )}
      <button type="button" className="btn btn-secondary btn-lg" onClick={() => setRemovalOpen(true)}>
        <HandCoins className="ic" size={18} />
        Kassadan pul olish
      </button>
      {canManage && (
        <button type="button" className="btn btn-primary btn-lg" onClick={() => setEditing({ mode: "add" })}>
          <Plus className="ic" size={18} />
          Kassa qo‘shish
        </button>
      )}
    </>
  );

  return (
    <div className="sv-page xd-page mo-page">
      {tab === "kassalar" && (
        <KassalarPanel
          tab={tab}
          onTab={setTab}
          actions={actions}
          drawers={drawers}
          loaded={loaded}
          canManage={canManage}
          onChanged={changed}
          onRename={(drawer) => setEditing({ mode: "rename", drawer })}
        />
      )}
      {tab === "smenalar" && (
        <SmenalarPanel
          tab={tab}
          onTab={setTab}
          actions={actions}
          shifts={shifts}
          canForceClose={canForceClose}
          loaded={loaded}
          onChanged={changed}
        />
      )}
      {tab === "otkazmalar" && (
        <OtkazmalarPanel tab={tab} onTab={setTab} actions={actions} transfers={transfers.transfers} loaded={loaded} onChanged={changed} />
      )}
      {tab === "smena-farqlari" && (
        <SmenaFarqlariPanel
          tab={tab}
          onTab={setTab}
          actions={actions}
          handovers={handovers}
          canDecide={canDecide}
          loaded={loaded}
          onChanged={changed}
        />
      )}

      {transferOpen && (
        <TransferModal
          data={transfers}
          cash={Object.fromEntries(drawers.flatMap((d) => (d.cash === null ? [] : [[d.id, d.cash]])))}
          onClose={() => setTransferOpen(false)}
          onSaved={changed}
        />
      )}
      <DrawerModal editing={editing} onClose={() => setEditing(null)} onSaved={changed} />
      {removalOpen && (
        <CashRemovalModal
          drawers={removalDrawers}
          defaultDrawerId={(openDrawers[0] ?? activeDrawers[0])?.id ?? ""}
          onClose={() => setRemovalOpen(false)}
          onSaved={changed}
        />
      )}
    </div>
  );
}
