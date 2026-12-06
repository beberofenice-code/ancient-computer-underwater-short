// Master timeline for "The Ancient Computer Found Underwater" (Antikythera Mechanism).
// Default delivery spec: 720x1280, 36.50s (1095 frames), 30fps CFR.
// IMPORTANT: Keep ONLY `import type` here so scripts/export_timeline.mjs can compile story.ts standalone.
// Every shot boundary, camera move, flash, kick, DOF cue, and beat locks 2-4 frames ahead of voice/words.json.
import type { LightMode } from "./lights";

export type WordTiming = { w: string; s: number; e: number; speaker?: string };
export const FPS = 30;
export const TOTAL = 1095; // 36.50 s (voice.wav = 36.316 s, within 33-37 s delivery band)
export type V3 = [number, number, number];

export type SetId =
  | "boat_day"
  | "seabed_wreck"
  | "deck_dusk"
  | "museum_night"
  | "gears_macro"
  | "mechanism_cutaway"
  | "xray_lab"
  | "cosmos_abyss";

export type ShotAngle =
  | "through_windshield_quarter"
  | "low_wheel_bumper"
  | "dashboard_pov"
  | "interior_ots"
  | "high_angle"
  | "micro_prop_closeup";

export type ShotDef = {
  id: number;
  a: number;
  b: number;
  light: LightMode;
  set: SetId;
  angle: ShotAngle;
  underwater?: boolean;
  hud?: { mode: "dashcam" | "bodycam" | "cctv"; mph?: number; label?: string; timestamp?: string };
  xfade?: number;
  sunAz?: number;
  sunEl?: number;
};

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => {
  const u = clamp01(x);
  return u * u * (3 - 2 * u);
};
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const glide = (u: number) => {
  const x = clamp01(u);
  return x * x * x * (x * (6 * x - 15) + 10);
};

// ---------------- story key timings (auto-exported to timeline.json events) ----------------
export const F_HOOK = 12;
export const F_DIVE_DESCEND = 158;
export const F_SPOT_STATUES = 258;
export const F_GREEN_LUMP = 320;
export const F_DECK_CHEER = 358;
export const F_TOSS_ROCK = 434;
export const F_ATHENS_DESK = 492;
export const F_FLIP = 558;
export const F_FREEZE = 594;
export const F_GEARS_REVEAL = 622;
export const F_THIRTY_WHEELS = 670;
export const F_XRAY_SCAN = 858;
export const F_MOON = 908;
export const F_ECLIPSE = 938;
export const F_OLYMPICS = 972;
export const F_COSMOS_FINALE = 1008;

// 8 high-variety shots spanning all 4 named lighting presets + canonical camera framings
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 158, light: "daylight_vivid", set: "boat_day", angle: "through_windshield_quarter", sunAz: 128, sunEl: 42 },
  { id: 2, a: 158, b: 358, light: "rain_overcast", set: "seabed_wreck", angle: "high_angle", underwater: true, sunAz: 18, sunEl: 68 },
  { id: 3, a: 358, b: 492, light: "dusk_purple_gold", set: "deck_dusk", angle: "low_wheel_bumper", xfade: 6, sunAz: 28, sunEl: 12 },
  { id: 4, a: 492, b: 622, light: "night_warm_spill", set: "museum_night", angle: "interior_ots", xfade: 6, sunAz: 42, sunEl: 28 },
  { id: 5, a: 622, b: 670, light: "night_warm_spill", set: "gears_macro", angle: "micro_prop_closeup", sunAz: 48, sunEl: 34 },
  { id: 6, a: 670, b: 830, light: "dusk_purple_gold", set: "mechanism_cutaway", angle: "high_angle", xfade: 4, sunAz: 145, sunEl: 22 },
  {
    id: 7,
    a: 830,
    b: 1008,
    light: "night_warm_spill",
    set: "xray_lab",
    angle: "dashboard_pov",
    hud: { mode: "cctv", label: "CT-SCAN • FRAG-A", timestamp: "2006/11/30  14:22:" },
    xfade: 4,
    sunAz: 42,
    sunEl: 35,
  },
  { id: 8, a: 1008, b: TOTAL, light: "night_warm_spill", set: "cosmos_abyss", angle: "high_angle", underwater: true, xfade: 6, sunAz: 10, sunEl: 65 },
];

