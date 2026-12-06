// npm run stills -- <CompositionId> 30,120,300 [--guides] [--props=path.json]
// Renders a few frames as PNG into out/stills/<CompositionId>/. Seconds are fine too: 1s,4s,10s.
import fs from "node:fs";
import path from "node:path";
import { ROOT, flag, option, positional, remotion } from "./_common.mjs";

const argv = process.argv.slice(2);
const [id, frameList = "0"] = positional(argv);
if (!id) {
  console.error("Usage: npm run stills -- <CompositionId> 30,120,300 [--guides]");
  process.exit(1);
}
const frames = frameList
  .split(",")
  .map((f) => (f.endsWith("s") ? Math.round(parseFloat(f) * 30) : parseInt(f, 10)))
  .join(",");
const outDir = path.join(ROOT, "out", "stills", id);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const props = { ...(flag(argv, "guides") ? { guides: true } : { guides: false }) };
const extra = option(argv, "props");
if (extra) Object.assign(props, JSON.parse(fs.readFileSync(extra, "utf8")));

remotion([
  "render",
  id,
  outDir,
  `--frames=${frames}`,
  "--image-format=png",
  "--image-sequence-pattern=f[frame].[ext]",
  `--props=${JSON.stringify(props)}`,
  "--log=warn",
]);
console.log(`Stills in ${path.relative(ROOT, outDir)}:`);
for (const f of fs.readdirSync(outDir).sort()) console.log("  " + f);
