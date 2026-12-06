// Crisp DOM overlays rendered ABOVE <ThreeCanvas> so WebGL DOF & grade never blur UI or captions:
//   - <PopCaptions>: centered lower-third, 1-3 words per beat, bold white sans-serif with heavy black outline
//   - <CameraHUD>: optional diegetic dashcam / bodycam / CCTV / CT-scan overlay (● REC, timestamp, telemetry)
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

export type WordItem = { w: string; s: number; e: number; speaker?: string };
export type CaptionBeat = { text: string; s: number; e: number; accent?: boolean };

/** Group raw word timings into snappy 1-3 word lower-third caption beats. */
export function groupCaptionBeats(words: WordItem[], maxWords = 3, maxChars = 18): CaptionBeat[] {
  const beats: CaptionBeat[] = [];
  let buf: WordItem[] = [];
  const flush = () => {
    if (!buf.length) return;
    beats.push({
      text: buf.map((x) => x.w.toUpperCase()).join(" "),
      s: buf[0].s,
      e: buf[buf.length - 1].e,
      accent: Boolean(buf[0].speaker && buf[0].speaker !== "narrator"),
    });
    buf = [];
  };
  for (const w of words) {
    const nextText = [...buf, w].map((x) => x.w.toUpperCase()).join(" ");
    const gap = buf.length ? w.s - buf[buf.length - 1].e : 0;
    const prevEnd = buf.length ? /[.!?,;:—]$/.test(buf[buf.length - 1].w) : false;
    const speakerChanged = buf.length ? buf[0].speaker !== w.speaker : false;
    if (buf.length >= maxWords || nextText.length > maxChars || gap > 0.28 || prevEnd || speakerChanged) {
      flush();
    }
    buf.push(w);
  }
  flush();
  return beats;
}

