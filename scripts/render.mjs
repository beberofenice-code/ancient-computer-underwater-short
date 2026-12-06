#!/usr/bin/env node
// Single-bundle, per-shot resumable Remotion renderer for Linux headless (swangle) & Desktop (angle).
// Modes:
//   bundle       --entry src/index.ts
//   stills       --comp <Comp> --timeline out/<slug>/timeline.json --out out/<slug>/stills [--frames 10,200,...] [--scale 0.5]
//   render-shots --comp <Comp> --timeline out/<slug>/timeline.json --audio audio/mix.wav --out out/<slug>/final-2k.mp4 [--scale 2/3] [--shots 1,2,...]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { bundle } from "@remotion/bundler";
import { renderStill, renderMedia, selectComposition } from "@remotion/renderer";

const args = process.argv.slice(2);
const mode = args[0] || "help";
const getArg = (flag, def) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

function detectDefaultComp() {
  const rootPath = path.resolve("src/Root.tsx");
  if (fs.existsSync(rootPath)) {
    const src = fs.readFileSync(rootPath, "utf8");
    const m = src.match(/id\s*=\s*["']([^"']+)["']/);
    if (m) return m[1];
  }
  return "StarterShort";
}

function detectDefaultTimeline() {
  const outDir = path.resolve("out");
  if (fs.existsSync(outDir)) {
    for (const d of fs.readdirSync(outDir, { withFileTypes: true })) {
      if (d.isDirectory()) {
        const cand = path.join(outDir, d.name, "timeline.json");
        if (fs.existsSync(cand)) return cand;
      }
    }
  }
  return path.resolve("out/starter/timeline.json");
}

const entry = getArg("--entry", "src/index.ts");
const compId = getArg("--comp", detectDefaultComp());
const bundleDir = path.resolve(getArg("--bundle-dir", ".remotion-bundle"));
const timelinePath = getArg("--timeline", detectDefaultTimeline());
const slugDir = path.dirname(timelinePath);
const audioPath = getArg("--audio", fs.existsSync("audio/mix.wav") ? "audio/mix.wav" : "");
const outPath = getArg("--out", path.join(slugDir, `${path.basename(slugDir)}-720p.mp4`));
const rawScale = getArg("--scale", "1");
const scale = rawScale === "4/3" || Math.abs(Number(rawScale) - 4 / 3) < 0.001
  ? 4 / 3
  : rawScale === "2/3" || Math.abs(Number(rawScale) - 2 / 3) < 0.001
  ? 2 / 3
  : Number(rawScale);
const outWidth = Number(getArg("--out-width", "720"));
const outHeight = Number(getArg("--out-height", "1280"));
const framesArg = getArg("--frames", "");
const shotsArg = getArg("--shots", "");
const segSize = Number(getArg("--seg-size", "0"));
const partArg = getArg("--part", "");
const onlyParts = partArg ? new Set(partArg.split(",").map((x) => Number(x.trim()))) : null;
const stitcherMode = getArg("--stitcher", "auto"); // auto | python | ffmpeg

