// Bespoke procedural 3D assets & Canvas2D HD textures for "The Ancient Computer Found Underwater" (Antikythera Mechanism):
//   - buildSpurGear / buildAntikytheraDevice (encrusted lump, cracked-open stone, 30-gear cutaway, X-ray hologram)
//   - buildGreekDivingBoat (clearcoat wooden wheelhouse with reflective diagonal-streak glass, helm, chart table)
//   - attachDivingHelmet (translucent reflective copper/glass deep-sea helmet around HeroRig25D white oval head)
//   - buildSeafloorWreck (caustic sand, broken Roman ship hull ribs, amphorae, sunken marble/bronze statues, bubbles, sun shafts)
//   - buildDuskDeckScene (planked ship deck, glowing HDR brass lanterns, marble statue sling, scrap crate, Aegean sunset sea)
//   - buildMuseumWorkshop (1902 Athens curator desk, arched moonlit window, glowing banker's lamp, calipers, magnifier)
//   - buildXrayLabScene (CT-scanner gantry, sweeping cyan X-ray sheet, diagnostic monitor, holographic moon/eclipse/Olympiad rings)
//   - buildCosmosAbyssScene (quiet seabed + glowing floating pocket-cosmos orrery)
import * as THREE from "three";
import { NOINK } from "./ink";
import { makeWindshieldGlassTex } from "./vehicles";
import { addOutlineHull, CHAR_INK, HeroRig25D, makeCelCharMat } from "./rig25d";
import { buildDeskFlipCalendar, buildFramedPhoto, buildInstancedGrass } from "./env_props";

function makeRng(seed: number) {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const _texCache = new Map<string, THREE.CanvasTexture>();
function mkTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture {
  const c = _texCache.get(key);
  if (c) return c;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  _texCache.set(key, t);
  return t;
}

// ---------------- 1. Procedural Bronze Spur Gears & Antikythera Mechanism ----------------

export function buildSpurGear(opts: {
  radius: number;
  teeth?: number;
  thickness?: number;
  spokes?: number;
  color?: string;
  emissive?: string;
  emissiveIntensity?: number;
  metalness?: number;
  roughness?: number;
  wireframe?: boolean;
  xray?: boolean;
  outlined?: boolean;
}): THREE.Group {
  const {
    radius,
    teeth = Math.max(12, Math.round(radius * 44)),
    thickness = 0.022,
    spokes = 4,
    color = "#d49b3c",
    emissive = "#000000",
    emissiveIntensity = 0,
    metalness = 0.86,
    roughness = 0.24,
    wireframe = false,
    xray = false,
    outlined = false,
  } = opts;

  const g = new THREE.Group();
  const toothH = Math.min(0.032, Math.max(0.012, radius * 0.14));
  const rRoot = radius - toothH * 0.55;
  const rTip = radius + toothH * 0.45;
  const shape = new THREE.Shape();

  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const a1 = ((i + 0.22) / teeth) * Math.PI * 2;
    const a2 = ((i + 0.50) / teeth) * Math.PI * 2;
    const a3 = ((i + 0.78) / teeth) * Math.PI * 2;
    if (i === 0) shape.moveTo(Math.cos(a0) * rRoot, Math.sin(a0) * rRoot);
    else shape.lineTo(Math.cos(a0) * rRoot, Math.sin(a0) * rRoot);
    shape.lineTo(Math.cos(a1) * rRoot, Math.sin(a1) * rRoot);
    shape.lineTo(Math.cos(a2) * rTip, Math.sin(a2) * rTip);
    shape.lineTo(Math.cos(a3) * rRoot, Math.sin(a3) * rRoot);
  }
  shape.closePath();

  // Cutout spoked windows on larger gears (authentic Antikythera crossed spokes!)
  if (spokes > 0 && radius > 0.085) {
    const rIn = radius * 0.26;
    const rOut = radius * 0.70;
    const gapAng = 0.26;
    for (let s = 0; s < spokes; s++) {
      const sa0 = (s / spokes) * Math.PI * 2 + gapAng;
      const sa1 = ((s + 1) / spokes) * Math.PI * 2 - gapAng;
      if (sa1 <= sa0) continue;
      const hole = new THREE.Path();
      hole.absarc(0, 0, rOut, sa0, sa1, false);
      hole.absarc(0, 0, rIn, sa1, sa0, true);
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: Math.min(0.004, thickness * 0.18),
    bevelSize: Math.min(0.003, radius * 0.025),
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -thickness * 0.5);

  const mat = xray
    ? new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(1.22),
        transparent: true,
        opacity: wireframe ? 0.62 : 0.44,
        wireframe,
        depthWrite: false,
        toneMapped: false,
      })
    : new THREE.MeshStandardMaterial({
        color,
        metalness,
        roughness,
        emissive,
        emissiveIntensity,
        envMapIntensity: 1.5,
      });

  const gearMesh = new THREE.Mesh(geo, mat);
  gearMesh.castShadow = !xray;
  gearMesh.receiveShadow = !xray;
  if (xray) gearMesh.layers.set(NOINK);
  if (outlined) addOutlineHull(gearMesh, 0.0045, CHAR_INK, true);
  g.add(gearMesh);

  // Raised center axle pin
  const axle = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.11, radius * 0.11, thickness * 1.9, 14).rotateX(Math.PI / 2),
    xray
      ? mat
      : new THREE.MeshStandardMaterial({ color: "#e5bc66", metalness: 0.9, roughness: 0.2 })
  );
  if (xray) axle.layers.set(NOINK);
  g.add(axle);

  return g;
}

function makeZodiacDialTex(): THREE.CanvasTexture {
  return mkTex("antikythera_front_dial", 512, 512, (g) => {
    g.fillStyle = "#4d381d";
    g.fillRect(0, 0, 512, 512);
    const cx = 256, cy = 256;
    const gr = g.createRadialGradient(cx, cy, 20, cx, cy, 252);
    gr.addColorStop(0, "#b8873d");
    gr.addColorStop(0.6, "#8c652a");
    gr.addColorStop(1, "#3b2c18");
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, 248, 0, Math.PI * 2);
    g.fill();

    // Engraved concentric zodiac rings & degree ticks
    for (const [r, w, col] of [
      [238, 4, "#f4d284"],
      [204, 3, "#e0b762"],
      [168, 3, "#f4d284"],
      [112, 2.5, "#c99b44"],
      [52, 3, "#f4d284"],
    ] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
    }
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const major = i % 6 === 0;
      const r0 = major ? 168 : 204;
      g.strokeStyle = major ? "#ffe59e" : "#caa152";
      g.lineWidth = major ? 3 : 1.5;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a) * 238, cy + Math.sin(a) * 238);
      g.stroke();
    }
    const glyphs = ["Α", "Τ", "Δ", "Κ", "Λ", "Π", "Ζ", "Σ", "Τ", "Α", "Υ", "Ι"];
    g.fillStyle = "#ffeab0";
    g.font = "900 22px serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      g.fillText(glyphs[i], cx + Math.cos(a) * 186, cy + Math.sin(a) * 186);
    }
  });
}

function makeSpiralDialTex(): THREE.CanvasTexture {
  return mkTex("antikythera_back_dials", 512, 512, (g) => {
    g.fillStyle = "#332615";
    g.fillRect(0, 0, 512, 512);
    const drawSpiral = (cx: number, cy: number, maxR: number, turns: number) => {
      const gr = g.createRadialGradient(cx, cy, 8, cx, cy, maxR);
      gr.addColorStop(0, "#9c7333");
      gr.addColorStop(1, "#543e1e");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, maxR, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#f2ce7e";
      g.lineWidth = 3;
      g.beginPath();
      const steps = turns * 48;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = t * turns * Math.PI * 2;
        const r = 24 + t * (maxR - 30);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        g.strokeStyle = "rgba(255,224,148,0.5)";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24);
        g.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
        g.stroke();
      }
    };
    drawSpiral(256, 138, 114, 5);
    drawSpiral(256, 374, 114, 4);
  });
}

