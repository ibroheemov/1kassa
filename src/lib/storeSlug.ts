// Store slugs: each store's public address is savdo.uz/<slug> (storefront); staff enter the slug as the store code at savdo.uz/login.
// A slug shares the top level of the URL with the app's own routes, so those names can never be a store's slug.
// `npx tsx scripts/check-reserved-slugs.ts` fails when a top-level route or public folder is missing from the list.

/** Names a store may never take: the app's own top-level routes and public folders, plus names kept for later. */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  // Top-level routes in src/app today.
  "admin",
  "api",
  "login",
  "do-kon",
  // Top-level folders in public/.
  "figma-pos",
  "landing",
  "models",
  "sounds",
  // Kept for the platform and pages the SaaS plan adds (platform admin, landing page, legal, help).
  "platform",
  "app",
  "www",
  "s",
  "store",
  "stores",
  "new",
  "signup",
  "register",
  "logout",
  "auth",
  "account",
  "settings",
  "dashboard",
  "billing",
  "pricing",
  "tariflar",
  "about",
  "contact",
  "help",
  "support",
  "docs",
  "blog",
  "status",
  "terms",
  "privacy",
  "offer",
  "oferta",
  "legal",
  // Framework and web conventions.
  "static",
  "assets",
  "public",
  "favicon",
  "robots",
  "sitemap",
  "manifest",
  "well-known",
  // The product's own name.
  "savdo",
]);

export const SLUG_MIN = 3;
export const SLUG_MAX = 32;
const SLUG_SHAPE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export type SlugProblem = "short" | "long" | "shape" | "reserved";

/** Why a slug can't be used, or null when it can. Does not check whether another store already has it. */
export function slugProblem(slug: string): SlugProblem | null {
  if (slug.length < SLUG_MIN) return "short";
  if (slug.length > SLUG_MAX) return "long";
  if (!SLUG_SHAPE.test(slug)) return "shape";
  if (RESERVED_SLUGS.has(slug)) return "reserved";
  return null;
}

export const SLUG_PROBLEM_TEXT: Record<SlugProblem, string> = {
  short: `Manzil kamida ${SLUG_MIN} ta belgidan iborat bo'lsin`,
  long: `Manzil ${SLUG_MAX} ta belgidan oshmasin`,
  shape: "Faqat kichik lotin harflari, raqamlar va chiziqcha; harf bilan boshlansin",
  reserved: "Bu manzil band, boshqasini tanlang",
};

/** A slug suggested from a business name: "Texno Chegirma" → "texno-chegirma", "G'ishtli O'g'il" → "gishtli-ogil". */
export function suggestSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[ʻʼ'`‘’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+/, "")
    .replace(/-+$/, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/, "");
}
