// Reserved slug check: fails if a store could take a name the app already uses at the top of the URL.
//
//   npx tsx scripts/check-reserved-slugs.ts
//
// Every top-level route in src/app (looking inside route groups like "(shop)") and every top-level folder in
// public/ must be in RESERVED_SLUGS (src/lib/storeSlug.ts). Run it after adding a top-level page or public folder.
// It also checks the slug rules and the name-to-slug suggestion.
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { RESERVED_SLUGS, slugProblem, suggestSlug } from "../src/lib/storeSlug";

const root = join(import.meta.dirname, "..");

/** Top-level URL segments that src/app serves, looking through route groups. */
function appSegments(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const name = entry.name;
    if (name.startsWith("(") && name.endsWith(")")) out.push(...appSegments(join(dir, name)));
    else if (name.startsWith("_") || name.startsWith("@")) continue; // private folders and parallel-route slots
    else if (name === "[slug]") continue; // the storefront itself: /<slug>
    else if (name.startsWith("[")) throw new Error(`Dynamic top-level route ${join(dir, name)} would clash with /[slug]`);
    else out.push(name);
  }
  return out;
}

const publicFolders = readdirSync(join(root, "public"), { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name);

const needed = [...appSegments(join(root, "src/app")), ...publicFolders];
// A name that can never be a slug (dots, capitals, underscores) can't collide, so it needs no entry.
const missing = needed.filter((n) => slugProblem(n) !== "short" && /^[a-z][a-z0-9-]*$/.test(n) && !RESERVED_SLUGS.has(n));
assert.deepEqual(missing, [], `Add to RESERVED_SLUGS in src/lib/storeSlug.ts: ${missing.join(", ")}`);

for (const name of RESERVED_SLUGS) assert.equal(slugProblem(name) === null, false, `${name} should be refused`);

assert.equal(slugProblem("texno-chegirma"), null);
assert.equal(slugProblem("dokon24"), null);
assert.equal(slugProblem("ab"), "short");
assert.equal(slugProblem("a".repeat(33)), "long");
assert.equal(slugProblem("Texno"), "shape");
assert.equal(slugProblem("24dokon"), "shape");
assert.equal(slugProblem("texno--chegirma"), "shape");
assert.equal(slugProblem("texno-"), "shape");
assert.equal(slugProblem("admin"), "reserved");
assert.equal(slugProblem("do-kon"), "reserved");

assert.equal(suggestSlug("Texno Chegirma"), "texno-chegirma");
assert.equal(suggestSlug("G'ishtli O‘g‘il"), "gishtli-ogil");
assert.equal(suggestSlug("  24/7 Market!! "), "market");
assert.equal(suggestSlug("Café Ünal"), "cafe-unal");
assert.equal(suggestSlug("x".repeat(40) + " y").length <= 32, true);

console.log(`Reserved slugs OK: ${needed.length} top-level names checked, ${RESERVED_SLUGS.size} reserved.`);