export const PopCaptions: React.FC<{
  words?: WordItem[];
  beats?: CaptionBeat[];
  enabled?: boolean;
  /** Static text override (useful for look verification stills or single-beat overlays) */
  staticText?: string;
  /** Vertical offset from bottom as % of frame height (default 17% = centered lower-third) */
  bottomPct?: number;
}> = ({ words = [], beats, enabled = true, staticText, bottomPct = 17 }) => {
  const f = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  if (!enabled) return null;

  let text = staticText ?? "";
  let accent = false;
  let popScale = 1.0;

  if (!text) {
    const list = beats ?? groupCaptionBeats(words, 3, 18);
    if (!list.length) return null;
    const t = f / fps;
    const active = list.find((b) => t >= b.s && t < b.e);
    if (!active) return null;
    text = active.text;
    accent = Boolean(active.accent);
    const ageF = (t - active.s) * fps;
    popScale = ageF < 3 ? 1.09 - 0.09 * (ageF / 3) : 1.0;
  }

  // Scale cleanly for 720x1280 default (and 1080x1920 / 1440x2560 if resized)
  const k = width / 720;
  const fontSize = Math.round(50 * k);
  const strokePx = Math.round(11 * k);

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          bottom: `${bottomPct}%`,
          left: Math.round(28 * k),
          right: Math.round(28 * k),
          textAlign: "center",
          transform: `scale(${popScale.toFixed(3)})`,
        }}
      >
        <span
          style={{
            fontFamily: "Inter, 'Montserrat', 'Liberation Sans', 'DejaVu Sans', 'Arial Black', sans-serif",
            fontWeight: 900,
            fontSize,
            lineHeight: 1.08,
            textTransform: "uppercase",
            color: accent ? "#ffe36e" : "#ffffff",
            WebkitTextStroke: `${strokePx}px #08080b`,
            paintOrder: "stroke fill",
            letterSpacing: "-0.02em",
            textShadow: `0 ${Math.round(4 * k)}px ${Math.round(10 * k)}px rgba(0,0,0,0.65)`,
          }}
        >
          {text}
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const CameraHUD: React.FC<{
  enabled?: boolean;
  mode?: "dashcam" | "bodycam" | "cctv";
  mph?: number;
  timestamp?: string;
  label?: string;
  /** Force blinking red dot state (optional for deterministic still renders) */
  forceRecOn?: boolean;
}> = ({
  enabled = false,
  mode = "dashcam",
  mph = 0,
  timestamp = "2006/11/30  14:22:",
  label,
  forceRecOn,
}) => {
  const f = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  if (!enabled) return null;

  const k = width / 720;
  const sec = Math.floor(f / fps);
  const pad2 = (n: number) => String(n % 60).padStart(2, "0");
  const blinkOn = forceRecOn ?? Math.floor(f / 15) % 2 === 0;
  const camLabel =
    label ?? (mode === "dashcam" ? "CAM-01  FRONT" : mode === "bodycam" ? "AXON  BODY 3" : "CH-04  CCTV");

  const pad = Math.round(28 * k);
  const br = Math.round(28 * k);
  const bw = `${Math.max(2, Math.round(3 * k))}px solid rgba(130, 236, 255, 0.72)`;
  const shadow = `0 ${Math.round(2 * k)}px ${Math.round(5 * k)}px rgba(0,0,0,0.92)`;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        fontFamily: "'JetBrains Mono', 'DejaVu Sans Mono', 'Courier New', monospace",
        color: "#e6f7ff",
      }}
    >
      {/* Subtle lens-corner vignette */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 60%, rgba(0,12,24,0.42) 100%)",
        }}
      />
      {/* Subtle horizontal scanlines */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.06,
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(160,240,255,0.4) 0px, rgba(160,240,255,0.4) 1px, transparent 1px, transparent 4px)",
        }}
      />
      {/* Corner framing brackets */}
      <div style={{ position: "absolute", top: pad, left: pad, width: br, height: br, borderTop: bw, borderLeft: bw }} />
      <div style={{ position: "absolute", top: pad, right: pad, width: br, height: br, borderTop: bw, borderRight: bw }} />
      <div style={{ position: "absolute", bottom: pad, left: pad, width: br, height: br, borderBottom: bw, borderLeft: bw }} />
      <div style={{ position: "absolute", bottom: pad, right: pad, width: br, height: br, borderBottom: bw, borderRight: bw }} />

      {/* Top bar: ● REC + Camera ID */}
      <div
        style={{
          position: "absolute",
          top: Math.round(44 * k),
          left: Math.round(48 * k),
          display: "flex",
          alignItems: "center",
          gap: Math.round(9 * k),
          fontSize: Math.round(21 * k),
          fontWeight: 800,
          letterSpacing: "0.06em",
          textShadow: shadow,
        }}
      >
        <div
          style={{
            width: Math.round(14 * k),
            height: Math.round(14 * k),
            borderRadius: "50%",
            backgroundColor: blinkOn ? "#ff3838" : "#5a1414",
            boxShadow: blinkOn ? `0 0 ${Math.round(12 * k)}px #ff3838` : "none",
          }}
        />
        <span>SCAN</span>
      </div>
      <div
        style={{
          position: "absolute",
          top: Math.round(45 * k),
          right: Math.round(48 * k),
          fontSize: Math.round(18 * k),
          fontWeight: 700,
          letterSpacing: "0.06em",
          color: "#8ce9ff",
          opacity: 0.95,
          textShadow: shadow,
        }}
      >
        {camLabel}
      </div>

      {/* Bottom telemetry bar */}
      <div
        style={{
          position: "absolute",
          bottom: Math.round(44 * k),
          left: Math.round(48 * k),
          right: Math.round(48 * k),
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: Math.round(19 * k),
          fontWeight: 700,
          letterSpacing: "0.04em",
          textShadow: shadow,
        }}
      >
        <span>
          {timestamp}
          {timestamp.endsWith(":") ? pad2(12 + sec) : ""}
        </span>
        {mode === "dashcam" ? (
          <span style={{ color: mph === 0 ? "#ffd859" : "#9df7c4" }}>
            {String(Math.round(mph)).padStart(2, "0")} MPH
          </span>
        ) : (
          <span style={{ color: "#ffd859" }}>30 GEARS • 100 BCE</span>
        )}
      </div>
    </AbsoluteFill>
  );
};
