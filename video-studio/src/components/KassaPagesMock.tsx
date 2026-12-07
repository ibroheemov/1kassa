import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { COLOR, FONT, RADIUS, TYPE, WEIGHT } from "../brand/tokens";
import { uz } from "../brand/text";
import { EASE, progress } from "../lib/motion";
import { som } from "./format";

// Two app screens an owner checks at closing, redrawn at video size with the app's own labels:
// Sotuvlar (period "Bugun": "Jami savdo", "Cheklar") and then Kassa (columns Kassa / Smena / Naqd), where
// "Naqd" is the cash the system expects in that drawer.

export type KassaPagesMockProps = {
  todaySales: number;
  receipts: number;
  drawer: { name: string; cashier: string; cash: number };
  switchAt: number; // frame of the tap that opens the Kassa page
  countFrom?: number;
};

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.medium, fontSize: TYPE.label, color: COLOR.uiText2 }}>{children}</span>
);

export const KassaPagesMock: React.FC<KassaPagesMockProps> = ({ todaySales, receipts, drawer, switchAt, countFrom = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const count = interpolate(frame, [countFrom, countFrom + 0.9 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.out });
  const sw = progress(frame, switchAt, 0.4 * fps);
  const cashCount = interpolate(frame, [switchAt + 6, switchAt + 6 + 0.8 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.out });
  const tap = interpolate(frame, [switchAt - 10, switchAt - 4, switchAt + 4], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const tabs = ["Sotuvlar", "Kassa"];
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column" }}>
      {/* Screen title + tab bar */}
      <div style={{ padding: "64px 40px 20px", display: "flex", gap: 14 }}>
        {tabs.map((t, i) => {
          const on = i === 0 ? sw < 0.5 : sw >= 0.5;
          return (
            <div
              key={t}
              style={{
                position: "relative",
                padding: "14px 30px",
                borderRadius: RADIUS.pill,
                fontFamily: FONT.ui,
                fontWeight: WEIGHT.bold,
                fontSize: TYPE.label,
                backgroundColor: on ? COLOR.primary : COLOR.uiLine,
                color: on ? COLOR.white : COLOR.uiText2,
              }}
            >
              {t}
              {i === 1 ? (
                <span
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: "50%",
                    width: 90,
                    height: 90,
                    marginLeft: -45,
                    marginTop: -45,
                    borderRadius: 999,
                    backgroundColor: COLOR.primary,
                    opacity: tap * 0.35,
                    scale: 0.6 + tap * 0.6,
                  }}
                />
              ) : null}
            </div>
          );
        })}
      </div>
      <div style={{ position: "relative", flex: 1 }}>
        {/* Sotuvlar */}
        <div style={{ position: "absolute", inset: 0, padding: "10px 40px", display: "flex", flexDirection: "column", gap: 22, opacity: 1 - sw, translate: `${-sw * 120}px 0px` }}>
          <div style={{ alignSelf: "flex-start", fontFamily: FONT.ui, fontWeight: WEIGHT.bold, fontSize: TYPE.label, color: COLOR.primary, backgroundColor: COLOR.primarySoft, padding: "8px 24px", borderRadius: RADIUS.pill }}>
            Bugun
          </div>
          <div style={{ backgroundColor: COLOR.primary, borderRadius: 32, padding: "30px 34px", display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.medium, fontSize: TYPE.label, color: COLOR.primarySoft }}>Jami savdo</span>
            <span style={{ fontFamily: FONT.display, fontWeight: WEIGHT.bold, fontSize: 84, color: COLOR.white, letterSpacing: "-0.03em" }}>{som(todaySales * count)}</span>
          </div>
          <div style={{ backgroundColor: COLOR.uiSurface, borderRadius: 32, padding: "26px 34px", display: "flex", justifyContent: "space-between", alignItems: "baseline", border: `2px solid ${COLOR.uiLine}` }}>
            <Label>Cheklar</Label>
            <span style={{ fontFamily: FONT.display, fontWeight: WEIGHT.bold, fontSize: 64, color: COLOR.uiText }}>{Math.round(receipts * count)}</span>
          </div>
        </div>
        {/* Kassa */}
        <div style={{ position: "absolute", inset: 0, padding: "10px 40px", display: "flex", flexDirection: "column", gap: 22, opacity: sw, translate: `${(1 - sw) * 120}px 0px` }}>
          <div style={{ backgroundColor: COLOR.uiSurface, borderRadius: 32, border: `2px solid ${COLOR.uiLine}`, overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "18px 34px", backgroundColor: COLOR.uiBg }}>
              <Label>Kassa</Label>
              <Label>Naqd</Label>
            </div>
            <div style={{ padding: "24px 34px", display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.bold, fontSize: 52, color: COLOR.uiText }}>{uz(drawer.name)}</span>
                <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.bold, fontSize: TYPE.label, color: COLOR.uiSuccessText, backgroundColor: COLOR.uiSuccessSoft, padding: "4px 18px", borderRadius: RADIUS.pill }}>
                  {uz(drawer.cashier)}
                </span>
              </div>
              <span
                style={{
                  alignSelf: "flex-end",
                  fontFamily: FONT.display,
                  fontWeight: WEIGHT.bold,
                  fontSize: 84,
                  color: COLOR.uiText,
                  letterSpacing: "-0.03em",
                  backgroundColor: `rgba(255, 200, 61, ${0.35 * cashCount})`,
                  padding: "0 12px",
                  borderRadius: 16,
                }}
              >
                {som(drawer.cash * cashCount)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
