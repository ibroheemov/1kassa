// Audio helpers (FFmpeg).
//   npm run audio:clean  -- <in voice> <out.wav>
//       Narration cleanup: high-pass 80 Hz, gentle denoise, de-harsh, compression, voice at about -16 LUFS.
//   npm run audio:master -- <voice.wav> <music.wav|none> <out.m4a> [--music-db=-20] [--delay=0.0]
//       Mix voice + instrumental bed (music sits 18-22 dB under the voice and ducks further while
//       someone speaks), then master to -14 LUFS integrated, true peak <= -1 dBTP (two-pass loudnorm).
//       An .m4a is fast to check by ear before re-rendering the picture.
//   npm run audio:check  -- <file>
//       Prints integrated loudness (LUFS), true peak and duration.
import { ROOT, capture, flag, option, positional, run } from "./_common.mjs";
import path from "node:path";

const argv = process.argv.slice(2);
const [mode, ...rest] = argv;
const pos = positional(rest);

const measure = (file, filterPrefix = "") => {
  const { out } = capture("ffmpeg", [
    "-hide_banner", "-nostats", "-i", file,
    "-af", `${filterPrefix}loudnorm=I=-14:TP=-1:LRA=11:print_format=json`,
    "-f", "null", "-",
  ]);
  const json = out.slice(out.lastIndexOf("{"), out.lastIndexOf("}") + 1);
  return JSON.parse(json);
};

if (mode === "clean") {
  const [input, output] = pos;
  run("ffmpeg", ["-y", "-hide_banner", "-i", input, "-af",
    "highpass=f=80,afftdn=nf=-25,equalizer=f=6500:t=q:w=2:g=-3,acompressor=threshold=-20dB:ratio=3:attack=8:release=120,loudnorm=I=-16:TP=-1.5:LRA=7",
    "-ar", "48000", "-ac", "1", output]);
} else if (mode === "master") {
  const [voice, music, output] = pos;
  const musicDb = parseFloat(option(rest, "music-db", "-20"));
  const delay = parseFloat(option(rest, "delay", "0"));
  const ms = Math.round(delay * 1000);
  const inputs = ["-i", voice];
  let graph;
  if (music && music !== "none") {
    inputs.push("-i", music);
    // Voice first normalised to -16; music set relative to it, then sidechain-ducked under the voice.
    graph =
      `[0:a]adelay=${ms}|${ms},loudnorm=I=-16:TP=-2,aformat=channel_layouts=stereo,asplit=2[v][vs];` +
      `[1:a]loudnorm=I=${-16 + musicDb}:TP=-2,aformat=channel_layouts=stereo[m];` +
      `[m][vs]sidechaincompress=threshold=0.03:ratio=4:attack=20:release=300[md];` +
      `[v][md]amix=inputs=2:duration=first:normalize=0[mix]`;
  } else {
    graph = `[0:a]adelay=${ms}|${ms},aformat=channel_layouts=stereo[mix]`;
  }
  const tmp = path.join(ROOT, "out", ".mix.wav");
  run("ffmpeg", ["-y", "-hide_banner", ...inputs, "-filter_complex", graph, "-map", "[mix]", "-ar", "48000", tmp]);
  const m = measure(tmp);
  const second = `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  run("ffmpeg", ["-y", "-hide_banner", "-i", tmp, "-af", second, "-ar", "48000", "-c:a", "aac", "-b:a", "320k", output]);
  const r = measure(output);
  console.log(`Master: ${r.input_i} LUFS, true peak ${r.input_tp} dBTP -> ${output}`);
} else if (mode === "check") {
  const r = measure(pos[0]);
  const { out } = capture("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", pos[0]]);
  console.log(`${pos[0]}: ${r.input_i} LUFS integrated, true peak ${r.input_tp} dBTP, ${parseFloat(out).toFixed(2)} s`);
  if (flag(rest, "strict") && (Math.abs(parseFloat(r.input_i) + 14) > 1 || parseFloat(r.input_tp) > -1)) process.exit(2);
} else {
  console.error("Usage: npm run audio:clean|audio:master|audio:check -- ...");
  process.exit(1);
}
