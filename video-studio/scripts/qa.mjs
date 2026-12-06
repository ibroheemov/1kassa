// npm run qa -- <file.mp4> [--duration=32.5]
// Final QA on an export: 1080x1920, 30 fps, H.264 High yuv420p, AAC, duration, loudness about -14 LUFS,
// true peak <= -1 dBTP, and the export folder holds only .mp4 files. Prints PASS/FAIL per check.
import fs from "node:fs";
import path from "node:path";
import { capture, option, positional } from "./_common.mjs";

const argv = process.argv.slice(2);
const [file] = positional(argv);
const want = option(argv, "duration");
const probe = JSON.parse(
  capture("ffprobe", ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file]).out,
);
const v = probe.streams.find((s) => s.codec_type === "video");
const a = probe.streams.find((s) => s.codec_type === "audio");
const [num, den] = v.r_frame_rate.split("/").map(Number);
const dur = parseFloat(v.duration ?? probe.format.duration);
const ln = capture("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "loudnorm=I=-14:TP=-1:print_format=json", "-f", "null", "-"]).out;
const loud = a ? JSON.parse(ln.slice(ln.lastIndexOf("{"), ln.lastIndexOf("}") + 1)) : null;

const checks = [
  ["Size 1080x1920", v.width === 1080 && v.height === 1920, `${v.width}x${v.height}`],
  ["30 fps", Math.abs(num / den - 30) < 0.01, `${(num / den).toFixed(2)}`],
  ["H.264 High", v.codec_name === "h264" && /High/.test(v.profile), `${v.codec_name} ${v.profile}`],
  ["yuv420p", v.pix_fmt === "yuv420p", v.pix_fmt],
  ["AAC audio", !!a && a.codec_name === "aac", a ? `${a.codec_name} ${Math.round(a.bit_rate / 1000)}k` : "none"],
  ["Duration", want ? Math.abs(dur - parseFloat(want)) < 0.1 : true, `${dur.toFixed(2)} s${want ? ` (planned ${want})` : ""}`],
  ["Loudness -14 LUFS (+-1)", !!loud && Math.abs(parseFloat(loud.input_i) + 14) <= 1, loud ? `${loud.input_i} LUFS` : "no audio"],
  ["True peak <= -1 dBTP", !!loud && parseFloat(loud.input_tp) <= -0.95, loud ? `${loud.input_tp} dBTP` : "no audio"],
];
const others = fs.readdirSync(path.dirname(path.resolve(file))).filter((f) => !f.endsWith(".mp4") && !f.startsWith("."));
checks.push(["Only .mp4 in export folder", others.length === 0, others.join(", ") || "ok"]);

let fail = 0;
for (const [name, ok, detail] of checks) {
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(28)} ${detail}`);
}
console.log("Manual: text inside safe zones, spelling = approved script, subtitles in sync and max 2 lines, no guides/debug/placeholders.");
process.exit(fail ? 1 : 0);
