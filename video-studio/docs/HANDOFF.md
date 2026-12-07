# Handoff

Read CLAUDE.md first, then this. Updated 2026-12-06.

## State
- Remotion 4.0.548 studio for 1kassa Reels, 1080x1920 @ 30 fps, in `video-studio/` of the app repo
  (its own npm package; the app's tsconfig, ESLint and Docker build ignore it).
- Brand kit: `src/brand/tokens.ts` (navy ground, one yellow accent, Sora + DM Sans, Onest for Cyrillic,
  safe zones), `fonts.ts` (local woff2, no network), `text.ts` (`uz()` apostrophe fixer).
- Components: `BrandMark` (exact app logo file + Sora wordmark, same geometry as the app's KassaLogo),
  `Headline` (masked word reveal, *accent* words), `Subtitles` (word-timed, max 2 lines), `SafeZoneGuides`
  (Studio only unless `--guides`), `LogoEnd` (2 s). Template: `ReelFrame`.
- Test composition `BrandTest` (5 s): passes QA (1080x1920, 30 fps, H.264 High yuv420p, AAC, -14 LUFS, TP -1.4).
- Scripts: stills, render (mastered audio), contact sheet, QA, audio clean/master/check, subtitles
  (ElevenLabs alignment or local Whisper), ElevenLabs TTS, synthesized music bed + SFX with beat grid, clean:temp.
- Skills: media-intake, episode-build, render-qa, handoff-update + official Remotion skills.

## Teasers built (15 s, music + text, no voice, DRAFT)
- `2026-12-06-qarz-daftari-teaser` (paper debt notebook -> Qarz daftari page)
- `2026-12-06-kassa-farqi-teaser` (till doesn't match -> shift close count shows kamomad)
New components: NotebookPage, SpeechBubble, PhoneFrame, QarzDaftariMock, ReceiptTape, ShiftCloseMock, format (som).

## Main Reel: `2026-12-06-kassa-hisobi` (Shohjahon's own script, Uzbek, 33 s)
Animatic rendered (footage slots + placeholder caption timing). Waiting on: footage for scenes 1/2/3/5,
voice (who records, who says the dialogue line), decision on "bir bosishda" (app needs two screens:
Sotuvlar -> Bugun and Kassa -> Naqd). Script and gate: `src/episodes/2026-12-06-kassa-hisobi/script.md`.

Voice test (2026-12-06): ElevenLabs voice_id bDJQcOh7Vzvk2j8eRgfy ("Farrukh", Uzbek, middle-aged male),
model eleven_v4, made via the ElevenLabs connector in the project chat. Waiting for the person's approval.
The cloud sandbox can't download ElevenLabs audio (elevenlabsusercontent.com is blocked), so voice files reach
the studio via the person's computer or an upload (put them in inbox/kassa-hisobi/).

## Earlier drafts
`src/episodes/2026-12-06-qarz-daftari/script.md`: "Qarz daftaringiz" draft v1 (UZ, RU option), ~28 s.
Waiting for: script approval, language choice (UZ / RU / both), free-trial length and where the CTA sends
people, and vertical footage of a shop owner with a paper qarz daftari for frame 0 + a phone screen recording
of the Qarz daftari page. Same for `2026-12-06-kassa-farqi/script.md` (footage: hands counting cash at
closing + a phone recording of "Smenani yopish").

## Decisions so far
- On-screen apostrophes: o‘ g‘ = U+2018, tutuq belgisi = U+2019 (same as the app).
- `pronunciation.json` assumes "1kassa" is read "bir kassa". Confirm.
- ElevenLabs: plugin install was attempted in the cloud sandbox; the sandbox blocks elevenlabs.io, so voice
  generation runs on the person's computer (`.env` key) or after the network allowlist is changed.

## How to run
```
cd video-studio && npm install
npm run dev                                    # Studio at http://localhost:3000
npm run stills -- BrandTest 15,75,120 --guides
npm run render -- BrandTest out/previews/BrandTest.mp4 && npm run qa -- out/previews/BrandTest.mp4 --duration=5
```

## Next steps
1. Script approved -> 5 s voice test -> full voice.
2. Media intake (footage, screen recording, voice) -> plan.md -> build Episode.tsx -> self-review loop -> preview.

## Gotchas
- Cloud sandbox: Remotion can't download its browser; scripts auto-use /opt/pw-browsers headless shell.
  HuggingFace (Whisper models) and elevenlabs.io are blocked there too.
- `npx remotion compositions --log=error` prints nothing; parse the default output.
- JPEG frames gave yuvj420p; `--color-space=bt709` fixes it (render.mjs sets it).

## 2026-12-06: kassa-hisobi voiced v1
- All 6 ElevenLabs takes are in public/episodes/2026-12-06-kassa-hisobi/voice/ (uploaded by the owner; the cloud box can't reach ElevenLabs).
- VOICE_MISSING in voice.ts lists any line whose mp3 isn't there yet (empty now).
- Mastering now runs a gentle compressor + limiter before two-pass loudnorm, so linear loudnorm reaches -14 LUFS.
- QA all pass: 34.00 s, -14.4 LUFS, -1.4 dBTP. Voice sits ~10 dB over the music bed.
- Still open: live-action footage for scenes 1/2/3/5 (animated placeholders for now).

## 2026-12-06: kassa-hisobi voiced v2 (AI stills)
- Scenes 1/2/3/5 use AI stills (ElevenLabs flow eRWFA6FELtpez2tKWhRg, Seedream 5 Pro, ~3.3k credits), one character via S1 as reference.
- Stills in public/.../stills/ are the 576x1024 previews upscaled to 1152x2048. For a sharper final, drop the full-res PNGs there under the same names.
- FootageSlot now takes stills (.jpg/.png/.webp) with push + drift. Scene 2 has a punch-in at 4.4 s.
