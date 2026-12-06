import { Easing, interpolate } from "remotion";

// Shared easing curves. Premium and calm: fast start, long soft landing. No bounce, no overshoot spins.
export const EASE = {
  out: Easing.bezier(0.16, 1, 0.3, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  in: Easing.bezier(0.7, 0, 0.84, 0),
} as const;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// 0 -> 1 over [start, start + duration] frames.
export const progress = (frame: number, start: number, duration: number, easing = EASE.out) =>
  interpolate(frame, [start, start + duration], [0, 1], { ...clamp, easing });

// Fade in over `inF` frames from `start`, hold, fade out over `outF` frames ending at `end`.
export const fadeInOut = (frame: number, start: number, end: number, inF = 8, outF = 8) =>
  interpolate(frame, [start, start + inF, end - outF, end], [0, 1, 1, 0], clamp);

// Slow push-in, the default camera move on a still: 1.0 -> `to` across the whole scene.
export const slowPush = (frame: number, duration: number, to = 1.06) =>
  interpolate(frame, [0, duration], [1, to], { ...clamp, easing: EASE.inOut });
