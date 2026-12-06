// Four named cinematic lighting & weather presets for the Hybrid 2.5D pipeline:
//   - daylight_vivid   : deep cobalt-blue sky, stylized flat-shaded puffy clouds, sharp sun, high saturation
//   - dusk_purple_gold : lavender-to-peach sunset gradient, cool blue-violet road shadows, warm tree rim, glowing lights
//   - night_warm_spill : deep navy moonlit exterior paired with warm amber/tungsten interior & garage spill
//   - rain_overcast    : desaturated slate-blue sky, distance fog/haze, animated diagonal rain, wet reflective asphalt
// Legacy aliases (day, golden, dusk, interior, storm, night, rain) are preserved for backward compatibility.
// Sun is CAMERA-RELATIVE and frozen per shot: az = deg from camera forward (0 = backlight, +90 = right, 180 = front).
export type C3 = [number, number, number];

export type PresetId =
  | "daylight_vivid"
  | "dusk_purple_gold"
  | "night_warm_spill"
  | "rain_overcast";

export type LegacyLightMode = "day" | "golden" | "interior" | "dusk" | "storm" | "night" | "rain";
export type LightMode = PresetId | LegacyLightMode;

const ALIAS_MAP: Record<LegacyLightMode, PresetId> = {
  day: "daylight_vivid",
  golden: "dusk_purple_gold",
  dusk: "dusk_purple_gold",
  interior: "night_warm_spill",
  night: "night_warm_spill",
  storm: "rain_overcast",
  rain: "rain_overcast",
};

export function resolveLightMode(mode: LightMode): PresetId {
  if (
    mode === "daylight_vivid" ||
    mode === "dusk_purple_gold" ||
    mode === "night_warm_spill" ||
    mode === "rain_overcast"
  ) {
    return mode;
  }
  return ALIAS_MAP[mode] ?? "daylight_vivid";
}

export type LightPreset = {
  az: number;
  el: number;
  // Two-tone stylized shader uniforms (shade.ts)
  lit: C3;
  shade: C3;
  lift: C3;
  lambert: number;
  sideK: number;
  term: number;
  // Character card & Hybrid 2.5D cel shading
  charTint: C3;
  charShade: number;
  charGrad: number;
  bodyGrad: number;
  sideTint: C3;
  charRimCol: string;
  charRimStrength: number;
  // Shadows & ground blobs
  blob: C3;
  actorShadow: boolean;
  // Sky, fog & sun disc
  top: string;
  hor: string;
  skyCurve: C3;
  fog: string;
  fogNear: number;
  fogFar: number;
  sunDisc: string;
  sunDiscScale: number;
  sunHaloScale: number;
  // Three.js scene PBR lights
  sunCol: string;
  sunI: number;
  sky: string;
  ground: string;
  hemiI: number;
  fillCol: string;
  fillI: number;
  envIntensity: number;
  // Optional warm amber interior/garage tungsten bounce
  warmSpillCol: string;
  warmSpillI: number;
  // Shadow bias
  bias: number;
  normalBias: number;
  // Weather & vehicle lighting defaults
  wetRoad: boolean;
  rain: boolean;
  rainDensity: number;
  headlightsOn: boolean;
  // Bloom tuning (HDR emissive headlights, taillights, dashboard gauges, lamps)
  bloomIntensity: number;
  bloomThreshold: number;
  bloomRadius: number;
  bloomSmoothing: number;
  // World ink adjustment
  inkStrength: number;
  inkColor: string;
  // Tree rim highlight color
  treeRimCol: string;
  treeRimStrength: number;
};

