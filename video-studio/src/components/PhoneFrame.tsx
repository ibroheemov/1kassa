import React from "react";
import { COLOR } from "../brand/tokens";

// A plain modern phone body for showing product UI. No brand of phone, no glare, no glow.
export const PHONE = { width: 868, height: 1560, bezel: 18, radius: 92 } as const;

export const PhoneFrame: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div
    style={{
      width: PHONE.width,
      height: PHONE.height,
      borderRadius: PHONE.radius,
      backgroundColor: "#05080F",
      padding: PHONE.bezel,
      boxShadow: `0 60px 140px ${COLOR.navyDeep}`,
      ...style,
    }}
  >
    <div style={{ width: "100%", height: "100%", borderRadius: PHONE.radius - PHONE.bezel, overflow: "hidden", backgroundColor: COLOR.uiBg, position: "relative" }}>
      {children}
    </div>
  </div>
);
