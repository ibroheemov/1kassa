// The one place for 1kassa brand values in video. Components read from here; never hard-code a colour,
// font or size in a component or episode.
//
// Sources (in the app repo, one folder up):
// - Mark colours: src/app/icon.svg and src/components/refine/KassaMark.tsx ("Navy" variant of the 1kassa logo)
// - UI colours: src/components/refine/refine-tokens.css (Refine Dashboard Design System)
// - Fonts: src/app/layout.tsx (Sora Bold for the wordmark, DM Sans for UI)

export const VIDEO = {
  width: 1080,
  height: 1920,
  fps: 30,
} as const;

// Instagram Reels / YouTube Shorts UI covers these edges. Text, faces and the logo stay inside.
export const SAFE = {
  top: 250,
  bottom: 520,
  left: 72,
  right: 140,
} as const;

// The usable box, derived from SAFE.
export const SAFE_BOX = {
  x: SAFE.left,
  y: SAFE.top,
  width: VIDEO.width - SAFE.left - SAFE.right, // 868
  height: VIDEO.height - SAFE.top - SAFE.bottom, // 1150
  bottomEdge: VIDEO.height - SAFE.bottom, // 1400: subtitles sit just above this line
} as const;

export const COLOR = {
  // Mark (exact values from the logo file; do not tweak)
  markBlue: "#2E6BFF",
  markWhite: "#FFFFFF",
  markYellow: "#FFC83D",

  // Grounds
  navy: "#0F1830", // app sidebar, the default video ground
  navy2: "#16213D", // raised navy (cards on navy)
  navyDeep: "#0A1122", // vignettes, darkest shadow
  paper: "#F4F6FA", // light ground (app page background)
  white: "#FFFFFF",

  // Brand
  primary: "#2457E6", // app primary / theme colour
  primarySoft: "#DFE8FF",

  // The single accent for video: the mark's yellow. Use it for the one thing the eye must find.
  accent: "#FFC83D",

  // Text
  textOnDark: "#FFFFFF",
  textOnDarkMuted: "#A9B6D6",
  textOnLight: "#0F1729",
  textOnLightMuted: "#546075",

  // Status (use sparingly, for money in / money out moments)
  success: "#16A06A",
  danger: "#C93245",

  // Props (real-world objects drawn in scenes, e.g. the paper qarz daftari)
  paperCream: "#F3EBDA",
  paperLine: "#B9C7E0",
  paperMargin: "#D9534F",
  ink: "#24305E",
  inkStrike: "#B3261E",

  // Product UI mock (from refine-tokens.css)
  uiBg: "#F4F6FA",
  uiSurface: "#FFFFFF",
  uiLine: "#E3E7EE",
  uiText: "#0F1729",
  uiText2: "#546075",
  uiDangerSoft: "#FDEDEF",
  uiDangerText: "#C02B41",
  uiSuccessSoft: "#E6F6EE",
  uiSuccessText: "#0D7A50",
  uiWarningSoft: "#FFF5DF",
  uiWarningText: "#8F5508",

  // Overlays
  scrim: "rgba(10, 17, 34, 0.72)",
  subtitleBox: "rgba(15, 24, 48, 0.88)",
  guide: "rgba(255, 60, 90, 0.9)",
  guideFill: "rgba(255, 60, 90, 0.18)",
} as const;

// One display face, one UI face. Onest is only a Cyrillic fallback (Sora and DM Sans have no Cyrillic),
// so Russian / Uzbek Cyrillic text keeps a matching geometric look.
export const FONT = {
  display: '"Sora", "Onest", sans-serif',
  ui: '"DM Sans", "Onest", sans-serif',
} as const;

export const WEIGHT = {
  regular: 400,
  medium: 500,
  bold: 700,
  black: 800,
} as const;

// Type scale in px at 1080 wide. Minimums: headline 84, any other text 44.
export const TYPE = {
  hero: 132, // one or two words, the hook
  headline: 96,
  headlineMin: 84,
  title: 64,
  body: 52,
  subtitle: 58, // narration subtitles
  label: 44, // smallest allowed text
} as const;

export const LINE_HEIGHT = {
  tight: 1.02,
  display: 1.08,
  body: 1.25,
} as const;

export const TRACKING = {
  display: "-0.035em",
  wordmark: "-0.045em", // as KassaWordmark in the app
  ui: "-0.01em",
} as const;

export const RADIUS = {
  card: 36,
  pill: 999,
} as const;

// Timing rules, in seconds.
export const TIMING = {
  headlineHold: 1.5, // minimum time any headline stays readable
  newThingEvery: [2, 4], // something new must happen on screen this often
  logoEnd: 2, // logo ending max length
  fadeFrames: 8,
} as const;

export const SUBTITLE = {
  maxLines: 2,
  // Width the subtitle block may use (inside the safe box, with breathing room).
  maxWidth: SAFE_BOX.width,
  // Gap between subtitle block bottom and the bottom safe line.
  bottomGap: 24,
  // Characters per page before a new page starts (keeps it at 2 lines at TYPE.subtitle).
  maxCharsPerPage: 38,
} as const;
