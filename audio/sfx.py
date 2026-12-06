#!/usr/bin/env python3
"""Procedural frame-locked SFX & ambience for 'The Ancient Computer Found Underwater'."""
import numpy as np
from dsp import SR, TAU, ns, tt, rng, lp, hp, bp, pan, place, fades, smooth_noise, modal, make_ir, convolve_st, colored
from sfx_gen import bubbles, clink, creak, rattle, breeze


def sfx_whoosh(r, dur=0.55, lo=240, hi=2600):
    t = tt(dur)
    nz = bp(r.standard_normal(len(t)), lo, hi, 2)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.4
    return fades(nz * env * 0.48, 0.02, 0.08)


def sfx_submerged_ambience(dur, r):
    n = ns(dur)
    rum = lp(colored(n, r, 1.8), 180, 2) * 0.32
    flow = bp(colored(n, r, 1.0), 160, 820, 1) * (0.55 + 0.45 * smooth_noise(n, r, 0.6)) * 0.20
    bub = bubbles(dur, r, 16.0, 280, 1400, (0.010, 0.036), rise=(5, 14)) * 0.35
    return fades(rum + flow + bub, 0.15, 0.25)


def sfx_dive_plunge(r):
    dur = 1.25
    t = tt(dur)
    thump = np.exp(-t / 0.18) * np.sin(TAU * (75 * np.exp(-t / 0.05) + 38) * t) * 0.9
    bub = bubbles(dur, r, 180 * np.exp(-t / 0.45) + 8, 260, 1800, (0.008, 0.028), np.exp(-t / 0.65)) * 0.65
    wash = lp(r.standard_normal(len(t)), 950, 2) * np.exp(-t / 0.35) * 0.35
    return fades(thump + bub + wash, 0.004, 0.12)


def sfx_bronze_gears_hit(r):
    """Crisp metallic chisel/stone split + resonant bronze gear bell impact."""
    dur = 1.15
    t = tt(dur)
    impact = np.sin(TAU * (120 * np.exp(-t / 0.04) + 46) * t) * np.exp(-t / 0.16) * 0.85
    ring = modal(dur, [(987.7, 0.9, 0.55), (1480.0, 0.55, 0.42), (2420.0, 0.35, 0.25)], r) * 0.45
    click = hp(r.standard_normal(len(t)), 2200) * np.exp(-t / 0.015) * 0.35
    return fades(impact + ring + click, 0.002, 0.10)


def sfx_clockwork_bed(dur, r, rate=8.0):
    """Fine interlocking brass escapement ticks and gear teeth clicks."""
    n = ns(dur)
    y = np.zeros(n)
    t = 0.0
    i = 0
    while t < dur - 0.12:
        f0 = 2400 + (i % 4) * 420 + r.uniform(-120, 120)
        tick = clink(r, f0=f0, dur=0.06, bright=0.75) * (0.42 if i % 2 == 0 else 0.26)
        k = ns(t)
        m = min(len(tick), n - k)
        if m > 0:
            y[k : k + m] += tick[:m]
        t += 1.0 / rate
        i += 1
    return fades(y, 0.08, 0.15)


def sfx_xray_sweep(r):
    dur = 1.6
    t = tt(dur)
    f = 420 + 680 * np.sin(np.pi * np.clip(t / dur, 0, 1))
    tone = np.sin(TAU * np.cumsum(f) / SR) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.2 * 0.25
    shim = modal(dur, [(1318.5, 0.5, 0.65), (1975.5, 0.35, 0.50)], r) * 0.28
    return fades(tone + shim, 0.04, 0.18)


def sfx_crate_thud(r):
    dur = 0.55
    t = tt(dur)
    thud = np.sin(TAU * (98 * np.exp(-t / 0.04) + 48) * t) * np.exp(-t / 0.11) * 0.85
    rat = rattle(0.32, r, 24, np.exp(-np.linspace(0, 1, ns(0.32)) * 3.0), heavy=False) * 0.30
    y = thud.copy()
    m = min(len(rat), len(y) - ns(0.02))
    y[ns(0.02) : ns(0.02) + m] += rat[:m]
    return fades(y, 0.002, 0.08)


def sfx_chime(r, f0=1046.5):
    dur = 1.15
    y = modal(dur, [(f0, 1.0, 0.75), (f0 * 1.5, 0.45, 0.60), (f0 * 2.0, 0.28, 0.45)], r)
    return fades(y * 0.45, 0.004, 0.10)


