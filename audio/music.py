#!/usr/bin/env python3
"""Procedural original score for 'The Ancient Computer Found Underwater' (Antikythera Mechanism)."""
import numpy as np
from dsp import SR, ns, rng, pan, place, make_ir, convolve_st, lp, fades
from instruments import m2f, pad, pluck, musicbox, vibes, glock, timpani, brush

MUSIC_TARGET = {
    "hook_ocean": -10.4,
    "museum_discovery": -10.8,
    "clockwork_engine": -10.0,
    "cosmos_finale": -10.2,
}


def build_sections(tl):
    fps = tl["fps"]
    ev = tl.get("events", {})
    dur = float(tl["duration_s"])
    t_museum = ev.get("F_ATHENS_DESK", 492) / fps
    t_clock = ev.get("F_THIRTY_WHEELS", 670) / fps
    t_finale = ev.get("F_COSMOS_FINALE", 1008) / fps
    return [
        ("hook_ocean", 0.0, t_museum),
        ("museum_discovery", t_museum, t_clock),
        ("clockwork_engine", t_clock, t_finale),
        ("cosmos_finale", t_finale, dur),
    ]


def render_music(tl):
    r = rng(7104)
    dur = float(tl["duration_s"])
    fps = tl["fps"]
    ev = tl.get("events", {})
    N = ns(dur)
    dry = np.zeros((2, N))
    wet = np.zeros((2, N))

    def add(sig, t_s, gain=1.0, p=0.0, rev=0.30):
        if t_s < 0 or t_s >= dur - 0.02:
            return
        st_sig = pan(sig, p) if sig.ndim == 1 else sig
        place(dry, st_sig, t_s, gain)
        if rev > 0:
            place(wet, st_sig, t_s, gain * rev)

    secs = dict((name, (a, b)) for name, a, b in build_sections(tl))

    # 1. Hook & Maritime Ocean Exploration (D Dorian: D - F - A - C)
    a0, b0 = secs["hook_ocean"]
    add(pad([m2f(50), m2f(57), m2f(65)], max(0.5, b0 - a0 - 0.2), 0.42, r, att=0.35, rel=0.5, warm=820), a0, 0.36, 0.0, 0.38)
    dorian = [62, 65, 69, 72, 69, 65, 64, 67]
    t = a0
    i = 0
    while t < b0 - 0.25:
        n = dorian[i % len(dorian)]
        add(pluck(m2f(n - 12), 0.56, r, dur=0.45, bright=0.45), t, 0.42, -0.18 if i % 2 == 0 else 0.18, 0.28)
        if i % 4 == 0:
            add(vibes(m2f(n + 12), 0.44, r, dur=1.1), t, 0.30, 0.22, 0.48)
        if i % 2 == 0:
            add(timpani(m2f(38), 0.36, r, dur=0.48), t, 0.26, 0.0, 0.22)
        t += 0.50
        i += 1

    # 2. Museum Suspense (quiet ticking + vibraphone tension before 'Bronze gears.')
    a1, b1 = secs["museum_discovery"]
    t_gears = ev.get("F_GEARS_REVEAL", 622) / fps
    add(pad([m2f(50), m2f(56), m2f(62)], max(0.4, b1 - a1 - 0.2), 0.34, r, att=0.4, rel=0.4, warm=680), a1, 0.30, 0.0, 0.42)
    t = a1 + 0.15
    j = 0
    while t < t_gears - 0.12:
        add(pluck(m2f(62 if j % 2 == 0 else 65), 0.40, r, dur=0.25, bright=0.35), t, 0.32, -0.2 if j % 2 else 0.2, 0.25)
        if j % 3 == 0:
            add(vibes(m2f(74 + (j % 3)), 0.38, r, dur=0.9), t, 0.28, 0.15, 0.45)
        t += 0.42
        j += 1
    # Dramatic musicbox + glock chord right on 'Bronze gears.'
    add(vibes(m2f(74), 0.55, r, dur=1.4), t_gears, 0.46, -0.15, 0.50)
    add(musicbox(m2f(81), 0.58, r, dur=1.3), t_gears + 0.04, 0.42, 0.18, 0.45)

    # 3. Precision Clockwork Engine & X-Ray Decoding (interlocking 16th/8th mechanical ostinato)
    a2, b2 = secs["clockwork_engine"]
    add(pad([m2f(48), m2f(55), m2f(64), m2f(71)], max(0.5, b2 - a2 - 0.2), 0.40, r, att=0.35, rel=0.5, warm=950), a2, 0.34, 0.0, 0.38)
    clock_notes = [72, 76, 79, 83, 79, 76, 74, 77, 81, 84, 81, 77]
    t = a2
    k = 0
    while t < b2 - 0.18:
        mn = clock_notes[k % len(clock_notes)]
        add(musicbox(m2f(mn), 0.46, r, dur=0.38), t, 0.34, -0.25 if k % 2 == 0 else 0.25, 0.32)
        if k % 2 == 0:
            add(pluck(m2f(mn - 24), 0.54, r, dur=0.35, bright=0.62), t, 0.40, 0.0, 0.24)
            add(brush(0.30, r, dur=0.10), t, 0.24, 0.15, 0.14)
        if k % 4 == 0:
            add(glock(m2f(mn + 12), 0.32, r, dur=0.75), t, 0.22, -0.18, 0.42)
            add(timpani(m2f(36 if (k // 4) % 2 == 0 else 43), 0.42, r, dur=0.5), t, 0.30, 0.0, 0.20)
        t += 0.25
        k += 1

    # 4. Pocket Cosmos Finale (radiant harmonic swell)
    a3, b3 = secs["cosmos_finale"]
    add(pad([m2f(50), m2f(57), m2f(62), m2f(69)], max(0.5, b3 - a3), 0.48, r, att=0.35, rel=0.6, warm=1100), a3, 0.42, 0.0, 0.48)
    for idx, note in enumerate([74, 81, 86, 89]):
        add(vibes(m2f(note), 0.48, r, dur=1.8), a3 + 0.10 + idx * 0.22, 0.34, -0.25 + idx * 0.16, 0.55)
        add(musicbox(m2f(note + 12), 0.42, r, dur=1.5), a3 + 0.18 + idx * 0.24, 0.28, 0.25 - idx * 0.16, 0.50)

    ir = make_ir(1.05, seed=23, pre=0.014, hf=1.0, density_lp=5400)
    out = dry + convolve_st(wet, ir) * 0.36
    return fades(lp(out, 14500), 0.01, 0.18)