function makePatinaRockTex(): THREE.CanvasTexture {
  return mkTex("verdigris_crust", 512, 512, (g) => {
    g.fillStyle = "#3a6958";
    g.fillRect(0, 0, 512, 512);
    const r = makeRng(441);
    for (let i = 0; i < 420; i++) {
      const x = r() * 512, y = r() * 512;
      const rad = 6 + r() * 34;
      const t = r();
      g.fillStyle =
        t < 0.28 ? "#23423a" : t < 0.56 ? "#4c8a72" : t < 0.80 ? "#77a88f" : t < 0.92 ? "#94997d" : "#a37b43";
      g.beginPath();
      g.ellipse(x, y, rad, rad * (0.6 + r() * 0.6), r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    // Barnacle calcium speckles
    for (let i = 0; i < 180; i++) {
      g.fillStyle = "rgba(225, 232, 214, 0.45)";
      g.beginPath();
      g.arc(r() * 512, r() * 512, 2 + r() * 5, 0, Math.PI * 2);
      g.fill();
    }
  });
}

export type AntikytheraMode = "encrusted" | "cracked_open" | "cutaway_working" | "xray_hologram";

export type AntikytheraHandle = {
  group: THREE.Group;
  update: (frame: number, explode?: number) => void;
};

export function buildAntikytheraDevice(opts: {
  mode: AntikytheraMode;
  scale?: number;
  outlined?: boolean;
}): AntikytheraHandle {
  const { mode, scale = 1.0, outlined = false } = opts;
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const isXray = mode === "xray_hologram";
  const isWorking = mode === "cutaway_working" || isXray;

  const gearList: { grp: THREE.Group; ratio: number; baseZ: number; explodeZ: number }[] = [];
  const pointers: { grp: THREE.Group; ratio: number }[] = [];
  let crankPivot: THREE.Group | null = null;
  let upperRockHalf: THREE.Group | null = null;

  const woodMat = new THREE.MeshStandardMaterial({
    color: "#5c3b22",
    roughness: 0.72,
    metalness: 0.06,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: "#c99038",
    metalness: 0.85,
    roughness: 0.25,
    envMapIntensity: 1.45,
  });

  if (mode === "encrusted" || mode === "cracked_open") {
    // Sculpted irregular limestone/verdigris calcified sea lump with partially embedded bronze gears!
    const rockTex = makePatinaRockTex();
    const rockMat = new THREE.MeshStandardMaterial({
      map: rockTex,
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true,
    });
    const r = makeRng(712);

    const makeRockBlob = (rx: number, ry: number, rz: number, seedOffset: number) => {
      const geo = new THREE.IcosahedronGeometry(1, 2);
      const pos = geo.attributes.position;
      const rr = makeRng(seedOffset);
      const bumps: [number, number, number, number][] = Array.from({ length: 10 }, () => [
        rr() * 2 - 1,
        rr() * 2 - 1,
        rr() * 2 - 1,
        0.12 + rr() * 0.22,
      ]);
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        let disp = 1.0;
        for (const [bx, by, bz, amp] of bumps) {
          const d = Math.hypot(vx - bx, vy - by, vz - bz);
          disp += amp * Math.exp(-d * d * 2.2);
        }
        pos.setXYZ(i, vx * rx * disp, vy * ry * disp, vz * rz * disp);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, rockMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    const baseHalf = new THREE.Group();
    const botSlab = makeRockBlob(0.24, mode === "cracked_open" ? 0.052 : 0.085, 0.30, 101);
    botSlab.position.set(0, mode === "cracked_open" ? 0.025 : 0.04, 0);
    baseHalf.add(botSlab);
    // Barnacle coral bumps
    for (let i = 0; i < 7; i++) {
      const b = makeRockBlob(0.055, 0.032, 0.055, 200 + i);
      b.position.set((r() - 0.5) * 0.32, mode === "cracked_open" ? 0.06 : 0.09, (r() - 0.5) * 0.36);
      baseHalf.add(b);
    }
    root.add(baseHalf);

    // Embedded corroded bronze gear cluster visible inside crack / on top!
    const gearCluster = new THREE.Group();
    gearCluster.rotation.x = Math.PI / 2;
    gearCluster.position.set(0, 0.112, 0);
    root.add(gearCluster);

    const gearColor = mode === "cracked_open" ? "#e4ab45" : "#4f866b";
    const g1 = buildSpurGear({
      radius: 0.13,
      teeth: 32,
      thickness: 0.018,
      spokes: 4,
      color: gearColor,
      roughness: mode === "cracked_open" ? 0.24 : 0.68,
      metalness: mode === "cracked_open" ? 0.88 : 0.35,
      emissive: mode === "cracked_open" ? "#7a4408" : "#000000",
      emissiveIntensity: mode === "cracked_open" ? 0.45 : 0,
      outlined,
    });
    g1.position.set(-0.02, 0.02, 0.0);
    gearCluster.add(g1);
    gearList.push({ grp: g1, ratio: 1.0, baseZ: 0.0, explodeZ: 0.0 });

    const g2 = buildSpurGear({
      radius: 0.078,
      teeth: 20,
      thickness: 0.016,
      spokes: 3,
      color: mode === "cracked_open" ? "#f0c259" : "#487b64",
      roughness: mode === "cracked_open" ? 0.22 : 0.72,
      metalness: mode === "cracked_open" ? 0.90 : 0.30,
      emissive: mode === "cracked_open" ? "#8a4e0c" : "#000000",
      emissiveIntensity: mode === "cracked_open" ? 0.50 : 0,
      outlined,
    });
    g2.position.set(0.11, -0.09, -0.015);
    gearCluster.add(g2);
    gearList.push({ grp: g2, ratio: -1.6, baseZ: -0.015, explodeZ: -0.015 });

    const g3 = buildSpurGear({
      radius: 0.055,
      teeth: 16,
      thickness: 0.015,
      spokes: 0,
      color: mode === "cracked_open" ? "#dca03a" : "#3f705c",
      roughness: mode === "cracked_open" ? 0.25 : 0.75,
      metalness: mode === "cracked_open" ? 0.88 : 0.28,
      outlined,
    });
    g3.position.set(-0.12, -0.10, -0.012);
    gearCluster.add(g3);
    gearList.push({ grp: g3, ratio: 2.1, baseZ: -0.012, explodeZ: -0.012 });

    // Top encrustation rock cap (lifts/splits open in cracked_open mode!)
    upperRockHalf = new THREE.Group();
    const topRock = makeRockBlob(0.15, 0.048, 0.18, 303);
    topRock.position.set(0.01, 0.09, 0.02);
    upperRockHalf.add(topRock);
    if (mode === "cracked_open") {
      upperRockHalf.position.set(-0.24, 0.02, -0.16);
      upperRockHalf.rotation.set(0.24, -0.35, 0.62);
    }
    root.add(upperRockHalf);
  }

  if (isWorking) {
    // Authentic shoebox-sized oak/bronze Antikythera frame + cutaway 30-gear astronomical clockwork!
    const W = 0.56, H = 0.84, D = 0.20;
    const frameGrp = new THREE.Group();

    // Open perimeter wooden rails (hollow center so gears gleam cleanly inside!)
    if (!isXray) {
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.045, H, D), woodMat);
      sideL.position.x = -W / 2;
      const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.045, H, D), woodMat);
      sideR.position.x = W / 2;
      const barTop = new THREE.Mesh(new THREE.BoxGeometry(W + 0.045, 0.045, D), woodMat);
      barTop.position.y = H / 2;
      const barBot = new THREE.Mesh(new THREE.BoxGeometry(W + 0.045, 0.045, D), woodMat);
      barBot.position.y = -H / 2;
      frameGrp.add(sideL, sideR, barTop, barBot);
      for (const m of [sideL, sideR, barTop, barBot]) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
      // Bronze corner clasps
      for (const sx of [-1, 1] as const) {
        for (const sy of [-1, 1] as const) {
          const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, D + 0.02), bronzeMat);
          clasp.position.set(sx * (W / 2 - 0.01), sy * (H / 2 - 0.01), 0);
          frameGrp.add(clasp);
        }
      }
    } else {
      // Glowing cyan wireframe case outline in X-ray mode
      const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D));
      const boxWire = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: new THREE.Color(0.35, 1.8, 2.4), toneMapped: false })
      );
      boxWire.layers.set(NOINK);
      frameGrp.add(boxWire);
    }
    root.add(frameGrp);

    // Side Hand Crank (spins main gear!)
    crankPivot = new THREE.Group();
    crankPivot.position.set(W / 2 + 0.025, 0.04, 0);
    const crankShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.14, 12).rotateZ(Math.PI / 2),
      isXray ? new THREE.MeshBasicMaterial({ color: "#4de8ff", toneMapped: false }) : bronzeMat
    );
    crankShaft.position.x = 0.06;
    const crankArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.18, 0.026),
      isXray ? new THREE.MeshBasicMaterial({ color: "#4de8ff", toneMapped: false }) : bronzeMat
    );
    crankArm.position.set(0.125, -0.08, 0);
    const crankHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.020, 0.020, 0.10, 12).rotateZ(Math.PI / 2),
      isXray ? new THREE.MeshBasicMaterial({ color: "#ffd866", toneMapped: false }) : woodMat
    );
    crankHandle.position.set(0.18, -0.16, 0);
    crankPivot.add(crankShaft, crankArm, crankHandle);
    if (isXray) crankPivot.traverse((o) => o.layers.set(NOINK));
    root.add(crankPivot);

    // Front Zodiac Dial Plate (translucent/open ring in cutaway so internal gears stay visible!)
    const frontDialRing = new THREE.Group();
    frontDialRing.position.set(0, 0.05, D * 0.58);
    const dialFace = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.24, 36),
      isXray
        ? new THREE.MeshBasicMaterial({
            color: new THREE.Color(0.4, 1.65, 2.2),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.72,
            toneMapped: false,
          })
        : new THREE.MeshStandardMaterial({
            map: makeZodiacDialTex(),
            metalness: 0.55,
            roughness: 0.35,
            side: THREE.DoubleSide,
          })
    );
    if (isXray) dialFace.layers.set(NOINK);
    frontDialRing.add(dialFace);

    // Rotating Sun & Moon pointers on front dial
    for (const [len, col, ratio] of [
      [0.21, "#ffe066", 1.0],
      [0.17, "#9ce8ff", -2.4],
    ] as const) {
      const pGrp = new THREE.Group();
      pGrp.position.z = 0.015;
      const needle = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, len, 0.008),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(isXray ? 2.2 : 1.3), toneMapped: !isXray })
      );
      needle.position.y = len * 0.42;
      needle.layers.set(NOINK);
      pGrp.add(needle);
      frontDialRing.add(pGrp);
      pointers.push({ grp: pGrp, ratio });
    }
    root.add(frontDialRing);

    // Back Metonic + Saros Spiral Dial Plate (recessed behind gear train)
    const backPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 0.92, H * 0.92),
      isXray
        ? new THREE.MeshBasicMaterial({
            map: makeSpiralDialTex(),
            color: new THREE.Color(0.35, 1.35, 1.85),
            transparent: true,
            opacity: 0.48,
            side: THREE.DoubleSide,
            toneMapped: false,
          })
        : new THREE.MeshStandardMaterial({
            map: makeSpiralDialTex(),
            metalness: 0.45,
            roughness: 0.42,
            side: THREE.DoubleSide,
          })
    );
    backPlate.position.z = -D * 0.52;
    if (isXray) backPlate.layers.set(NOINK);
    root.add(backPlate);

    // 24+ Layered Interlocking Spur Gears across 3 depth planes (visualizes "thirty clockwork wheels"!)
    const specs: [number, number, number, number, number, number, number, string][] = [
      // [x, y, z, radius, teeth, spokes, ratio, color]
      [0.0, 0.04, 0.00, 0.21, 48, 4, 1.0, "#df9f34"], // Main Drive Wheel b1
      [0.14, 0.24, 0.028, 0.095, 22, 4, -2.18, "#f0b94a"],
      [-0.14, 0.24, 0.025, 0.092, 20, 3, -2.4, "#c98b2d"],
      [0.0, -0.21, 0.022, 0.115, 28, 4, -1.71, "#e8ae41"],
      [-0.16, -0.05, 0.030, 0.082, 18, 3, 2.66, "#d49435"],
      [0.17, -0.06, 0.032, 0.076, 18, 3, -2.66, "#f4c45a"],
      [0.0, 0.29, -0.025, 0.11, 26, 4, 1.85, "#c6852a"],
      [-0.12, -0.28, -0.028, 0.088, 22, 3, 2.18, "#dca03a"],
      [0.13, -0.29, -0.030, 0.084, 20, 3, -2.4, "#ecc054"],
      [0.05, 0.12, 0.055, 0.072, 18, 3, -3.1, "#f6cc68"],
      [-0.07, 0.11, 0.058, 0.066, 16, 0, 3.5, "#d89938"],
      [0.06, -0.09, 0.056, 0.068, 16, 0, 2.9, "#e5ac44"],
      [-0.08, -0.11, -0.052, 0.074, 18, 3, -2.7, "#c98b30"],
      [0.09, 0.21, -0.055, 0.062, 15, 0, 3.3, "#e9b54c"],
      [-0.15, 0.14, -0.055, 0.058, 14, 0, -3.8, "#d49234"],
      [0.15, 0.12, -0.058, 0.054, 14, 0, 4.1, "#f2c35c"],
      [0.0, 0.04, 0.078, 0.052, 14, 0, -4.4, "#ffe082"], // Pin-and-slot epicyclic lunar gear
      [-0.04, -0.20, 0.062, 0.050, 12, 0, 4.8, "#e3a73e"],
      [0.05, -0.22, -0.060, 0.055, 14, 0, -4.2, "#cc8e2e"],
      [-0.16, -0.20, 0.046, 0.050, 12, 0, 4.9, "#f1c25a"],
      [0.17, -0.20, 0.046, 0.048, 12, 0, -5.1, "#d99834"],
      [0.0, 0.36, 0.044, 0.056, 14, 0, -3.7, "#eab248"],
      [-0.09, 0.34, -0.044, 0.048, 12, 0, 4.5, "#cf8f30"],
      [0.10, 0.34, 0.010, 0.046, 12, 0, 4.6, "#f5ca64"],
    ];

    specs.forEach(([gx, gy, gz, rad, teeth, spk, ratio, col], idx) => {
      const gear = buildSpurGear({
        radius: rad,
        teeth,
        thickness: 0.017,
        spokes: spk,
        color: isXray ? (idx % 3 === 0 ? "#ffd866" : "#4fe8ff") : col,
        xray: isXray,
        wireframe: isXray && idx % 2 === 1,
        outlined: outlined && idx < 8,
      });
      gear.position.set(gx, gy, gz);
      root.add(gear);
      gearList.push({
        grp: gear,
        ratio,
        baseZ: gz,
        explodeZ: gz * 2.1,
      });
    });
  }

  return {
    group: root,
    update: (frame: number, explode = 0) => {
      const ang = frame * 0.032;
      for (const item of gearList) {
        if (mode === "encrusted") {
          item.grp.rotation.z = 0;
        } else if (mode === "cracked_open") {
          item.grp.rotation.z = frame * 0.015 * item.ratio;
        } else {
          item.grp.rotation.z = ang * item.ratio;
          item.grp.position.z = item.baseZ + (item.explodeZ - item.baseZ) * explode;
        }
      }
      for (const p of pointers) {
        p.grp.rotation.z = ang * p.ratio;
      }
      if (crankPivot) {
        crankPivot.rotation.x = ang * 1.4;
      }
    },
  };
}

