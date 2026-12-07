// npm run render -- <CompositionId> <out.mp4> [--draft] [--guides] [--props=path.json]
// Final settings: H.264 High, yuv420p, CRF 18, AAC 320 kbps. --draft renders faster (CRF 26, half scale).
// Guides are always off unless --guides is given (only for internal checks, never for an export).
import fs from "node:fs";
import path from "node:path";
import { ROOT, capture, flag, option, positional, remotion, run } from "./_common.mjs";

const argv = process.argv.slice(2);
const [id, outArg] = positional(argv);
if (!id) {
  console.error("Usage: npm run render -- <CompositionId> <out.mp4> [--draft]");
  process.exit(1);
}
const draft = flag(argv, "draft");
const out = path.resolve(ROOT, outArg ?? `out/previews/${id}${draft ? "_draft" : ""}.mp4`);
fs.mkdirSync(path.dirname(out), { recursive: true });

const props = { guides: flag(argv, "guides") };
const extra = option(argv, "props");
if (extra) Object.assign(props, JSON.parse(fs.readFileSync(extra, "utf8")));

remotion([
  "render",
  id,
  out,
  "--codec=h264",
  "--pixel-format=yuv420p",
  "--color-space=bt709",
  `--crf=${draft ? 26 : 18}`,
  ...(draft ? ["--scale=0.5"] : []),
  "--audio-codec=aac",
  "--audio-bitrate=320k",
  `--props=${JSON.stringify(props)}`,
  "--log=warn",
]);

// Master the mixed soundtrack to -14 LUFS integrated, true peak <= -1 dBTP (two-pass loudnorm), keeping the
// picture stream untouched. Skip with --no-master.
const hasAudio = capture("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", out]).out.trim();
if (hasAudio && !flag(argv, "no-master")) {
  // Tame short peaks (voice plosives, SFX hits) first, so linear loudnorm can reach -14 LUFS without being
  // capped by the true-peak ceiling. Both passes use the same chain so the measurement matches.
  const pre = "acompressor=threshold=-16dB:ratio=3:attack=3:release=120:makeup=1,alimiter=limit=0.6:attack=2:release=50:level=false";
  const m1 = capture("ffmpeg", ["-hide_banner", "-nostats", "-i", out, "-af", `${pre},loudnorm=I=-14:TP=-1:LRA=11:print_format=json`, "-f", "null", "-"]).out;
  const m = JSON.parse(m1.slice(m1.lastIndexOf("{"), m1.lastIndexOf("}") + 1));
  if (parseFloat(m.input_i) > -70) {
    const tmp = out.replace(/\.mp4$/, ".mastering.mp4");
    run("ffmpeg", [
      "-y", "-v", "error", "-i", out, "-map", "0", "-c:v", "copy",
      "-af", `${pre},loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`,
      "-ar", "48000", "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", tmp,
    ]);
    fs.renameSync(tmp, out);
  }
}
console.log(`Rendered ${path.relative(ROOT, out)}`);