export type FlashEvent = { f: number; curve: number[]; color?: string };
export const FLASHES: FlashEvent[] = [
  { f: 156, curve: [0.85, 0.56, 0.28, 0.10], color: "#dcebff" },
];

export const flashAt = (f: number): { opacity: number; color: string } => {
  let opacity = 0;
  let color = "#ffffff";
  for (const fl of FLASHES) {
    const k = f - fl.f;
    if (k >= 0 && k < fl.curve.length && fl.curve[k] > opacity) {
      opacity = fl.curve[k];
      color = fl.color ?? "#ffffff";
    }
  }
  return { opacity, color };
};

export const shotAt = (f: number): ShotDef =>
  SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];

export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = s.xfade;
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) {
      return [
        { id: s.id - 1, alpha: 1 },
        { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) },
      ];
    }
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera engine ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type ShotCam = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => ShotCam };

const mixCam = (a: Cam, b: Cam, k: number): Cam => ({
  pos: [
    a.pos[0] + (b.pos[0] - a.pos[0]) * k,
    a.pos[1] + (b.pos[1] - a.pos[1]) * k,
    a.pos[2] + (b.pos[2] - a.pos[2]) * k,
  ],
  look: [
    a.look[0] + (b.look[0] - a.look[0]) * k,
    a.look[1] + (b.look[1] - a.look[1]) * k,
    a.look[2] + (b.look[2] - a.look[2]) * k,
  ],
  fov: a.fov + (b.fov - a.fov) * k,
  roll: a.roll + (b.roll - a.roll) * k,
});
const fullCam = (c: ShotCam): Cam => ({ fov: 42, roll: 0, ...c });
const runKeys = (keys: Key[], f: number): Cam => {
  let cur = fullCam(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? fullCam(k.s(f)) : mixCam(cur, fullCam(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};

/** Continuous creeping push-in so zero frames are static */
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 24) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) {
    for (let i = 0; i < Math.min(x, n); i++) {
      s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
    }
  }
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): ShotCam => ({
  pos: [
    look[0] + (pos[0] - look[0]) * k,
    look[1] + (pos[1] - look[1]) * k,
    look[2] + (pos[2] - look[2]) * k,
  ],
  look,
  ...rest,
});