// ---------------- 2. Clearcoat Greek Sponge-Diving Boat + Reflective Cabin Glass ----------------

export type BoatHandle = {
  group: THREE.Group;
  driverSeatPos: [number, number, number];
  passSeatPos: [number, number, number];
  helmGripL: [number, number, number];
  helmGripR: [number, number, number];
  helmWheel: THREE.Group;
  setRock: (frame: number) => void;
};

function makeBoatNameTex(text: string): THREE.CanvasTexture {
  return mkTex(`boat_name_${text}`, 512, 128, (g) => {
    g.fillStyle = "#16468c";
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = "#f2c852";
    g.lineWidth = 8;
    g.strokeRect(8, 8, 496, 112);
    g.fillStyle = "#ffffff";
    g.font = "900 44px 'DejaVu Sans', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 256, 66);
  });
}

function makeSeaChartTex(): THREE.CanvasTexture {
  return mkTex("aegean_chart", 256, 256, (g) => {
    g.fillStyle = "#efe0b9";
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "#917045";
    g.lineWidth = 4;
    g.strokeRect(8, 8, 240, 240);
    // Stylized Aegean island coast & dashed route
    g.fillStyle = "#c8b382";
    g.beginPath();
    g.ellipse(82, 92, 40, 28, 0.3, 0, Math.PI * 2);
    g.ellipse(178, 174, 34, 22, -0.4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#c6382b";
    g.lineWidth = 4;
    g.setLineDash([8, 6]);
    g.beginPath();
    g.moveTo(40, 200);
    g.quadraticCurveTo(120, 145, 162, 110);
    g.stroke();
    g.setLineDash([]);
    // Red X wreck mark
    g.strokeStyle = "#d42020";
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(150, 98); g.lineTo(174, 122);
    g.moveTo(174, 98); g.lineTo(150, 122);
    g.stroke();
    g.fillStyle = "#3a2e20";
    g.font = "900 22px sans-serif";
    g.textAlign = "center";
    g.fillText("ANTIKYTHERA", 128, 42);
  });
}

export function buildGreekDivingBoat(): BoatHandle {
  const root = new THREE.Group();

  const hullWhiteMat = new THREE.MeshPhysicalMaterial({
    color: "#f4f6fa",
    metalness: 0.12,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.45,
  });
  const cobaltMat = new THREE.MeshPhysicalMaterial({
    color: "#1557b8",
    metalness: 0.18,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.45,
  });
  const redStripeMat = new THREE.MeshPhysicalMaterial({
    color: "#d62d2d",
    clearcoat: 0.9,
    roughness: 0.2,
  });
  const teakMat = new THREE.MeshStandardMaterial({ color: "#8c5c34", roughness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: "#e0ad42", metalness: 0.88, roughness: 0.2, envMapIntensity: 1.4 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: "#1c222e", roughness: 0.45, metalness: 0.3 });

  // Boat hull (+Z forward bow)
  const hullGeo = new THREE.BoxGeometry(2.36, 0.92, 4.9);
  const hp = hullGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const z = hp.getZ(i);
    const y = hp.getY(i);
    if (z > 0.8) {
      const taper = Math.max(0.18, 1.0 - (z - 0.8) / 1.85);
      hp.setX(i, hp.getX(i) * taper);
    }
    if (y < 0) hp.setX(i, hp.getX(i) * 0.80);
  }
  hullGeo.computeVertexNormals();
  const hull = new THREE.Mesh(hullGeo, hullWhiteMat);
  hull.position.set(0, 0.36, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  root.add(hull);

  // Cobalt blue gunwale trim & red waterline stripe
  const trimGeo = new THREE.BoxGeometry(2.44, 0.22, 4.96);
  const tp = trimGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const z = tp.getZ(i);
    if (z > 0.8) tp.setX(i, tp.getX(i) * Math.max(0.20, 1.0 - (z - 0.8) / 1.85));
  }
  trimGeo.computeVertexNormals();
  const gunwale = new THREE.Mesh(trimGeo, cobaltMat);
  gunwale.position.set(0, 0.82, 0);
  gunwale.castShadow = true;
  root.add(gunwale);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.40, 0.11, 3.6), redStripeMat);
  stripe.position.set(0, 0.16, -0.35);
  root.add(stripe);

  // Teak main deck + forward console
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.08, 4.3), teakMat);
  deck.position.set(0, 0.82, -0.15);
  deck.receiveShadow = true;
  root.add(deck);

  // Readable Nameboard on bow starboard/port
  const nameMat = new THREE.MeshBasicMaterial({ map: makeBoatNameTex("SYMI  1901") });
  for (const s of [-1, 1] as const) {
    const nb = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.24), nameMat);
    nb.position.set(s * 1.19, 0.56, 0.15);
    nb.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    nb.layers.set(NOINK);
    root.add(nb);
  }

  // Open-air Wheelhouse Cabin (pillars + glossy cobalt roof + diagonal-reflection glass!)
  const cabFloorY = 0.86;
  const cabRoofY = 2.08;
  const cabZFront = 0.88;
  const cabZBack = -0.82;
  const cabHalfW = 0.92;

  // Glossy clearcoat cobalt roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.11, 1.88), cobaltMat);
  roof.position.set(0, cabRoofY + 0.05, 0.02);
  roof.castShadow = true;
  roof.receiveShadow = true;
  root.add(roof);

  // White cabin roof rim + radar mast / masthead lantern
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.04, 1.94), hullWhiteMat);
  roofTrim.position.set(0, cabRoofY + 0.11, 0.02);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.72, 10), teakMat);
  mast.position.set(0, cabRoofY + 0.45, -0.25);
  const mastLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.2, 1.1), toneMapped: false })
  );
  mastLight.position.set(0, cabRoofY + 0.82, -0.25);
  mastLight.layers.set(NOINK);
  root.add(roofTrim, mast, mastLight);

  // Lower cabin waist wall + corner A-pillars
  const frontBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.48, 0.16), hullWhiteMat);
  frontBulkhead.position.set(0, cabFloorY + 0.24, cabZFront + 0.08);
  frontBulkhead.castShadow = true;
  root.add(frontBulkhead);

  const addPillar = (a: THREE.Vector3, b: THREE.Vector3) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.075, d.length(), 0.075), hullWhiteMat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = true;
    root.add(m);
  };
  for (const sx of [-1, 1] as const) {
    addPillar(
      new THREE.Vector3(sx * cabHalfW, cabFloorY + 0.46, cabZFront + 0.06),
      new THREE.Vector3(sx * (cabHalfW - 0.06), cabRoofY, cabZFront - 0.16)
    );
    addPillar(
      new THREE.Vector3(sx * cabHalfW, cabFloorY, cabZBack),
      new THREE.Vector3(sx * (cabHalfW - 0.04), cabRoofY, cabZBack)
    );
  }

  // Interior Helm Console + Wooden Spoked Wheel + Brass Compass + Aegean Chart!
  const helmDash = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.34, 0.44), teakMat);
  helmDash.position.set(0, cabFloorY + 0.36, 0.56);
  helmDash.receiveShadow = true;
  root.add(helmDash);

  const binnacle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.14, 14), brassMat);
  binnacle.position.set(0.38, cabFloorY + 0.59, 0.54);
  root.add(binnacle);

  const chart = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.32),
    new THREE.MeshBasicMaterial({ map: makeSeaChartTex() })
  );
  chart.rotation.x = -Math.PI / 2;
  chart.rotation.z = -0.18;
  chart.position.set(-0.36, cabFloorY + 0.538, 0.54);
  chart.layers.set(NOINK);
  root.add(chart);

  // Wooden ship helm wheel at +X driver side
  const helmWheel = new THREE.Group();
  helmWheel.position.set(0.38, cabFloorY + 0.50, 0.34);
  helmWheel.rotation.x = -0.35;
  const hRim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 10, 28), teakMat);
  const hHub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14).rotateX(Math.PI / 2), brassMat);
  helmWheel.add(hRim, hHub);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.44, 8), teakMat);
    sp.rotation.z = a;
    helmWheel.add(sp);
  }
  root.add(helmWheel);

  // Benches for captain & diver
  for (const sx of [0.38, -0.38]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.36, 0.44), darkTrim);
    bench.position.set(sx, cabFloorY + 0.18, -0.18);
    root.add(bench);
  }

  // Shiny Copper Vintage Diving Helmet sitting proudly on the forward deck bow!
  const bowHelmet = new THREE.Group();
  bowHelmet.position.set(-0.56, cabFloorY + 0.16, 1.46);
  bowHelmet.rotation.y = 0.45;
  const copperMat = new THREE.MeshPhysicalMaterial({
    color: "#cc7a38",
    metalness: 0.88,
    roughness: 0.18,
    clearcoat: 0.7,
    envMapIntensity: 1.5,
  });
  const hDome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 14), copperMat);
  const hCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.08, 18), brassMat);
  hCollar.position.y = -0.14;
  const hPort = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.016, 8, 18), brassMat);
  hPort.position.set(0, 0.01, 0.16);
  const hGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.075, 16),
    new THREE.MeshBasicMaterial({ color: "#7ec8e8" })
  );
  hGlass.position.set(0, 0.01, 0.168);
  hGlass.layers.set(NOINK);
  bowHelmet.add(hDome, hCollar, hPort, hGlass);
  root.add(bowHelmet);

  // Coiled mooring rope on bow
  const ropeMat = new THREE.MeshStandardMaterial({ color: "#c2a16b", roughness: 0.9 });
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.16 - i * 0.032, 0.022, 8, 20).rotateX(Math.PI / 2), ropeMat);
    coil.position.set(0.54, cabFloorY + 0.02 + i * 0.02, 1.44);
    root.add(coil);
  }

  // Semi-transparent Reflective Cabin Glass (diagonal sky reflection bands, renderOrder=6, depthWrite=false, NOINK!)
  const wsTex = makeWindshieldGlassTex({
    key: "boat_cabin_glass_day",
    tintRgba: "rgba(110, 190, 250, 0.14)",
    streakRgba: "rgba(255, 255, 255, 0.56)",
    reflectionStrength: 0.78,
  });
  const wsMat = new THREE.MeshBasicMaterial({
    map: wsTex,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const wsDy = cabRoofY - (cabFloorY + 0.46);
  const wsDz = cabZFront + 0.06 - (cabZFront - 0.16);
  const wsLen = Math.hypot(wsDy, wsDz);
  const wsTilt = Math.atan2(wsDz, wsDy);
  const wsMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.78, wsLen), wsMat);
  wsMesh.position.set(0, (cabFloorY + 0.46 + cabRoofY) / 2, cabZFront - 0.05);
  wsMesh.rotation.x = -wsTilt;
  wsMesh.layers.set(NOINK);
  wsMesh.renderOrder = 6;
  root.add(wsMesh);

  for (const s of [-1, 1] as const) {
    const sg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, wsLen * 0.96),
      new THREE.MeshBasicMaterial({
        map: wsTex,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    sg.position.set(s * (cabHalfW - 0.02), (cabFloorY + 0.46 + cabRoofY) / 2, 0.0);
    sg.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    sg.layers.set(NOINK);
    sg.renderOrder = 6;
    root.add(sg);
  }

  return {
    group: root,
    driverSeatPos: [0.38, cabFloorY + 0.22, -0.14],
    passSeatPos: [-0.38, cabFloorY + 0.22, -0.14],
    helmGripL: [0.54, cabFloorY + 0.56, 0.32],
    helmGripR: [0.22, cabFloorY + 0.56, 0.32],
    helmWheel,
    setRock: (frame: number) => {
      root.position.y = Math.sin(frame * 0.07) * 0.045;
      root.rotation.z = Math.sin(frame * 0.055) * 0.028;
      root.rotation.x = Math.cos(frame * 0.065) * 0.018;
      helmWheel.rotation.z = Math.sin(frame * 0.08) * 0.14;
    },
  };
}

