// Hybrid 2.5D Character Rig for the viral "2D/2.5D cartoon character in a detailed 3D world" style.
// Proportions: oversized crisp white oval head (~40% of total standing height), compact pill-shaped torso
// in solid saturated outfit with painted clothing details & belts, thin uniform-width dark tube limbs,
// uniform normal-extruded black inverted-hull outlines, bold curved 2D expression overlay (zero UV warp),
// real 3D shadow casting onto seats/ground, and clean rendering behind transparent reflective windshields.
import * as THREE from "three";
import { NOINK } from "./ink";

export const CHAR_INK = "#0b0a0f";
export const CHAR_HEAD_WHITE = "#fcfbfa";

/** Shared per-frame lighting uniforms for all Hybrid 2.5D cel-shaded characters (updated by world.ts). */
export const CHAR_CEL_UNIFORMS = {
  uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
  uTint: { value: new THREE.Vector3(1.0, 0.99, 0.97) },
  uShadeCol: { value: new THREE.Color("#b8c2dc") },
  uShadeMix: { value: 0.24 },
  uRimCol: { value: new THREE.Color("#fff4d8") },
  uRimStrength: { value: 0.22 },
  uWarmPos: { value: new THREE.Vector3(0, 1.4, 0.5) },
  uWarmCol: { value: new THREE.Color("#ffa644") },
  uWarmIntensity: { value: 0.0 },
  uExposureGain: { value: 1.05 },
};

/** Compute averaged smooth vertex normals keyed by quantized position so inverted-hull outlines
 *  never split apart at sharp cube/cylinder creases. */
function buildSmoothHullGeometry(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = src.clone();
  const pos = geo.attributes.position;
  if (!pos) return geo;
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  const accum = new Map<string, [number, number, number]>();
  const key = (i: number) =>
    `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const prev = accum.get(k);
    if (prev) {
      prev[0] += nrm.getX(i);
      prev[1] += nrm.getY(i);
      prev[2] += nrm.getZ(i);
    } else {
      accum.set(k, [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]);
    }
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = accum.get(key(i))!;
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    out[i * 3] = v[0] / len;
    out[i * 3 + 1] = v[1] / len;
    out[i * 3 + 2] = v[2] / len;
  }
  geo.setAttribute("normal", new THREE.BufferAttribute(out, 3));
  return geo;
}

const hullMatCache = new Map<string, THREE.ShaderMaterial>();
function getHullMaterial(thickness: number, color = CHAR_INK, distScale = 0.14): THREE.ShaderMaterial {
  const key = `${thickness.toFixed(4)}|${color}|${distScale.toFixed(3)}`;
  let mat = hullMatCache.get(key);
  if (!mat) {
    mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uThickness: { value: thickness },
        uDistScale: { value: distScale },
      },
      vertexShader: /* glsl */ `
        uniform float uThickness;
        uniform float uDistScale;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vec3 mvNorm = normalize(normalMatrix * normal);
          float dist = length(mvPos.xyz);
          float w = uThickness * (1.0 + clamp(dist - 2.0, 0.0, 26.0) * uDistScale);
          mvPos.xyz += mvNorm * w;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        void main() {
          gl_FragColor = vec4(uColor, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: true,
      depthTest: true,
      fog: false,
    });
    hullMatCache.set(key, mat);
  }
  return mat;
}

/** Attach a uniform normal-extruded black inverted-hull outline child mesh (NOINK layer, no self-shadow). */
export function addOutlineHull(
  mesh: THREE.Mesh,
  thickness = 0.0155,
  color = CHAR_INK,
  smoothSeam = false
): THREE.Mesh {
  const geo = smoothSeam ? buildSmoothHullGeometry(mesh.geometry) : mesh.geometry;
  const hull = new THREE.Mesh(geo, getHullMaterial(thickness, color));
  hull.layers.set(NOINK);
  hull.castShadow = false;
  hull.receiveShadow = false;
  hull.renderOrder = mesh.renderOrder;
  mesh.add(hull);
  return hull;
}

