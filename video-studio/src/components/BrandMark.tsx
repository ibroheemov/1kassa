import React from "react";
import { Img, staticFile } from "remotion";
import { COLOR, FONT, TRACKING, WEIGHT } from "../brand/tokens";

// The 1kassa logo, exactly as the app ships it. Never redraw, recolour or regenerate it.
// - The mark is public/shared/1kassa-mark.svg, a byte-for-byte copy of the app's src/app/icon.svg.
// - The wordmark is the word "kassa" set in Sora Bold with -0.045em tracking, which is how the app builds it
//   (src/components/refine/KassaMark.tsx, KassaWordmark). The lockup geometry below is copied from KassaLogo.

const MARK_SRC = staticFile("shared/1kassa-mark.svg");

// In the 100x100 icon the receipt spans x 14..86; the app's mark crops it to an 80-wide box (x 10..90).
const CROP_LEFT = 0.1;
const CROP_WIDTH = 0.8;

export const Mark: React.FC<{ size: number; style?: React.CSSProperties }> = ({ size, style }) => (
  <div style={{ width: size * CROP_WIDTH, height: size, overflow: "hidden", position: "relative", flexShrink: 0, ...style }}>
    <Img src={MARK_SRC} style={{ position: "absolute", left: -size * CROP_LEFT, top: 0, width: size, height: size }} />
  </div>
);

const Wordmark: React.FC<{ size: number; color: string }> = ({ size, color }) => (
  <span
    style={{
      fontFamily: FONT.display,
      fontWeight: WEIGHT.bold,
      fontSize: size * (120 / 140),
      lineHeight: 1,
      letterSpacing: TRACKING.wordmark,
      color,
    }}
  >
    kassa
  </span>
);

// Same constant as the app: the mark is scaled so its "1" is as tall as the "k".
const LOCKUP_MARK_SCALE = (0.73 * (120 / 140)) / 0.45;

export type BrandMarkProps = {
  // Wordmark size in px (as KassaLogo's `size`). The mark is 1.39x that.
  size: number;
  variant?: "lockup" | "mark";
  onDark?: boolean;
  style?: React.CSSProperties;
};

export const BrandMark: React.FC<BrandMarkProps> = ({ size, variant = "lockup", onDark = true, style }) => {
  if (variant === "mark") {
    return <Mark size={size} style={style} />;
  }
  const mark = size * LOCKUP_MARK_SCALE;
  const shift = 0.085 * mark - 0.02 * size * (120 / 140);
  return (
    <div style={{ display: "inline-flex", alignItems: "center", ...style }} aria-label="1kassa">
      <div style={{ display: "flex", translate: `0px ${shift.toFixed(2)}px` }}>
        <Mark size={mark} />
      </div>
      <Wordmark size={size} color={onDark ? COLOR.textOnDark : COLOR.textOnLight} />
    </div>
  );
};
