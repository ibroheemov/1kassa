// How the sale screen finds a product from what the seller typed. Words may come in any order and only need their
// first letters ("kra 17" finds "Krayshteyin 17-32"); punctuation, apostrophes and Cyrillic don't matter; and when
// nothing matches, one mistyped letter is forgiven.

const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ъ: "",
  ы: "i", ь: "", э: "e", ю: "yu", я: "ya", ў: "o", қ: "q", ғ: "g", ҳ: "h",
};

/** Lowercase Latin letters and digits, one space between words. */
function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[а-яёўқғҳ]/g, (c) => CYRILLIC[c] ?? c)
    .replace(/['’‘ʻʼ`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** True when `a` and `b` differ by at most one added, missing, changed or swapped letter. */
function oneTypoApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: number, y: number) => a.slice(i + x) === b.slice(i + y);
  return rest(1, 1) || rest(1, 0) || rest(0, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2));
}

/** How well one typed word is found in a name; 0 when it isn't. */
function wordScore(word: string, words: string[], joined: string, typos: boolean): number {
  if (words.some((w) => w.startsWith(word))) return 4;
  if (words.some((w) => w.includes(word))) return 3;
  // Written without the punctuation or space the name has: "1732" for "17-32".
  if (joined.includes(word)) return 2;
  // "kra17" typed as one word: its letters and digits are each looked up.
  const parts = word.match(/\p{L}+|\p{N}+/gu) ?? [];
  if (parts.length > 1 && parts.every((part) => words.some((w) => w.startsWith(part)))) return 2;
  // Numbers are sizes and models, so they are never guessed.
  if (typos && word.length >= 4 && !/\p{N}/u.test(word)) {
    const near = words.some((w) =>
      [word.length - 1, word.length, word.length + 1].some((n) => oneTypoApart(word, w.slice(0, n))),
    );
    if (near) return 1;
  }
  return 0;
}

/** The products that match `query`, best first; equally good ones by name. */
export function searchProducts<T extends { name: string; sku: string }>(products: T[], query: string): T[] {
  const typed = normalize(query);
  if (!typed) return [];
  const words = typed.split(" ");
  const code = query.trim().toLowerCase();
  const prepared = products.map((product) => {
    const name = normalize(product.name);
    return { product, words: name.split(" "), joined: name.replaceAll(" ", ""), name, sku: product.sku.toLowerCase() };
  });

  const run = (typos: boolean) =>
    prepared.flatMap((p) => {
      // The code is matched as typed, never word by word: a lone "17" would otherwise hit half the barcodes.
      const bySku = p.sku === code ? 1000 : p.sku.includes(code) ? 1 : 0;
      const scores = words.map((word) => wordScore(word, p.words, p.joined, typos));
      const byName = scores.every(Boolean)
        ? scores.reduce((sum, s) => sum + s, 0) / words.length + (p.name.startsWith(typed) ? 2 : p.words[0].startsWith(words[0]) ? 1 : 0)
        : 0;
      const score = bySku + byName;
      return score ? [{ product: p.product, score }] : [];
    });

  let found = run(false);
  if (!found.length) found = run(true);
  return found
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
    .map((f) => f.product);
}