/** Crisp 2-step cel-shaded character material (stays bright & readable behind tinted reflective glass). */
export function makeCelCharMat(
  opts: {
    color?: string;
    map?: THREE.Texture | null;
    shadeMix?: number;
    rimScale?: number;
    isHead?: boolean;
  } = {}
): THREE.ShaderMaterial {
  const { color = CHAR_HEAD_WHITE, map = null, shadeMix = 0.24, rimScale = 1.0, isHead = false } = opts;
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: CHAR_CEL_UNIFORMS.uSunDir,
      uTint: CHAR_CEL_UNIFORMS.uTint,
      uShadeCol: CHAR_CEL_UNIFORMS.uShadeCol,
      uRimCol: CHAR_CEL_UNIFORMS.uRimCol,
      uRimStrength: CHAR_CEL_UNIFORMS.uRimStrength,
      uWarmPos: CHAR_CEL_UNIFORMS.uWarmPos,
      uWarmCol: CHAR_CEL_UNIFORMS.uWarmCol,
      uWarmIntensity: CHAR_CEL_UNIFORMS.uWarmIntensity,
      uExposureGain: CHAR_CEL_UNIFORMS.uExposureGain,
      uBaseColor: { value: new THREE.Color(color) },
      uMap: { value: map },
      uHasMap: { value: map ? 1.0 : 0.0 },
      uLocalShade: { value: shadeMix },
      uRimScale: { value: rimScale },
      uIsHead: { value: isHead ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldP = wp.xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uTint;
      uniform vec3 uShadeCol;
      uniform vec3 uRimCol;
      uniform float uRimStrength;
      uniform vec3 uWarmPos;
      uniform vec3 uWarmCol;
      uniform float uWarmIntensity;
      uniform float uExposureGain;
      uniform vec3 uBaseColor;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uLocalShade;
      uniform float uRimScale;
      uniform float uIsHead;
      varying vec3 vWorldN;
      varying vec3 vWorldP;
      varying vec2 vUv;

      void main() {
        vec3 base = uBaseColor;
        if (uHasMap > 0.5) {
          vec4 tx = texture2D(uMap, vUv);
          base *= tx.rgb;
        }
        vec3 N = normalize(vWorldN);
        vec3 V = normalize(cameraPosition - vWorldP);
        vec3 L = normalize(uSunDir);

        // Soft 2-step painted cel terminator (keeps white oval head crisp like viral reference)
        float ndl = dot(N, L);
        float litMask = smoothstep(-0.22, 0.14, ndl);
        // Subtle grounding bottom crescent so head & pill torso feel plump 2.5D
        float botShade = smoothstep(-0.25, -0.95, N.y) * (uIsHead > 0.5 ? 0.14 : 0.22);
        vec3 shadowTone = base * mix(vec3(1.0), uShadeCol, clamp(uLocalShade + botShade, 0.0, 0.58));
        vec3 tintApplied = mix(vec3(1.0), uTint, uIsHead > 0.5 ? 0.45 : 0.72);
        vec3 col = mix(shadowTone, base * tintApplied, litMask);

        // Optional crisp cel rim highlight (sun-side Fresnel crescent)
        float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
        float sunSide = smoothstep(-0.25, 0.55, ndl);
        float rim = smoothstep(0.32, 0.62, fres) * sunSide * uRimStrength * uRimScale;
        col += uRimCol * rim * (uIsHead > 0.5 ? 0.42 : 0.65);

        // Optional warm interior/garage tungsten spill light (night_warm_spill / cabin glow)
        if (uWarmIntensity > 0.001) {
          vec3 toW = uWarmPos - vWorldP;
          float d = length(toW);
          float att = 1.0 / (1.0 + 0.18 * d * d);
          float wLit = max(dot(N, toW / max(d, 1e-4)), 0.0);
          col += base * uWarmCol * smoothstep(0.05, 0.55, wLit) * att * uWarmIntensity * 0.28;
        }

        // Gentle specular pill highlight on saturated torsos (keeps crisp cartoon volume)
        if (uIsHead < 0.5) {
          vec3 H = normalize(L + V);
          float sp = smoothstep(0.84, 0.92, dot(N, H)) * litMask * 0.10;
          col += vec3(sp);
        }

        gl_FragColor = vec4(col * uExposureGain, 1.0);
      }
    `,
    side: THREE.FrontSide,
    depthWrite: true,
    depthTest: true,
  });
}

export type RigExpr =
  | "neutral"
  | "focused"
  | "stern"
  | "angry"
  | "smile"
  | "grin"
  | "laugh"
  | "shock"
  | "nervous"
  | "smug"
  | "suspicious"
  | "relief"
  | "pained";

export type HairStyle = "none" | "swept" | "parted" | "bob" | "spiky" | "bun";
export type HatKind = "none" | "cap" | "beanie" | "fedora" | "tophat" | "police";
export type HandPropKind = "none" | "phone" | "coffee" | "clipboard" | "cash" | "keys";

export type RigStyle = {
  /** Crisp pure-white default (#fcfbfa) for the viral oversized oval-head cartoon look */
  headColor?: string;
  /** Solid saturated outfit color for compact pill torso */
  outfit: string;
  /** Optional accent/stripe/vest color */
  vest?: string;
  /** Optional suit tie color (adds crisp white shirt V + collar + lapels) */
  tie?: string;
  /** Suit style flag (adds dark lapels & shirt front) */
  suit?: boolean;
  /** Horizontal waist belt + metallic buckle */
  belt?: string | boolean;
  buckleColor?: string;
  /** Optional chest badge text (e.g. "RAY", "CARL") */
  nameTag?: string;
  /** Optional shirt collar band */
  collar?: string;
  /** Optional hoodie draw-strings */
  hoodie?: boolean;
  /** Hair sculpture */
  hairStyle?: HairStyle;
  hairColor?: string;
  /** Headwear */
  hat?: HatKind;
  hatColor?: string;
  /** Sunglasses / glasses pushed up onto the forehead */
  glassesOnForehead?: boolean;
  /** Glasses worn over the eyes */
  glasses?: boolean;
  glassesColor?: string;
  /** Wireless white earbuds */
  earbuds?: boolean;
  /** Diagonal car seatbelt strap across the torso */
  seatbelt?: boolean;
  /** Hand-held accessory */
  handProp?: { side: "L" | "R"; kind: HandPropKind };
  /** Overall scale multiplier (default 1.0 => ~1.56m standing height, head ~40%) */
  scale?: number;
  /** Limb dark tube radius (default 0.022m) */
  limbRadius?: number;
  /** Outline thickness multiplier (default 1.0) */
  outlineScale?: number;
};

export type RigPose = {
  pos: [number, number, number];
  mode?: "stand" | "seated";
  yaw?: number;
  lean?: number;
  tilt?: number;
  headYaw?: number;
  headPitch?: number;
  headRoll?: number;
  expr?: RigExpr;
  lookX?: number; // -1..1
  lookY?: number; // -1..1
  blink?: number; // 0..1
  mouthOpen?: number; // 0..1
  sweat?: boolean;
  /** Local-space (relative to rig root) arm targets */
  handL?: [number, number, number];
  handR?: [number, number, number];
  /** Optional world-space arm targets (overrides handL/handR when supplied) */
  handLWorld?: [number, number, number];
  handRWorld?: [number, number, number];
  /** Local-space foot targets */
  footL?: [number, number, number];
  footR?: [number, number, number];
  /** Simple standing walk phase */
  walkPhase?: number;
};

const LIMB_MAT = new THREE.MeshBasicMaterial({ color: CHAR_INK });
const _tmpV = new THREE.Vector3();
const _invMat = new THREE.Matrix4();

export class HeroRig25D {
  root = new THREE.Group();
  torsoPivot = new THREE.Group();
  headPivot = new THREE.Group();
  private headMesh: THREE.Mesh;
  private torsoMesh: THREE.Mesh;
  private faceCanvas: HTMLCanvasElement;
  private faceTex: THREE.CanvasTexture;
  private lastFaceKey = "";
  private armL: THREE.Mesh;
  private armR: THREE.Mesh;
  private legL: THREE.Mesh;
  private legR: THREE.Mesh;
  private handDotL: THREE.Mesh;
  private handDotR: THREE.Mesh;
  private footLMesh: THREE.Mesh;
  private footRMesh: THREE.Mesh;
  private propGroup: THREE.Group | null = null;
  private propSide: "L" | "R" = "R";
  private limbR: number;

  // Proportions calibrated so standing height = 1.56 m and head height = 0.62 m (~40% of total body height!)
  static readonly HEAD_RX = 0.32;
  static readonly HEAD_RY = 0.308;
  static readonly HEAD_RZ = 0.275;
  static readonly TORSO_R = 0.188;
  static readonly TORSO_LEN = 0.22;

  constructor(parent: THREE.Object3D, public style: RigStyle) {
    const olK = style.outlineScale ?? 1.0;
    this.limbR = style.limbRadius ?? 0.022;
    const sc = style.scale ?? 1.0;
    this.root.scale.setScalar(sc);

    this.root.add(this.torsoPivot);
    this.torsoPivot.position.set(0, 0.48, 0);
    this.torsoPivot.add(this.headPivot);
    this.headPivot.position.set(0, 0.49, 0);

    // 1) Compact pill-shaped torso + Canvas2D crisp clothing/belt/suit/badge texture + uniform black outline
    const torsoGeo = new THREE.CapsuleGeometry(HeroRig25D.TORSO_R, HeroRig25D.TORSO_LEN, 14, 32);
    torsoGeo.scale(1.06, 1.0, 0.88);
    torsoGeo.rotateY(-Math.PI / 2); // align u=0.5 front seam directly onto local +z
    torsoGeo.computeVertexNormals();

    const torsoTex = this.buildTorsoTexture(style);
    const torsoMat = makeCelCharMat({ color: "#ffffff", map: torsoTex, shadeMix: 0.30, rimScale: 1.0 });
    this.torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
    this.torsoMesh.position.set(0, 0.24, 0);
    this.torsoMesh.castShadow = true;
    this.torsoMesh.receiveShadow = true;
    this.torsoMesh.renderOrder = 1;
    this.torsoMesh.layers.set(NOINK);
    addOutlineHull(this.torsoMesh, 0.0165 * olK);
    this.torsoPivot.add(this.torsoMesh);

    // 2) Oversized crisp white oval head (~40% of standing height!) + uniform black inverted-hull outline
    const headGeo = new THREE.SphereGeometry(1, 36, 28);
    headGeo.scale(HeroRig25D.HEAD_RX, HeroRig25D.HEAD_RY, HeroRig25D.HEAD_RZ);
    // Subtle viral "bean" fullness (slightly rounder lower cheeks, soft crown taper)
    const hp = headGeo.attributes.position;
    for (let i = 0; i < hp.count; i++) {
      const y = hp.getY(i) / HeroRig25D.HEAD_RY;
      const widen = 1.0 - 0.055 * y + 0.025 * (1.0 - y * y);
      hp.setX(i, hp.getX(i) * widen);
      hp.setZ(i, hp.getZ(i) * (1.0 - 0.03 * y));
    }
    headGeo.computeVertexNormals();

    const headMat = makeCelCharMat({
      color: style.headColor ?? CHAR_HEAD_WHITE,
      shadeMix: 0.17,
      rimScale: 0.9,
      isHead: true,
    });
    this.headMesh = new THREE.Mesh(headGeo, headMat);
    this.headMesh.position.set(0, HeroRig25D.HEAD_RY * 0.94, 0);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headMesh.renderOrder = 1;
    this.headMesh.layers.set(NOINK);
    addOutlineHull(this.headMesh, 0.0175 * olK);
    this.headPivot.add(this.headMesh);

    // 3) Curved front 2D expression overlay patch (zero UV warp, crisp behind glass)
    this.faceCanvas = document.createElement("canvas");
    this.faceCanvas.width = 512;
    this.faceCanvas.height = 512;
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = THREE.SRGBColorSpace;
    this.faceTex.anisotropy = 4;

    const phiSpan = 1.32; // ~76 deg horizontal arc around +z
    const thetaSpan = 1.18; // ~68 deg vertical arc
    const patchGeo = new THREE.SphereGeometry(
      1,
      24,
      18,
      Math.PI / 2 - phiSpan / 2,
      phiSpan,
      Math.PI / 2 - thetaSpan / 2,
      thetaSpan
    );
    const pad = 0.007;
    patchGeo.scale(HeroRig25D.HEAD_RX + pad, HeroRig25D.HEAD_RY + pad, HeroRig25D.HEAD_RZ + pad);
    const pp = patchGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const y = pp.getY(i) / (HeroRig25D.HEAD_RY + pad);
      const widen = 1.0 - 0.055 * y + 0.025 * (1.0 - y * y);
      pp.setX(i, pp.getX(i) * widen);
      pp.setZ(i, pp.getZ(i) * (1.0 - 0.03 * y));
    }
    const faceMat = new THREE.MeshBasicMaterial({
      map: this.faceTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const faceMesh = new THREE.Mesh(patchGeo, faceMat);
    faceMesh.position.copy(this.headMesh.position);
    faceMesh.renderOrder = 2;
    faceMesh.layers.set(NOINK);
    this.headPivot.add(faceMesh);

    // 4) 3D Sculpted Hair, Hats, Glasses on Forehead, & Earbuds (each with uniform black outline!)
    const headCenterY = this.headMesh.position.y;
    if (style.hairStyle && style.hairStyle !== "none") {
      this.addHair(style.hairStyle, style.hairColor ?? "#3a2519", headCenterY, olK);
    }
    if (style.hat && style.hat !== "none") {
      this.addHat(style.hat, style.hatColor ?? "#263b69", headCenterY, olK);
    }
    if (style.glassesOnForehead) {
      this.addGlassesOnForehead(style.glassesColor ?? "#1a1b22", headCenterY, olK);
    }
    if (style.glasses) {
      this.addWornGlasses(style.glassesColor ?? "#191a20", headCenterY, olK);
    }
    if (style.earbuds) {
      this.addEarbuds(headCenterY, olK);
    }

    // 5) Uniform thin dark tube limbs + ink-dot hands + simple rounded stick feet
    const dummyGeo = new THREE.TubeGeometry(
      new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(0, -0.25, 0)),
      10,
      this.limbR,
      8,
      false
    );
    this.armL = new THREE.Mesh(dummyGeo.clone(), LIMB_MAT);
    this.armR = new THREE.Mesh(dummyGeo.clone(), LIMB_MAT);
    this.legL = new THREE.Mesh(dummyGeo.clone(), LIMB_MAT);
    this.legR = new THREE.Mesh(dummyGeo.clone(), LIMB_MAT);

    const handGeo = new THREE.SphereGeometry(this.limbR * 1.65, 12, 10);
    this.handDotL = new THREE.Mesh(handGeo, LIMB_MAT);
    this.handDotR = new THREE.Mesh(handGeo, LIMB_MAT);

    const footGeo = new THREE.CapsuleGeometry(this.limbR * 1.1, 0.085, 6, 10);
    footGeo.rotateX(Math.PI / 2);
    this.footLMesh = new THREE.Mesh(footGeo, LIMB_MAT);
    this.footRMesh = new THREE.Mesh(footGeo, LIMB_MAT);

    for (const m of [
      this.armL,
      this.armR,
      this.legL,
      this.legR,
      this.handDotL,
      this.handDotR,
      this.footLMesh,
      this.footRMesh,
    ]) {
      m.castShadow = true;
      m.receiveShadow = false;
      m.renderOrder = 1;
      m.layers.set(NOINK);
      this.root.add(m);
    }

    // 6) Optional hand-held accessory (phone, coffee cup, clipboard, cash, keys)
    if (style.handProp && style.handProp.kind !== "none") {
      this.propSide = style.handProp.side;
      this.propGroup = this.buildHandProp(style.handProp.kind, olK);
      this.root.add(this.propGroup);
    }

    parent.add(this.root);
  }

  private buildTorsoTexture(st: RigStyle): THREE.CanvasTexture {
    const cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = 512;
    const g = cv.getContext("2d")!;
    g.fillStyle = st.outfit;
    g.fillRect(0, 0, 512, 512);

    // Subtle fabric fold / collar trim at top
    if (st.collar) {
      g.fillStyle = st.collar;
      g.fillRect(0, 0, 512, 82);
      g.fillStyle = CHAR_INK;
      g.fillRect(0, 78, 512, 8);
    }

    // Optional vest overlay with reflective band
    if (st.vest) {
      g.fillStyle = st.vest;
      g.fillRect(0, 72, 208, 360);
      g.fillRect(304, 72, 208, 360);
      g.fillStyle = CHAR_INK;
      g.fillRect(204, 72, 8, 360);
      g.fillRect(300, 72, 8, 360);
      g.fillStyle = "#eef4f8";
      g.fillRect(0, 310, 204, 24);
      g.fillRect(308, 310, 204, 24);
    }

    // Suit shirt V-front, lapels & tie
    if (st.suit || st.tie) {
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.moveTo(212, 52);
      g.lineTo(300, 52);
      g.lineTo(256, 265);
      g.closePath();
      g.fill();
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 8;
      g.stroke();

      if (st.tie) {
        g.fillStyle = st.tie;
        g.beginPath();
        g.moveTo(244, 62);
        g.lineTo(268, 62);
        g.lineTo(274, 232);
        g.lineTo(256, 258);
        g.lineTo(238, 232);
        g.closePath();
        g.fill();
        g.strokeStyle = CHAR_INK;
        g.lineWidth = 6;
        g.stroke();
      }
      if (st.suit) {
        g.strokeStyle = CHAR_INK;
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(212, 52);
        g.lineTo(188, 175);
        g.lineTo(256, 265);
        g.lineTo(324, 175);
        g.lineTo(300, 52);
        g.stroke();
      }
    }

    // Hoodie strings & front pocket seam
    if (st.hoodie) {
      g.strokeStyle = "#f2efe8";
      g.lineWidth = 10;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(234, 96);
      g.lineTo(230, 208);
      g.moveTo(278, 96);
      g.lineTo(282, 202);
      g.stroke();
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 5;
      g.strokeRect(188, 286, 136, 78);
    }

    // Crisp belt & metallic buckle
    if (st.belt) {
      const bCol = typeof st.belt === "string" ? st.belt : "#1d1b22";
      g.fillStyle = bCol;
      g.fillRect(0, 344, 512, 38);
      g.fillStyle = CHAR_INK;
      g.fillRect(0, 340, 512, 6);
      g.fillRect(0, 380, 512, 6);
      g.fillStyle = st.buckleColor ?? "#e5bf52";
      g.fillRect(230, 338, 52, 50);
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 6;
      g.strokeRect(230, 338, 52, 50);
      g.fillStyle = bCol;
      g.fillRect(243, 351, 26, 24);
    }

    // Optional readable chest name tag (matches viral reference short18!)
    if (st.nameTag) {
      g.fillStyle = "#ffffff";
      g.fillRect(268, 182, 86, 48);
      g.fillStyle = "#d9383a";
      g.fillRect(268, 182, 86, 15);
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 5;
      g.strokeRect(268, 182, 86, 48);
      g.fillStyle = CHAR_INK;
      g.font = "900 22px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(st.nameTag.slice(0, 6).toUpperCase(), 311, 213);
    }

    // Optional diagonal car seatbelt strap across front of torso
    if (st.seatbelt) {
      g.save();
      g.strokeStyle = "#22242c";
      g.lineWidth = 42;
      g.beginPath();
      g.moveTo(155, 65);
      g.lineTo(352, 392);
      g.stroke();
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(136, 76);
      g.lineTo(333, 403);
      g.moveTo(174, 54);
      g.lineTo(371, 381);
      g.stroke();
      g.restore();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private addHair(kind: HairStyle, color: string, cy: number, olK: number) {
    const mat = makeCelCharMat({ color, shadeMix: 0.34, rimScale: 0.7 });
    const g = new THREE.Group();
    g.position.set(0, cy, 0);

    // Snug spherical hair cap wrapping top & back of white oval head
    const capGeo = new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0, kind === "bob" ? Math.PI * 0.43 : Math.PI * 0.39);
    capGeo.scale(HeroRig25D.HEAD_RX * 1.035, HeroRig25D.HEAD_RY * 1.045, HeroRig25D.HEAD_RZ * 1.035);
    capGeo.computeVertexNormals();
    const cap = new THREE.Mesh(capGeo, mat);
    cap.rotation.x = kind === "bob" ? -0.36 : -0.30;
    cap.castShadow = true;
    cap.renderOrder = 1;
    cap.layers.set(NOINK);
    addOutlineHull(cap, 0.015 * olK);
    g.add(cap);

    if (kind === "swept" || kind === "parted") {
      // Sculpted forward hair swoop / bangs puff
      const puffGeo = new THREE.SphereGeometry(0.18, 20, 14);
      puffGeo.scale(1.55, 0.55, 0.85);
      puffGeo.computeVertexNormals();
      const puff = new THREE.Mesh(puffGeo, mat);
      puff.position.set(kind === "swept" ? -0.05 : -0.09, HeroRig25D.HEAD_RY * 0.78, HeroRig25D.HEAD_RZ * 0.52);
      puff.rotation.set(0.32, 0.14, kind === "swept" ? 0.18 : 0.28);
      puff.castShadow = true;
      puff.renderOrder = 1;
      puff.layers.set(NOINK);
      addOutlineHull(puff, 0.0135 * olK);
      g.add(puff);
      if (kind === "parted") {
        const p2 = new THREE.Mesh(puffGeo.clone(), mat);
        p2.scale.set(0.72, 0.88, 0.9);
        p2.position.set(0.14, HeroRig25D.HEAD_RY * 0.74, HeroRig25D.HEAD_RZ * 0.48);
        p2.rotation.set(0.32, -0.22, -0.28);
        p2.renderOrder = 1;
        p2.layers.set(NOINK);
        addOutlineHull(p2, 0.013 * olK);
        g.add(p2);
      }
    } else if (kind === "bun") {
      const bunGeo = new THREE.SphereGeometry(0.115, 18, 14);
      const bun = new THREE.Mesh(bunGeo, mat);
      bun.position.set(0, HeroRig25D.HEAD_RY * 1.14, -0.06);
      bun.castShadow = true;
      bun.renderOrder = 1;
      bun.layers.set(NOINK);
      addOutlineHull(bun, 0.014 * olK);
      g.add(bun);
    } else if (kind === "spiky") {
      const spikeGeo = new THREE.ConeGeometry(0.085, 0.21, 10);
      for (const [sx, sy, sz, rx, rz] of [
        [-0.12, 0.30, 0.08, 0.25, 0.42],
        [0.0, 0.34, 0.10, 0.32, 0.0],
        [0.13, 0.29, 0.06, 0.20, -0.45],
      ] as const) {
        const sp = new THREE.Mesh(spikeGeo, mat);
        sp.position.set(sx, sy, sz);
        sp.rotation.set(rx, 0, rz);
        sp.castShadow = true;
        sp.renderOrder = 1;
        sp.layers.set(NOINK);
        addOutlineHull(sp, 0.012 * olK, CHAR_INK, true);
        g.add(sp);
      }
    }
    this.headPivot.add(g);
  }

  private addHat(kind: HatKind, color: string, cy: number, olK: number) {
    const mat = makeCelCharMat({ color, shadeMix: 0.32, rimScale: 0.8 });
    const g = new THREE.Group();
    g.position.set(0, cy, 0);

    if (kind === "cap" || kind === "police") {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(HeroRig25D.HEAD_RX * 1.02, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.44),
        mat
      );
      dome.scale.set(1.0, 0.86, 0.92);
      dome.position.set(0, 0.08, 0);
      dome.castShadow = true;
      dome.renderOrder = 1;
      dome.layers.set(NOINK);
      addOutlineHull(dome, 0.014 * olK);
      g.add(dome);

      const brimGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.026, 20, 1, false, -Math.PI * 0.48, Math.PI * 0.96);
      brimGeo.scale(1.08, 1.0, 0.9);
      const brim = new THREE.Mesh(brimGeo, kind === "police" ? LIMB_MAT : mat);
      brim.position.set(0, 0.145, 0.16);
      brim.rotation.x = 0.08;
      brim.castShadow = true;
      brim.renderOrder = 1;
      brim.layers.set(NOINK);
      if (kind !== "police") addOutlineHull(brim, 0.011 * olK, CHAR_INK, true);
      g.add(brim);

      if (kind === "police") {
        const badge = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.042, 0),
          makeCelCharMat({ color: "#f0c850", shadeMix: 0.2 })
        );
        badge.scale.set(0.95, 1.15, 0.4);
        badge.position.set(0, 0.24, 0.27);
        badge.renderOrder = 1;
        badge.layers.set(NOINK);
        addOutlineHull(badge, 0.008 * olK, CHAR_INK, true);
        g.add(badge);
      }
    } else if (kind === "beanie") {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(HeroRig25D.HEAD_RX * 1.04, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.47),
        mat
      );
      dome.scale.set(1.0, 0.96, 0.93);
      dome.position.set(0, 0.06, -0.01);
      dome.castShadow = true;
      dome.renderOrder = 1;
      dome.layers.set(NOINK);
      addOutlineHull(dome, 0.014 * olK);
      g.add(dome);

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(HeroRig25D.HEAD_RX * 0.95, 0.048, 10, 28), mat);
      cuff.rotation.x = Math.PI / 2 - 0.12;
      cuff.scale.set(1.0, 0.89, 1.0);
      cuff.position.set(0, 0.12, 0);
      cuff.renderOrder = 1;
      cuff.layers.set(NOINK);
      addOutlineHull(cuff, 0.012 * olK);
      g.add(cuff);
    } else if (kind === "fedora" || kind === "tophat") {
      const tall = kind === "tophat";
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(tall ? 0.23 : 0.20, 0.22, tall ? 0.34 : 0.18, 22),
        mat
      );
      crown.position.set(0, HeroRig25D.HEAD_RY * 0.98 + (tall ? 0.13 : 0.05), 0);
      crown.castShadow = true;
      crown.renderOrder = 1;
      crown.layers.set(NOINK);
      addOutlineHull(crown, 0.013 * olK, CHAR_INK, true);
      g.add(crown);

      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.024, 26), mat);
      brim.scale.set(1.05, 1.0, 0.92);
      brim.position.set(0, HeroRig25D.HEAD_RY * 0.88, 0);
      brim.renderOrder = 1;
      brim.layers.set(NOINK);
      addOutlineHull(brim, 0.011 * olK, CHAR_INK, true);
      g.add(brim);

      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.224, 0.226, 0.045, 22),
        makeCelCharMat({ color: "#d6a53a", shadeMix: 0.25 })
      );
      band.position.set(0, HeroRig25D.HEAD_RY * 0.94, 0);
      band.renderOrder = 1;
      band.layers.set(NOINK);
      g.add(band);
    }
    this.headPivot.add(g);
  }

  /** Sunglasses/glasses pushed stylishly up onto the character's forehead! */
  private addGlassesOnForehead(frameColor: string, cy: number, olK: number) {
    const grp = new THREE.Group();
    grp.position.set(0, cy + HeroRig25D.HEAD_RY * 0.56, HeroRig25D.HEAD_RZ * 0.72);
    grp.rotation.x = -0.58;

    const frameMat = makeCelCharMat({ color: frameColor, shadeMix: 0.2 });
    const lensTex = (() => {
      const cv = document.createElement("canvas");
      cv.width = 128; cv.height = 128;
      const g = cv.getContext("2d")!;
      g.fillStyle = "#1d2638";
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = "rgba(180,224,255,0.55)";
      g.beginPath();
      g.moveTo(16, 128); g.lineTo(64, 0); g.lineTo(86, 0); g.lineTo(38, 128);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.4)";
      g.beginPath();
      g.moveTo(86, 128); g.lineTo(114, 0); g.lineTo(122, 0); g.lineTo(94, 128);
      g.fill();
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const lensMat = new THREE.MeshBasicMaterial({ map: lensTex });

    for (const side of [-1, 1] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 22), frameMat);
      ring.scale.set(1.22, 0.88, 1.0);
      ring.position.set(side * 0.102, 0, 0);
      ring.rotation.y = side * -0.22;
      ring.renderOrder = 3;
      ring.layers.set(NOINK);
      addOutlineHull(ring, 0.0065 * olK);
      grp.add(ring);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.064, 20), lensMat);
      lens.scale.set(1.20, 0.86, 1.0);
      lens.position.set(side * 0.102, 0, 0.004);
      lens.rotation.y = side * -0.22;
      lens.renderOrder = 3;
      lens.layers.set(NOINK);
      grp.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.016, 0.016), frameMat);
    bridge.position.set(0, 0.014, 0.01);
    bridge.renderOrder = 3;
    bridge.layers.set(NOINK);
    addOutlineHull(bridge, 0.005 * olK, CHAR_INK, true);
    grp.add(bridge);

    this.headPivot.add(grp);
  }

  private addWornGlasses(frameColor: string, cy: number, olK: number) {
    const grp = new THREE.Group();
    grp.position.set(0, cy + 0.015, HeroRig25D.HEAD_RZ * 1.065);
    const frameMat = makeCelCharMat({ color: frameColor, shadeMix: 0.2 });
    for (const side of [-1, 1] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0095, 8, 24), frameMat);
      ring.position.set(side * 0.095, 0, 0.004);
      ring.rotation.y = side * -0.18;
      ring.renderOrder = 3;
      ring.layers.set(NOINK);
      addOutlineHull(ring, 0.0045 * olK);
      grp.add(ring);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.012, 0.012), frameMat);
    bridge.position.set(0, 0.01, 0.014);
    bridge.renderOrder = 3;
    bridge.layers.set(NOINK);
    grp.add(bridge);
    this.headPivot.add(grp);
  }

  private addEarbuds(cy: number, olK: number) {
    const budMat = makeCelCharMat({ color: "#f6f8fc", shadeMix: 0.18 });
    for (const side of [-1, 1] as const) {
      const pod = new THREE.Group();
      pod.position.set(side * (HeroRig25D.HEAD_RX * 0.99), cy - 0.03, 0.02);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), budMat);
      head.renderOrder = 2;
      head.layers.set(NOINK);
      addOutlineHull(head, 0.006 * olK);
      const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.046, 6, 8), budMat);
      stem.position.set(side * 0.012, -0.036, 0.008);
      stem.rotation.z = side * 0.18;
      stem.renderOrder = 2;
      stem.layers.set(NOINK);
      addOutlineHull(stem, 0.0055 * olK);
      pod.add(head, stem);
      this.headPivot.add(pod);
    }
  }

  private buildHandProp(kind: HandPropKind, olK: number): THREE.Group {
    const g = new THREE.Group();
    if (kind === "phone") {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.165, 0.014),
        makeCelCharMat({ color: "#20242e", shadeMix: 0.25 })
      );
      body.renderOrder = 2;
      body.layers.set(NOINK);
      addOutlineHull(body, 0.0065 * olK, CHAR_INK, true);
      const scr = new THREE.Mesh(
        new THREE.PlaneGeometry(0.072, 0.145),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.5, 2.0) })
      );
      scr.position.z = 0.008;
      scr.renderOrder = 2;
      scr.layers.set(NOINK);
      g.add(body, scr);
    } else if (kind === "coffee") {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.046, 0.034, 0.125, 16),
        makeCelCharMat({ color: "#f4efe6", shadeMix: 0.22 })
      );
      cup.renderOrder = 2;
      cup.layers.set(NOINK);
      addOutlineHull(cup, 0.0065 * olK, CHAR_INK, true);
      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.043, 0.039, 0.048, 16),
        makeCelCharMat({ color: "#b67e4d", shadeMix: 0.25 })
      );
      sleeve.renderOrder = 2;
      sleeve.layers.set(NOINK);
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.050, 0.049, 0.018, 16),
        makeCelCharMat({ color: "#222026", shadeMix: 0.2 })
      );
      lid.position.y = 0.068;
      lid.renderOrder = 2;
      lid.layers.set(NOINK);
      g.add(cup, sleeve, lid);
    } else if (kind === "cash") {
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.075, 0.028),
        makeCelCharMat({ color: "#5cb86b", shadeMix: 0.22 })
      );
      stack.renderOrder = 2;
      stack.layers.set(NOINK);
      addOutlineHull(stack, 0.0065 * olK, CHAR_INK, true);
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.078, 0.031),
        makeCelCharMat({ color: "#f4e6b4", shadeMix: 0.18 })
      );
      band.renderOrder = 2;
      band.layers.set(NOINK);
      g.add(stack, band);
    } else if (kind === "clipboard") {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.20, 0.27, 0.014),
        makeCelCharMat({ color: "#9c6a3e", shadeMix: 0.25 })
      );
      board.renderOrder = 2;
      board.layers.set(NOINK);
      addOutlineHull(board, 0.007 * olK, CHAR_INK, true);
      const paper = new THREE.Mesh(
        new THREE.PlaneGeometry(0.165, 0.225),
        new THREE.MeshBasicMaterial({ color: "#faf7f0" })
      );
      paper.position.z = 0.008;
      paper.renderOrder = 2;
      paper.layers.set(NOINK);
      g.add(board, paper);
    } else if (kind === "keys") {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.024, 0.005, 8, 16),
        makeCelCharMat({ color: "#cfd6e0", shadeMix: 0.2 })
      );
      const fob = new THREE.Mesh(
        new THREE.BoxGeometry(0.034, 0.056, 0.012),
        makeCelCharMat({ color: "#1c1f28", shadeMix: 0.2 })
      );
      fob.position.y = -0.044;
      ring.layers.set(NOINK);
      fob.layers.set(NOINK);
      g.add(ring, fob);
    }
    return g;
  }

  private redrawFace(expr: RigExpr, lookX: number, lookY: number, blink: number, mouthOpen: number, sweat: boolean) {
    const key = `${expr}|${lookX.toFixed(2)}|${lookY.toFixed(2)}|${blink.toFixed(2)}|${mouthOpen.toFixed(2)}|${sweat ? 1 : 0}`;
    if (key === this.lastFaceKey) return;
    this.lastFaceKey = key;

    const g = this.faceCanvas.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, 512, 512);
    g.translate(256, 252);
    g.scale(1.48, 1.48);
    g.translate(-256, -252);
    g.lineCap = "round";
    g.lineJoin = "round";

    const ox = lookX * 26;
    const oy = -lookY * 18;
    const cx = 256 + ox;
    const ey = 238 + oy;
    const sep = 62;
    const exL = cx - sep;
    const exR = cx + sep;

    const strokeLine = (x0: number, y0: number, x1: number, y1: number, w: number, col = CHAR_INK) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    };

    // --- EYES ---
    const drawHalfLid = (x: number, y: number, rx = 20, ry = 18, lidDrop = 0) => {
      g.fillStyle = CHAR_INK;
      g.beginPath();
      g.ellipse(x + lookX * 5, y + lidDrop * 0.4, rx, ry, 0, 0, Math.PI);
      g.fill();
      strokeLine(x - rx - 7, y + lidDrop * 0.2, x + rx + 7, y + lidDrop * 0.2, 12);
    };

    const drawHappyArc = (x: number, y: number) => {
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 12;
      g.beginPath();
      g.arc(x, y + 10, 22, Math.PI * 1.12, Math.PI * 1.88);
      g.stroke();
    };

    const drawShockEye = (x: number, y: number, smallPupil = true) => {
      g.fillStyle = "#ffffff";
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 10;
      g.beginPath();
      g.arc(x, y, 28, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = CHAR_INK;
      g.beginPath();
      g.arc(x + lookX * 6, y + lookY * -4, smallPupil ? 8.5 : 12, 0, Math.PI * 2);
      g.fill();
    };

    if (blink >= 0.85) {
      strokeLine(exL - 24, ey, exL + 24, ey, 12);
      strokeLine(exR - 24, ey, exR + 24, ey, 12);
    } else if (expr === "grin" || expr === "relief") {
      drawHappyArc(exL, ey);
      drawHappyArc(exR, ey);
    } else if (expr === "laugh") {
      for (const [x, s] of [[exL, 1], [exR, -1]] as const) {
        g.strokeStyle = CHAR_INK;
        g.lineWidth = 12;
        g.beginPath();
        g.moveTo(x - 16 * s, ey - 16);
        g.lineTo(x + 16 * s, ey);
        g.lineTo(x - 16 * s, ey + 16);
        g.stroke();
      }
    } else if (expr === "shock") {
      drawShockEye(exL, ey, true);
      drawShockEye(exR, ey, true);
    } else if (expr === "nervous") {
      drawShockEye(exL, ey, true);
      drawShockEye(exR, ey, true);
    } else if (expr === "pained") {
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 12;
      g.beginPath();
      g.moveTo(exL - 18, ey - 14); g.lineTo(exL + 16, ey); g.lineTo(exL - 18, ey + 14);
      g.moveTo(exR + 18, ey - 14); g.lineTo(exR - 16, ey); g.lineTo(exR + 18, ey + 14);
      g.stroke();
    } else if (expr === "smile") {
      g.fillStyle = CHAR_INK;
      g.beginPath();
      g.ellipse(exL + lookX * 5, ey, 12, 17, 0, 0, Math.PI * 2);
      g.ellipse(exR + lookX * 5, ey, 12, 17, 0, 0, Math.PI * 2);
      g.fill();
    } else if (expr === "suspicious" || expr === "smug") {
      drawHalfLid(exL, ey, 19, 13, 4);
      drawHalfLid(exR, ey, 19, expr === "smug" ? 16 : 11, 2);
    } else if (expr === "angry" || expr === "stern") {
      drawHalfLid(exL, ey, 19, 15, 3);
      drawHalfLid(exR, ey, 19, 15, 3);
    } else if (expr === "focused") {
      drawHalfLid(exL, ey, 19, 16, 1);
      drawHalfLid(exR, ey, 19, 16, 1);
    } else {
      // Iconic deadpan half-lidded eyes
      drawHalfLid(exL, ey, 20, 17, 0);
      drawHalfLid(exR, ey, 20, 17, 0);
    }

    // --- EYEBROWS (bold tapered vector strokes) ---
    const by = ey - 46;
    if (expr === "shock") {
      g.strokeStyle = CHAR_INK; g.lineWidth = 11;
      g.beginPath();
      g.arc(exL, by - 4, 24, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
      g.beginPath();
      g.arc(exR, by - 4, 24, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    } else if (expr === "angry") {
      strokeLine(exL - 28, by - 8, exL + 22, by + 16, 14);
      strokeLine(exR - 22, by + 16, exR + 28, by - 8, 14);
    } else if (expr === "stern" || expr === "focused") {
      strokeLine(exL - 26, by - 3, exL + 22, by + 9, 13);
      strokeLine(exR - 22, by + 9, exR + 26, by - 3, 13);
    } else if (expr === "nervous" || expr === "pained") {
      strokeLine(exL - 26, by + 10, exL + 22, by - 12, 12);
      strokeLine(exR - 22, by - 12, exR + 26, by + 10, 12);
    } else if (expr === "suspicious") {
      strokeLine(exL - 26, by + 6, exL + 22, by + 8, 13);
      strokeLine(exR - 22, by - 10, exR + 26, by - 4, 13);
    } else if (expr === "smug") {
      strokeLine(exL - 24, by + 2, exL + 20, by + 4, 12);
      strokeLine(exR - 20, by - 10, exR + 24, by - 2, 12);
    } else {
      strokeLine(exL - 24, by - 2, exL + 20, by, 12);
      strokeLine(exR - 20, by, exR + 24, by - 2, 12);
    }

    // --- MOUTH ---
    const my = ey + 66;
    if (mouthOpen > 0.35 || expr === "shock") {
      const ry = expr === "shock" ? 28 : 14 + mouthOpen * 22;
      g.fillStyle = "#4d1a24";
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 10;
      g.beginPath();
      g.ellipse(cx, my + 4, 24, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    } else if (expr === "grin" || expr === "laugh") {
      const rx = expr === "laugh" ? 40 : 32;
      const ry = expr === "laugh" ? 28 : 22;
      g.fillStyle = "#4d1a24";
      g.beginPath();
      g.ellipse(cx, my - 4, rx, ry, 0, 0, Math.PI);
      g.closePath();
      g.fill();
      g.save();
      g.beginPath();
      g.ellipse(cx, my - 4, rx, ry, 0, 0, Math.PI);
      g.clip();
      g.fillStyle = "#ffffff";
      g.fillRect(cx - rx, my - 4, rx * 2, 10);
      if (expr === "laugh") {
        g.fillStyle = "#e86e78";
        g.beginPath();
        g.ellipse(cx + 4, my + ry * 0.65, rx * 0.45, ry * 0.35, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 9;
      g.beginPath();
      g.ellipse(cx, my - 4, rx, ry, 0, 0, Math.PI);
      g.closePath();
      g.stroke();
    } else if (expr === "smile" || expr === "relief") {
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 11;
      g.beginPath();
      g.arc(cx, my - 12, 24, 0.16 * Math.PI, 0.84 * Math.PI);
      g.stroke();
    } else if (expr === "smug") {
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 11;
      g.beginPath();
      g.arc(cx + 6, my - 10, 22, 0.08 * Math.PI, 0.68 * Math.PI);
      g.stroke();
    } else if (expr === "stern" || expr === "angry") {
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 11;
      g.beginPath();
      g.arc(cx, my + 16, 20, Math.PI * 1.16, Math.PI * 1.84);
      g.stroke();
    } else if (expr === "nervous") {
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 10;
      g.beginPath();
      for (let i = 0; i <= 12; i++) {
        const px = cx - 26 + (52 * i) / 12;
        const py = my + Math.sin(i * 1.55) * 6.5;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    } else if (expr === "pained") {
      g.fillStyle = "#ffffff";
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 9;
      g.fillRect(cx - 32, my - 11, 64, 22);
      g.strokeRect(cx - 32, my - 11, 64, 22);
      for (const dx of [-14, 0, 14]) strokeLine(cx + dx, my - 11, cx + dx, my + 11, 4.5);
    } else {
      // Iconic compact tilted dash mouth
      strokeLine(cx - 17, my + 2, cx + 17, my - 4, 11);
    }

    // --- BOLD 2D SWEAT DROP OVERLAY ---
    if (sweat || expr === "nervous") {
      const sx = exR + 68;
      const sy = ey - 32;
      g.fillStyle = "#62c8ff";
      g.strokeStyle = CHAR_INK;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(sx, sy - 26);
      g.bezierCurveTo(sx + 20, sy + 2, sx + 22, sy + 26, sx, sy + 26);
      g.bezierCurveTo(sx - 22, sy + 26, sx - 20, sy + 2, sx, sy - 26);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = "#e8f8ff";
      g.beginPath();
      g.ellipse(sx - 5, sy + 6, 4.5, 8.5, -0.25, 0, Math.PI * 2);
      g.fill();
    }

    this.faceTex.needsUpdate = true;
  }

  private updateTube(mesh: THREE.Mesh, a: THREE.Vector3, mid: THREE.Vector3, b: THREE.Vector3, radius: number) {
    mesh.geometry.dispose();
    const curve = new THREE.CatmullRomCurve3([a, mid, b]);
    mesh.geometry = new THREE.TubeGeometry(curve, 12, radius, 8, false);
  }

  pose(p: RigPose) {
    this.root.visible = true;
    this.root.position.set(...p.pos);
    this.root.rotation.set(0, p.yaw ?? 0, 0);

    const seated = p.mode === "seated";
    const wph = p.walkPhase ?? 0;
    const bob = seated ? 0 : Math.abs(Math.sin(wph * Math.PI * 2)) * 0.035;

    this.torsoPivot.position.set(0, (seated ? 0.24 : 0.46) + bob, 0);
    this.torsoPivot.rotation.set(p.lean ?? (seated ? 0.04 : 0), 0, p.tilt ?? 0);
    this.headPivot.rotation.set(p.headPitch ?? 0, p.headYaw ?? 0, p.headRoll ?? 0);
    this.root.updateMatrixWorld(true);

    this.redrawFace(
      p.expr ?? "neutral",
      p.lookX ?? 0,
      p.lookY ?? 0,
      p.blink ?? 0,
      p.mouthOpen ?? 0,
      Boolean(p.sweat)
    );

    _invMat.copy(this.root.matrixWorld).invert();
    const toLocal = (w: [number, number, number]) => _tmpV.set(w[0], w[1], w[2]).applyMatrix4(_invMat).clone();

    // Shoulder anchors follow torso lean cleanly
    const shY = this.torsoPivot.position.y + 0.36;
    const shZ = Math.sin(this.torsoPivot.rotation.x) * 0.34;
    const shL = new THREE.Vector3(-0.185, shY, shZ);
    const shR = new THREE.Vector3(0.185, shY, shZ);

    const armSw = seated ? 0 : Math.sin(wph * Math.PI * 2) * 0.18;
    const hL = p.handLWorld
      ? toLocal(p.handLWorld)
      : p.handL
      ? new THREE.Vector3(...p.handL)
      : seated
      ? new THREE.Vector3(-0.19, shY - 0.06, 0.38)
      : new THREE.Vector3(-0.24, shY - 0.34, armSw);

    const hR = p.handRWorld
      ? toLocal(p.handRWorld)
      : p.handR
      ? new THREE.Vector3(...p.handR)
      : seated
      ? new THREE.Vector3(0.19, shY - 0.06, 0.38)
      : new THREE.Vector3(0.24, shY - 0.34, -armSw);

    const elL = shL.clone().lerp(hL, 0.52).add(new THREE.Vector3(-0.08, -0.07, seated ? -0.03 : -0.04));
    const elR = shR.clone().lerp(hR, 0.52).add(new THREE.Vector3(0.08, -0.07, seated ? -0.03 : -0.04));

    this.updateTube(this.armL, shL, elL, hL, this.limbR);
    this.updateTube(this.armR, shR, elR, hR, this.limbR);
    this.handDotL.position.copy(hL);
    this.handDotR.position.copy(hR);

    // Legs & feet
    const hipY = this.torsoPivot.position.y + 0.06;
    const hipL = new THREE.Vector3(-0.085, hipY, 0);
    const hipR = new THREE.Vector3(0.085, hipY, 0);
    const legSw = seated ? 0 : Math.sin(wph * Math.PI * 2) * 0.22;
    const liftL = seated ? 0 : Math.max(0, Math.cos(wph * Math.PI * 2)) * 0.08;
    const liftR = seated ? 0 : Math.max(0, -Math.cos(wph * Math.PI * 2)) * 0.08;

    const fL = p.footL
      ? new THREE.Vector3(...p.footL)
      : seated
      ? new THREE.Vector3(-0.11, -0.18, 0.44)
      : new THREE.Vector3(-0.10, 0.025 + liftL, -legSw);
    const fR = p.footR
      ? new THREE.Vector3(...p.footR)
      : seated
      ? new THREE.Vector3(0.11, -0.18, 0.44)
      : new THREE.Vector3(0.10, 0.025 + liftR, legSw);

    const knL = seated
      ? new THREE.Vector3(-0.105, hipY - 0.02, 0.28)
      : hipL.clone().lerp(fL, 0.5).add(new THREE.Vector3(0, 0.02, 0.06));
    const knR = seated
      ? new THREE.Vector3(0.105, hipY - 0.02, 0.28)
      : hipR.clone().lerp(fR, 0.5).add(new THREE.Vector3(0, 0.02, 0.06));

    this.updateTube(this.legL, hipL, knL, fL, this.limbR * 1.04);
    this.updateTube(this.legR, hipR, knR, fR, this.limbR * 1.04);
    this.footLMesh.position.copy(fL).add(new THREE.Vector3(0, 0, 0.036));
    this.footRMesh.position.copy(fR).add(new THREE.Vector3(0, 0, 0.036));

    if (this.propGroup) {
      const anchor = this.propSide === "L" ? hL : hR;
      this.propGroup.position.copy(anchor).add(new THREE.Vector3(this.propSide === "L" ? -0.02 : 0.02, 0.05, 0.03));
      this.propGroup.rotation.set(-0.22, this.propSide === "L" ? 0.25 : -0.25, 0);
    }

    this.root.updateMatrixWorld(true);
  }

  handWorld(side: "L" | "R", out = new THREE.Vector3()): THREE.Vector3 {
    return (side === "L" ? this.handDotL : this.handDotR).getWorldPosition(out);
  }

  dispose() {
    this.faceTex.dispose();
    this.armL.geometry.dispose();
    this.armR.geometry.dispose();
    this.legL.geometry.dispose();
    this.legR.geometry.dispose();
  }
}
