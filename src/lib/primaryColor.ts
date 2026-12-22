// The store's brand colour (Sozlamalar > Ilova rangi). One picked "#RRGGBB" becomes every --primary* token of the
// dashboard, for the light and the dark theme. Defaults live in components/refine/refine-tokens.css.

export const DEFAULT_PRIMARY = "#2457E6";

export const PRIMARY_PRESETS = [
  { value: DEFAULT_PRIMARY, label: "Ko‘k" },
  { value: "#4F46E5", label: "Indigo" },
  { value: "#7C3AED", label: "Binafsha" },
  { value: "#C0267A", label: "Pushti" },
  { value: "#D02F3D", label: "Qizil" },
  { value: "#C2500A", label: "To‘q sariq" },
  { value: "#12804A", label: "Yashil" },
  { value: "#0F766E", label: "Firuza" },
  { value: "#334155", label: "Grafit" },
];

type Rgb = [number, number, number];

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const DARK_SURFACE: Rgb = [34, 37, 45]; // --surface-2 of the dark theme

/** "#abc123" in upper case, or null for anything else. */
export function parseColor(value: unknown): string | null {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().toUpperCase() : null;
}

const toRgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const toHex = (rgb: Rgb) => "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase();
const mix = (from: Rgb, to: Rgb, amount: number) => from.map((c, i) => Math.round(c + (to[i] - c) * amount)) as Rgb;

function luminance(rgb: Rgb) {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Moves the colour towards `target` until it reads against `against` (WCAG AA: 4.5:1 for small text). */
function readable(color: Rgb, against: Rgb, target: Rgb, ratio = 4.5) {
  let result = color;
  for (let step = 1; step <= 20 && contrast(result, against) < ratio; step++) result = mix(color, target, step / 20);
  return result;
}

// Buttons keep the picked colour unless it is so light that their white text would fade out (under 3:1).
const solidRgb = (hex: string) => readable(toRgb(hex), WHITE, BLACK, 3);

/** The colour actually used on buttons. */
export function solidColor(hex: string) {
  return toHex(solidRgb(hex));
}

const vars = (tokens: Record<string, string>) =>
  Object.entries(tokens)
    .map(([name, value]) => `--${name}:${value};`)
    .join("");

/** CSS that repaints the dashboard, or null for the default colour (or a bad value). */
export function primaryColorCss(value: string | null | undefined): string | null {
  const picked = parseColor(value);
  if (!picked || picked === DEFAULT_PRIMARY) return null;

  const solid = solidRgb(picked);
  const rgb = solid.join(", ");
  const alpha = (a: number) => `rgba(${rgb}, ${a})`;
  const shade = (target: Rgb, amount: number) => toHex(mix(solid, target, amount));
  const darkText = toHex(readable(mix(solid, WHITE, 0.3), DARK_SURFACE, WHITE));

  const light = vars({
    primary: toHex(solid),
    "primary-hover": shade(BLACK, 0.14),
    "primary-active": shade(BLACK, 0.28),
    "primary-soft": shade(WHITE, 0.92),
    "primary-soft-2": shade(WHITE, 0.84),
    "primary-border": shade(WHITE, 0.7),
    // Small coloured text on white needs more contrast than a button does.
    "primary-text": toHex(readable(solid, WHITE, BLACK)),
    "primary-rgb": rgb,
    "primary-light": shade(WHITE, 0.12),
    "primary-deep": shade(BLACK, 0.22),
    "logo-fill": toHex(solid),
    "sb-accent": shade(WHITE, 0.55),
    ring: `0 0 0 3px ${alpha(0.24)}`,
    "sh-primary": `0 8px 18px -6px ${alpha(0.45)}`,
    c1: toHex(solid),
    "c1-soft": shade(WHITE, 0.84),
  });
  const dark = vars({
    primary: toHex(solid),
    "primary-hover": shade(WHITE, 0.1),
    "primary-active": shade(BLACK, 0.14),
    "primary-soft": alpha(0.18),
    "primary-soft-2": alpha(0.28),
    "primary-border": alpha(0.55),
    "primary-text": darkText,
    "sb-accent": darkText,
    // A little brighter than the buttons, so the mark stands out on the navy sidebar.
    "logo-fill": shade(WHITE, 0.15),
    ring: `0 0 0 3px ${alpha(0.45)}`,
    "sh-primary": `0 10px 28px -8px ${alpha(0.7)}`,
    c1: darkText,
    "c1-soft": alpha(0.28),
  });

  // ":root" lifts these above the token blocks in refine-tokens.css, whichever stylesheet loads last.
  return (
    `:root .figma-pos,:root .refine-ds,:root .refine-legacy{${light}}` +
    `:root .figma-pos.theme-dark,:root .refine-ds.theme-dark,:root .refine-legacy.theme-dark,` +
    `:root .theme-dark .figma-pos,:root .theme-dark .refine-legacy{${dark}}`
  );
}