export const PRESET_LIGHTS: Record<PresetId, LightPreset> = {
  daylight_vivid: {
    az: 122,
    el: 44,
    lit: [1.58, 1.54, 1.40],
    shade: [0.30, 0.34, 0.48],
    lift: [0.05, 0.07, 0.14],
    lambert: 0.34,
    sideK: 0.85,
    term: 0.18,
    charTint: [1.0, 0.99, 0.97],
    charShade: 0.88,
    charGrad: 0.08,
    bodyGrad: 0.22,
    sideTint: [0.88, 0.92, 1.0],
    charRimCol: "#fff4d8",
    charRimStrength: 0.22,
    blob: [0.54, 0.56, 0.68],
    actorShadow: true,
    top: "#0e49bd",
    hor: "#9fd2ff",
    skyCurve: [0.0, 0.45, 0.65],
    fog: "#a4d3ff",
    fogNear: 38,
    fogFar: 260,
    sunDisc: "#fff7dc",
    sunDiscScale: 46,
    sunHaloScale: 170,
    sunCol: "#fff6e5",
    sunI: 3.4,
    sky: "#8ec5ff",
    ground: "#6b7d5e",
    hemiI: 0.85,
    fillCol: "#b0d4ff",
    fillI: 0.55,
    envIntensity: 1.15,
    warmSpillCol: "#ffe6be",
    warmSpillI: 0.0,
    bias: -0.00025,
    normalBias: 0.015,
    wetRoad: false,
    rain: false,
    rainDensity: 0,
    headlightsOn: true,
    bloomIntensity: 0.52,
    bloomThreshold: 1.05,
    bloomRadius: 0.56,
    bloomSmoothing: 0.18,
    inkStrength: 0.92,
    inkColor: "#0a0a0e",
    treeRimCol: "#d8ff9e",
    treeRimStrength: 0.18,
  },

  dusk_purple_gold: {
    az: 10,
    el: 8.5,
    lit: [1.68, 0.86, 0.40],
    shade: [0.16, 0.16, 0.36],
    lift: [0.05, 0.05, 0.18],
    lambert: 0.36,
    sideK: 0.82,
    term: 0.10,
    charTint: [1.0, 0.88, 0.78],
    charShade: 0.82,
    charGrad: 0.11,
    bodyGrad: 0.26,
    sideTint: [0.76, 0.74, 1.0],
    charRimCol: "#ffba6a",
    charRimStrength: 0.55,
    blob: [0.44, 0.42, 0.72],
    actorShadow: true,
    top: "#29235c",
    hor: "#ffcb82",
    skyCurve: [0.04, 0.52, 0.95],
    fog: "#e59b84",
    fogNear: 34,
    fogFar: 220,
    sunDisc: "#ffda96",
    sunDiscScale: 84,
    sunHaloScale: 310,
    sunCol: "#ffab5c",
    sunI: 4.8,
    sky: "#9874ba",
    ground: "#3b325c",
    hemiI: 0.72,
    fillCol: "#6d74c7",
    fillI: 0.65,
    envIntensity: 1.05,
    warmSpillCol: "#ffaa54",
    warmSpillI: 0.8,
    bias: -0.00045,
    normalBias: 0.024,
    wetRoad: false,
    rain: false,
    rainDensity: 0,
    headlightsOn: true,
    bloomIntensity: 0.88,
    bloomThreshold: 0.98,
    bloomRadius: 0.72,
    bloomSmoothing: 0.22,
    inkStrength: 0.88,
    inkColor: "#0e0a1a",
    treeRimCol: "#ffbe68",
    treeRimStrength: 0.68,
  },

  night_warm_spill: {
    az: 42,
    el: 28,
    lit: [0.58, 0.72, 1.15],
    shade: [0.10, 0.14, 0.28],
    lift: [0.025, 0.04, 0.11],
    lambert: 0.30,
    sideK: 0.78,
    term: 0.16,
    charTint: [0.96, 0.92, 0.88],
    charShade: 0.78,
    charGrad: 0.12,
    bodyGrad: 0.26,
    sideTint: [0.68, 0.78, 1.0],
    charRimCol: "#ffbe6e",
    charRimStrength: 0.65,
    blob: [0.28, 0.32, 0.50],
    actorShadow: true,
    top: "#070e24",
    hor: "#1b2e59",
    skyCurve: [0.0, 0.5, 0.8],
    fog: "#16264a",
    fogNear: 24,
    fogFar: 170,
    sunDisc: "#dbe8ff",
    sunDiscScale: 34,
    sunHaloScale: 120,
    sunCol: "#7ca4f0",
    sunI: 1.55,
    sky: "#243b70",
    ground: "#2b2018",
    hemiI: 0.52,
    fillCol: "#ffad52",
    fillI: 0.85,
    envIntensity: 0.68,
    warmSpillCol: "#ffa644",
    warmSpillI: 4.2,
    bias: -0.0003,
    normalBias: 0.018,
    wetRoad: false,
    rain: false,
    rainDensity: 0,
    headlightsOn: true,
    bloomIntensity: 0.96,
    bloomThreshold: 0.95,
    bloomRadius: 0.76,
    bloomSmoothing: 0.24,
    inkStrength: 0.85,
    inkColor: "#060812",
    treeRimCol: "#6d96e8",
    treeRimStrength: 0.25,
  },

  rain_overcast: {
    az: 56,
    el: 34,
    lit: [0.84, 0.94, 1.08],
    shade: [0.22, 0.28, 0.39],
    lift: [0.05, 0.07, 0.12],
    lambert: 0.28,
    sideK: 0.86,
    term: 0.24,
    charTint: [0.95, 0.97, 1.0],
    charShade: 0.84,
    charGrad: 0.09,
    bodyGrad: 0.22,
    sideTint: [0.76, 0.84, 0.96],
    charRimCol: "#c2dcff",
    charRimStrength: 0.36,
    blob: [0.34, 0.40, 0.52],
    actorShadow: false,
    top: "#29384d",
    hor: "#6f8299",
    skyCurve: [0.0, 0.48, 0.78],
    fog: "#667990",
    fogNear: 18,
    fogFar: 120,
    sunDisc: "#000000",
    sunDiscScale: 0,
    sunHaloScale: 0,
    sunCol: "#bfd2ea",
    sunI: 1.65,
    sky: "#62768f",
    ground: "#242c38",
    hemiI: 0.78,
    fillCol: "#8ba6c4",
    fillI: 0.50,
    envIntensity: 0.88,
    warmSpillCol: "#72d8ff",
    warmSpillI: 1.4,
    bias: -0.0003,
    normalBias: 0.018,
    wetRoad: true,
    rain: true,
    rainDensity: 1.0,
    headlightsOn: true,
    bloomIntensity: 0.92,
    bloomThreshold: 0.96,
    bloomRadius: 0.74,
    bloomSmoothing: 0.22,
    inkStrength: 0.84,
    inkColor: "#0c1118",
    treeRimCol: "#90a8c4",
    treeRimStrength: 0.20,
  },
};

