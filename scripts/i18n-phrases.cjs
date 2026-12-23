// Lists the Uzbek phrases the store admin can show, in the form the Russian dictionary is keyed by ("{}" for a value).
//   node scripts/i18n-phrases.cjs            every phrase
//   node scripts/i18n-phrases.cjs --missing  those with no Russian yet (run through tsx: npx tsx ...)
const ts = require("typescript");
const fs = require("fs");
const path = require("path");

const SKIP = /marketing|platform|storefront|Storefront|landing|telegram|Telegram|ownerBot|fxChannel|cardListener|lib\/i18n|app\/\[slug\]|app\/page\.tsx|seed/;
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : /\.tsx?$/.test(file) && !SKIP.test(file) ? [file] : [];
  });

// TypeScript leaves HTML entities in JSX text as written.
const ENTITIES = { apos: "'", quot: '"', amp: "&", lt: "<", gt: ">", nbsp: " ", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", mdash: "—", ndash: "–", hellip: "…" };
const decode = (text) => text.replace(/&(\w+);/g, (all, name) => ENTITIES[name] ?? all);
const clean = (text) => decode(text).replace(/[’‘ʻʼ`]/g, "'").replace(/\s+/g, " ").trim();
const phrases = new Set();
const looksLikeText = (text) => {
  if (!/\p{L}{2}/u.test(text.replace(/\{\}/g, " "))) return false;
  if (/^(https?:|\/|\.|#|--|data:|image\/|application\/|text\/)/.test(text)) return false;
  if (/[<>]|\w=["\w{]|;\s*[\w-]+:|;$|\$\{|\b(var\(|rgb|calc\()|px\b|\d(rem|em|%)\s/.test(text)) return false;
  if (/^[A-Z0-9_]+$/.test(text) || /^[a-z0-9_\-.:/[\]{}]+$/.test(text) || /^[a-z]+[A-Z]\w*$/.test(text)) return false;
  // Class lists: several lowercase-and-dash words.
  const words = text.split(" ");
  if (words.every((w) => /^[a-z0-9\-_:{}.[\]/]+$/.test(w)) && words.some((w) => w.includes("-"))) return false;
  return true;
};
const add = (text) => {
  const key = clean(text);
  if (key && looksLikeText(key)) phrases.add(key);
};

const NOT_TEXT = /^(className|class|href|src|type|id|key|style|role|name|value|d|viewBox|fill|stroke|autoComplete|inputMode|rel|target|htmlFor|method|accept|capture|pattern|aria-controls|aria-labelledby)$|^data-(?!label)/;
const template = (node) => node.head.text + node.templateSpans.map((span) => "{}" + span.literal.text).join("");
const literal = (node) =>
  ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) ? node.text : null;

for (const file of walk("src")) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isLiteralTypeNode(node)) return;
    if (ts.isJsxAttribute(node) && NOT_TEXT.test(node.name.getText())) return;
    if (ts.isCallExpression(node) && /^(console\.|clsx|cn$|prisma|fetch$)/.test(node.expression.getText())) {
      node.arguments.slice(1).forEach(visit);
      return;
    }
    if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
      const parts = node.children.filter((c) => !(ts.isJsxText(c) && c.containsOnlyTriviaWhiteSpaces) && !(ts.isJsxExpression(c) && !c.expression));
      const textOnly = parts.every((c) => ts.isJsxText(c) || ts.isJsxExpression(c));
      if (textOnly && parts.length > 1 && parts.some(ts.isJsxText)) {
        const jsxText = (raw) => (raw.includes("\n") ? decode(raw).replace(/^\s*\n\s*|\s*\n\s*$/g, "").replace(/\s*\n\s*/g, " ") : decode(raw));
        add(parts.map((c) => (ts.isJsxText(c) ? jsxText(c.text) : (literal(c.expression) ?? "{}"))).join(""));
      }
    }
    if (ts.isJsxText(node)) add(decode(node.text));
    else if (literal(node) !== null) {
      const parent = node.parent;
      const isKey = ts.isPropertyAssignment(parent) && parent.name === node;
      const compared = ts.isBinaryExpression(parent) && /^[!=]==?$/.test(parent.operatorToken.getText());
      if (!isKey && !compared) add(node.text);
    } else if (ts.isTemplateExpression(node)) add(template(node));
    ts.forEachChild(node, visit);
  };
  visit(source);
}

const list = [...phrases].sort();
if (process.argv.includes("--missing")) {
  const { toRussian } = require("../src/lib/i18n/translate.ts");
  console.log(list.filter((p) => toRussian(p.replace(/\{\}/g, "7")) === p.replace(/\{\}/g, "7")).join("\n"));
} else console.log(list.join("\n"));
