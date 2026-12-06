---
name: media-intake
description: Prepare a video's raw media (footage, photos, voice, music) from inbox/<name>/ into public/episodes/<id>/, clean the voice, time subtitles from the approved script, and pick or synthesize instrumental music. Use when the person says media is in the inbox, or after a voice is generated.
---

# Media intake

Input: `inbox/<name>/` (raw, not in Git). Output: `public/episodes/<id>/` (prepared, in Git if reasonably small)
and `src/episodes/<id>/captions.json`.

1. **List and check every file** with `ffprobe` (duration, size, fps, codec, audio channels). Report anything
   odd: vertical vs horizontal, < 1080 px tall, variable frame rate, clipped audio, lyrics in music.
2. **Rights log.** Append each file to `src/episodes/<id>/sources.md`: file, where it came from, who owns it,
   licence or permission. Ask the person if unknown. Don't use media without a known right to use it.
3. **Faces.** For any photo/footage of a person, confirm who it is with the person against a photo they are sure
   about. Never guess between look-alikes. Note crops that would cut a chin or forehead.
4. **Footage:** transcode to H.264 yuv420p 30 fps CFR, scaled/cropped to cover 1080x1920 only if it's the main
   shot (keep originals in inbox). `ffmpeg -i in -vf "scale=-2:1920,crop=1080:1920,fps=30" -c:v libx264 -crf 18
   -pix_fmt yuv420p -an out.mp4` (adjust crop to keep faces whole).
   **Photos:** convert to JPG/PNG <= 2160 px tall.
5. **Voice:** `npm run audio:clean -- inbox/<name>/voice.wav public/episodes/<id>/voice.wav`. Listen-check the
   loudness with `npm run audio:check`. Voice must have no long pauses between lines (trim with `silenceremove`
   if needed, never cut inside words).
6. **Subtitles** from the APPROVED text (`src/episodes/<id>/script.txt`, spoken words only):
   - ElevenLabs voice: `npm run subs -- --script ... --elevenlabs public/episodes/<id>/voice.alignment.json --out src/episodes/<id>/captions.json`
   - Recorded voice: `npm run subs -- --script ... --audio public/episodes/<id>/voice.wav --lang uz --out ...`
     (needs `pip install faster-whisper`; the model downloads once).
   Spot-check 3 words: their times must match the audio within ~100 ms.
7. **Music:** instrumental only under narration. If a track is supplied, cut the instrumental part, else
   `npm run synth -- bed --bpm <100-124> --seconds <len> --seed <n> --out public/episodes/<id>/bed.wav`
   (also writes `bed.beats.json`). Optional quick audio check before picture:
   `npm run audio:master -- public/episodes/<id>/voice.wav public/episodes/<id>/bed.wav out/previews/<id>_mix.m4a`.
8. Tell the person in plain words what was prepared and anything you need from them.
