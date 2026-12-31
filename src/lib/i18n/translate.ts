// Uzbek is what the code is written in; Russian is looked up by the Uzbek phrase (ru/*.ts). A phrase that isn't in
// the dictionary stays as it is, which is also what keeps product and customer names untouched.
import { RU, UNITS_RU } from "./ru";

const clean = (text: string) => text.replace(/[’‘ʻʼ`]/g, "'").replace(/\s+/g, " ").trim();

const exact = new Map<string, string>();
// Phrases with blanks ("{} ta kategoriya"), the most specific first.
const patterns: { match: RegExp; to: string; literal: number }[] = [];

for (const [uz, ru] of Object.entries(RU)) {
  const key = clean(uz);
  if (!key.includes("{}")) {
    exact.set(key, ru);
    continue;
  }
  const parts = key.split("{}");
  const literal = parts.join("").replace(/[^\p{L}]/gu, "").length;
  // Next to a very short word ("{} ta") a blank takes only a number, so it can't swallow part of a name.
  const blank = literal < 5 ? "([\\d\\s.,:+\\-$%#№≈~/]+?)" : "(.*?)";
  const source = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(blank);
  patterns.push({ match: new RegExp(`^${source}$`), to: ru, literal });
}
// "2.5 kg", "1 / 3 rulon", "· 5 dona": only after a number, so that a product called "Oq rulon" stays as it is.
for (const [uz, ru] of Object.entries(UNITS_RU)) {
  exact.set(clean(uz), ru);
  patterns.push({ match: new RegExp(`^(· )?(\\d[\\d.,/ ]*) ${clean(uz)}$`), to: `{0}{1} ${ru}`, literal: 100 });
}
patterns.sort((a, b) => b.literal - a.literal);

const cache = new Map<string, string | null>();

function lookUp(text: string, depth: number): string | null {
  const direct = exact.get(text);
  if (direct !== undefined) return direct;
  for (const pattern of patterns) {
    const found = pattern.match.exec(text);
    if (!found) continue;
    let next = 1;
    return pattern.to.replace(/\{(\d*)\}/g, (_, index: string) => {
      const value = found[index === "" ? next++ : Number(index) + 1] ?? "";
      return depth < 2 ? toRussian(value, depth + 1) : value;
    });
  }
  return null;
}

/** The Russian for an Uzbek phrase, keeping the spaces around it; the phrase itself when there is none. */
export function toRussian(text: string, depth = 0): string {
  const key = clean(text);
  if (!key || !/\p{L}/u.test(key)) return text;
  let found = cache.get(key);
  if (found === undefined) {
    found = lookUp(key, depth);
    // Values with numbers in them never repeat much; don't let them grow the cache for ever.
    if (cache.size > 5000) cache.clear();
    cache.set(key, found);
  }
  if (found === null) return text;
  return text.match(/^\s*/)![0] + found + text.match(/\s*$/)![0];
}
