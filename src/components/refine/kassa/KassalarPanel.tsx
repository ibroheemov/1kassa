"use client";

import type { ReactNode } from "react";
import { DrawersCard, type DrawerRow } from "../moliya/DrawersCard";
import type { KassaTabProps } from "./KassaBar";

/** Kassa -> Kassalar tab: the branch's cash drawers and who has each one open. */
export function KassalarPanel(
  props: KassaTabProps & {
    loaded: boolean;
    drawers: DrawerRow[];
    canManage: boolean;
    onChanged: () => void;
    onRename: (drawer: DrawerRow) => void;
    actions: ReactNode;
  },
) {
  return <DrawersCard {...props} />;
}
