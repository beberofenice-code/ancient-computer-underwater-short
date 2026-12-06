#!/usr/bin/env node
// Compiles story.ts via TypeScript (zero esbuild binary issues) and exports:
//   <outDir>/timeline.json
//   <outDir>/shots_qa.json
// Usage: node scripts/export_timeline.mjs [src/videos/<slug>/story.ts] [out/<slug>]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

function detectDefaultStory() {
  const videosDir = path.resolve("src/videos");
  if (fs.existsSync(videosDir)) {
    const dirs = fs.readdirSync(videosDir, { withFileTypes: true }).filter((d) => d.isDirectory());
    for (const d of dirs) {
      const cand = path.join(videosDir, d.name, "story.ts");
      if (fs.existsSync(cand)) return { slug: d.name, storyPath: cand };
    }
  }
  return { slug: "starter", storyPath: path.resolve("src/videos/starter/story.ts") };
}

const detected = detectDefaultStory();
const storyPath = path.resolve(process.argv[2] || detected.storyPath);
const slug = path.basename(path.dirname(storyPath));
const outDir = path.resolve(process.argv[3] || path.join("out", slug));
fs.mkdirSync(outDir, { recursive: true });

const tmpDir = path.join(outDir, "_story_tsc");
const tmpMjs = path.join(outDir, "_story_tmp.mjs");

let mod;
try {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });
  execFileSync(
    "npx",
    ["tsc", storyPath, "--module", "esnext", "--target", "es2022", "--moduleResolution", "bundler", "--jsx", "react-jsx", "--outDir", tmpDir, "--skipLibCheck"],
    { stdio: "inherit" }
  );
  const compiledJs = path.join(tmpDir, "story.js");
  fs.copyFileSync(compiledJs, tmpMjs);
  mod = await import(pathToFileURL(tmpMjs).href);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  if (fs.existsSync(tmpMjs)) fs.unlinkSync(tmpMjs);
}

// Automatically gather every exported F_* story timing marker
const events = Object.fromEntries(
  Object.entries(mod)
    .filter(([k, v]) => k.startsWith("F_") && typeof v === "number")
    .sort(([, a], [, b]) => a - b)
);

const flashes = Array.isArray(mod.FLASHES)
  ? mod.FLASHES.map((fl) => ({ f: fl.f, dur: fl.curve.length }))
  : typeof mod.FLASH_AT === "number"
  ? [{ f: mod.FLASH_AT, dur: 4 }]
  : [];

const kicks = Array.isArray(mod.KICKS) ? mod.KICKS : [];

const timeline = {
  fps: mod.FPS,
  total_frames: mod.TOTAL,
  duration_s: Number((mod.TOTAL / mod.FPS).toFixed(4)),
  shots: mod.SHOTS.map((s) => ({
    id: s.id,
    a: s.a,
    b: s.b,
    light: s.light,
    ...(s.set ? { set: s.set } : {}),
    xfade: s.xfade || 0,
  })),
  flashes,
  kicks,
  events,
};

fs.writeFileSync(path.join(outDir, "timeline.json"), JSON.stringify(timeline, null, 2));

const xfadeRanges = [];
for (const s of mod.SHOTS) {
  if (s.xfade) xfadeRanges.push([Math.max(0, s.a - s.xfade), Math.min(mod.TOTAL, s.a + s.xfade)]);
}

const planned = flashes.map((fl) => [fl.f, fl.f + fl.dur + 1]);
for (const k of kicks) {
  const kf = Array.isArray(k) ? k[0] : k;
  planned.push([kf - 1, kf + 9]);
}
if (Array.isArray(mod.PLANNED_POPS)) {
  for (const r of mod.PLANNED_POPS) {
    if (Array.isArray(r)) planned.push(r);
    else if (typeof r === "number") planned.push([r - 1, r + 2]);
  }
}

const qaMeta = {
  shots: mod.SHOTS.map((s) => ({ id: s.id, a: s.a, b: s.b })),
  xfade: xfadeRanges,
  planned,
};
fs.writeFileSync(path.join(outDir, "shots_qa.json"), JSON.stringify(qaMeta, null, 2));
console.log(
  `[export_timeline] Wrote ${outDir}/timeline.json & shots_qa.json (${mod.SHOTS.length} shots, ${Object.keys(events).length} events, ${mod.TOTAL} frames = ${(mod.TOTAL / mod.FPS).toFixed(2)} s)`
);
