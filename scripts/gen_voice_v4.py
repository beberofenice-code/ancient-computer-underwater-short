#!/usr/bin/env python3
"""Generate narration with ElevenLabs eleven_v4 (/with-timestamps) from SCRIPT.md.

Reads narrative lines from SCRIPT.md (skipping header/metadata before the first blank
line and any '#' or '(...)' source lines), synthesizes a steady single-take voiceover,
and tightens dead silences > max_gap down to keep_gap using the 10 ms RMS envelope
(eleven_v4 bundles trailing pauses into word end timestamps, so RMS scanning catches
every quiet run cleanly) while preserving dramatic breath pauses before beat words.

Writes:
  <out-dir>/voice.wav          (48 kHz mono 16-bit PCM)
  <out-dir>/words.json         (word-level timestamps, UTF-8)
  <out-dir>/raw_alignment.json (raw ElevenLabs alignment payload)
"""
import argparse
import base64
import json
import os
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import wave
import numpy as np

SR = 48000
API = "https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps"

DEFAULT_BREATH_WORDS = {
    # English story/comedy pivots
    "Luckily", "Unluckily", "You", "Wait", "Until", "But", "However", "Shortest",
    # Tagalog story/comedy pivots
    "Mabuti", "Masama", "Pero", "Walang", "Biglang", "Ang", "Parang",
    "Kinabukasan", "Nandoon", "Sino", "Abangan", "Tumingin", "Lumipas", "Okay",
}


def extract_narration(script_path: str) -> list[str]:
    lines = []
    in_body = False
    with open(script_path, encoding="utf-8") as f:
        for raw in f:
            s = raw.strip()
            if not s:
                if lines:
                    continue
                in_body = True
                continue
            if not in_body:
                continue
            if s.startswith("#") or s.startswith("("):
                continue
            lines.append(s)
    return lines


def call_elevenlabs(text: str, voice_id: str, auth_headers: dict[str, str], model_id: str, output_format: str, speed: float):
    payload = {
        "text": text,
        "model_id": model_id,
        "voice_settings": {
            "speed": speed,
        },
    }
    body = json.dumps(payload).encode("utf-8")
    url = API.format(voice_id=voice_id) + f"?output_format={output_format}"
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            **auth_headers,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:800]
        raise RuntimeError(f"HTTP {e.code}: {detail}")


def decode_to_pcm48k(audio_bytes: bytes, output_format: str) -> np.ndarray:
    if output_format.startswith("pcm_"):
        rate = int(output_format.split("_")[1])
        suffix = ".pcm"
        in_args = ["-f", "s16le", "-ar", str(rate), "-ac", "1"]
    else:
        suffix = ".mp3"
        in_args = []
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tf:
        tf.write(audio_bytes)
        src = tf.name
    try:
        cmd = [
            "ffmpeg", "-v", "error", *in_args, "-i", src,
            "-ac", "1", "-ar", str(SR), "-f", "s16le", "-acodec", "pcm_s16le", "-",
        ]
        raw = subprocess.run(cmd, capture_output=True, check=True).stdout
        return np.frombuffer(raw, dtype=np.int16).astype(np.float64)
    finally:
        os.unlink(src)


def group_words(al: dict) -> list[dict]:
    chars = al["characters"]
    cs = al["character_start_times_seconds"]
    ce = al["character_end_times_seconds"]
    out = []
    cur, s, e = "", None, None
    for ch, a, b in zip(chars, cs, ce):
        if ch.isspace():
            if cur:
                out.append({"w": cur, "s": float(s), "e": float(e)})
                cur, s, e = "", None, None
            continue
        if not cur:
            s = a
        cur += ch
        e = b
    if cur:
        out.append({"w": cur, "s": float(s), "e": float(e)})
    return out


