#!/usr/bin/env python3
"""Word timings for subtitles, written as Remotion Caption[] JSON.

The words on screen are always the APPROVED script text, never the recogniser's guess. Timing comes from:

  1. ElevenLabs "with timestamps" output (character alignment), if the voice came from ElevenLabs:
       npm run subs -- --script src/episodes/<id>/script.txt --elevenlabs public/episodes/<id>/voice.alignment.json \
                       --out src/episodes/<id>/captions.json
  2. Local Whisper (free, offline once the model is downloaded), for a recorded voice:
       pip install faster-whisper
       npm run subs -- --script src/episodes/<id>/script.txt --audio public/episodes/<id>/voice.wav \
                       --out src/episodes/<id>/captions.json [--model small] [--lang uz]

script.txt holds only the spoken words (no stage directions). The recognised words are matched to the script
words with difflib; script words the recogniser missed get times interpolated from their neighbours.
"""
import argparse
import difflib
import json
import re
import sys


def norm(w):
    w = w.lower()
    w = re.sub(r"[ʻʼ'`´‘’]", "", w)
    return re.sub(r"[^\w]", "", w)


def script_words(path):
    with open(path, encoding="utf8") as f:
        text = f.read()
    return [w for w in re.split(r"\s+", text.strip()) if w]


def whisper_words(audio, model_name, lang):
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        sys.exit("faster-whisper is not installed: pip install faster-whisper")
    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(audio, language=lang, word_timestamps=True, vad_filter=True)
    out = []
    for seg in segments:
        for w in seg.words or []:
            out.append({"text": w.word.strip(), "start": w.start, "end": w.end})
    return out


def elevenlabs_words(path):
    with open(path, encoding="utf8") as f:
        data = json.load(f)
    al = data.get("alignment") or data.get("normalized_alignment") or data
    chars = al["characters"]
    starts = al["character_start_times_seconds"]
    ends = al["character_end_times_seconds"]
    words, cur, s, e = [], "", None, None
    for c, cs, ce in zip(chars, starts, ends):
        if c.isspace():
            if cur:
                words.append({"text": cur, "start": s, "end": e})
            cur, s, e = "", None, None
            continue
        if not cur:
            s = cs
        cur += c
        e = ce
    if cur:
        words.append({"text": cur, "start": s, "end": e})
    return words


def align(script, heard):
    a = [norm(w) for w in script]
    b = [norm(w["text"]) for w in heard]
    times = [None] * len(script)
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal" or (tag == "replace" and (i2 - i1) == (j2 - j1)):
            for k in range(i2 - i1):
                times[i1 + k] = (heard[j1 + k]["start"], heard[j1 + k]["end"])
        elif tag == "replace" and j2 > j1:
            # Spread the heard span over the script words.
            t0, t1 = heard[j1]["start"], heard[j2 - 1]["end"]
            n = i2 - i1
            for k in range(n):
                times[i1 + k] = (t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n)
    # Fill gaps by interpolation.
    known = [i for i, t in enumerate(times) if t]
    if not known:
        sys.exit("Could not match any words between the script and the audio.")
    for i, t in enumerate(times):
        if t:
            continue
        prev = max([k for k in known if k < i], default=None)
        nxt = min([k for k in known if k > i], default=None)
        t0 = times[prev][1] if prev is not None else times[nxt][0] - 0.3
        t1 = times[nxt][0] if nxt is not None else t0 + 0.3
        span = (nxt if nxt is not None else i + 1) - (prev if prev is not None else i - 1) - 1
        pos = i - (prev if prev is not None else i - 1)
        step = (t1 - t0) / max(span, 1)
        times[i] = (t0 + step * (pos - 1), t0 + step * pos)
    return [
        {
            "text": w,
            "startMs": round(s * 1000),
            "endMs": round(e * 1000),
            "timestampMs": round((s + e) * 500),
            "confidence": None,
        }
        for w, (s, e) in zip(script, times)
    ]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--script", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--audio")
    ap.add_argument("--elevenlabs")
    ap.add_argument("--model", default="small")
    ap.add_argument("--lang", default=None, help="uz, ru, ... (default: auto)")
    a = ap.parse_args()
    words = script_words(a.script)
    if a.elevenlabs:
        heard = elevenlabs_words(a.elevenlabs)
    elif a.audio:
        heard = whisper_words(a.audio, a.model, a.lang)
    else:
        sys.exit("Give --audio (Whisper) or --elevenlabs (alignment JSON).")
    caps = align(words, heard)
    with open(a.out, "w", encoding="utf8") as f:
        json.dump(caps, f, ensure_ascii=False, indent=1)
    print(f"{len(caps)} words -> {a.out}")


if __name__ == "__main__":
    main()