// ---------------- 3. Vintage Brass & Glass Deep-Sea Diving Helmet on HeroRig25D ----------------

export function attachDivingHelmet(rig: HeroRig25D, olK = 1.15) {
  const copperMat = makeCelCharMat({ color: "#c97434", shadeMix: 0.28, rimScale: 1.0 });
  const brassMat = makeCelCharMat({ color: "#e5b646", shadeMix: 0.22, rimScale: 1.0 });

  const g = new THREE.Group();
  g.position.set(0, HeroRig25D.HEAD_RY * 0.94, 0);

  // Brass neck collar & shoulder corselet on torso
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.042, 10, 24).rotateX(Math.PI / 2), brassMat);
  collar.position.set(0, -0.26, 0);
  collar.layers.set(NOINK);
  addOutlineHull(collar, 0.011 * olK);
  g.add(collar);

  // Open-front copper diving helmet dome arching around back & top of white oval head (opening centered at +Z, phi = PI/2!)
  const shellGeo = new THREE.SphereGeometry(0.42, 28, 18, Math.PI * 0.76, Math.PI * 1.48, 0, Math.PI * 0.72);
  const shell = new THREE.Mesh(shellGeo, copperMat);
  shell.layers.set(NOINK);
  addOutlineHull(shell, 0.014 * olK);
  g.add(shell);

  // Front circular brass viewport bezel around the white face
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.032, 10, 28), brassMat);
  bezel.position.set(0, 0.01, 0.24);
  bezel.layers.set(NOINK);
  addOutlineHull(bezel, 0.009 * olK);
  g.add(bezel);

  // Protective slim brass grille crossbars (thin so eyes & expression remain 100% readable!)
  for (const ang of [0, Math.PI / 2]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.60, 6), brassMat);
    bar.position.set(0, 0.01, 0.35);
    bar.rotation.z = ang;
    bar.layers.set(NOINK);
    g.add(bar);
  }

  // Curved reflective glass faceplate right in front of the white face (NOINK, renderOrder=6, depthWrite=false)
  const glassTex = makeWindshieldGlassTex({
    key: "dive_helmet_glass",
    tintRgba: "rgba(98, 206, 242, 0.12)",
    streakRgba: "rgba(255, 255, 255, 0.58)",
    reflectionStrength: 0.72,
  });
  const faceplate = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 22, 16, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.24, Math.PI * 0.52),
    new THREE.MeshBasicMaterial({
      map: glassTex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.FrontSide,
    })
  );
  faceplate.position.set(0, 0.01, 0.05);
  faceplate.layers.set(NOINK);
  faceplate.renderOrder = 6;
  g.add(faceplate);

  // Top air valve + side port
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.07, 12), brassMat);
  valve.position.set(0.14, 0.38, -0.05);
  valve.layers.set(NOINK);
  addOutlineHull(valve, 0.008 * olK, CHAR_INK, true);
  g.add(valve);

  rig.headPivot.add(g);

  // Lead chest weight & hose anchor on torso
  const weight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), brassMat);
  weight.position.set(0, 0.30, 0.17);
  weight.layers.set(NOINK);
  addOutlineHull(weight, 0.008 * olK, CHAR_INK, true);
  rig.torsoPivot.add(weight);
}