export type WorldLook = {
  sky: { c: string[]; e: number[] };
  water: { near: string; mid: string; far: string; crest: string; trough: string; glint: string; shade: C3 };
  bounce: C3;
  sat: number;
  cloud: { lit: string; mid: string; shade: string; rim: string };
  env: { zenith: string; mid: string; horizon: string; ground: string; sun: string; strip: string };
};

export const PRESET_LOOK: Record<PresetId, WorldLook> = {
  daylight_vivid: {
    sky: {
      c: ["#a8d8ff", "#6db6fc", "#3282ea", "#165dd1", "#0c3ea8"],
      e: [0, 5, 13, 25, 48],
    },
    water: {
      near: "#1ca8c2",
      mid: "#147eb8",
      far: "#144f9c",
      crest: "#8ce8f5",
      trough: "#0b427a",
      glint: "#ffffff",
      shade: [0.48, 0.56, 0.76],
    },
    cloud: { lit: "#ffffff", mid: "#e8f0ff", shade: "#a8c2eb", rim: "#fffbe8" },
    bounce: [0.02, 0.03, 0.04],
    sat: 1.18,
    env: {
      zenith: "#104ec4",
      mid: "#4090f2",
      horizon: "#c8e6ff",
      ground: "#485444",
      sun: "#fff9e0",
      strip: "#ffffff",
    },
  },

  dusk_purple_gold: {
    sky: {
      c: ["#ffd68a", "#ffa56e", "#d67796", "#6b4d96", "#2a235e"],
      e: [0, 5, 12, 23, 44],
    },
    water: {
      near: "#1e3268",
      mid: "#455296",
      far: "#eb9e7e",
      crest: "#ffc892",
      trough: "#151d47",
      glint: "#ffe6b8",
      shade: [0.36, 0.36, 0.68],
    },
    cloud: { lit: "#ffe2aa", mid: "#f09b8d", shade: "#644b8f", rim: "#ffcf76" },
    bounce: [0.06, 0.03, 0.04],
    sat: 1.16,
    env: {
      zenith: "#2c2462",
      mid: "#7e5399",
      horizon: "#ffbe7a",
      ground: "#241d3c",
      sun: "#ffe09a",
      strip: "#ff9b6a",
    },
  },

  night_warm_spill: {
    sky: {
      c: ["#1e3461", "#14264d", "#0e1b3b", "#09122b", "#050a1a"],
      e: [0, 5, 13, 25, 45],
    },
    water: {
      near: "#0a162e",
      mid: "#112447",
      far: "#1c3561",
      crest: "#5278b0",
      trough: "#050b18",
      glint: "#ffd694",
      shade: [0.22, 0.28, 0.50],
    },
    cloud: { lit: "#48649c", mid: "#283a66", shade: "#141f3d", rim: "#8eb2f0" },
    bounce: [0.08, 0.05, 0.02],
    sat: 1.08,
    env: {
      zenith: "#060c1f",
      mid: "#14244a",
      horizon: "#2c4678",
      ground: "#1e1610",
      sun: "#dbe8ff",
      strip: "#ffb45a",
    },
  },

  rain_overcast: {
    sky: {
      c: ["#7689a0", "#5e728b", "#465a73", "#34465e", "#243347"],
      e: [0, 5, 14, 26, 48],
    },
    water: {
      near: "#1e2e40",
      mid: "#2b3e52",
      far: "#4c6075",
      crest: "#9eb4c9",
      trough: "#121d2b",
      glint: "#dce8f5",
      shade: [0.34, 0.40, 0.52],
    },
    cloud: { lit: "#96a8bd", mid: "#63768d", shade: "#39485c", rim: "#b4c5d8" },
    bounce: [0.03, 0.04, 0.06],
    sat: 0.92,
    env: {
      zenith: "#2c3d52",
      mid: "#586d85",
      horizon: "#8fa2b8",
      ground: "#1d242e",
      sun: "#d8e6f5",
      strip: "#b8cee3",
    },
  },
};

// Combined proxy dictionaries so both canonical preset names and legacy LightMode aliases index directly.
export const LIGHTS: Record<LightMode, LightPreset> = {
  ...PRESET_LIGHTS,
  day: PRESET_LIGHTS.daylight_vivid,
  golden: PRESET_LIGHTS.dusk_purple_gold,
  dusk: PRESET_LIGHTS.dusk_purple_gold,
  interior: PRESET_LIGHTS.night_warm_spill,
  night: PRESET_LIGHTS.night_warm_spill,
  storm: PRESET_LIGHTS.rain_overcast,
  rain: PRESET_LIGHTS.rain_overcast,
};

export const LOOK: Record<LightMode, WorldLook> = {
  ...PRESET_LOOK,
  day: PRESET_LOOK.daylight_vivid,
  golden: PRESET_LOOK.dusk_purple_gold,
  dusk: PRESET_LOOK.dusk_purple_gold,
  interior: PRESET_LOOK.night_warm_spill,
  night: PRESET_LOOK.night_warm_spill,
  storm: PRESET_LOOK.rain_overcast,
  rain: PRESET_LOOK.rain_overcast,
};
