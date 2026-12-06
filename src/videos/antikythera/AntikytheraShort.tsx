// Vertical Hybrid 2.5D cartoon 3D short composition: "The Ancient Computer Found Underwater" (Antikythera Mechanism).
// Default delivery spec: 720x1280 (720p), 36.50s (1095 frames), 30fps CFR.
// Post chain: InkPass (1.0x @ 720p) -> LensBlurPass (0.5x bokeh) -> HDR Bloom -> AgX Tone Mapping -> Grade.
// DOM overlays above WebGL: shot-level <CameraHUD> + lower-third 1-3 word <PopCaptions> synced to voice/words.json.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { World } from "./world";
import { LIGHTS, resolveLightMode } from "./lights";
import { InkPass, noInkFallback } from "./ink";
import { LensBlurPass } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { CameraHUD, PopCaptions, WordItem } from "./OverlayLayer";
import { TOTAL, SHOTS, layersAt, shotAt, dofAt, flashAt } from "./story";
import WORDS_RAW from "../../../voice/words.json";

export const ANTIKYTHERA_FRAMES = TOTAL;
const WORDS = WORDS_RAW as WordItem[];

const makeBloom = () => {
  const b = new BloomEffect({
    blendFunction: BlendFunction.ADD,
    intensity: 0.62,
    luminanceThreshold: 0.94,
    luminanceSmoothing: 0.22,
    mipmapBlur: true,
    levels: 4,
    radius: 0.66,
  });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((720 * w) / Math.max(h, 1)), 720);
  return b;
};

const fwd = new THREE.Vector3();
const fpt = new THREE.Vector3();

const Inner: React.FC<{ id: number }> = ({ id }) => {
  const f = useCurrentFrame();
  const { camera, scene, gl } = useThree();
  const world = useMemo(() => new World(), []);
  const target = useMemo(() => new THREE.Vector3(), []);
  const fx = useMemo(
    () => ({
      ink: new InkPass(scene, camera as THREE.PerspectiveCamera, { resScale: 1.0 }),
      lens: new LensBlurPass(camera as THREE.PerspectiveCamera, { maxCoC: 20, nearScale: 1.15 }),
      bloom: makeBloom(),
      tone: new ToneMappingEffect({ mode: ToneMappingMode.AGX }),
      grade: new GradeEffect(GRADES.daylight_vivid, GRADE_STRENGTH.daylight_vivid),
    }),
    [camera, scene]
  );

  useEffect(
    () => () => {
      fx.ink.dispose();
      fx.lens.dispose();
    },
    [fx]
  );

  const post = useMemo(
    () => (
      <EffectComposer multisampling={0}>
        <primitive object={fx.ink} dispose={null} />
        <primitive object={fx.lens} dispose={null} />
        <primitive object={fx.bloom} dispose={null} />
        <primitive object={fx.tone} dispose={null} />
        <primitive object={fx.grade} dispose={null} />
      </EffectComposer>
    ),
    [fx]
  );

  const cam = camera as THREE.PerspectiveCamera;
  target.copy(world.update(id, f, cam, scene, gl));
  noInkFallback(world.root);

  const d = dofAt(f);
  cam.getWorldDirection(fwd);
  if (d.focus) fpt.set(...d.focus(f));
  else fpt.copy(target);
  fx.lens.focus = Math.max(0.25, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf;

  const shot = SHOTS[id - 1] ?? SHOTS[0];
  const L = LIGHTS[resolveLightMode(shot.light)];
  fx.ink.set({ strength: L.inkStrength, color: L.inkColor });
  fx.bloom.intensity = L.bloomIntensity;
  fx.bloom.luminanceMaterial.threshold = L.bloomThreshold;
  fx.bloom.luminanceMaterial.smoothing = L.bloomSmoothing;
  fx.bloom.mipmapBlurPass.radius = L.bloomRadius;
  gradeFor(fx.grade, shot.light);

  return (
    <>
      <primitive object={world.root} dispose={null} />
      {post}
    </>
  );
};

const ShotView: React.FC<{ id: number; alpha: number }> = ({ id, alpha }) => (
  <AbsoluteFill style={{ opacity: alpha }}>
    <ThreeCanvas
      width={720}
      height={1280}
      dpr={[1, 2]}
      shadows
      gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 42, near: 0.12, far: 1500 }}
    >
      <Inner id={id} />
    </ThreeCanvas>
  </AbsoluteFill>
);

export const AntikytheraShort: React.FC<{ shotId?: number; showCaptions?: boolean }> = ({
  shotId,
  showCaptions = true,
}) => {
  const f = useCurrentFrame();
  const props = getInputProps() as { shotId?: number; showCaptions?: boolean };
  const forcedId = shotId ?? props?.shotId;
  const captionsOn = props?.showCaptions ?? showCaptions;
  const layers = forcedId ? [{ id: forcedId, alpha: 1 }] : layersAt(f);
  const activeShot = forcedId ? SHOTS[forcedId - 1] ?? SHOTS[0] : shotAt(f);
  const fl = flashAt(f);

  return (
    <AbsoluteFill style={{ background: "#0b2e59" }}>
      {layers.map((l, i) => (
        <ShotView key={i ? "over" : "base"} id={l.id} alpha={l.alpha} />
      ))}
      <CameraHUD
        enabled={Boolean(activeShot.hud)}
        mode={activeShot.hud?.mode ?? "cctv"}
        mph={activeShot.hud?.mph ?? 0}
        label={activeShot.hud?.label}
        timestamp={activeShot.hud?.timestamp}
      />
      <PopCaptions words={WORDS} enabled={captionsOn} />
      {fl.opacity > 0 && <AbsoluteFill style={{ background: fl.color, opacity: fl.opacity }} />}
    </AbsoluteFill>
  );
};
