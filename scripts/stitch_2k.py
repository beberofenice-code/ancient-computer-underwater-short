#!/usr/bin/env python3
"""Frame-exact, deterministic 2K vertical stitcher for per-shot Remotion chunks.

Decodes each cached shot_XX.mp4 sequentially, blends crossfades with exact linear alpha
(zero FFmpeg nested xfade/concat PTS corruption), scales via Lanczos to 1440x2560 (when
chunks were rendered at e.g. 720x1280 @ --scale 2/3), and muxes audio cleanly at 256 kbps AAC.
"""
import argparse
import json
import os
import subprocess
import numpy as np


def probe_video_size(path: str) -> tuple[int, int]:
    cmd = [
        "ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height", "-of", "json", path,
    ]
    info = json.loads(subprocess.run(cmd, capture_output=True, text=True, check=True).stdout)
    st = info["streams"][0]
    return int(st["width"]), int(st["height"])


def read_chunk_frames(path: str, expected: int, w_in: int, h_in: int) -> np.ndarray:
    cmd = [
        "ffmpeg", "-v", "error", "-i", path,
        "-vf", f"scale={w_in}:{h_in}:in_range=pc:out_range=pc",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
    ]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    frame_bytes = w_in * h_in * 3
    n = len(raw) // frame_bytes
    assert n >= expected, f"{path}: expected >= {expected} frames, got {n}"
    return np.frombuffer(raw[: expected * frame_bytes], dtype=np.uint8).reshape(expected, h_in, w_in, 3)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--timeline", required=True)
    ap.add_argument("--chunks-dir", required=True)
    ap.add_argument("--audio", default="audio/mix.wav")
    ap.add_argument("--out", required=True)
    ap.add_argument("--in-width", type=int, default=0, help="auto-probed from first chunk if 0")
    ap.add_argument("--in-height", type=int, default=0, help="auto-probed from first chunk if 0")
    ap.add_argument("--out-width", type=int, default=720)
    ap.add_argument("--out-height", type=int, default=1280)
    args = ap.parse_args()

    tl = json.load(open(args.timeline, encoding="utf-8"))
    fps = int(tl["fps"])
    total = int(tl["total_frames"])
    shots = tl["shots"]

    first_chunk = os.path.join(args.chunks_dir, f"shot_{shots[0]['id']:02d}.mp4")
    if args.in_width > 0 and args.in_height > 0:
        w_in, h_in = args.in_width, args.in_height
    else:
        w_in, h_in = probe_video_size(first_chunk)

    w_out, h_out = args.out_width, args.out_height
    vf = (
        f"scale={w_out}:{h_out}:flags=lanczos,format=yuv420p,setsar=1"
        if (w_in, h_in) != (w_out, h_out)
        else "format=yuv420p,setsar=1"
    )

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    has_audio = bool(args.audio and os.path.exists(args.audio))

    cmd = [
        "ffmpeg", "-y", "-v", "warning",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w_in}x{h_in}", "-r", str(fps), "-i", "pipe:0",
    ]
    if has_audio:
        cmd += ["-i", args.audio, "-map", "0:v:0", "-map", "1:a:0"]
    else:
        cmd += ["-map", "0:v:0", "-an"]
    cmd += [
        "-vf", vf,
        "-frames:v", str(total), "-t", f"{total / fps:.6f}", "-r", str(fps), "-fps_mode", "cfr",
        "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
    ]
    if has_audio:
        cmd += ["-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2"]
    cmd += ["-movflags", "+faststart", args.out]

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    written = 0
    tail_overlap = None

    for i, s in enumerate(shots):
        sid = s["id"]
        xf = int(s.get("xfade", 0))
        next_xf = int(shots[i + 1].get("xfade", 0)) if i + 1 < len(shots) else 0
        dur = min(total, s["b"] + next_xf) - s["a"]
        chunk_path = os.path.join(args.chunks_dir, f"shot_{sid:02d}.mp4")
        frames = read_chunk_frames(chunk_path, dur, w_in, h_in)

        start_idx = 0
        if xf > 0 and tail_overlap is not None:
            k_n = min(xf, len(tail_overlap), len(frames))
            for k in range(k_n):
                alpha = (k + 1) / (k_n + 1)
                blended = np.clip(
                    np.round(tail_overlap[k].astype(np.float32) * (1.0 - alpha) + frames[k].astype(np.float32) * alpha),
                    0, 255,
                ).astype(np.uint8)
                proc.stdin.write(blended.tobytes())
                written += 1
            start_idx = k_n

        body_end = len(frames) - next_xf if next_xf > 0 else len(frames)
        if body_end > start_idx:
            proc.stdin.write(frames[start_idx:body_end].tobytes())
            written += body_end - start_idx

        tail_overlap = frames[body_end:].copy() if next_xf > 0 else None
        print(f"[stitch_2k] Shot {sid:02d}: chunk={len(frames)}f, xfade_in={xf}, xfade_out={next_xf}, written={written}/{total}", flush=True)

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise SystemExit(f"ffmpeg exited with code {rc}")
    assert written == total, f"Expected {total} frames written, got {written}"
    print(f"[stitch_2k] SUCCESS: {args.out} ({written} frames = {written / fps:.2f}s @ {w_out}x{h_out}, audio={'yes' if has_audio else 'no'})")


if __name__ == "__main__":
    main()