export function buildDiveLantern(): THREE.Group {
  const g = new THREE.Group();
  const housing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.055, 0.18, 14).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#e5a638", metalness: 0.8, roughness: 0.25 })
  );
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.058, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.8, 3.2).multiplyScalar(1.8), toneMapped: false })
  );
  lens.position.z = 0.095;
  lens.layers.set(NOINK);

  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color("#9cf0ff") } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uCol; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float lenFade = pow(smoothstep(0.0, 0.94, vUv.y), 1.6) * smoothstep(1.0, 0.92, vUv.y);
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.5);
        float a = lenFade * edge * 0.28;
        gl_FragColor = vec4(uCol * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 4.6, 18, 1, true), beamMat);
  cone.rotation.x = -Math.PI / 2;
  cone.position.z = 2.4;
  cone.layers.set(NOINK);
  cone.renderOrder = 7;

  g.add(housing, lens, cone);
  return g;
}

// ---------------- 4. Underwater Aegean Seabed, Shipwreck, Amphorae, Statues & Bubbles ----------------

function makeCausticSandTex(): THREE.CanvasTexture {
  return mkTex("aegean_sand_caustic", 512, 512, (g) => {
    g.fillStyle = "#5f7a7c";
    g.fillRect(0, 0, 512, 512);
    const r = makeRng(821);
    for (let i = 0; i < 450; i++) {
      const x = r() * 512, y = r() * 512;
      g.fillStyle = r() < 0.5 ? "rgba(42, 64, 70, 0.35)" : "rgba(128, 168, 170, 0.25)";
      g.beginPath();
      g.ellipse(x, y, 10 + r() * 28, 5 + r() * 14, r() * 0.4, 0, Math.PI * 2);
      g.fill();
    }
    // Delicate underwater caustic light network
    g.strokeStyle = "rgba(165, 240, 255, 0.24)";
    g.lineWidth = 4;
    for (let i = 0; i < 42; i++) {
      const cx = r() * 512, cy = r() * 512;
      g.beginPath();
      g.ellipse(cx, cy, 24 + r() * 44, 18 + r() * 34, r() * Math.PI, 0, Math.PI * 2);
      g.stroke();
    }
  }, true);
}

export type BubbleHandle = { mesh: THREE.InstancedMesh; update: (frame: number) => void };

export function buildUnderwaterBubbles(opts: {
  count?: number;
  center?: [number, number, number];
  spanX?: number;
  spanY?: number;
  spanZ?: number;
} = {}): BubbleHandle {
  const { count = 160, center = [0, 2.2, 0], spanX = 9, spanY = 6.5, spanZ = 9 } = opts;
  const r = makeRng(309);
  const geo = new THREE.SphereGeometry(0.042, 8, 6);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#b8f4ff"),
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.layers.set(NOINK);
  mesh.renderOrder = 8;

  const items = Array.from({ length: count }, () => ({
    x: (r() - 0.5) * spanX,
    y: r() * spanY,
    z: (r() - 0.5) * spanZ,
    sc: 0.45 + r() * 1.15,
    sp: 0.025 + r() * 0.045,
    ph: r() * Math.PI * 2,
  }));
  const d = new THREE.Object3D();
  const update = (frame: number) => {
    for (let i = 0; i < count; i++) {
      const it = items[i];
      const py = (it.y + frame * it.sp) % spanY;
      const wx = it.x + Math.sin(frame * 0.09 + it.ph) * 0.14;
      d.position.set(center[0] + wx, center[1] - spanY * 0.35 + py, center[2] + it.z);
      d.scale.setScalar(it.sc);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { mesh, update };
}

function buildAmphora(scale = 1.0): THREE.Group {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.07, 0.06),
    new THREE.Vector2(0.18, 0.28),
    new THREE.Vector2(0.20, 0.46),
    new THREE.Vector2(0.09, 0.64),
    new THREE.Vector2(0.075, 0.78),
    new THREE.Vector2(0.11, 0.84),
    new THREE.Vector2(0.08, 0.85),
  ];
  const mat = new THREE.MeshStandardMaterial({ color: "#b56947", roughness: 0.85 });
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), mat);
  body.castShadow = true;
  body.receiveShadow = true;
  const g = new THREE.Group();
  g.add(body);
  for (const s of [-1, 1] as const) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.018, 6, 12, Math.PI), mat);
    handle.position.set(s * 0.10, 0.65, 0);
    handle.rotation.z = s * -Math.PI / 2;
    g.add(handle);
  }
  g.scale.setScalar(scale);
  return g;
}

