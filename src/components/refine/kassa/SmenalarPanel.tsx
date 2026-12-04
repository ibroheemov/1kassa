"use client";

import type { ReactNode } from "react";
import { ShiftsCard, type Shift } from "../moliya/ShiftsCard";
import type { KassaTabProps } from "./KassaBar";

/** Kassa -> Smenalar tab: cashier shifts, their counts and totals. */
export function SmenalarPanel(
  props: KassaTabProps & { shifts: Shift[]; canForceClose: boolean; loaded: boolean; onChanged: () => void; actions: ReactNode },
) {
  return <ShiftsCard {...props} />;
}
