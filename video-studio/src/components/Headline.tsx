import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { COLOR, FONT, LINE_HEIGHT, TRACKING, TYPE, WEIGHT } from "../brand/tokens";
import { uz } from "../brand/text";
import { EASE } from "../lib/motion";

// A display headline whose words rise into place one after another, each from behind its own mask.
// Wrap a word in *asterisks* to paint it in the accent colour: "Kassa *1 daqiqada* ochiladi".
// Hold it at least TIMING.headlineHold seconds after the last word lands.

export type HeadlineProps = {
  text: string;
  size?: number;
  color?: string;
  accent?: string;
  align?: "left" | "center";
  // Frame (relative to the Sequence) when the first word starts, and frames between words.
  delay?: number;
  stagger?: number;
  style?: React.CSSProperties;
};

export const Headline: React.FC<HeadlineProps> = ({
  text,
  size = TYPE.headline,
  color = COLOR.textOnDark,
  accent = COLOR.accent,
  align = "left",
  delay = 0,
  stagger = 3,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fontSize = Math.max(size, TYPE.headlineMin);

  let inAccent = false;
  const words = uz(text)
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => {
      const starts = raw.startsWith("*");
      const ends = raw.endsWith("*");
      if (starts) inAccent = true;
      const word = { text: raw.replace(/\*/g, ""), accent: inAccent };
      if (ends) inAccent = false;
      return word;
    });

  return (
    <div
      style={{
        fontFamily: FONT.display,
        fontWeight: WEIGHT.black,
        fontSize,
        lineHeight: LINE_HEIGHT.display,
        letterSpacing: TRACKING.display,
        color,
        textAlign: align,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: align === "center" ? "center" : "flex-start",
        columnGap: "0.24em",
        ...style,
      }}
    >
      {words.map((w, i) => {
        const start = delay + i * stagger;
        const y = interpolate(frame, [start, start + 0.45 * fps], [105, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: EASE.out,
        });
        return (
          <span key={i} style={{ display: "inline-block", overflow: "hidden", paddingBottom: "0.08em", marginBottom: "-0.08em" }}>
            <span style={{ display: "inline-block", translate: `0px ${y}%`, color: w.accent ? accent : color }}>{w.text}</span>
          </span>
        );
      })}
    </div>
  );
};