export function buildMarbleStatue(pose: "standing" | "fallen" = "fallen"): THREE.Group {
  const g = new THREE.Group();
  const marble = new THREE.MeshStandardMaterial({ color: "#e8e6de", roughness: 0.62, metalness: 0.04 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.20, 0.56), marble);
  plinth.position.y = 0.10;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.52, 8, 14), marble);
  torso.position.y = 0.58;
  const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.48, 12), marble);
  drape.position.y = 0.36;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), marble);
  head.position.set(0, 1.06, 0.02);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.38, 6, 10), marble);
  armL.position.set(-0.28, 0.76, 0.10);
  armL.rotation.set(-0.6, 0, 0.45);
  const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.42, 6, 10), marble);
  armR.position.set(0.26, 0.88, 0.14);
  armR.rotation.set(-0.9, 0, -0.55);
  for (const m of [plinth, torso, drape, head, armL, armR]) {
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  if (pose === "fallen") {
    g.rotation.set(1.18, 0.35, 0.25);
  }
  return g;
}

export function buildSeafloorWreck(): { group: THREE.Group; bubbles: BubbleHandle; lump: AntikytheraHandle } {
  const grp = new THREE.Group();

  // Sculpted caustic sand floor
  const sandTex = makeCausticSandTex();
  sandTex.repeat.set(6, 6);
  const sandGeo = new THREE.PlaneGeometry(75, 75, 48, 48);
  sandGeo.rotateX(-Math.PI / 2);
  const sp = sandGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), z = sp.getZ(i);
    sp.setY(i, Math.sin(x * 0.24) * 0.22 + Math.cos(z * 0.21) * 0.18 + Math.sin((x + z) * 0.6) * 0.06);
  }
  sandGeo.computeVertexNormals();
  const sand = new THREE.Mesh(sandGeo, new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.92 }));
  sand.receiveShadow = true;
  sand.layers.set(NOINK);
  grp.add(sand);

  // Sunken kelp / seagrass tufts (NOINK)
  grp.add(
    buildInstancedGrass({
      count: 460,
      xRange: [-14, 14],
      zRange: [-14, 14],
      baseColors: ["#295f56", "#37786a", "#1e4b45", "#438a72"],
      scaleRange: [1.1, 2.5],
      y: -0.02,
      seed: 333,
    })
  );

  // Sunken Roman ship hull ribs + broken mast beam
  const timberMat = new THREE.MeshStandardMaterial({ color: "#3d332c", roughness: 0.94 });
  const wreckHull = new THREE.Group();
  wreckHull.position.set(-1.1, -0.1, -2.6);
  wreckHull.rotation.set(0.18, 0.42, -0.22);
  for (let i = 0; i < 9; i++) {
    const z = -2.8 + i * 0.72;
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.11, 8, 16, Math.PI * 0.85),
      timberMat
    );
    rib.rotation.set(0, Math.PI / 2, Math.PI * 1.07);
    rib.position.set(0, 0.45, z);
    rib.castShadow = true;
    wreckHull.add(rib);
  }
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 6.8), timberMat);
  keel.position.set(0, 0.15, 0);
  const brokenMast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.2, 10), timberMat);
  brokenMast.position.set(0.65, 1.0, 0.5);
  brokenMast.rotation.set(0.35, 0.1, -0.82);
  wreckHull.add(keel, brokenMast);
  grp.add(wreckHull);

  // Scattered Roman amphorae
  const ampPositions: [number, number, number, number, number][] = [
    [-2.1, 0.1, -0.6, 0.9, 1.1],
    [-1.6, 0.1, -0.1, 1.15, 0.75],
    [1.65, 0.1, -1.8, 1.0, -0.9],
    [2.15, 0.05, -1.2, 0.85, 1.25],
    [-0.4, 0.05, -2.1, 1.05, 0.45],
  ];
  ampPositions.forEach(([ax, ay, az, asc, arot], idx) => {
    const a = buildAmphora(asc);
    a.position.set(ax, ay, az);
    a.rotation.set(arot, idx * 1.1, idx * 0.5);
    grp.add(a);
  });

  // Sunken marble statue + raised bronze statue arm (faithful to Elias Stadiatis's discovery!)
  const marbleStatue = buildMarbleStatue("fallen");
  marbleStatue.position.set(-0.92, 0.20, 0.58);
  marbleStatue.rotation.set(1.12, 0.72, 0.15);
  grp.add(marbleStatue);

  const bronzeArmMat = new THREE.MeshStandardMaterial({ color: "#4d7864", metalness: 0.65, roughness: 0.42 });
  const armReach = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.55, 6, 12), bronzeArmMat);
  armReach.position.set(-0.22, 0.34, 0.82);
  armReach.rotation.set(0.2, 0, -0.35);
  armReach.castShadow = true;
  grp.add(armReach);

  // Hero green encrusted Antikythera rock sitting beside the statue!
  const lump = buildAntikytheraDevice({ mode: "encrusted", scale: 1.45, outlined: true });
  lump.group.position.set(0.68, 0.08, 0.96);
  lump.group.rotation.y = 0.55;
  grp.add(lump.group);

  // Subtle glowing underwater sun rays slanting down from the surface
  const rayMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#68dcff"),
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  for (const [rx, rz, sc] of [
    [-2.4, -3.5, 1.3],
    [1.8, -4.5, 1.6],
    [0.2, 0.5, 1.1],
  ] as const) {
    const ray = new THREE.Mesh(new THREE.ConeGeometry(2.2 * sc, 16, 14, 1, true), rayMat);
    ray.position.set(rx, 7.5, rz);
    ray.rotation.z = -0.18;
    ray.layers.set(NOINK);
    grp.add(ray);
  }

  const bubbles = buildUnderwaterBubbles({ count: 140, center: [0, 2.5, 0], spanX: 10, spanY: 7, spanZ: 10 });
  (bubbles.mesh.material as THREE.MeshBasicMaterial).opacity = 0.34;
  bubbles.mesh.scale.setScalar(0.65);
  grp.add(bubbles.mesh);

  return { group: grp, bubbles, lump };
}

// ---------------- 5. Sunset Salvage Boat Deck (dusk_purple_gold) ----------------