function detectEnv() {
  const candidates = [
    process.env.BROWSER_EXECUTABLE,
    process.env.CHROME_EXECUTABLE,
    "/usr/bin/google-chrome",
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  const browserExecutable = candidates.find((p) => fs.existsSync(p)) || undefined;
  const gl = getArg("--gl", process.env.REMOTION_GL || (process.platform === "linux" ? "swangle" : "angle"));
  const concurrency = Number(
    getArg("--concurrency", gl === "swangle" ? "2" : String(Math.max(1, Math.min(4, os.cpus().length >> 1))))
  );
  return { browserExecutable, gl, concurrency };
}

async function ensureBundle(force = false) {
  if (!force && fs.existsSync(path.join(bundleDir, "index.html"))) {
    console.log(`[render] Reusing cached bundle at ${bundleDir}`);
    return bundleDir;
  }
  console.log(`[render] Bundling ${entry} -> ${bundleDir} ...`);
  return await bundle({
    entryPoint: path.resolve(entry),
    publicDir: fs.existsSync("public") ? path.resolve("public") : null,
    outDir: bundleDir,
  });
}

async function run() {
  if (mode === "help") {
    console.log(
      "Usage:\n" +
      "  node scripts/render.mjs bundle [--rebundle]\n" +
      "  node scripts/render.mjs stills --comp <Comp> --timeline out/<slug>/timeline.json --out out/<slug>/stills [--frames 10,200] [--scale 0.5]\n" +
      "  node scripts/render.mjs render-shots --comp <Comp> --timeline out/<slug>/timeline.json --audio audio/mix.wav --out out/<slug>/final-2k.mp4 [--scale 2/3] [--shots 1,2]"
    );
    return;
  }

  const env = detectEnv();
  console.log(`[render] mode=${mode} | comp=${compId} | GL=${env.gl} | concurrency=${env.concurrency} | scale=${scale} | chrome=${env.browserExecutable}`);
  const serveUrl = await ensureBundle(mode === "bundle" || args.includes("--rebundle"));
  if (mode === "bundle") return;

  const tl = fs.existsSync(timelinePath) ? JSON.parse(fs.readFileSync(timelinePath, "utf8")) : null;
  if (!tl && !(mode === "stills" && framesArg)) {
    throw new Error(`Timeline not found at ${timelinePath}. Run export_timeline.mjs first (or pass --frames in stills mode).`);
  }
  const chromiumOptions = { gl: env.gl };
  const composition = await selectComposition({
    serveUrl,
    id: compId,
    browserExecutable: env.browserExecutable,
    chromiumOptions,
    timeoutInMilliseconds: 180000,
  });

  if (mode === "stills") {
    const stillsOut = getArg("--out", path.join(slugDir, "stills"));
    fs.mkdirSync(stillsOut, { recursive: true });
    const list = framesArg
      ? framesArg.split(",").map((s) => {
          const f = Number(s.trim());
          const sh = tl ? (tl.shots.find((x) => f >= x.a && f < x.b) || tl.shots[tl.shots.length - 1]) : null;
          return { id: sh ? sh.id : 0, f, hasShot: Boolean(sh) };
        })
      : tl.shots.map((s) => ({ id: s.id, f: Math.floor((s.a + s.b) / 2), hasShot: true }));

    for (const item of list) {
      const file = path.join(
        stillsOut,
        item.hasShot
          ? `shot_${String(item.id).padStart(2, "0")}_f${String(item.f).padStart(4, "0")}.jpg`
          : `frame_${String(item.f).padStart(4, "0")}.jpg`
      );
      await renderStill({
        composition,
        serveUrl,
        frame: item.f,
        scale,
        imageFormat: "jpeg",
        jpegQuality: 92,
        output: file,
        inputProps: item.hasShot ? { shotId: item.id } : {},
        browserExecutable: env.browserExecutable,
        chromiumOptions,
        timeoutInMilliseconds: 180000,
      });
      console.log(`[stills] ${item.hasShot ? `Shot ${item.id} ` : ""}f=${item.f} -> ${file}`);
    }
    return;
  }

  if (mode === "render-shots") {
    const chunksDir = path.join(path.dirname(outPath), "chunks");
    fs.mkdirSync(chunksDir, { recursive: true });
    const onlyShots = shotsArg ? new Set(shotsArg.split(",").map((x) => Number(x.trim()))) : null;
    const maxFrames = Number(getArg("--max-frames", "0"));
    const chunkFiles = [];

    for (let i = 0; i < tl.shots.length; i++) {
      const s = tl.shots[i];
      const nextXfade = tl.shots[i + 1]?.xfade ?? 0;
      const startFrame = s.a;
      const fullEnd = Math.min(tl.total_frames - 1, s.b - 1 + nextXfade);
      const endFrame = maxFrames > 0 ? Math.min(fullEnd, startFrame + maxFrames - 1) : fullEnd;
      const chunkFile = path.join(chunksDir, `shot_${String(s.id).padStart(2, "0")}.mp4`);
      chunkFiles.push({ file: chunkFile, shot: s, durFrames: endFrame - startFrame + 1, nextXfade });

      if (onlyShots && !onlyShots.has(s.id)) continue;
      if (fs.existsSync(chunkFile) && !args.includes("--force")) {
        console.log(`[render-shots] Cached Shot ${s.id} (${chunkFile})`);
        continue;
      }

      const t0 = Date.now();
      const totalF = endFrame - startFrame + 1;
      if (segSize > 0 && totalF > segSize) {
        const segs = [];
        for (let sa = startFrame; sa <= endFrame; sa += segSize) {
          segs.push([sa, Math.min(endFrame, sa + segSize - 1)]);
        }
        const segFiles = segs.map((_, p) => path.join(chunksDir, `shot_${String(s.id).padStart(2, "0")}_p${p}.mp4`));
        for (let p = 0; p < segs.length; p++) {
          if (onlyParts && !onlyParts.has(p)) continue;
          const [sa, sb] = segs[p];
          const segF = sb - sa + 1;
          const segFile = segFiles[p];
          if (fs.existsSync(segFile) && !args.includes("--force")) {
            console.log(`[render-shots] Cached Shot ${s.id} p${p}/${segs.length - 1} (${segFile})`);
            continue;
          }
          const tp = Date.now();
          let lastLog = 0;
          console.log(`[render-shots] Rendering Shot ${s.id} p${p}/${segs.length - 1}: frames ${sa}..${sb} (${segF} f) @ scale=${scale} ...`);
          await renderMedia({
            composition,
            serveUrl,
            codec: "h264",
            crf: 16,
            scale,
            imageFormat: "jpeg",
            jpegQuality: 95,
            frameRange: [sa, sb],
            concurrency: env.concurrency,
            outputLocation: segFile,
            inputProps: { shotId: s.id },
            browserExecutable: env.browserExecutable,
            chromiumOptions,
            timeoutInMilliseconds: 180000,
            onProgress: ({ renderedFrames }) => {
              if (renderedFrames - lastLog >= 20 || renderedFrames === segF) {
                lastLog = renderedFrames;
                const dt = (Date.now() - tp) / 1000;
                console.log(`  [Shot ${s.id} p${p}] ${renderedFrames}/${segF} f (${(renderedFrames / Math.max(dt, 0.1)).toFixed(2)} fps, ${dt.toFixed(1)}s)`);
              }
            },
          });
          const dtP = ((Date.now() - tp) / 1000).toFixed(1);
          console.log(`[render-shots] Shot ${s.id} p${p} done in ${dtP}s (${(segF / Number(dtP)).toFixed(2)} fps)`);
        }
        if (segFiles.every((f) => fs.existsSync(f))) {
          const ffArgs = [
            "-y", "-v", "warning",
            ...segFiles.flatMap((f) => ["-i", f]),
            "-filter_complex", `${segFiles.map((_, idx) => `[${idx}:v]`).join("")}concat=n=${segFiles.length}:v=1:a=0[v]`,
            "-map", "[v]", "-c:v", "libx264", "-preset", "fast", "-crf", "10", "-pix_fmt", "yuv420p",
            chunkFile,
          ];
          execFileSync("ffmpeg", ffArgs, { stdio: "inherit" });
          for (const f of segFiles) fs.unlinkSync(f);
          console.log(`[render-shots] Concatenated Shot ${s.id} (${segs.length} parts -> ${chunkFile})`);
        }
      } else {
        console.log(`[render-shots] Rendering Shot ${s.id}: frames ${startFrame}..${endFrame} (${totalF} f) @ scale=${scale} ...`);
        let lastLog = 0;
        await renderMedia({
          composition,
          serveUrl,
          codec: "h264",
          crf: 16,
          scale,
          imageFormat: "jpeg",
          jpegQuality: 95,
          frameRange: [startFrame, endFrame],
          concurrency: env.concurrency,
          outputLocation: chunkFile,
          inputProps: { shotId: s.id },
          browserExecutable: env.browserExecutable,
          chromiumOptions,
          timeoutInMilliseconds: 180000,
          onProgress: ({ renderedFrames }) => {
            if (renderedFrames - lastLog >= 20 || renderedFrames === totalF) {
              lastLog = renderedFrames;
              const dt = (Date.now() - t0) / 1000;
              console.log(`  [Shot ${s.id}] ${renderedFrames}/${totalF} f (${(renderedFrames / Math.max(dt, 0.1)).toFixed(2)} fps, ${dt.toFixed(1)}s)`);
            }
          },
        });
        const dt = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`[render-shots] Shot ${s.id} done in ${dt}s (${(totalF / Number(dt)).toFixed(2)} fps)`);
      }
    }

    if (!args.includes("--no-stitch") && (!onlyShots || args.includes("--stitch"))) {
      const stitchScript = path.resolve("scripts/stitch_2k.py");
      const canPythonStitch =
        stitcherMode !== "ffmpeg" &&
        fs.existsSync(stitchScript) &&
        spawnSync("python3", ["-c", "import numpy"], { stdio: "ignore" }).status === 0;

      if (canPythonStitch) {
        const pyArgs = [
          stitchScript,
          "--timeline", timelinePath,
          "--chunks-dir", chunksDir,
          "--out-width", String(outWidth),
          "--out-height", String(outHeight),
          "--out", outPath,
        ];
        if (audioPath && fs.existsSync(audioPath)) pyArgs.push("--audio", audioPath);
        else pyArgs.push("--audio", "");
        console.log(`[stitch] Using frame-exact Python stitcher: python3 ${pyArgs.join(" ")}`);
        execFileSync("python3", pyArgs, { stdio: "inherit" });
      } else {
        stitchChunksFfmpeg(chunkFiles, tl.fps, audioPath, outPath, tl.total_frames);
      }
    }
  }
}

