import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { COLOR, FONT, SAFE_BOX, TYPE, WEIGHT } from "../brand/tokens";
import { uz } from "../brand/text";
import { EASE, progress } from "../lib/motion";
import { BrandMark } from "./BrandMark";

// The closing logo: at most 2 s (60 frames). Put it in a <Sequence durationInFrames={2 * fps}>.
// The lockup settles into place (no spin, no bounce), then the optional line underneath.

export const LogoEnd: React.FC<{ line?: string; cta?: string; ground?: string }> = ({ line, cta, ground = COLOR.navy }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = progress(frame, 0, 0.6 * fps);
  const lineP = progress(frame, 0.45 * fps, 0.5 * fps);
  const outro = interpolate(frame, [1.75 * fps, 2 * fps], [1, 0.96], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.in });
  return (
    <AbsoluteFill style={{ backgroundColor: ground }}>
      <div
        style={{
          position: "absolute",
          left: SAFE_BOX.x,
          top: SAFE_BOX.y,
          width: SAFE_BOX.width,
          height: SAFE_BOX.height,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 40,
          scale: outro,
        }}
      >
        <div style={{ opacity: p, translate: `0px ${(1 - p) * 40}px` }}>
          <BrandMark size={150} />
        </div>
        {line ? (
          <div
            style={{
              fontFamily: FONT.ui,
              fontWeight: WEIGHT.medium,
              fontSize: TYPE.label,
              color: COLOR.textOnDarkMuted,
              textAlign: "center",
              opacity: lineP,
              translate: `0px ${(1 - lineP) * 16}px`,
            }}
          >
            {uz(line)}
          </div>
        ) : null}
        {cta ? (
          <div
            style={{
              fontFamily: FONT.ui,
              fontWeight: WEIGHT.bold,
              fontSize: TYPE.label,
              color: COLOR.accent,
              textAlign: "center",
              opacity: progress(frame, 0.7 * fps, 0.4 * fps),
            }}
          >
            {uz(cta)}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
