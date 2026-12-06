import React from "react";
import { AbsoluteFill, getInputProps, getRemotionEnvironment } from "remotion";
import { COLOR, FONT, SAFE, SAFE_BOX, VIDEO } from "../brand/tokens";

// Red overlay of the Reels/Shorts UI zones. Switch on with the `guides` prop in Studio.
// In a render it only appears when the render was started with --guides (`npm run stills -- Id 30 --guides`),
// so an export can never carry it by accident.

const guidesAllowed = (wanted: boolean) => {
  const env = getRemotionEnvironment();
  if (!env.isRendering) return wanted;
  const input = getInputProps() as { guides?: boolean };
  return input.guides === true;
};

const Zone: React.FC<{ style: React.CSSProperties; label: string }> = ({ style, label }) => (
  <div
    style={{
      position: "absolute",
      background: COLOR.guideFill,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: COLOR.guide,
      fontFamily: FONT.ui,
      fontSize: 28,
      fontWeight: 700,
      ...style,
    }}
  >
    {label}
  </div>
);

export const SafeZoneGuides: React.FC<{ show: boolean }> = ({ show }) => {
  if (!guidesAllowed(show)) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 1000 }}>
      <Zone label={`top ${SAFE.top}`} style={{ left: 0, top: 0, width: VIDEO.width, height: SAFE.top }} />
      <Zone label={`bottom ${SAFE.bottom}`} style={{ left: 0, bottom: 0, width: VIDEO.width, height: SAFE.bottom }} />
      <Zone label="" style={{ left: 0, top: SAFE.top, width: SAFE.left, height: SAFE_BOX.height }} />
      <Zone label="" style={{ right: 0, top: SAFE.top, width: SAFE.right, height: SAFE_BOX.height }} />
      <div
        style={{
          position: "absolute",
          left: SAFE_BOX.x,
          top: SAFE_BOX.y,
          width: SAFE_BOX.width,
          height: SAFE_BOX.height,
          outline: `3px dashed ${COLOR.guide}`,
        }}
      />
    </AbsoluteFill>
  );
};
