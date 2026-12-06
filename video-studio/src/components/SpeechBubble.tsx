import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { COLOR, FONT, LINE_HEIGHT, RADIUS, TRACKING, WEIGHT } from "../brand/tokens";
import { uz } from "../brand/text";
import { progress } from "../lib/motion";

// A quote said by someone in the scene. Settles in from below (no bounce). Tail on the left or right.
export const SpeechBubble: React.FC<{ text: string; size?: number; tail?: "left" | "right"; delay?: number; style?: React.CSSProperties }> = ({
  text,
  size = 96,
  tail = "left",
  delay = 0,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = progress(frame, delay, 0.35 * fps);
  return (
    <div style={{ position: "relative", opacity: p, translate: `0px ${(1 - p) * 60}px`, scale: 0.94 + 0.06 * p, ...style }}>
      <div
        style={{
          backgroundColor: COLOR.navy,
          color: COLOR.accent,
          fontFamily: FONT.display,
          fontWeight: WEIGHT.black,
          fontSize: size,
          lineHeight: LINE_HEIGHT.display,
          letterSpacing: TRACKING.display,
          padding: "44px 56px",
          borderRadius: RADIUS.card,
          boxShadow: `0 30px 80px ${COLOR.scrim}`,
        }}
      >
        {uz(text)}
      </div>
      <div
        style={{
          position: "absolute",
          bottom: -34,
          [tail]: 90,
          width: 0,
          height: 0,
          borderLeft: "36px solid transparent",
          borderRight: "36px solid transparent",
          borderTop: `40px solid ${COLOR.navy}`,
        }}
      />
    </div>
  );
};
