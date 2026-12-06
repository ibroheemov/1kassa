import React, { useMemo } from "react";
import type { Caption } from "@remotion/captions";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { COLOR, FONT, LINE_HEIGHT, SAFE, SAFE_BOX, SUBTITLE, TYPE, VIDEO, WEIGHT } from "../brand/tokens";
import { uz } from "../brand/text";
import { EASE } from "../lib/motion";

// Word-timed subtitles, max 2 lines, sitting just above the bottom safe zone.
// Input is Remotion's Caption[] (one entry per word, times in ms), as written by `npm run subs`.
// The word being spoken is the accent colour; the rest are white.

type Page = { startMs: number; endMs: number; words: Caption[] };

// Group words into pages that fit in 2 lines: break on length, on a long pause, or after . ! ?
export const paginate = (captions: Caption[], maxChars = SUBTITLE.maxCharsPerPage, pauseMs = 450): Page[] => {
  const pages: Page[] = [];
  let current: Caption[] = [];
  let chars = 0;
  const flush = () => {
    if (current.length === 0) return;
    pages.push({ startMs: current[0].startMs, endMs: current[current.length - 1].endMs, words: current });
    current = [];
    chars = 0;
  };
  captions.forEach((c, i) => {
    const word = c.text.trim();
    const prev = captions[i - 1];
    const gap = prev ? c.startMs - prev.endMs : 0;
    if (current.length > 0 && (chars + word.length + 1 > maxChars || gap > pauseMs)) flush();
    current.push({ ...c, text: word });
    chars += word.length + 1;
    if (/[.!?…]$/.test(word) || c.pageBreakAfter) flush();
  });
  flush();
  // A page stays up until the next one starts, so the screen never flashes empty mid-sentence.
  for (let i = 0; i < pages.length - 1; i++) {
    const gap = pages[i + 1].startMs - pages[i].endMs;
    if (gap < 700) pages[i].endMs = pages[i + 1].startMs;
  }
  return pages;
};

export type SubtitlesProps = {
  captions: Caption[];
  // Shift all captions (ms), e.g. when the voice starts after a cold open.
  offsetMs?: number;
};

export const Subtitles: React.FC<SubtitlesProps> = ({ captions, offsetMs = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pages = useMemo(() => paginate(captions), [captions]);
  const nowMs = (frame / fps) * 1000 - offsetMs;
  const page = pages.find((p) => nowMs >= p.startMs && nowMs < p.endMs + 120);
  if (!page) return null;

  const enter = interpolate(nowMs, [page.startMs, page.startMs + 160], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE.out,
  });

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: SAFE.left,
          width: SAFE_BOX.width,
          bottom: VIDEO.height - SAFE_BOX.bottomEdge + SUBTITLE.bottomGap,
          display: "flex",
          justifyContent: "center",
          opacity: enter,
          translate: `0px ${(1 - enter) * 18}px`,
        }}
      >
        <div
          style={{
            fontFamily: FONT.ui,
            fontWeight: WEIGHT.bold,
            fontSize: TYPE.subtitle,
            lineHeight: LINE_HEIGHT.body,
            textAlign: "center",
            maxWidth: SUBTITLE.maxWidth,
            // Clip anything past 2 lines so a bad page can never show a third.
            maxHeight: TYPE.subtitle * LINE_HEIGHT.body * SUBTITLE.maxLines + 20,
            overflow: "hidden",
            textWrap: "balance",
            color: COLOR.textOnDark,
            // A soft navy box keeps subtitles readable over footage and light product UI alike.
            backgroundColor: COLOR.subtitleBox,
            padding: "6px 22px 10px",
            borderRadius: 20,
            boxDecorationBreak: "clone",
            WebkitBoxDecorationBreak: "clone",
          }}
        >
          {page.words.map((w, i) => {
            const active = nowMs >= w.startMs && nowMs < w.endMs + 60;
            const spoken = nowMs >= w.startMs;
            return (
              <span
                key={`${w.startMs}-${i}`}
                style={{
                  color: active ? COLOR.accent : COLOR.textOnDark,
                  opacity: spoken ? 1 : 0.72,
                }}
              >
                {uz(w.text)}
                {i < page.words.length - 1 ? " " : ""}
              </span>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// Even timing for a line of text (for tests and drafts before a real voice exists).
export const evenCaptions = (text: string, startMs: number, endMs: number): Caption[] => {
  const words = text.split(/\s+/).filter(Boolean);
  const total = words.reduce((n, w) => n + w.length + 2, 0);
  let t = startMs;
  return words.map((w) => {
    const d = ((w.length + 2) / total) * (endMs - startMs);
    const c: Caption = { text: w, startMs: Math.round(t), endMs: Math.round(t + d), timestampMs: Math.round(t + d / 2), confidence: null };
    t += d;
    return c;
  });
};