function stitchChunksFfmpeg(chunks, fps, audioFile, finalOut, totalFrames) {
  fs.mkdirSync(path.dirname(finalOut), { recursive: true });
  const inputs = chunks.flatMap((c) => ["-reinit_filter", "0", "-i", c.file]);
  const parts = chunks.map(
    (_, i) => `[${i}:v]scale=in_range=pc:out_range=tv,format=yuv420p,setsar=1,setpts=PTS-STARTPTS,fps=${fps},settb=1/${fps}[n${i}]`
  );
  let acc = "[n0]";
  let cumulativeFrames = chunks[0].durFrames;
  for (let i = 1; i < chunks.length; i++) {
    const xf = chunks[i].shot.xfade || 0;
    const out = `[v${i}]`;
    if (xf > 0) {
      parts.push(
        `${acc}[n${i}]xfade=transition=fade:duration=${(xf / fps).toFixed(6)}:offset=${((cumulativeFrames - xf) / fps).toFixed(6)},settb=1/${fps}${out}`
      );
      cumulativeFrames += chunks[i].durFrames - xf;
    } else {
      parts.push(`${acc}[n${i}]concat=n=2:v=1:a=0,settb=1/${fps}${out}`);
      cumulativeFrames += chunks[i].durFrames;
    }
    acc = out;
  }
  const finalLabel = "[vout]";
  parts.push(`${acc}scale=${outWidth}:${outHeight}:flags=lanczos,format=yuv420p,setsar=1${finalLabel}`);
  const frames = totalFrames ?? cumulativeFrames;
  const ffArgs = ["-y", ...inputs];
  const withAudio = audioFile && fs.existsSync(audioFile);
  if (withAudio) ffArgs.push("-i", audioFile);
  ffArgs.push("-filter_complex", parts.join(";"), "-map", finalLabel);
  if (withAudio) ffArgs.push("-map", `${chunks.length}:a:0`, "-c:a", "aac", "-b:a", "256k");
  else ffArgs.push("-an");
  ffArgs.push(
    "-frames:v", String(frames),
    "-t", (frames / fps).toFixed(6),
    "-r", String(fps),
    "-fps_mode", "cfr",
    "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
    finalOut
  );
  console.log(`[stitch] ${chunks.length} shots -> ${frames} frames (${(frames / fps).toFixed(2)}s) @ ${outWidth}x${outHeight} -> ${finalOut}`);
  execFileSync("ffmpeg", ["-v", "warning", ...ffArgs], { stdio: "inherit" });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