export function buildDuskDeckScene(): {
  group: THREE.Group;
  tossedLump: AntikytheraHandle;
  cratePos: [number, number, number];
} {
  const grp = new THREE.Group();

  // Wide Aegean sunset ocean plane around deck
  const seaMat = new THREE.MeshPhysicalMaterial({
    color: "#223468",
    roughness: 0.16,
    metalness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.4,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), seaMat);
  sea.position.y = -0.75;
  sea.layers.set(NOINK);
  grp.add(sea);

  // Distant Greek island horizon ridge
  const islMat = new THREE.MeshStandardMaterial({ color: "#2d264f", roughness: 0.95 });
  const isl = new THREE.Mesh(new THREE.ConeGeometry(22, 5.5, 7), islMat);
  isl.scale.set(2.4, 1.0, 0.6);
  isl.position.set(-14, 1.5, 58);
  grp.add(isl);

  // Detailed timber deck platform
  const deckTex = mkTex("deck_planks", 512, 512, (g) => {
    g.fillStyle = "#6e4729";
    g.fillRect(0, 0, 512, 512);
    const r = makeRng(512);
    for (let y = 0; y < 512; y += 42) {
      g.fillStyle = r() < 0.5 ? "#7a5131" : "#643f24";
      g.fillRect(0, y + 2, 512, 38);
      g.fillStyle = "#2b190d";
      g.fillRect(0, y, 512, 3);
    }
  }, true);
  deckTex.repeat.set(3, 4);
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.45, 7.6),
    new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.98, metalness: 0.0, envMapIntensity: 0.15 })
  );
  deck.position.set(0, -0.22, 0);
  deck.receiveShadow = true;
  grp.add(deck);

  // Wooden bulwark rail + stanchions + glowing HDR amber ship lanterns!
  const railMat = new THREE.MeshStandardMaterial({ color: "#4e331e", roughness: 0.75 });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 7.6), railMat);
  rail.position.set(-2.55, 0.85, 0);
  const railR = rail.clone();
  railR.position.x = 2.55;
  grp.add(rail, railR);

  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.68, 0.25).multiplyScalar(1.8), toneMapped: false });
  const brassMat = new THREE.MeshStandardMaterial({ color: "#c99238", metalness: 0.85, roughness: 0.25 });
  for (const lz of [-1.8, 1.4]) {
    for (const sx of [-1, 1] as const) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 0.14), railMat);
      post.position.set(sx * 2.55, 0.55, lz);
      post.castShadow = true;
      grp.add(post);
      if (sx === -1 && lz === 1.4) {
        const mastP = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.95, 0.10), railMat);
        mastP.position.set(sx * 2.55, 1.45, lz);
        const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.15, 10), bulbMat);
        lantern.position.set(sx * 2.40, 1.84, lz);
        lantern.layers.set(NOINK);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.08, 10), brassMat);
        cap.position.set(sx * 2.40, 1.94, lz);
        grp.add(mastP, lantern, cap);
      }
    }
  }

  // Recovered upright marble statue on a wooden pallet (celebrated by crew!)
  const heroStatue = buildMarbleStatue("standing");
  heroStatue.position.set(-0.35, 0.24, 1.75);
  heroStatue.rotation.y = -0.35;
  heroStatue.scale.setScalar(1.22);
  grp.add(heroStatue);

  // Wooden salvage scrap crate in foreground right corner
  const cratePos: [number, number, number] = [1.18, 0.28, -0.35];
  const crateMat = new THREE.MeshStandardMaterial({ color: "#785332", roughness: 0.86 });
  const crateBottom = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.72), crateMat);
  crateBottom.position.set(cratePos[0], 0.04, cratePos[2]);
  grp.add(crateBottom);
  for (const [wx, wz, bw, bd] of [
    [-0.39, 0, 0.07, 0.72],
    [0.39, 0, 0.07, 0.72],
    [0, -0.32, 0.86, 0.07],
    [0, 0.32, 0.86, 0.07],
  ] as const) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.52, bd), crateMat);
    wall.position.set(cratePos[0] + wx, 0.28, cratePos[2] + wz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    grp.add(wall);
  }

  // Encrusted green lump being tossed into the scrap crate!
  const tossedLump = buildAntikytheraDevice({ mode: "encrusted", scale: 0.72, outlined: true });
  tossedLump.group.position.set(cratePos[0], 0.25, cratePos[2]);
  grp.add(tossedLump.group);

  return { group: grp, tossedLump, cratePos };
}

// ---------------- 6. 1902 Athens Museum Workshop (night_warm_spill) ----------------

export function buildMuseumWorkshop(): {
  group: THREE.Group;
  specimen: AntikytheraHandle;
  lampBulbPos: [number, number, number];
} {
  const grp = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#191c28", roughness: 0.7 })
  );
  floor.receiveShadow = true;
  grp.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: "#232a3d", roughness: 0.88 });
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.5, 0.28), wallMat);
  wallL.position.set(-3.4, 2.25, -2.5);
  const wallR = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.5, 0.28), wallMat);
  wallR.position.set(3.4, 2.25, -2.5);
  const wallTop = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.3, 0.28), wallMat);
  wallTop.position.set(0, 3.85, -2.5);
  const wallBot = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.35, 0.28), wallMat);
  wallBot.position.set(0, 0.68, -2.5);
  grp.add(wallL, wallR, wallTop, wallBot);

  // Moonlit museum window panes looking out at deep night sky
  const winPane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.9),
    new THREE.MeshBasicMaterial({ color: "#1e3a6e", transparent: true, opacity: 0.22, depthWrite: false })
  );
  winPane.position.set(0, 2.25, -2.5);
  winPane.layers.set(NOINK);
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.08), new THREE.MeshStandardMaterial({ color: "#161a24" }));
  mullionV.position.set(0, 2.25, -2.48);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.08), new THREE.MeshStandardMaterial({ color: "#161a24" }));
  mullionH.position.set(0, 2.25, -2.48);
  grp.add(winPane, mullionV, mullionH);

  // Walnut museum workbench
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.88, 1.35),
    new THREE.MeshStandardMaterial({ color: "#54341e", roughness: 0.58 })
  );
  desk.position.set(0, 0.44, -1.25);
  desk.castShadow = true;
  desk.receiveShadow = true;
  grp.add(desk);

  // Readable May 17, 1902 Desk Flip-Calendar + Symi Wreck Framed Photo!
  const cal = buildDeskFlipCalendar({
    month: "MAY 1902",
    day: "17",
    weekday: "SATURDAY",
    note: "ATHENS MUSEUM",
    accent: "#b8322e",
  });
  cal.position.set(-0.56, 0.88, -0.82);
  cal.rotation.y = 0.46;
  cal.scale.setScalar(1.22);
  grp.add(cal);

  const photo = buildFramedPhoto({
    title: "SYMI WRECK 1901",
    bgColor: "#3f7ab8",
    shirtColor: "#1d4ed8",
  });
  photo.position.set(0.86, 1.12, -1.48);
  photo.rotation.y = -0.35;
  photo.scale.setScalar(1.18);
  grp.add(photo);

  // Green-glass brass banker's lamp casting warm amber HDR light!
  const brass = new THREE.MeshStandardMaterial({ color: "#dfa93d", metalness: 0.88, roughness: 0.22 });
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.05, 16), brass);
  lampBase.position.set(-0.42, 0.90, -1.15);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.48, 10), brass);
  lampStem.position.set(-0.42, 1.14, -1.15);
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 0.34, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#1a7846", roughness: 0.25, metalness: 0.1 })
  );
  shade.position.set(-0.28, 1.38, -1.10);
  shade.rotation.x = 0.35;
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5, 3.4, 1.1), toneMapped: false })
  );
  const lampBulbPos: [number, number, number] = [-0.28, 1.34, -1.06];
  bulb.position.set(...lampBulbPos);
  bulb.layers.set(NOINK);
  grp.add(lampBase, lampStem, shade, bulb);

  // Green velvet specimen tray + cracked-open bronze stone specimen!
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.04, 0.56),
    new THREE.MeshStandardMaterial({ color: "#195238", roughness: 0.9 })
  );
  tray.position.set(0.04, 0.90, -1.04);
  tray.receiveShadow = true;
  grp.add(tray);

  const specimen = buildAntikytheraDevice({ mode: "cracked_open", scale: 1.08, outlined: true });
  specimen.group.position.set(0.06, 0.92, -1.04);
  specimen.group.rotation.y = 0.25;
  grp.add(specimen.group);

  return { group: grp, specimen, lampBulbPos };
}

// ---------------- 7. Modern X-Ray CT Scanner Lab (Shot 7 dashboard_pov + <CameraHUD>) ----------------

