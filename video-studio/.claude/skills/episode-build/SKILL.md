---
name: episode-build
description: Plan and build one 1kassa Reel in Remotion, from approved script to preview MP4, including the viral gate and the self-review contact-sheet loop. Use for "new video", "build the episode", "make plan.md", or any change to an episode.
---

# Episode build

Read `CLAUDE.md` first. One video per session.

## 0. Brief and script (no voice before approval)
- Write the script in `src/episodes/<YYYY-MM-DD-slug>/script.md`: hook, beats with timings, CTA, on-screen text,
  language. Check it against the **viral gate** in CLAUDE.md and report each point as pass/fail with a reason.
- Flag anything factually doubtful (prices, laws, tax rules, statistics). Never change the person's text silently.
- When approved, copy only the spoken words to `script.txt`. Then a 5 s voice test of the first line
  (`npm run tts -- script.txt public/episodes/<id> --test`), then the full voice. Or the person records it.

## 1. plan.md
A table: scene, start-end (s), what's on screen (image/footage/component), on-screen text, sound (voice line,
music bar, SFX). Rules:
- Frame 0 = face or strong image + the hook text visible within 1 s.
- Something new every 2-4 s. Headlines hold >= 1.5 s after landing.
- Cuts on bars/beats from `bed.beats.json` (frame = round(sec * 30)).
- CTA + `<LogoEnd>` (<= 2 s) at the end.
Show plan.md to the person before building if anything in it is a real choice.

## 2. Build
- `src/episodes/<id>/Episode.tsx` using `ReelFrame`, `Headline`, `Subtitles`, `BrandMark`, `LogoEnd` and other
  components. New reusable pieces go into `src/components/` (never one-off copies of something reusable).
- Register it in `src/Root.tsx` inside the "Episodes" folder with id = folder name, `defaultProps={{ guides: false }}`
  and a zod schema with `guides`. Duration from the plan (`calculateMetadata` from the voice length is fine).
- All values from `tokens.ts`; strings through `uz()`; seeded randomness only.
- `npm run lint` must pass.

## 3. Stills, then the self-review loop
- `npm run stills -- <id> <key frames> --guides` and look: faces whole? text readable at phone size? inside safe zones?
- `npm run contact -- <id> --every=2` (or `--beats=public/episodes/<id>/bed.beats.json`). LOOK at it.
- Score 1-10: hook (first 2 s), readability, motion quality, variety, brand accuracy, sound sync. Write the scores
  and the 3 worst problems in plan.md, fix them, repeat until all are 8+.

## 4. Preview
- `npm run render -- <id> out/previews/<id>_draft.mp4 --draft`, then show the person stills + the preview.
- Revisions in plain words; for sound-only changes, give an `.m4a` first (`npm run audio:master`).
- Final render only after the person approves: use the render-qa skill.
