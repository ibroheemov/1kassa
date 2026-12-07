import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { COLOR, FONT, RADIUS, TYPE, WEIGHT } from "../brand/tokens";
import { uz } from "../brand/text";
import { progress } from "../lib/motion";
import { som } from "./format";

// The app's "Smenani yopish" (close shift) count, redrawn at video size. Wording is the app's own
// (src/components/shift/ShiftGate.tsx): the cashier counts the drawer blind, then sees the result.

export type ShiftCloseMockProps = {
  counted: number;
  difference: number; // counted - expected; negative = kamomad
  typeFrom: number; // frame typing starts
  typeFrames?: number;
  resultAt: number; // frame the result shows
};

export const ShiftCloseMock: React.FC<ShiftCloseMockProps> = ({ counted, difference, typeFrom, typeFrames = 24, resultAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const digits = String(counted);
  const shown = Math.round(interpolate(frame, [typeFrom, typeFrom + typeFrames], [0, digits.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const typed = shown > 0 ? Number(digits.slice(0, shown)) : 0;
  const caret = frame < resultAt && Math.floor(frame / 15) % 2 === 0;
  const r = progress(frame, resultAt, 0.35 * fps);
  const press = interpolate(frame, [resultAt - 6, resultAt - 3, resultAt], [1, 0.96, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const short = difference < 0;
  return (
    <div style={{ position: "absolute", inset: 0, padding: "70px 40px 0", display: "flex", flexDirection: "column", gap: 28 }}>
      <div style={{ fontFamily: FONT.display, fontWeight: WEIGHT.bold, fontSize: 64, color: COLOR.uiText, letterSpacing: "-0.03em" }}>{uz("Smenani yopish")}</div>
      <div style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.medium, fontSize: TYPE.label, color: COLOR.uiText2, lineHeight: 1.25 }}>
        {uz("Kassadagi naqd pulni sanab, summasini kiriting.")}
      </div>
      <div
        style={{
          backgroundColor: COLOR.uiSurface,
          border: `3px solid ${COLOR.primary}`,
          borderRadius: 28,
          padding: "26px 30px",
          fontFamily: FONT.display,
          fontWeight: WEIGHT.bold,
          fontSize: 72,
          color: COLOR.uiText,
          letterSpacing: "-0.02em",
          display: "flex",
          alignItems: "center",
          minHeight: 100,
        }}
      >
        {shown > 0 ? som(typed) : ""}
        <span style={{ width: 4, height: 70, marginLeft: 6, backgroundColor: caret ? COLOR.primary : "transparent" }} />
      </div>
      <div
        style={{
          backgroundColor: COLOR.primary,
          color: COLOR.white,
          borderRadius: RADIUS.pill,
          padding: "26px 0",
          textAlign: "center",
          fontFamily: FONT.ui,
          fontWeight: WEIGHT.bold,
          fontSize: 52,
          scale: press,
          opacity: 1 - r * 0.4,
        }}
      >
        {uz("Smenani yopish")}
      </div>
      <div
        style={{
          opacity: r,
          translate: `0px ${(1 - r) * 30}px`,
          backgroundColor: short ? COLOR.uiDangerSoft : COLOR.uiSuccessSoft,
          border: `3px solid ${short ? COLOR.uiDangerText : COLOR.uiSuccessText}`,
          borderRadius: 28,
          padding: "26px 30px",
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.bold, fontSize: 52, color: COLOR.uiText }}>{uz("Smena yopildi")}</span>
        <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.bold, fontSize: 56, color: short ? COLOR.uiDangerText : COLOR.uiSuccessText }}>
          {uz(difference === 0 ? "Sanalgan pul to‘g‘ri chiqdi." : `${short ? "Kamomad" : "Ortiqcha"}: ${som(Math.abs(difference))}`)}
        </span>
        {difference !== 0 ? (
          <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.medium, fontSize: TYPE.label, color: COLOR.uiText2 }}>{uz("Administrator ko‘rib chiqadi.")}</span>
        ) : null}
      </div>
    </div>
  );
};
