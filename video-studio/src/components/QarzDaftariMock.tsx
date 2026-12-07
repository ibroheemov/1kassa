import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { COLOR, FONT, RADIUS, TYPE, WEIGHT } from "../brand/tokens";
import { uz } from "../brand/text";
import { EASE, progress } from "../lib/motion";
import { som } from "./format";

// The app's Qarz daftari page, redrawn at video size (labels and statuses as in QarzDaftariView.tsx).
// Text stays >= 44 px, so it shows fewer rows than the real page. Replace with a real screen recording
// when one exists; this is for explainers and drafts.

export type QarzRow = { name: string; total: number; paid: number; due: string; status: "open" | "overdue" | "paid" };

const BADGE: Record<QarzRow["status"], { label: string; bg: string; fg: string }> = {
  open: { label: "Ochiq", bg: COLOR.uiWarningSoft, fg: COLOR.uiWarningText },
  overdue: { label: "Muddati o‘tgan", bg: COLOR.uiDangerSoft, fg: COLOR.uiDangerText },
  paid: { label: "To‘langan", bg: COLOR.uiSuccessSoft, fg: COLOR.uiSuccessText },
};

export type QarzDaftariMockProps = {
  rows: QarzRow[];
  rowsInAt?: number; // frame the first row lands
  rowStagger?: number;
  overdueAt?: number; // frame the "Muddati o‘tgan" filter is tapped
  countFrom?: number; // frame the money numbers start counting up
};

const Row: React.FC<{ row: QarzRow; enter: number; collapse: number; countP: number }> = ({ row, enter, collapse, countP }) => {
  const b = BADGE[row.status];
  const left = row.total - row.paid;
  return (
    <div
      style={{
        opacity: enter * (1 - collapse),
        translate: `0px ${(1 - enter) * 40}px`,
        height: 222 * (1 - collapse),
        overflow: "hidden",
      }}
    >
      <div
        style={{
          backgroundColor: COLOR.uiSurface,
          borderRadius: 32,
          padding: "22px 30px",
          border: `2px solid ${row.status === "overdue" && collapse === 0 ? COLOR.uiDangerText : COLOR.uiLine}`,
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.bold, fontSize: 48, color: COLOR.uiText }}>{uz(row.name)}</span>
          <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.bold, fontSize: TYPE.label, color: b.fg, backgroundColor: b.bg, padding: "4px 18px", borderRadius: RADIUS.pill }}>
            {uz(b.label)}
          </span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ fontFamily: FONT.display, fontWeight: WEIGHT.bold, fontSize: 52, color: COLOR.uiText, letterSpacing: "-0.02em" }}>
            {som(left * countP)}
          </span>
          <span style={{ fontFamily: FONT.ui, fontWeight: WEIGHT.medium, fontSize: TYPE.label, color: COLOR.uiText2 }}>{uz(row.due)}</span>
        </div>
      </div>
    </div>
  );
};

export const QarzDaftariMock: React.FC<QarzDaftariMockProps> = ({ rows, rowsInAt = 0, rowStagger = 4, overdueAt, countFrom = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tab = overdueAt === undefined ? 0 : progress(frame, overdueAt, 0.25 * fps);
  const countP = interpolate(frame, [countFrom, countFrom + 0.9 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.out });
  const filters = ["Hammasi", "Muddati o‘tgan"];
  return (
    <div style={{ position: "absolute", inset: 0, padding: "60px 34px 0", display: "flex", flexDirection: "column", gap: 26 }}>
      <div style={{ fontFamily: FONT.display, fontWeight: WEIGHT.bold, fontSize: 64, color: COLOR.uiText, letterSpacing: "-0.03em" }}>{uz("Qarz daftari")}</div>
      <div style={{ display: "flex", gap: 12, backgroundColor: COLOR.uiLine, padding: 8, borderRadius: RADIUS.pill }}>
        {filters.map((f, i) => {
          const on = i === 0 ? 1 - tab : tab;
          return (
            <div
              key={f}
              style={{
                flex: 1,
                textAlign: "center",
                padding: "12px 0",
                borderRadius: RADIUS.pill,
                fontFamily: FONT.ui,
                fontWeight: WEIGHT.bold,
                fontSize: TYPE.label,
                backgroundColor: on > 0.5 ? (i === 1 ? COLOR.uiDangerText : COLOR.uiSurface) : "transparent",
                color: on > 0.5 ? (i === 1 ? COLOR.white : COLOR.uiText) : COLOR.uiText2,
              }}
            >
              {uz(f)}
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {rows.map((r, i) => (
          <Row
            key={r.name}
            row={r}
            enter={progress(frame, rowsInAt + i * rowStagger, 0.4 * fps)}
            collapse={r.status === "overdue" ? 0 : tab}
            countP={countP}
          />
        ))}
      </div>
    </div>
  );
};
