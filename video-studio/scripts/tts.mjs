// Text-to-speech with ElevenLabs (only after the script is approved).
//   npm run tts -- <script.txt> <out-dir> [--test]      --test voices only the first line (pronunciation check)
//   npm run tts -- --list-models                        which model ids your key can use (pick one with Uzbek)
// Needs .env (never committed): ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID, optional ELEVENLABS_MODEL, ELEVENLABS_LANG.
// Writes <out-dir>/voice.mp3 (or voice_test.mp3) and voice.alignment.json for `npm run subs -- --elevenlabs`.
// pronunciation.json (word -> spelling the voice reads correctly) is applied before sending; subtitles still
// show the approved spelling. Costs credits: one full generation per approved script, re-generate whole lines.
import fs from "node:fs";
import path from "node:path";
import { ROOT, flag, positional } from "./_common.mjs";

const loadEnv = () => {
  const p = path.join(ROOT, ".env");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
};
loadEnv();
const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) {
  console.error("No ELEVENLABS_API_KEY in .env (copy .env.example to .env and fill it in).");
  process.exit(1);
}
const argv = process.argv.slice(2);
const api = (p, init = {}) =>
  fetch(`https://api.elevenlabs.io${p}`, { ...init, headers: { "xi-api-key": KEY, "Content-Type": "application/json", ...(init.headers || {}) } });

if (flag(argv, "list-models")) {
  const res = await api("/v1/models");
  for (const m of await res.json()) {
    const langs = (m.languages || []).map((l) => l.language_id).join(",");
    console.log(`${m.model_id.padEnd(28)} ${m.can_do_text_to_speech ? "tts" : "   "} ${langs}`);
  }
  process.exit(0);
}

const [scriptFile, outDir] = positional(argv);
const test = flag(argv, "test");
let text = fs.readFileSync(scriptFile, "utf8").trim();
if (test) text = text.split(/\n+/)[0];
const dictPath = path.join(ROOT, "pronunciation.json");
if (fs.existsSync(dictPath)) {
  const dict = JSON.parse(fs.readFileSync(dictPath, "utf8"));
  for (const [word, say] of Object.entries(dict)) {
    if (word.startsWith("_")) continue;
    text = text.replace(new RegExp(`(?<![\\p{L}])${word}(?![\\p{L}])`, "giu"), say);
  }
}
const voice = process.env.ELEVENLABS_VOICE_ID;
const body = {
  text,
  model_id: process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2",
  ...(process.env.ELEVENLABS_LANG ? { language_code: process.env.ELEVENLABS_LANG } : {}),
  voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true },
};
const res = await api(`/v1/text-to-speech/${voice}/with-timestamps?output_format=mp3_44100_192`, {
  method: "POST",
  body: JSON.stringify(body),
});
if (!res.ok) {
  console.error(`ElevenLabs ${res.status}: ${await res.text()}`);
  process.exit(1);
}
const data = await res.json();
fs.mkdirSync(outDir, { recursive: true });
const base = test ? "voice_test" : "voice";
fs.writeFileSync(path.join(outDir, `${base}.mp3`), Buffer.from(data.audio_base64, "base64"));
fs.writeFileSync(path.join(outDir, `${base}.alignment.json`), JSON.stringify({ alignment: data.alignment }, null, 1));
console.log(`Wrote ${path.join(outDir, base)}.mp3 and .alignment.json`);
