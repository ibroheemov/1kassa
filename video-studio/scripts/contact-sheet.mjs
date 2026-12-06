// npm run contact -- <CompositionId> [--every=2] [--beats=public/episodes/<id>/bed.beats.json] [--cols=5]
// The self-review step: renders one frame every N seconds (or one per bar of the beat grid), then tiles them
// into out/stills/<id>/contact.png with the time under each frame. Look at it and score it before any full render.
import fs from "node:fs";
import path from "node:path";
import { ROOT, browserArgs, capture, option, positional, remotion, run } from "./_common.mjs";

const argv = process.argv.slice(2);
const [id] = positional(argv);
if (!id) {
  console.error("Usage: npm run contact -- <CompositionId> [--every=2] [--beats=file] [--cols=5]");
  process.exit(1);
}
const every = parseFloat(option(argv, "every", "2"));
const cols = parseInt(option(argv, "cols", "5"), 10);
const beatsFile = option(argv, "beats");

const comps = capture("npx", ["remotion", "compositions", ...browserArgs(), "--port=3150"]).out;
// eslint-disable-next-line no-control-regex
const plain = comps.replace(/\x1b\[[0-9;]*m/g, "");
const line = plain.split("\n").find((l) => l.includes(id + " ") && /\(\d+(\.\d+)? sec\)/.test(l));
const totalFrames = line ? parseInt(line.match(/(\d+) \(\d+(\.\d+)? sec\)/)[1], 10) : NaN;
let times;
if (beatsFile) {
  times = JSON.parse(fs.readFileSync(beatsFile, "utf8")).bars;
} else {
  const total = Number.isFinite(totalFrames) ? totalFrames / 30 : 30;
  times = [];
  for (let t = 0.2; t < total; t += every) times.push(t);
}
const frames = [...new Set(times.map((t) => Math.round(t * 30)))].filter((f) => !Number.isFinite(totalFrames) || f < totalFrames);
const dir = path.join(ROOT, "out", "stills", id, "contact");
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
remotion(["render", id, dir, `--frames=${frames.join(",")}`, "--image-format=jpeg", "--image-sequence-pattern=c[frame].[ext]", '--props={"guides":false}', "--scale=0.25", "--log=warn"]);

// Remotion zero-pads frame numbers, so read back what it wrote instead of guessing names.
const shots = fs
  .readdirSync(dir)
  .map((name) => ({ name, frame: parseInt(name.replace(/\D/g, ""), 10) }))
  .sort((a, b) => a.frame - b.frame);
const files = shots.map((s) => path.join(dir, s.name));
const inputs = files.flatMap((f) => ["-i", f]);
const labelled = files
  .map((f, i) => `[${i}]drawtext=text='${(shots[i].frame / 30).toFixed(1)}s':x=8:y=h-36:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.6[l${i}]`)
  .join(";");
const layout = files.map((_, i) => `${(i % cols) === 0 ? "0" : Array.from({ length: i % cols }, () => "w0").join("+")}_${Math.floor(i / cols) === 0 ? "0" : Array.from({ length: Math.floor(i / cols) }, () => "h0").join("+")}`).join("|");
const out = path.join(ROOT, "out", "stills", id, "contact.png");
run("ffmpeg", ["-y", "-v", "error", ...inputs, "-filter_complex", `${labelled};${files.map((_, i) => `[l${i}]`).join("")}xstack=inputs=${files.length}:layout=${layout}:fill=black`, out]);
console.log(`Contact sheet: ${path.relative(ROOT, out)} (${files.length} frames)`);
