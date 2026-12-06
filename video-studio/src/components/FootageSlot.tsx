import React from "react";
import { Video } from "@remotion/media";
import {
  AbsoluteFill,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { COLOR, FONT, SAFE, SAFE_BOX, TYPE, WEIGHT } from "../brand/tokens";
import { uz } from "../brand/text";
import { EASE } from "../lib/motion";

// A live-action shot. With `src` (a file under public/), plays the clip full-bleed with a slow push.
// A still (.jpg/.jpeg/.png/.webp) gets the same push plus a gentle drift (`drift` px, seeded by the caller).
// Without it, shows a clearly marked placeholder describing the shot to film, for animatics.
// A placeholder must never reach an export: render-qa checks for it.

export type FootageSlotProps = {
  src?: string;
  trimBefore?: number; // frames to skip at the start of the clip
  shot: string; // what to film, shown on the placeholder
  push?: number; // end scale of the slow push
  darken?: number; // 0..1 overlay, for text readability
  drift?: [number, number]; // stills only: x/y travel in px over the shot
};

const isStill = (src: string) => /\.(jpe?g|png|webp)$/i.test(src);

export const FootageSlot: React.FC<FootageSlotProps> = ({
  src,
  trimBefore,
  shot,
  push = 1.06,
  darken = 0.2,
  drift = [0, -24],
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const scale = interpolate(frame, [0, durationInFrames], [1, push], {
    extrapolateRight: "clamp",
    easing: EASE.inOut,
  });
  if (src) {
    return (
      <AbsoluteFill
        style={{ backgroundColor: COLOR.navyDeep, overflow: "hidden" }}
      >
        <AbsoluteFill style={{ scale }}>
          {isStill(src) ? (
            <Img
              src={staticFile(src)}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                translate: `${interpolate(frame, [0, durationInFrames], [0, drift[0]], { extrapolateRight: "clamp" })}px ${interpolate(frame, [0, durationInFrames], [0, drift[1]], { extrapolateRight: "clamp" })}px`,
              }}
            />
          ) : (
            <Video
              src={staticFile(src)}
              trimBefore={trimBefore}
              muted
              objectFit="cover"
              style={{ width: "100%", height: "100%" }}
            />
          )}
        </AbsoluteFill>
        <AbsoluteFill
          style={{ backgroundColor: COLOR.navyDeep, opacity: darken }}
        />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ backgroundColor: COLOR.navyDeep }}>
      <div
        style={{
          position: "absolute",
          left: SAFE.left,
          top: SAFE.top + SAFE_BOX.height * 0.42,
          width: SAFE_BOX.width,
          border: `3px dashed ${COLOR.textOnDarkMuted}`,
          borderRadius: 24,
          padding: "28px 32px",
          display: "flex",
          flexDirection: "column",
          gap: 10,
          opacity: 0.85,
        }}
      >
        <span
          style={{
            fontFamily: FONT.ui,
            fontWeight: WEIGHT.bold,
            fontSize: TYPE.label,
            color: COLOR.accent,
          }}
        >
          FOOTAGE
        </span>
        <span
          style={{
            fontFamily: FONT.ui,
            fontWeight: WEIGHT.medium,
            fontSize: TYPE.label,
            color: COLOR.textOnDark,
            lineHeight: 1.25,
          }}
        >
          {uz(shot)}
        </span>
      </div>
    </AbsoluteFill>
  );
};