const CAMS: Record<number, Key[]> = {
  // Shot 1: Through-windshield front-quarter shot of Aegean sponge-diving boat (daylight_vivid)
  1: [
    { f: 0, s: (f) => dolly([-2.30, 1.96, 4.45], [0.06, 1.54, 0.25], pushK(f, 0, 0.0020), { fov: 42, roll: -1.0 }) },
    { f: 80, dur: 28, s: (f) => dolly([-1.58, 1.82, 3.12], [0.14, 1.58, 0.18], pushK(f, 80, 0.0024, 0.0040, 20), { fov: 38, roll: 0.8 }) },
  ],
  // Shot 2: High-angle underwater descent onto sunken Roman wreck, diver in glass helmet, statue & green rock
  2: [
    { f: 158, s: (f) => dolly([3.20, 3.70, 4.75], [-0.25, 0.65, -0.15], pushK(f, 158, 0.0022), { fov: 45, roll: 1.0 }) },
    { f: 256, dur: 32, s: (f) => dolly([2.05, 1.62, 3.05], [-0.35, 0.68, 0.25], pushK(f, 256, 0.0024), { fov: 40, roll: -0.7 }) },
    { f: 316, dur: 26, s: (f) => dolly([1.72, 1.02, 2.32], [0.56, 0.34, 0.96], pushK(f, 316, 0.0026), { fov: 36, roll: 0.6 }) },
  ],
  // Shot 3: Low deck-level sunset shot across wooden planks, lanterns, statue & tossed rock
  3: [
    { f: 358, s: (f) => dolly([2.35, 1.22, -2.75], [0.05, 0.96, 1.05], pushK(f, 358, 0.0022), { fov: 50, roll: 1.0 }) },
    { f: 430, dur: 24, s: (f) => dolly([2.40, 1.02, -2.35], [0.75, 0.68, -0.05], pushK(f, 430, 0.0024), { fov: 48, roll: -0.9 }) },
  ],
  // Shot 4: Over-the-shoulder Athens museum workshop at night (warm banker's lamp + MAY 17 1902 calendar + curator)
  4: [
    { f: 492, s: (f) => dolly([-1.46, 1.62, 0.90], [0.06, 1.14, -0.96], pushK(f, 492, 0.0020), { fov: 48, roll: -0.7 }) },
    { f: 556, dur: 24, s: (f) => dolly([-1.18, 1.54, 0.64], [0.10, 1.14, -0.92], pushK(f, 556, 0.0024), { fov: 46, roll: 0.7 }) },
  ],
  // Shot 5: Tight micro-prop close-up on split limestone exposing bronze gear teeth
  5: [
    { f: 622, s: (f) => dolly([0.16, 1.56, -0.58], [0.04, 0.98, -1.04], pushK(f, 622, 0.0028, 0.005, 16), { fov: 40, roll: -1.1 }) },
  ],
  // Shot 6: Exploded 30-gear Antikythera cutaway rotating inside sunset museum colonnade
  6: [
    { f: 670, s: (f) => dolly([1.48, 2.08, 2.48], [0.0, 1.24, 0.0], pushK(f, 670, 0.0022), { fov: 44, roll: 1.1 }) },
    { f: 745, dur: 36, s: (f) => dolly([-1.24, 1.56, 2.08], [0.0, 1.24, 0.0], pushK(f, 745, 0.0024), { fov: 42, roll: -0.9 }) },
  ],
  // Shot 7: Dashboard-style X-ray CT Lab POV over glowing monitor into scanner & scientist
  7: [
    { f: 830, s: (f) => dolly([0.04, 1.38, 2.15], [-0.04, 1.16, -0.35], pushK(f, 830, 0.0020), { fov: 52, roll: -0.5 }) },
    { f: 910, dur: 28, s: (f) => dolly([0.14, 1.44, 1.88], [-0.04, 1.18, -0.38], pushK(f, 910, 0.0022), { fov: 50, roll: 0.6 }) },
  ],
  // Shot 8: High-angle seafloor finale pulling smoothly over glowing pocket-cosmos orrery
  8: [
    { f: 1008, s: (f) => dolly([-1.25, 1.65, 2.45], [0.0, 0.86, 0.0], pushK(f, 1008, 0.0024), { fov: 44, roll: -0.8 }) },
    { f: 1048, dur: 32, s: (f) => dolly([0.55, 2.15, 2.60], [0.0, 0.88, 0.0], pushK(f, 1048, 0.0022), { fov: 42, roll: 0.6 }) },
  ],
};

export const KICKS: [number, number][] = [
  [F_SPOT_STATUES, 0.14],
  [F_FREEZE, 0.16],
  [F_GEARS_REVEAL, 0.24],
  [F_ECLIPSE, 0.16],
];

export const camAt = (id: number, f: number): Cam => {
  const c = runKeys(CAMS[id] ?? CAMS[1], f);
  let dx = 0, dy = 0, dr = 0;
  for (const [kf, amp] of KICKS) {
    const k = f - kf;
    if (k >= 0 && k < 7) {
      const s = (k % 2 ? -1 : 1) * amp * Math.exp(-k * 0.42);
      dx += s * 0.35;
      dy += s * 0.22;
      dr += s * 3.2;
    }
  }
  return {
    pos: [c.pos[0] + dx, c.pos[1] + dy, c.pos[2]],
    look: [c.look[0] + dx * 0.3, c.look[1] + dy * 0.3, c.look[2]],
    fov: c.fov,
    roll: c.roll + dr,
  };
};

export type Dof = { cInf: number; focus?: (f: number) => V3 };
export const dofAt = (f: number): Dof => {
  if (f < 158) return { cInf: 2.5, focus: () => [0.1, 1.55, 0.0] };
  if (f < 358) return { cInf: 2.2, focus: (fr) => (fr < 316 ? [-0.55, 0.65, -0.45] : [0.68, 0.22, 0.96]) };
  if (f < 492) return { cInf: 2.2, focus: () => [0.25, 0.85, 0.85] };
  if (f < 622) return { cInf: 2.8, focus: () => [0.14, 1.05, -0.98] };
  if (f < 670) return { cInf: 3.2, focus: () => [0.06, 0.98, -1.04] };
  if (f < 830) return { cInf: 2.4, focus: () => [0.0, 1.24, 0.0] };
  if (f < 1008) return { cInf: 0.0 };
  return { cInf: 2.2, focus: () => [0.0, 0.95, 0.0] };
};
