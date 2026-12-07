#!/usr/bin/env python3
"""Synthesized score and sound effects, so a Reel never needs a music licence.

  python3 scripts/synth.py bed  --bpm 112 --seconds 30 --seed 7 --out public/episodes/<id>/bed.wav
  python3 scripts/synth.py sfx  --out public/shared/sfx            (tick.wav, whoosh.wav, pop.wav, hit.wav)

`bed` also writes <out>.beats.json: {"bpm", "beats": [seconds...], "bars": [seconds...]}
so scenes can cut on the beat (frame = round(beat * 30)).

Everything is seeded (numpy default_rng(seed)): the same arguments always give the same file.
Instrumental only: no voices, no sung words. Mixed quiet; the master step sets loudness.
"""
import argparse
import json
import os
import wave

import numpy as np

SR = 48000


def write_wav(path, x):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    peak = np.max(np.abs(x)) or 1.0
    x = x / peak * 0.5  # leave headroom; mastering sets the level
    pcm = (x * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def env(n, attack, decay):
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-t / decay)


def kick(n=int(0.35 * SR)):
    t = np.arange(n) / SR
    f = 110 * np.exp(-t * 18) + 42
    phase = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(phase) * env(n, 0.002, 0.14)


def hat(rng, n=int(0.06 * SR)):
    noise = rng.standard_normal(n)
    hp = np.diff(noise, prepend=0)  # crude high-pass
    return hp * env(n, 0.001, 0.018) * 0.25


def pad_chord(freqs, n, rng):
    t = np.arange(n) / SR
    out = np.zeros(n)
    for f in freqs:
        for det in (-0.12, 0.0, 0.12):  # light detune for width
            out += np.sin(2 * np.pi * f * (1 + det / 100) * t + rng.uniform(0, 2 * np.pi))
    fade = np.minimum(1, np.minimum(t / 0.25, (n / SR - t) / 0.25))
    return out / (len(freqs) * 3) * fade


def bass_note(f, n):
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
    return x * env(n, 0.005, 0.35)


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


# A minor-ish, warm and modern: Am - F - C - G (as MIDI roots + triads).
PROGRESSION = [
    (45, [57, 60, 64]),
    (41, [53, 57, 60]),
    (48, [55, 60, 64]),
    (43, [55, 59, 62]),
]


def make_bed(bpm, seconds, seed):
    rng = np.random.default_rng(seed)
    beat = 60.0 / bpm
    n = int(seconds * SR)
    mix = np.zeros(n)
    beats = []
    bars = []
    total_beats = int(seconds / beat)
    for b in range(total_beats):
        start = int(b * beat * SR)
        beats.append(round(b * beat, 4))
        bar = b // 4
        if b % 4 == 0:
            bars.append(round(b * beat, 4))
            root, triad = PROGRESSION[bar % len(PROGRESSION)]
            seg = pad_chord([midi(m) for m in triad], int(4 * beat * SR), rng) * 0.35
            end = min(n, start + len(seg))
            mix[start:end] += seg[: end - start]
        # kick on 1 and 3, softer ghost on the "and" of 4 every other bar
        if b % 2 == 0:
            k = kick() * (1.0 if b % 4 == 0 else 0.8)
            end = min(n, start + len(k))
            mix[start:end] += k[: end - start]
        # bass on every beat, root of the bar
        root, _ = PROGRESSION[bar % len(PROGRESSION)]
        bn = bass_note(midi(root), int(beat * SR)) * 0.35
        end = min(n, start + len(bn))
        mix[start:end] += bn[: end - start]
        # hats on off-beats
        off = start + int(beat * SR / 2)
        if off < n:
            h = hat(rng)
            end = min(n, off + len(h))
            mix[off:end] += h[: end - off]
    # fade out last 1.5 s
    fl = int(1.5 * SR)
    mix[-fl:] *= np.linspace(1, 0, fl)
    return mix, {"bpm": bpm, "beats": beats, "bars": bars}


def make_sfx(rng):
    out = {}
    n = int(0.05 * SR)
    t = np.arange(n) / SR
    out["tick"] = np.sin(2 * np.pi * 2200 * t) * env(n, 0.0005, 0.008)
    n = int(0.6 * SR)
    noise = rng.standard_normal(n)
    sweep = np.convolve(noise, np.ones(40) / 40, mode="same")
    shape = np.sin(np.linspace(0, np.pi, n)) ** 2
    out["whoosh"] = sweep * shape
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    f = 900 * np.exp(-t * 30) + 300
    out["pop"] = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.03)
    k = kick(int(0.5 * SR))
    sub = np.sin(2 * np.pi * 50 * np.arange(len(k)) / SR) * env(len(k), 0.002, 0.3)
    out["hit"] = k + 0.5 * sub
    # Banknote flicks: a run of short, bright paper snaps (cash being counted).
    n = int(1.6 * SR)
    flick = np.zeros(n)
    t0 = 0.0
    while t0 < 1.45:
        m = int(0.035 * SR)
        b = rng.standard_normal(m)
        b = np.diff(b, prepend=0) * env(m, 0.0008, 0.01)
        i = int(t0 * SR)
        flick[i:i + m] += b * rng.uniform(0.6, 1.0)
        t0 += rng.uniform(0.09, 0.14)
    out["cash-count"] = flick
    # Clock tick: a dry wooden click.
    n = int(0.04 * SR)
    t = np.arange(n) / SR
    out["clock"] = (np.sin(2 * np.pi * 1600 * t) + 0.5 * rng.standard_normal(n)) * env(n, 0.0003, 0.004)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("kind", choices=["bed", "sfx"])
    ap.add_argument("--bpm", type=float, default=112)
    ap.add_argument("--seconds", type=float, default=30)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    if a.kind == "bed":
        mix, grid = make_bed(a.bpm, a.seconds, a.seed)
        write_wav(a.out, mix)
        with open(os.path.splitext(a.out)[0] + ".beats.json", "w") as f:
            json.dump(grid, f, indent=1)
        print(f"Wrote {a.out} ({a.seconds}s @ {a.bpm} bpm) and its beats.json")
    else:
        rng = np.random.default_rng(a.seed)
        for name, x in make_sfx(rng).items():
            write_wav(os.path.join(a.out, f"{name}.wav"), x)
        print(f"Wrote tick/whoosh/pop/hit to {a.out}")


if __name__ == "__main__":
    main()
