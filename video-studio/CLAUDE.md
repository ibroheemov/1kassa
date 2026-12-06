# 1kassa Reels studio: the rule book

Read this and `docs/HANDOFF.md` at the start of every session. The person you work with is not a programmer:
explain in plain words, show stills and previews, and ask before anything that costs money or can't be undone.

This folder makes vertical Reels / Shorts that promote **1kassa** (kassa, ombor, moliya, nasiya and an online
do'kon in one app, for shops in Uzbekistan). It is its own npm package inside the app repo; it never imports
from the app and the app never imports from it.

## Never
- Never publish or upload anything anywhere. The person posts videos themselves.
- Never put passwords or API keys in files. Keys live in `.env` (Git-ignored); `.env.example` lists the names.
- Never add a Git remote or push without asking (inside the 1kassa repo: work on a branch, open a PR).
- Never redraw, recolour or AI-regenerate the logo. Use `<BrandMark>` (it loads `public/shared/1kassa-mark.svg`,
  a copy of the app's `src/app/icon.svg`).
- Never change an approved episode. Approved videos are frozen (Git tag `<id>-v01`); if a shared component must
  change, check the frozen episodes still render the same, or copy the old version into the episode.
- Never use `Math.random()`, CSS transitions/animations, `setTimeout` or `requestAnimationFrame` for motion.

## Format
- 1080 x 1920, 9:16, 30 fps. Typical length 20-45 s for ads, up to 90 s for explainers.
- Export: H.264 High, yuv420p (bt709), CRF 18, AAC 320 kbps. `npm run render` does exactly this.
- Every frame is a pure function of the frame number: animate only with `useCurrentFrame()` + `interpolate()`
  (helpers in `src/lib/motion.ts`). Randomness only seeded (`src/lib/random.ts`, mulberry32, or Remotion `random()`).

## Safe zones (Reels/Shorts UI)
- Top 250 px, bottom 520 px, left 72 px, right 140 px. All text, faces, logo and product UI stay inside
  (`SAFE`, `SAFE_BOX` in tokens). Backgrounds and footage may bleed to the edges.
- Subtitles sit just above the bottom zone, max 2 lines (`<Subtitles>` enforces it).
- `<SafeZoneGuides>` shows the zones in Studio (`guides` prop). In a render it only appears with `--guides`,
  so it can never reach an export.

## Brand (everything comes from `src/brand/tokens.ts`; never hard-code colours, fonts or sizes)
- Ground: navy `#0F1830` (the app's sidebar). Brand blue `#2457E6`, mark blue `#2E6BFF`.
- **One accent: the mark's yellow `#FFC83D`.** Use it for the one thing the eye must find in a shot.
- Fonts: **Sora** (display, the wordmark's face) and **DM Sans** (UI, labels, subtitles). Onest is only the
  Cyrillic fallback (Sora and DM Sans have no Cyrillic). No other faces.
- Minimum text sizes: headline 84 px, any other text 44 px.
- Uzbek Latin apostrophes: o‘ g‘ use U+2018 (‘), the tutuq belgisi uses U+2019 (’), exactly as the app writes
  them. Wrap on-screen strings in `uz()` (`src/brand/text.ts`), which fixes ʻ ' ` variants automatically.
- Logo ending: `<LogoEnd>`, at most 2 s.

## Look and motion
- Premium, confident, clear. Clean cuts, short fades, slow pushes, masked word reveals. Hold any headline at
  least 1.5 s after it lands.
- **Something new must happen on screen every 2-4 s** (a cut, a new line, a number counting, a product moment).
- Banned generic looks: centred title on a gradient; everything fading in; corner labels and frame borders;
  glow on UI chrome; generic particle bursts; spins, glitches, flashes, template wipes; stock "techy" HUDs.
- Prefer real product moments (the 1kassa Kassa screen, a receipt, a phone notification of an online order,
  a nasiya reminder) over abstract shapes. Real shop footage and real faces beat graphics.

## Viral gate (check every script before any voice)
1. Frame 0 shows a real face or a strong image (not a logo, not a title card).
2. The first line is a short question or shock, 6-10 words, and is on screen in the first second.
3. There is a reason to share: useful, surprising, or makes the viewer feel something strongly.
4. There is a true local link (Uzbekistan, Tashkent, bozor, a real shop situation) if one exists.
5. Flag anything that looks factually wrong. Never change the person's text silently.
6. One clear call to action at the end (no hard sell in the hook).

## Audio
- Final mix -14 LUFS integrated, true peak <= -1 dBTP (`npm run render` masters it; `npm run audio:check`).
- Music 18-22 dB under the voice, instrumental only under narration (no sung words). No pauses between voice lines.
- Without a supplied track, score and SFX are synthesized: `npm run synth -- bed --bpm 112 --seconds 30 --out
  public/episodes/<id>/bed.wav` writes the bed and `bed.beats.json`; cut and place hits on that beat grid.
  Shared SFX: `public/shared/sfx/` (tick, whoosh, pop, hit, and the app's own scan-beep).
- Never splice a voice word by word; re-generate the whole line. Keep `pronunciation.json` up to date.

## Workflow for every video (one video = one session)
brief -> script approved by the person (viral gate) -> 5 s voice test -> full voice -> `plan.md` -> build ->
stills -> **self-review loop** -> preview MP4 -> the person's changes -> final render only after approval ->
QA checklist -> Git commit + tag.

### Self-review loop (before showing any preview)
1. `npm run contact -- <Id> --every=2` (or `--beats=.../bed.beats.json` for one frame per bar) and LOOK at it.
2. Score 1-10: hook in the first 2 s, readability at phone size, motion quality, variety (new thing every
   2-4 s), brand accuracy, sound sync.
3. Fix the 3 worst problems. Repeat until every score is 8+. Write the scores in the episode's `plan.md`.
4. Only then render the preview.

## Folders
- `src/brand/` tokens, fonts, text helpers
- `src/components/` reusable pieces (BrandMark, Headline, Subtitles, SafeZoneGuides, LogoEnd, ...). Every new
  piece that another video could use goes here.
- `src/templates/` ReelFrame and future layouts
- `src/episodes/<YYYY-MM-DD-slug>/` Episode.tsx, script.md, script.txt (spoken words only), plan.md, captions.json
- `public/shared/` logo, fonts, sfx, music. `public/episodes/<id>/` that video's prepared media.
- `inbox/<name>/` raw media drops (not in Git). `out/previews/`, `out/exports/<id>/`, `out/stills/` (not in Git)
- `scripts/` helpers, `docs/HANDOFF.md`, `.claude/skills/` (project skills + official Remotion skills)

## Commands
- `npm run dev` Remotion Studio (live preview) at http://localhost:3000
- `npm run stills -- <Id> 30,120,300 [--guides]` quick PNG frames to out/stills/<Id>/ (seconds work too: 1s,4s)
- `npm run contact -- <Id> [--every=2]` contact sheet for the self-review loop
- `npm run render -- <Id> <out.mp4> [--draft]` render on port 3150, temp bundle deleted, audio mastered
- `npm run qa -- <file.mp4> --duration=<s>` format, loudness and export-folder checks
- `npm run audio:clean|audio:master|audio:check`, `npm run subs`, `npm run tts`, `npm run synth`
- `npm run clean:temp` frees render temp space
- `npm run lint` eslint + TypeScript; must pass before anything is finished

## Environment notes
- Works on Windows, macOS and Linux. On Windows PowerShell use `npm.cmd` if `npm` is blocked.
- Remotion downloads its own headless browser. Never point renders at a full desktop Chrome/Edge (on some
  Windows setups each headless launch counts as a failed sign-in). In the Claude Code cloud sandbox that download
  is blocked, so the scripts pick up the sandbox's pre-installed headless shell automatically.
- Remotion licence: free for individuals and companies of up to 3 people. Larger companies need a licence.