def tighten_pauses(
    samples: np.ndarray,
    words: list[dict],
    lead: float,
    tail: float,
    max_gap: float,
    keep_gap: float,
    breath_words: set[str],
    breath_gap: float,
):
    """Trim leading/trailing silence and gently cap long dead silences using 10 ms RMS envelope."""
    n = len(samples)
    hop = int(0.01 * SR)
    pad_n = (hop - (n % hop)) % hop
    rms = np.sqrt(np.mean(np.pad(samples, (0, pad_n)).reshape(-1, hop) ** 2, axis=1))
    thresh = np.percentile(rms, 90) * 0.035

    first_t = max(0.0, words[0]["s"] - lead)
    last_t = min(n / SR, words[-1]["e"] + tail)

    # Detect acoustic silent runs directly from RMS envelope (eleven_v4 bundles trailing
    # sentence pauses inside the word's `e` timestamp, so scanning RMS catches them cleanly).
    quiet = rms < thresh
    cuts = []
    cur_a = None
    for k, q in enumerate(quiet):
        if q and cur_a is None:
            cur_a = k
        elif not q and cur_a is not None:
            q_start = cur_a * 0.01
            q_end = k * 0.01
            sil_dur = q_end - q_start
            if q_start > first_t + 0.05 and q_end < last_t - 0.05:
                nxt = next((w["w"] for w in words if w["s"] >= q_start - 0.04), "")
                clean_nxt = nxt.strip('"\'“”‘’,.;:!?')
                target_gap = keep_gap
                if clean_nxt in breath_words:
                    target_gap = max(keep_gap, breath_gap)
                if sil_dur > max_gap and sil_dur > target_gap + 0.04:
                    rm = sil_dur - target_gap
                    mid = 0.5 * (q_start + q_end)
                    cuts.append((mid - rm * 0.5, mid + rm * 0.5))
            cur_a = None

    xf = int(0.012 * SR)
    segs = []
    cur = first_t
    for ca, cb in cuts:
        if ca > cur + 0.03:
            segs.append((cur, ca))
            cur = cb
    if last_t > cur:
        segs.append((cur, last_t))

    out = None
    for sa, sb in segs:
        i0 = max(0, int(round(sa * SR)))
        i1 = min(n, int(round(sb * SR)))
        chunk = samples[i0:i1].copy()
        if out is None:
            out = chunk
        else:
            k = min(xf, len(out), len(chunk))
            if k > 1:
                w = 0.5 * (1 - np.cos(np.linspace(0, np.pi, k)))
                out[-k:] = out[-k:] * (1 - w) + chunk[:k] * w
                out = np.concatenate([out, chunk[k:]])
            else:
                out = np.concatenate([out, chunk])

    if out is None or len(out) == 0:
        out = samples[int(first_t * SR):int(last_t * SR)].copy()

    def remap(t: float) -> float:
        removed = first_t
        for ca, cb in cuts:
            if t >= cb:
                removed += (cb - ca) + (xf / SR)
            elif t > ca:
                removed += (t - ca)
        return max(0.0, t - removed)

    new_words = [{"w": w["w"], "s": round(remap(w["s"]), 3), "e": round(remap(w["e"]), 3)} for w in words]

    fi = min(int(0.015 * SR), len(out))
    fo = min(int(0.04 * SR), len(out))
    if fi > 0:
        out[:fi] *= np.linspace(0.0, 1.0, fi)
    if fo > 0:
        out[-fo:] *= np.linspace(1.0, 0.0, fo)
    return out, new_words, len(cuts)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--script", default="SCRIPT.md")
    ap.add_argument("--out-dir", default="voice")
    ap.add_argument("--model", default=os.environ.get("ELEVENLABS_MODEL_ID", "eleven_v4"))
    ap.add_argument("--speed", type=float, default=1.18)
    ap.add_argument("--lead", type=float, default=0.07)
    ap.add_argument("--tail", type=float, default=0.38)
    ap.add_argument("--max-gap", type=float, default=0.24)
    ap.add_argument("--keep-gap", type=float, default=0.14)
    ap.add_argument("--breath-gap", type=float, default=0.22)
    ap.add_argument("--breath-words", default="", help="comma-separated extra words keeping longer pause")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    lines = extract_narration(args.script)
    if not lines:
        sys.exit(f"[tts] No narration lines found in {args.script}")
    full_text = " ".join(lines)
    n_words = len(full_text.split())

    if args.dry_run:
        print(f"[tts] DRY RUN: {len(lines)} lines, {n_words} words (~{n_words / 3.6:.1f}s @ 3.6 w/s), model={args.model}, speed={args.speed}")
        for i, line in enumerate(lines, 1):
            print(f"  {i:>2}. {line}")
        return

    api_key = os.environ.get("ELEVENLABS_API_KEY")
    bearer_key = os.environ.get("ELEVEN_API_KEY")
    voice_id = os.environ.get("ELEVENLABS_VOICE_ID")
    if not (api_key or bearer_key) or not voice_id:
        sys.exit("Missing ELEVENLABS_API_KEY (or ELEVEN_API_KEY) and ELEVENLABS_VOICE_ID in environment.")

    auth_headers = {"xi-api-key": api_key} if api_key else {"Authorization": f"Bearer {bearer_key}"}

    os.makedirs(args.out_dir, exist_ok=True)
    wav_path = os.path.join(args.out_dir, "voice.wav")
    words_path = os.path.join(args.out_dir, "words.json")
    raw_json_path = os.path.join(args.out_dir, "raw_alignment.json")

    if os.path.exists(wav_path) and not args.force:
        print(f"[tts] {wav_path} already exists; use --force to regenerate.")
        return

    print(f"[tts] Generating single-take narration with {args.model} (speed={args.speed}): {len(lines)} lines, {n_words} words")

    res = None
    chosen_fmt = None
    for fmt in ("pcm_48000", "mp3_44100_192", "mp3_44100_128"):
        try:
            print(f"[tts] Trying output_format={fmt} ...")
            res = call_elevenlabs(full_text, voice_id, auth_headers, args.model, fmt, args.speed)
            chosen_fmt = fmt
            break
        except RuntimeError as e:
            print(f"[tts] Format {fmt} failed: {e}")
    if res is None:
        sys.exit("[tts] All output formats failed.")

    audio_bytes = base64.b64decode(res["audio_base64"])
    al = res.get("alignment") or res.get("normalized_alignment")
    if not al or not al.get("characters"):
        sys.exit("[tts] Response contained no alignment timestamps.")

    with open(raw_json_path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "model": args.model,
                "format": chosen_fmt,
                "speed": args.speed,
                "alignment": al,
                "normalized_alignment": res.get("normalized_alignment"),
            },
            f,
            indent=1,
            ensure_ascii=False,
        )

    samples = decode_to_pcm48k(audio_bytes, chosen_fmt)
    raw_words = group_words(al)
    print(f"[tts] Raw audio: {len(samples)/SR:.3f} s ({len(raw_words)} words, {len(raw_words)/(len(samples)/SR):.2f} w/s)")

    breath_words = set(DEFAULT_BREATH_WORDS)
    if args.breath_words:
        breath_words.update(w.strip() for w in args.breath_words.split(",") if w.strip())

    out, words, n_cuts = tighten_pauses(
        samples, raw_words, args.lead, args.tail, args.max_gap, args.keep_gap, breath_words, args.breath_gap
    )
    out_i16 = np.clip(np.round(out), -32768, 32767).astype(np.int16)

    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(out_i16.tobytes())

    with open(words_path, "w", encoding="utf-8") as f:
        json.dump(words, f, indent=1, ensure_ascii=False)

    dur = len(out_i16) / SR
    wps = len(words) / max(dur, 0.01)
    print(f"[tts] SUCCESS ({chosen_fmt}, trimmed {n_cuts} long silences): {wav_path} = {dur:.3f} s ({int(round(dur*30))} frames @ 30 fps), {len(words)} words ({wps:.2f} w/s)")


if __name__ == "__main__":
    main()
