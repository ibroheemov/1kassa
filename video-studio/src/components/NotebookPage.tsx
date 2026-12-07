import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COLOR, FONT, WEIGHT } from "../brand/tokens";
import { uz } from "../brand/text";
import { EASE } from "../lib/motion";
import { seededList } from "../lib/random";

// A paper qarz daftari page: cream paper, blue rules, red margin, handwritten-style entries in ink.
// Entries can be struck through (strikeAt = frame the red line is drawn) to show a messy, unreliable ledger.

export type NotebookEntry = { name: string; amount: string; strikeAt?: number; smudge?: boolean };

export const NotebookPage: React.FC<{ entries: NotebookEntry[]; seed?: number; lineGap?: number; style?: React.CSSProperties }> = ({
  entries,
  seed = 11,
  lineGap = 118,
  style,
}) => {
  const frame = useCurrentFrame();
  const jitter = seededList(seed, entries.length * 3);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundColor: COLOR.paperCream,
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${lineGap - 3}px, ${COLOR.paperLine} ${lineGap - 3}px, ${COLOR.paperLine} ${lineGap}px)`,
        backgroundPosition: "0px 40px",
        ...style,
      }}
    >
      <div style={{ position: "absolute", top: 0, bottom: 0, left: 150, width: 4, backgroundColor: COLOR.paperMargin, opacity: 0.7 }} />
      {entries.map((e, i) => {
        const rot = (jitter[i * 3] - 0.5) * 3;
        const dx = jitter[i * 3 + 1] * 30;
        const strike = e.strikeAt === undefined ? 0 : interpolate(frame, [e.strikeAt, e.strikeAt + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.out });
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 190 + dx,
              top: 40 + lineGap * (i + 2) - 92,
              display: "flex",
              gap: 40,
              alignItems: "baseline",
              rotate: `${rot}deg`,
              fontFamily: FONT.ui,
              fontWeight: WEIGHT.medium,
              fontSize: 64,
              color: COLOR.ink,
              filter: e.smudge ? "blur(2.2px)" : undefined,
              opacity: e.smudge ? 0.75 : 0.92,
            }}
          >
            <span>{uz(e.name)}</span>
            <span style={{ position: "relative" }}>
              {uz(e.amount)}
              <span
                style={{
                  position: "absolute",
                  left: -10,
                  top: "52%",
                  height: 8,
                  width: `${strike * 112}%`,
                  backgroundColor: COLOR.inkStrike,
                  borderRadius: 4,
                  rotate: "-4deg",
                }}
              />
            </span>
          </div>
        );
      })}
    </div>
  );
};
