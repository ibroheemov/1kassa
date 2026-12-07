---
name: render-qa
description: Final render and QA checklist for an approved 1kassa Reel, then commit and freeze it with a Git tag. Use when the person approves a preview ("approved", "render the final").
---

# Render and QA

Only after the person has approved the preview.

1. `npm run lint` passes.
2. `npm run render -- <id> out/exports/<id>/<id>_v01.mp4` (final quality, guides impossible, audio mastered).
3. `npm run qa -- out/exports/<id>/<id>_v01.mp4 --duration=<planned seconds>`. Every line must be PASS.
4. Manual checks (render stills at the hook, each scene change and the end; look at them):
   - all text inside the safe zones; spelling exactly as the approved script (o‘ g‘ ’ correct)
   - subtitles in sync and never more than 2 lines
   - faces whole (no chin/forehead cuts), right person
   - music under the voice, no lyrics under narration, no clipping
   - no guides, debug text, placeholders or "TODO" in frame
   - only the .mp4 in the export folder (an .srt next to it shows as a second subtitle layer in some players)
5. Report the checklist to the person with the file. Never upload or post it.
6. Commit the episode source (not `out/`) and tag it: `git tag <id>-v01`. From now on the episode is frozen.
7. `npm run clean:temp`.