def render_sfx(tl):
    r = rng(917)
    dur = float(tl["duration_s"])
    fps = tl["fps"]
    ev = tl.get("events", {})
    shots = {s["id"]: s for s in tl.get("shots", [])}
    N = ns(dur)
    dry = np.zeros((2, N))
    wet = np.zeros((2, N))
    cues = []

    def add(sig, t_s, label, gain=1.0, p=0.0, rev=0.24):
        if t_s < 0 or t_s >= dur - 0.02:
            return
        st_sig = pan(sig, p) if sig.ndim == 1 else sig
        place(dry, st_sig, t_s, gain)
        if rev > 0:
            place(wet, st_sig, t_s, gain * rev)
        cues.append((t_s, label, gain, p))

    # Shot 1: sunlit sea breeze on diving boat
    s1 = shots[1]
    add(breeze((s1["b"] - s1["a"]) / fps, r, level=0.22, gust=0.25, bright=1100), s1["a"] / fps, "boat_sea_breeze", 0.55, 0.0, 0.22)

    # Plunge flash into Shot 2 (f156)
    add(sfx_dive_plunge(r), 156 / fps, "dive_plunge_splash", 0.85, 0.0, 0.30)

    # Shot 2: submerged 45m seafloor ambience + statue & green lump chimes
    s2 = shots[2]
    add(sfx_submerged_ambience((s2["b"] - s2["a"]) / fps, r), s2["a"] / fps, "aegean_underwater_bed", 0.68, 0.0, 0.34)
    add(sfx_chime(r, 784.0), ev.get("F_SPOT_STATUES", 258) / fps, "spot_statues_glint", 0.48, -0.2, 0.42)
    add(sfx_chime(r, 659.2), ev.get("F_GREEN_LUMP", 320) / fps, "spot_green_lump", 0.44, 0.2, 0.40)

    # Shot 3: sunset deck breeze + rock toss whoosh & crate thud
    s3 = shots[3]
    add(breeze((s3["b"] - s3["a"]) / fps, r, level=0.18, gust=0.20, bright=900), s3["a"] / fps, "dusk_deck_breeze", 0.48, 0.0, 0.22)
    t_toss = ev.get("F_TOSS_ROCK", 434) / fps
    add(sfx_whoosh(r, 0.42, 320, 2200), t_toss, "toss_rock_whoosh", 0.55, 0.25, 0.22)
    add(sfx_crate_thud(r), t_toss + 1.15, "rock_crate_thud", 0.72, 0.35, 0.25)

    # Shot 4: museum workshop creak on flip + suspense whoosh on freeze
    add(creak(0.42, r, 140, 240), ev.get("F_FLIP", 558) / fps, "specimen_flip_scrape", 0.46, 0.05, 0.28)
    add(sfx_whoosh(r, 0.48, 220, 1400), ev.get("F_FREEZE", 594) / fps, "curator_freeze_sting", 0.62, 0.0, 0.36)

    # Shot 5: dramatic bronze gears impact hit (un-ducked by F_GEARS_REVEAL kick!)
    add(sfx_bronze_gears_hit(r), ev.get("F_GEARS_REVEAL", 622) / fps, "bronze_gears_reveal_hit", 0.95, 0.0, 0.35)

    # Shot 6: 30-gear precision clockwork ticks
    s6 = shots[6]
    add(sfx_clockwork_bed((s6["b"] - s6["a"]) / fps, r, rate=7.5), s6["a"] / fps, "thirty_gears_clockwork", 0.58, 0.0, 0.26)

    # Shot 7: X-ray CT scan sweep + Moon/Eclipse/Olympics chimes
    add(sfx_xray_sweep(r), ev.get("F_XRAY_SCAN", 858) / fps, "xray_ct_sweep", 0.62, 0.0, 0.38)
    add(sfx_chime(r, 987.7), ev.get("F_MOON", 908) / fps, "lunar_dial_ping", 0.48, 0.22, 0.42)
    add(sfx_bronze_gears_hit(r) * 0.7, ev.get("F_ECLIPSE", 938) / fps, "eclipse_corona_hit", 0.75, -0.15, 0.38)
    add(sfx_chime(r, 1318.5), ev.get("F_OLYMPICS", 972) / fps, "olympics_dial_chime", 0.52, 0.15, 0.45)

    # Shot 8: quiet underwater pocket cosmos finale
    s8 = shots[8]
    add(sfx_submerged_ambience((s8["b"] - s8["a"]) / fps, r), s8["a"] / fps, "cosmos_abyss_bed", 0.52, 0.0, 0.38)
    add(sfx_chime(r, 1174.6), ev.get("F_COSMOS_FINALE", 1008) / fps + 0.12, "cosmos_shimmer", 0.55, 0.0, 0.50)

    ir = make_ir(0.95, seed=31, pre=0.012, hf=1.0, density_lp=5000)
    out = dry + convolve_st(wet, ir) * 0.34
    return fades(out, 0.01, 0.15), cues
