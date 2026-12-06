import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// Fonts ship in public/shared/fonts (copied from @fontsource packages, SIL OFL), so renders never depend on
// Google Fonts or the network. loadFont() holds the render until each face is ready.
//
// Sora: display + wordmark. DM Sans: UI, labels, subtitles. Onest: Cyrillic fallback for both.

const LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
const LATIN_EXT = "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF";
const CYRILLIC = "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116";
const CYRILLIC_EXT = "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F";

type Face = { family: string; file: string; weight: number; range: string };

const faces: Face[] = [];

for (const weight of [700, 800]) {
  faces.push({ family: "Sora", file: `sora-latin-${weight}-normal.woff2`, weight, range: LATIN });
  faces.push({ family: "Sora", file: `sora-latin-ext-${weight}-normal.woff2`, weight, range: LATIN_EXT });
}
for (const weight of [400, 500, 700]) {
  faces.push({ family: "DM Sans", file: `dm-sans-latin-${weight}-normal.woff2`, weight, range: LATIN });
  faces.push({ family: "DM Sans", file: `dm-sans-latin-ext-${weight}-normal.woff2`, weight, range: LATIN_EXT });
}
for (const weight of [400, 500, 700, 800]) {
  faces.push({ family: "Onest", file: `onest-cyrillic-${weight}-normal.woff2`, weight, range: CYRILLIC });
  faces.push({ family: "Onest", file: `onest-cyrillic-ext-${weight}-normal.woff2`, weight, range: CYRILLIC_EXT });
}

let loaded = false;

export const loadBrandFonts = () => {
  if (loaded) return;
  loaded = true;
  for (const f of faces) {
    loadFont({
      family: f.family,
      url: staticFile(`shared/fonts/${f.file}`),
      weight: String(f.weight),
      unicodeRange: f.range,
      format: "woff2",
    }).catch((err) => {
      console.error(`Font failed: ${f.file}`, err);
    });
  }
};