function makeCtMonitorTex(highlight: "moon" | "eclipse" | "olympics"): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 320;
  const g = cv.getContext("2d")!;

  g.fillStyle = "#08121f";
  g.fillRect(0, 0, 512, 320);

  g.fillStyle = "#10243d";
  g.fillRect(0, 0, 512, 46);
  g.fillStyle = "#62e8ff";
  g.font = "900 18px 'DejaVu Sans', sans-serif";
  g.textAlign = "left";
  g.fillText("ANTIKYTHERA CT-3D", 18, 30);
  g.textAlign = "right";
  g.fillStyle = "#ffd859";
  g.font = "bold 17px 'DejaVu Sans', sans-serif";
  g.fillText("30 GEARS • 100 BCE", 494, 30);

  const cards: [string, string, string, boolean, number][] = [
    ["LUNAR PHASE", "235-MONTH METONIC", "#6ce5ff", highlight === "moon", 20],
    ["ECLIPSE CYCLE", "SAROS 223M PREDICT", "#ff8d4d", highlight === "eclipse", 180],
    ["OLYMPIC GAMES", "4-YEAR CROWN DIAL", "#ffd859", highlight === "olympics", 340],
  ];
  for (const [title, sub, col, active, x] of cards) {
    g.fillStyle = active ? "#1b3658" : "#0e1c30";
    g.fillRect(x, 68, 152, 184);
    g.strokeStyle = active ? col : "#274363";
    g.lineWidth = active ? 5 : 2;
    g.strokeRect(x, 68, 152, 184);

    // Mini icon circle
    g.strokeStyle = col;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(x + 76, 128, 30, 0, Math.PI * 2);
    g.stroke();
    if (title.startsWith("LUNAR")) {
      g.fillStyle = col;
      g.beginPath();
      g.arc(x + 76, 128, 22, -Math.PI / 2, Math.PI / 2);
      g.fill();
    } else if (title.startsWith("ECLIPSE")) {
      g.fillStyle = "#ff6d2e";
      g.beginPath();
      g.arc(x + 76, 128, 22, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#08121f";
      g.beginPath();
      g.arc(x + 80, 128, 17, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = col;
      g.font = "900 26px sans-serif";
      g.textAlign = "center";
      g.fillText("4 YR", x + 76, 136);
    }

    g.fillStyle = "#ffffff";
    g.font = "900 16px sans-serif";
    g.textAlign = "center";
    g.fillText(title, x + 76, 194);
    g.fillStyle = col;
    g.font = "bold 11px sans-serif";
    g.fillText(sub, x + 76, 222);
  }

  g.fillStyle = "#0f1e32";
  g.fillRect(0, 272, 512, 48);
  g.fillStyle = "#76f2b2";
  g.font = "bold 18px sans-serif";
  g.textAlign = "center";
  g.fillText("SCAN STATUS: LOCKED  •  ANALOG COSMOS ENGINE", 256, 302);

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildXrayLabScene(): {
  group: THREE.Group;
  xrayDevice: AntikytheraHandle;
  update: (frame: number, mode: "moon" | "eclipse" | "olympics") => void;
} {
  const grp = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#0c1322", roughness: 0.42, metalness: 0.2 })
  );
  floor.receiveShadow = true;
  grp.add(floor);

  // Sleek dark CT Scanner table + glowing cyan Gantry Ring!
  const darkMetal = new THREE.MeshStandardMaterial({ color: "#1c263b", metalness: 0.65, roughness: 0.35 });
  const scannerBed = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 2.2), darkMetal);
  scannerBed.position.set(0, 0.36, -0.35);
  scannerBed.receiveShadow = true;
  grp.add(scannerBed);

  const gantry = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.12, 16, 42), darkMetal);
  gantry.position.set(0, 1.32, -0.45);
  const gantryLed = new THREE.Mesh(
    new THREE.TorusGeometry(0.81, 0.024, 10, 42),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 2.1, 2.8), toneMapped: false })
  );
  gantryLed.position.copy(gantry.position);
  gantryLed.layers.set(NOINK);
  grp.add(gantry, gantryLed);

  // Sweeping glowing cyan laser scan sheet
  const scanSheet = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.55),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.3, 2.0, 2.6),
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  );
  scanSheet.position.set(0, 1.32, -0.45);
  scanSheet.layers.set(NOINK);
  grp.add(scanSheet);

  // X-ray Holographic Antikythera mechanism floating in scanner center!
  const xrayDevice = buildAntikytheraDevice({ mode: "xray_hologram", scale: 0.96 });
  xrayDevice.group.position.set(0.14, 1.34, -0.45);
  xrayDevice.group.rotation.y = 0.25;
  grp.add(xrayDevice.group);

  // Orbiting Holographic Moon + Solar Eclipse Corona + Olympiad Laurel Ring!
  const holoGroup = new THREE.Group();
  holoGroup.position.set(0.14, 1.34, -0.45);
  grp.add(holoGroup);

  const moonPivot = new THREE.Group();
  const moonLit = new THREE.Mesh(
    new THREE.SphereGeometry(0.10, 16, 12, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.0, 2.4), toneMapped: false })
  );
  const moonDark = new THREE.Mesh(
    new THREE.SphereGeometry(0.10, 16, 12, Math.PI, Math.PI),
    new THREE.MeshBasicMaterial({ color: "#1b283b" })
  );
  moonLit.position.set(0.62, 0.34, 0.15);
  moonDark.position.copy(moonLit.position);
  moonLit.layers.set(NOINK);
  moonDark.layers.set(NOINK);
  moonPivot.add(moonLit, moonDark);
  holoGroup.add(moonPivot);

  const eclipseGroup = new THREE.Group();
  eclipseGroup.position.set(-0.56, 0.40, 0.12);
  const eclCore = new THREE.Mesh(new THREE.CircleGeometry(0.10, 24), new THREE.MeshBasicMaterial({ color: "#05070e" }));
  const eclCorona = new THREE.Mesh(
    new THREE.RingGeometry(0.10, 0.18, 28),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.1, 0.25), side: THREE.DoubleSide, toneMapped: false })
  );
  eclCore.layers.set(NOINK);
  eclCorona.layers.set(NOINK);
  eclipseGroup.add(eclCorona, eclCore);
  holoGroup.add(eclipseGroup);

  const olympicRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.50, 0.014, 10, 36),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.45), toneMapped: false })
  );
  olympicRing.rotation.x = Math.PI / 2 - 0.35;
  olympicRing.layers.set(NOINK);
  holoGroup.add(olympicRing);

  // Foreground CT Diagnostic Monitor (crisp & fully visible in lower-middle dashboard POV!)
  const monFrame = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.40, 0.05), darkMetal);
  monFrame.position.set(-0.02, 0.91, 0.38);
  monFrame.rotation.x = -0.28;
  const monTexMoon = makeCtMonitorTex("moon");
  const monTexEcl = makeCtMonitorTex("eclipse");
  const monTexOly = makeCtMonitorTex("olympics");
  const monMat = new THREE.MeshBasicMaterial({ map: monTexMoon, color: new THREE.Color(1.22, 1.22, 1.22), toneMapped: false });
  const monFace = new THREE.Mesh(new THREE.PlaneGeometry(0.59, 0.36), monMat);
  monFace.position.set(-0.02, 0.92, 0.408);
  monFace.rotation.x = -0.28;
  monFace.layers.set(NOINK);
  grp.add(monFrame, monFace);

  let lastMode: string = "moon";
  const update = (frame: number, mode: "moon" | "eclipse" | "olympics") => {
    xrayDevice.update(frame, 0.25);
    xrayDevice.group.rotation.y = 0.28 + Math.sin(frame * 0.03) * 0.25;
    scanSheet.position.z = -0.45 + Math.sin(frame * 0.09) * 0.38;
    moonPivot.rotation.y = frame * 0.045;
    olympicRing.rotation.z = frame * 0.03;
    const eclPulse = mode === "eclipse" ? 1.25 + Math.sin(frame * 0.25) * 0.14 : 0.85;
    eclipseGroup.scale.setScalar(eclPulse);
    if (lastMode !== mode) {
      monMat.map = mode === "moon" ? monTexMoon : mode === "eclipse" ? monTexEcl : monTexOly;
      monMat.needsUpdate = true;
      lastMode = mode;
    }
  };

  return { group: grp, xrayDevice, update };
}

// ---------------- 8. Ocean Floor Cosmos Finale ----------------

export function buildCosmosAbyssScene(): {
  group: THREE.Group;
  device: AntikytheraHandle;
  bubbles: BubbleHandle;
  orrery: THREE.Group;
} {
  const grp = new THREE.Group();

  const sandTex = makeCausticSandTex();
  sandTex.repeat.set(5, 5);
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.94 })
  );
  sand.receiveShadow = true;
  sand.layers.set(NOINK);
  grp.add(sand);

  grp.add(
    buildInstancedGrass({
      count: 260,
      xRange: [-10, 10],
      zRange: [-10, 10],
      excludeX: [-1.2, 1.2],
      baseColors: ["#1f4f52", "#286568", "#163b42"],
      scaleRange: [0.9, 1.9],
      y: -0.02,
      seed: 918,
    })
  );

  // Sunken open Antikythera device resting softly on sand
  const device = buildAntikytheraDevice({ mode: "cutaway_working", scale: 0.96, outlined: true });
  device.group.position.set(0, 0.24, 0.12);
  device.group.rotation.x = -Math.PI / 2 + 0.22;
  grp.add(device.group);

  // Radiant golden-cyan miniature Cosmos Orrery floating above the box!
  const orrery = new THREE.Group();
  orrery.position.set(0, 1.08, 0.05);
  const sunOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 18, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.45, 0.45), toneMapped: false })
  );
  sunOrb.layers.set(NOINK);
  orrery.add(sunOrb);

  for (const [r, col, tilt] of [
    [0.36, "#4ee8ff", 0.18],
    [0.54, "#ffd866", -0.22],
    [0.74, "#85c7ff", 0.12],
  ] as const) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.012, 8, 42),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.4), toneMapped: false })
    );
    ring.rotation.set(Math.PI / 2 + tilt, 0, 0);
    ring.layers.set(NOINK);
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 12, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2.6), toneMapped: false })
    );
    planet.position.set(r, 0, 0);
    planet.layers.set(NOINK);
    ring.add(planet);
    orrery.add(ring);
  }
  grp.add(orrery);

  const bubbles = buildUnderwaterBubbles({ count: 140, center: [0, 2.0, 0], spanX: 7, spanY: 6, spanZ: 7 });
  grp.add(bubbles.mesh);

  return { group: grp, device, bubbles, orrery };
}
