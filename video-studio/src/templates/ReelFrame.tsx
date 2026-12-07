import React from "react";
import type { Caption } from "@remotion/captions";
import { AbsoluteFill } from "remotion";
import { COLOR } from "../brand/tokens";
import { SafeZoneGuides } from "../components/SafeZoneGuides";
import { Subtitles } from "../components/Subtitles";

// The base of every Reel: ground colour, the scenes (children), subtitles on top, and the guides overlay.
export type ReelFrameProps = {
  children: React.ReactNode;
  captions?: Caption[];
  captionsOffsetMs?: number;
  guides?: boolean;
  ground?: string;
};

export const ReelFrame: React.FC<ReelFrameProps> = ({ children, captions, captionsOffsetMs, guides = false, ground = COLOR.navy }) => (
  <AbsoluteFill style={{ backgroundColor: ground }}>
    {children}
    {captions && captions.length > 0 ? <Subtitles captions={captions} offsetMs={captionsOffsetMs} /> : null}
    <SafeZoneGuides show={guides} />
  </AbsoluteFill>
);
