// Stylized-realism environment & micro-prop builders:
//   - Fine granular PBR asphalt road with crisp dashed/solid lane lines, guardrails, sound barriers,
//     overhead streetlamps, and toggleable `wet_road` mode with rippled red/white taillight reflection streaks
//   - Instanced 3D lawn/shoulder grass-blade tufts (InstancedMesh, zero flat-green slabs)
//   - Layered painterly tree-canopy clusters with warm sunset rim support
//   - Stylized cel-shaded puffy 3D cumulus cloud clusters
//   - Animated diagonal 3D rain streaks
//   - Readable diegetic micro-props (desk flip-calendar, framed photo, overhead highway road sign)
import * as THREE from "three";
import { NOINK } from "./ink";
import { LightMode, PRESET_LIGHTS, PRESET_LOOK, resolveLightMode } from "./lights";

// Deterministic PRNG
function makeRng(seed: number) {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ---------------- Granular PBR Asphalt + Lane Markings ----------------

function makeAsphaltTextures(wet: boolean) {
  const r = makeRng(wet ? 808 : 404);
  const W = 1024, H = 1024;

  // Albedo with fine aggregate grain, subtle tire-wear bands, and crisp lane markings
  const cAlb = document.createElement("canvas");
  cAlb.width = W; cAlb.height = H;
  const ga = cAlb.getContext("2d")!;
  ga.fillStyle = wet ? "#1c212b" : "#343942";
  ga.fillRect(0, 0, W, H);

  // Subtle darker wheel-track wear bands across 4 lanes
  for (const tx of [140, 220, 360, 440, 580, 660, 800, 880]) {
    const gr = ga.createLinearGradient(tx - 38, 0, tx + 38, 0);
    gr.addColorStop(0, "rgba(0,0,0,0)");
    gr.addColorStop(0.5, wet ? "rgba(6,10,16,0.34)" : "rgba(16,18,24,0.22)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    ga.fillStyle = gr;
    ga.fillRect(tx - 38, 0, 76, H);
  }

  // Fine granular mineral aggregate speckles (crisp micro-grain at low bumper camera angles)
  const speckN = 52000;
  for (let i = 0; i < speckN; i++) {
    const x = r() * W;
    const y = r() * H;
    const sz = 0.8 + r() * 1.1;
    const v = r();
    if (wet) {
      ga.fillStyle = v < 0.5 ? "rgba(10,14,20,0.36)" : "rgba(96,112,136,0.18)";
    } else {
      ga.fillStyle = v < 0.52 ? "rgba(20,23,30,0.34)" : "rgba(132,138,150,0.20)";
    }
    ga.fillRect(x, y, sz, sz);
  }

  // Subtle wet dark puddle pools
  if (wet) {
    for (let i = 0; i < 22; i++) {
      const px = r() * W, py = r() * H;
      const rx = 50 + r() * 140, ry = 80 + r() * 210;
      const pg = ga.createRadialGradient(px, py, 8, px, py, Math.max(rx, ry));
      pg.addColorStop(0, "rgba(10, 16, 26, 0.52)");
      pg.addColorStop(1, "rgba(10, 16, 26, 0.0)");
      ga.fillStyle = pg;
      ga.beginPath();
      ga.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ga.fill();
    }
  }

  // Crisp solid white outer shoulder lines
  ga.fillStyle = wet ? "#cbd6e2" : "#eceef2";
  ga.fillRect(36, 0, 18, H);
  ga.fillRect(W - 54, 0, 18, H);

  // Crisp solid double-yellow center divider
  ga.fillStyle = wet ? "#d9a932" : "#f2c138";
  ga.fillRect(W / 2 - 20, 0, 14, H);
  ga.fillRect(W / 2 + 6, 0, 14, H);

  // Crisp dashed white lane dividers (left & right pair of lanes)
  ga.fillStyle = wet ? "#d0dae6" : "#f0f2f6";
  for (const lx of [W * 0.27, W * 0.73]) {
    for (let y = 32; y < H; y += 256) {
      ga.fillRect(lx - 8, y, 16, 138);
    }
  }

  const albedo = new THREE.CanvasTexture(cAlb);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = 8;

  // Fine per-pixel micro-granular roughness map (zero chunky rectangles under grazing sunset light!)
  const cRough = document.createElement("canvas");
  cRough.width = 512; cRough.height = 512;
  const gr = cRough.getContext("2d")!;
  const rImg = gr.createImageData(512, 512);
  const rr = makeRng(wet ? 909 : 505);
  for (let i = 0; i < 512 * 512; i++) {
    const c = wet ? Math.round(32 + rr() * 44) : Math.round(202 + rr() * 46);
    const p = i * 4;
    rImg.data[p] = rImg.data[p + 1] = rImg.data[p + 2] = c;
    rImg.data[p + 3] = 255;
  }
  gr.putImageData(rImg, 0, 0);
  if (wet) {
    for (let i = 0; i < 18; i++) {
      const px = rr() * 512, py = rr() * 512, rad = 36 + rr() * 96;
      const pgr = gr.createRadialGradient(px, py, 4, px, py, rad);
      pgr.addColorStop(0, "rgb(10,10,10)");
      pgr.addColorStop(1, "rgba(48,48,48,0)");
      gr.fillStyle = pgr;
      gr.beginPath();
      gr.ellipse(px, py, rad * 0.7, rad * 1.4, 0, 0, Math.PI * 2);
      gr.fill();
    }
  }
  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;

  // Fine per-pixel micro-granular bump map for crisp asphalt texture
  const cBump = document.createElement("canvas");
  cBump.width = 512; cBump.height = 512;
  const gb = cBump.getContext("2d")!;
  const bImg = gb.createImageData(512, 512);
  const rb = makeRng(707);
  for (let i = 0; i < 512 * 512; i++) {
    const v = Math.round(92 + rb() * 72);
    const p = i * 4;
    bImg.data[p] = bImg.data[p + 1] = bImg.data[p + 2] = v;
    bImg.data[p + 3] = 255;
  }
  gb.putImageData(bImg, 0, 0);
  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;

  return { albedo, roughnessMap, bumpMap };
}

/** Add a rippled, streaked wet-asphalt reflection ribbon (red taillight, white headlight, or amber streetlamp). */
export function addWetLightStreak(
  parent: THREE.Object3D,
  opts: {
    x: number;
    z: number;
    width: number;
    length: number;
    color: string;
    intensity?: number;
    y?: number;
    seed?: number;
  }
): THREE.Mesh {
  const { x, z, width, length, color, intensity = 2.6, y = 0.014, seed = 1 } = opts;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uCol: { value: new THREE.Color(color).multiplyScalar(intensity) },
      uSeed: { value: seed },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol;
      uniform float uSeed;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      void main() {
        // Horizontal Gaussian spread (tighter near light source vUv.y=1, slightly wider closer to camera vUv.y=0)
        float spread = mix(0.46, 0.24, vUv.y);
        float dx = (vUv.x - 0.5) / spread;
        float core = exp(-dx * dx * 2.2);
        // Longitudinal bright head fading smoothly along the wet road toward the viewer
        float along = smoothstep(0.0, 0.30, vUv.y) * smoothstep(1.0, 0.86, vUv.y) * mix(0.32, 1.15, pow(vUv.y, 1.3));
        // Fine asphalt micro-ripple horizontal scan breakup (authentic wet pavement reflection!)
        float r1 = noise(vec2(vUv.x * 16.0 + uSeed, vUv.y * 62.0));
        float r2 = noise(vec2(vUv.x * 34.0 - uSeed * 2.0, vUv.y * 140.0));
        float puddle = smoothstep(0.22, 0.78, noise(vec2(vUv.x * 3.5 + uSeed, vUv.y * 8.5)));
        float ripple = mix(0.38, 1.25, r1 * 0.65 + r2 * 0.35) * mix(0.48, 1.15, puddle);
        float a = clamp(core * along * ripple, 0.0, 1.0);
        // Bright white-hot specular filament right down the center near the source
        vec3 col = mix(uCol, uCol + vec3(0.45), pow(core, 4.0) * vUv.y * 0.45);
        gl_FragColor = vec4(col * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.layers.set(NOINK);
  mesh.renderOrder = 1;
  parent.add(mesh);
  return mesh;
}

export type HighwayRoadOptions = {
  width?: number;
  length?: number;
  wet_road?: boolean;
  guardrails?: boolean;
  soundWalls?: boolean;
  streetlamps?: boolean;
  lampsLit?: boolean;
  lampColor?: string;
  lampSpacing?: number;
};

export function buildHighwayRoad(opts: HighwayRoadOptions = {}): THREE.Group {
  const {
    width = 14.5,
    length = 160,
    wet_road = false,
    guardrails = true,
    soundWalls = false,
    streetlamps = true,
    lampsLit = false,
    lampColor = "#ffcf86",
    lampSpacing = 22,
  } = opts;

  const grp = new THREE.Group();
  const { albedo, roughnessMap, bumpMap } = makeAsphaltTextures(wet_road);
  const tileZ = Math.max(1, Math.round(length / 11));
  albedo.repeat.set(1, tileZ);
  roughnessMap.repeat.set(wet_road ? 1 : 4, wet_road ? tileZ : tileZ * 4);
  bumpMap.repeat.set(6, tileZ * 6);

  const roadMat = wet_road
    ? new THREE.MeshPhysicalMaterial({
        map: albedo,
        roughnessMap,
        bumpMap,
        bumpScale: 0.008,
        roughness: 0.24,
        metalness: 0.16,
        clearcoat: 0.96,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.55,
      })
    : new THREE.MeshStandardMaterial({
        map: albedo,
        roughnessMap,
        bumpMap,
        bumpScale: 0.010,
        roughness: 0.88,
        metalness: 0.03,
      });

  const road = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), roadMat);
  road.receiveShadow = true;
  grp.add(road);

  // Raised concrete curbs + paved shoulders
  const curbMat = new THREE.MeshStandardMaterial({
    color: wet_road ? "#4b525e" : "#b8b4aa",
    roughness: wet_road ? 0.35 : 0.85,
  });
  for (const s of [-1, 1] as const) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, length), curbMat);
    curb.position.set(s * (width / 2 + 0.22), 0.08, 0);
    curb.receiveShadow = true;
    grp.add(curb);
  }

  // Metallic corrugated highway guardrails + steel posts + glowing reflector tabs
  if (guardrails) {
    const railMat = new THREE.MeshStandardMaterial({
      color: "#c2cad4",
      metalness: 0.78,
      roughness: wet_road ? 0.22 : 0.38,
      envMapIntensity: 1.2,
    });
    const postMat = new THREE.MeshStandardMaterial({ color: "#5e6570", metalness: 0.65, roughness: 0.5 });
    const refMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(lampsLit ? 3.2 : 1.0, lampsLit ? 1.8 : 0.65, lampsLit ? 0.25 : 0.12),
      toneMapped: !lampsLit,
    });

    for (const s of [-1, 1] as const) {
      const rx = s * (width / 2 + 0.56);
      // W-beam dual horizontal ridges
      const rTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, length), railMat);
      rTop.position.set(rx, 0.72, 0);
      rTop.castShadow = true;
      rTop.receiveShadow = true;
      const rBot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, length), railMat);
      rBot.position.set(rx, 0.54, 0);
      grp.add(rTop, rBot);

      const postCount = Math.floor(length / 4.2);
      const postGeo = new THREE.BoxGeometry(0.11, 0.84, 0.11);
      const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
      const refGeo = new THREE.BoxGeometry(0.03, 0.09, 0.06);
      const refs = new THREE.InstancedMesh(refGeo, refMat, Math.ceil(postCount / 2));
      const m = new THREE.Matrix4();
      let ri = 0;
      for (let i = 0; i < postCount; i++) {
        const pz = -length / 2 + 2 + i * 4.2;
        m.makeTranslation(rx + s * 0.07, 0.42, pz);
        posts.setMatrixAt(i, m);
        if (i % 2 === 0 && ri < refs.count) {
          m.makeTranslation(rx - s * 0.055, 0.63, pz);
          refs.setMatrixAt(ri++, m);
        }
      }
      posts.castShadow = true;
      refs.layers.set(NOINK);
      grp.add(posts, refs);
    }
  }

  // Ribbed concrete sound barrier wall behind guardrail (optional)
  if (soundWalls) {
    const wallMat = new THREE.MeshStandardMaterial({
      color: wet_road ? "#4b5461" : "#9c9ea4",
      roughness: 0.82,
    });
    for (const s of [-1, 1] as const) {
      const wx = s * (width / 2 + 1.85);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.4, length), wallMat);
      wall.position.set(wx, 1.7, 0);
      wall.receiveShadow = true;
      grp.add(wall);
    }
  }

  // Overhead highway streetlamps
  if (streetlamps) {
    const poleMat = new THREE.MeshStandardMaterial({ color: "#444c59", metalness: 0.72, roughness: 0.42 });
    const bulbMat = new THREE.MeshBasicMaterial({
      color: lampsLit ? new THREE.Color(lampColor).multiplyScalar(4.8) : new THREE.Color("#cfd6de"),
      toneMapped: !lampsLit,
    });
    const haloTex = (() => {
      const cv = document.createElement("canvas");
      cv.width = 128; cv.height = 128;
      const g = cv.getContext("2d")!;
      const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      gr.addColorStop(0, "rgba(255,255,255,0.85)");
      gr.addColorStop(0.35, "rgba(255,230,180,0.28)");
      gr.addColorStop(1, "rgba(255,230,180,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();

    for (let pz = -length * 0.42; pz <= length * 0.42; pz += lampSpacing) {
      for (const s of [-1, 1] as const) {
        const lx = s * (width / 2 + 1.15);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 7.6, 8), poleMat);
        pole.position.set(lx, 3.8, pz);
        pole.castShadow = true;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.11, 0.11), poleMat);
        arm.position.set(lx - s * 1.1, 7.55, pz);
        arm.rotation.z = s * 0.08;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.28), poleMat);
        head.position.set(lx - s * 2.1, 7.62, pz);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.22), bulbMat);
        bulb.position.set(lx - s * 2.1, 7.55, pz);
        bulb.layers.set(NOINK);
        grp.add(pole, arm, head, bulb);

        if (lampsLit) {
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: haloTex,
              color: lampColor,
              transparent: true,
              opacity: 0.45,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            })
          );
          sp.position.set(lx - s * 2.1, 7.45, pz);
          sp.scale.set(3.2, 3.2, 1);
          sp.layers.set(NOINK);
          grp.add(sp);

          if (wet_road) {
            addWetLightStreak(grp, {
              x: lx - s * 2.4,
              z: pz - 5.5,
              width: 1.5,
              length: 13.5,
              color: lampColor,
              intensity: 0.82,
              seed: Math.abs(pz * 0.17 + s * 3.1),
            });
          }
        }
      }
    }
  }

  return grp;
}

// ---------------- Instanced 3D Grass Blade Tufts ----------------

function createGrassTuftGeo(): THREE.BufferGeometry {
  // 5 crossed & slightly fanned curved tapered blades per tuft (reads lush & painterly from every angle)
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const bladeSpecs: [number, number, number, number, number][] = [
    [0.0, 0.0, 0.0, 0.30, 0.06],
    [0.04, 0.03, 1.1, 0.25, 0.08],
    [-0.04, 0.02, 2.2, 0.27, 0.07],
    [0.02, -0.04, 3.4, 0.22, 0.09],
    [-0.03, -0.03, 4.9, 0.28, 0.06],
  ];
  const pushV = (x: number, y: number, z: number, nx: number, ny: number, nz: number, t: number) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    // Vertical AO gradient: darker rich base -> bright sunlit tip
    const c = 0.48 + 0.56 * t;
    colors.push(c * (0.94 + 0.10 * t), c * 1.04, c * 0.85);
  };

  for (const [ox, oz, ang, h, bend] of bladeSpecs) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const w0 = 0.036, w1 = 0.022;
    const tx = (lx: number, lz: number) => ox + lx * ca - lz * sa;
    const tz = (lx: number, lz: number) => oz + lx * sa + lz * ca;
    const nx = -sa, nz = ca;
    // Lower quad (2 tris)
    const y0 = 0, y1 = h * 0.55, y2 = h;
    const b1 = bend * 0.35, b2 = bend;
    pushV(tx(-w0, 0), y0, tz(-w0, 0), nx, 0.3, nz, 0);
    pushV(tx(w0, 0), y0, tz(w0, 0), nx, 0.3, nz, 0);
    pushV(tx(w1, b1), y1, tz(w1, b1), nx, 0.5, nz, 0.55);

    pushV(tx(-w0, 0), y0, tz(-w0, 0), nx, 0.3, nz, 0);
    pushV(tx(w1, b1), y1, tz(w1, b1), nx, 0.5, nz, 0.55);
    pushV(tx(-w1, b1), y1, tz(-w1, b1), nx, 0.5, nz, 0.55);
    // Upper tapered tip tri
    pushV(tx(-w1, b1), y1, tz(-w1, b1), nx, 0.6, nz, 0.55);
    pushV(tx(w1, b1), y1, tz(w1, b1), nx, 0.6, nz, 0.55);
    pushV(tx(0, b2), y2, tz(0, b2), nx, 0.9, nz, 1.0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

export function buildInstancedGrass(opts: {
  count: number;
  xRange: [number, number];
  zRange: [number, number];
  excludeX?: [number, number];
  baseColors?: string[];
  scaleRange?: [number, number];
  y?: number;
  seed?: number;
}): THREE.InstancedMesh {
  const {
    count,
    xRange,
    zRange,
    excludeX,
    baseColors = ["#4ea83b", "#5ec044", "#409132", "#72cc4e", "#3c8430"],
    scaleRange = [0.85, 1.85],
    y = 0,
    seed = 77,
  } = opts;

  const r = makeRng(seed);
  const geo = createGrassTuftGeo();
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 8) {
    guard++;
    const x = xRange[0] + r() * (xRange[1] - xRange[0]);
    if (excludeX && x > excludeX[0] && x < excludeX[1]) continue;
    const z = zRange[0] + r() * (zRange[1] - zRange[0]);
    const sc = scaleRange[0] + r() * (scaleRange[1] - scaleRange[0]);
    dummy.position.set(x, y, z);
    dummy.rotation.set((r() - 0.5) * 0.14, r() * Math.PI * 2, (r() - 0.5) * 0.14);
    dummy.scale.set(sc * (0.85 + r() * 0.35), sc * (0.8 + r() * 0.55), sc * (0.85 + r() * 0.35));
    dummy.updateMatrix();
    inst.setMatrixAt(placed, dummy.matrix);

    col.set(baseColors[Math.floor(r() * baseColors.length)]);
    col.offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.08, (r() - 0.5) * 0.09);
    inst.setColorAt(placed, col);
    placed++;
  }
  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.receiveShadow = true;
  inst.layers.set(NOINK); // keep lush feathery grass free of black ink soup!
  return inst;
}

// ---------------- Layered Painterly Tree-Canopy Clusters ----------------

const leafTexCache = new Map<string, THREE.CanvasTexture>();
function getPainterlyLeafTex(baseHex: string, hiHex: string, shHex: string): THREE.CanvasTexture {
  const key = `${baseHex}|${hiHex}|${shHex}`;
  const c = leafTexCache.get(key);
  if (c) return c;
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 256;
  const g = cv.getContext("2d")!;
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 256, 256);
  const r = makeRng(key.length * 97 + baseHex.charCodeAt(1));
  for (let i = 0; i < 260; i++) {
    const x = r() * 256, y = r() * 256;
    const rx = 10 + r() * 22, ry = 7 + r() * 14;
    const t = r();
    g.fillStyle = t < 0.34 ? shHex : t < 0.72 ? baseHex : hiHex;
    g.beginPath();
    g.ellipse(x, y, rx, ry, r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  leafTexCache.set(key, tex);
  return tex;
}

export function addPainterlyTrees(
  parent: THREE.Object3D,
  placements: [number, number, number][], // [x, z, scale]
  mode: LightMode = "daylight_vivid"
): THREE.Group {
  const id = resolveLightMode(mode);
  const L = PRESET_LIGHTS[id];
  const grp = new THREE.Group();

  const pal =
    id === "dusk_purple_gold"
      ? { base: "#2f5940", hi: "#6ca148", sh: "#1e2e3d", rim: "#ffbe64", trunk: "#463128" }
      : id === "night_warm_spill"
      ? { base: "#162d38", hi: "#264d5c", sh: "#0c1824", rim: "#5b82c9", trunk: "#241d1c" }
      : id === "rain_overcast"
      ? { base: "#2f4d43", hi: "#4a6b5e", sh: "#1c2d2c", rim: "#85a2b8", trunk: "#332c28" }
      : { base: "#329640", hi: "#6ad152", sh: "#1d632f", rim: "#c6ff8a", trunk: "#66452d" };

  const trunkMat = new THREE.MeshStandardMaterial({ color: pal.trunk, roughness: 0.9 });
  const leafTexDeep = getPainterlyLeafTex(pal.sh, pal.base, pal.sh);
  const leafTexMid = getPainterlyLeafTex(pal.base, pal.hi, pal.sh);
  const leafTexTop = getPainterlyLeafTex(pal.hi, pal.rim, pal.base);

  const deepMat = new THREE.MeshStandardMaterial({ map: leafTexDeep, roughness: 0.85, flatShading: true });
  const midMat = new THREE.MeshStandardMaterial({ map: leafTexMid, roughness: 0.82, flatShading: true });
  const topMat = new THREE.MeshStandardMaterial({
    map: leafTexTop,
    roughness: 0.78,
    flatShading: true,
    emissive: new THREE.Color(pal.rim),
    emissiveIntensity: L.treeRimStrength * 0.28,
  });

  const baseGeo = new THREE.IcosahedronGeometry(1, 1);

  placements.forEach(([x, z, sc], idx) => {
    const r = makeRng(idx * 313 + 19);
    const tGrp = new THREE.Group();
    tGrp.position.set(x, 0, z);
    tGrp.rotation.y = r() * Math.PI * 2;
    tGrp.scale.setScalar(sc);

    // Tapered sculpted trunk + root flare + 3 spreading branches
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 3.0, 8), trunkMat);
    trunk.position.y = 1.5;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tGrp.add(trunk);

    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + r() * 0.6;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.17, 1.85, 6), trunkMat);
      br.position.set(Math.cos(a) * 0.55, 2.85, Math.sin(a) * 0.55);
      br.rotation.set(Math.sin(a) * 0.52, 0, -Math.cos(a) * 0.52);
      br.castShadow = true;
      tGrp.add(br);
    }

    // Layered painterly canopy clusters: deep shaded core -> mid clusters -> bright rim-lit crown tufts
    const clusters: [number, number, number, number, number, number, THREE.Material][] = [
      // Lower shadow core
      [0, 3.3, 0, 1.55, 1.05, 1.55, deepMat],
      [-1.15, 3.15, 0.55, 1.12, 0.82, 1.08, deepMat],
      [1.10, 3.20, -0.50, 1.16, 0.85, 1.05, deepMat],
      // Rich middle foliage puffs
      [-0.95, 3.95, -0.65, 1.28, 0.96, 1.22, midMat],
      [1.02, 4.05, 0.68, 1.25, 0.95, 1.18, midMat],
      [0.05, 4.15, 1.05, 1.18, 0.92, 1.12, midMat],
      [-0.12, 4.10, -1.08, 1.20, 0.94, 1.15, midMat],
      // Bright sunlit/rim-lit upper painterly clusters
      [0.0, 4.88, 0.0, 1.32, 0.92, 1.26, topMat],
      [-0.78, 4.58, 0.45, 0.88, 0.66, 0.86, topMat],
      [0.74, 4.62, -0.35, 0.90, 0.68, 0.84, topMat],
    ];
    for (const [cx, cy, cz, sx, sy, sz, mat] of clusters) {
      const puff = new THREE.Mesh(baseGeo, mat);
      puff.position.set(cx + (r() - 0.5) * 0.2, cy + (r() - 0.5) * 0.14, cz + (r() - 0.5) * 0.2);
      puff.scale.set(sx, sy, sz);
      puff.rotation.set(r() * 1.4, r() * 3.1, r() * 1.4);
      puff.castShadow = true;
      puff.receiveShadow = true;
      tGrp.add(puff);
    }

    grp.add(tGrp);
  });

  parent.add(grp);
  return grp;
}

// ---------------- Stylized Flat-Shaded Puffy 3D Clouds ----------------

export function buildStylizedClouds(
  mode: LightMode,
  placements: [number, number, number, number][] // [x, y, z, scale]
): THREE.Group {
  const id = resolveLightMode(mode);
  const pal = PRESET_LOOK[id].cloud;
  const grp = new THREE.Group();

  const cloudMat = new THREE.ShaderMaterial({
    uniforms: {
      uLit: { value: new THREE.Color(pal.lit) },
      uMid: { value: new THREE.Color(pal.mid) },
      uShade: { value: new THREE.Color(pal.shade) },
      uRim: { value: new THREE.Color(pal.rim) },
      uRimAmt: { value: id === "dusk_purple_gold" ? 0.55 : id === "daylight_vivid" ? 0.20 : 0.12 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      void main() {
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLit, uMid, uShade, uRim;
      uniform float uRimAmt;
      varying vec3 vN;
      void main() {
        float y = normalize(vN).y;
        // Crisp 3-step stylized toon cumulus shading (bright puff top, pastel mid, soft shadowed belly)
        vec3 col = mix(uShade, uMid, smoothstep(-0.35, 0.08, y));
        col = mix(col, uLit, smoothstep(0.10, 0.48, y));
        float rim = smoothstep(0.62, 0.95, abs(y)) * step(y, -0.15) * uRimAmt;
        col += uRim * rim;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    fog: false,
  });

  const puffGeo = new THREE.IcosahedronGeometry(1, 2);

  placements.forEach(([x, y, z, sc], i) => {
    const r = makeRng(i * 199 + 7);
    const cg = new THREE.Group();
    cg.position.set(x, y, z);
    cg.scale.setScalar(sc);
    const layout: [number, number, number, number, number, number][] = [
      [0, 0.42, 0, 2.15, 1.55, 1.5],
      [-1.95, 0.08, 0.18, 1.65, 1.15, 1.3],
      [2.05, 0.12, -0.12, 1.72, 1.22, 1.3],
      [-3.35, -0.22, 0.0, 1.18, 0.78, 1.05],
      [3.42, -0.18, 0.15, 1.24, 0.84, 1.05],
      [-0.92, 0.68, -0.35, 1.45, 1.18, 1.2],
      [0.98, 0.56, 0.30, 1.35, 1.05, 1.15],
    ];
    for (const [px, py, pz, sx, sy, sz] of layout) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      m.position.set(px + (r() - 0.5) * 0.28, py + (r() - 0.5) * 0.12, pz);
      m.scale.set(sx, sy, sz);
      m.layers.set(NOINK);
      cg.add(m);
    }
    grp.add(cg);
  });

  return grp;
}

// ---------------- Animated Diagonal 3D Rain Streaks ----------------

export type RainHandle = {
  mesh: THREE.InstancedMesh;
  update: (frame: number) => void;
};

export function buildRainStreaks(opts: {
  count?: number;
  center?: [number, number, number];
  spanX?: number;
  spanY?: number;
  spanZ?: number;
  tiltRad?: number;
  color?: string;
  opacity?: number;
  seed?: number;
} = {}): RainHandle {
  const {
    count = 680,
    center = [0, 4.5, 12],
    spanX = 24,
    spanY = 14,
    spanZ = 38,
    tiltRad = 0.22, // crisp cinematic diagonal downpour angle (~12.6 deg)
    color = "#dbeaff",
    opacity = 0.50,
    seed = 515,
  } = opts;

  const r = makeRng(seed);
  const geo = new THREE.PlaneGeometry(0.016, 1.0);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(1.35),
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.layers.set(NOINK);
  mesh.renderOrder = 8;

  const drops = Array.from({ length: count }, () => ({
    x: (r() - 0.5) * spanX,
    y: r() * spanY,
    z: (r() - 0.5) * spanZ,
    len: 0.72 + r() * 1.15,
    speed: 0.75 + r() * 0.55,
    w: 0.7 + r() * 0.9,
  }));

  const dummy = new THREE.Object3D();
  const update = (frame: number) => {
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      const dropY = ((d.y - frame * d.speed) % spanY + spanY) % spanY;
      const dropX = ((d.x - frame * d.speed * Math.sin(tiltRad) + spanX * 0.5) % spanX + spanX) % spanX - spanX * 0.5;
      dummy.position.set(center[0] + dropX, center[1] - spanY * 0.35 + dropY, center[2] + d.z);
      dummy.rotation.set(0, 0, -tiltRad);
      dummy.scale.set(d.w, d.len, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);

  return { mesh, update };
}

// ---------------- Readable Diegetic Micro-Props ----------------

/** 3D spiral-bound tabletop desk flip-calendar with crisp readable Canvas2D date sheet. */
export function buildDeskFlipCalendar(opts: {
  month?: string;
  day?: string;
  weekday?: string;
  note?: string;
  accent?: string;
} = {}): THREE.Group {
  const { month = "NOV", day = "14", weekday = "FRIDAY", note = "FINAL NOTICE", accent = "#d93638" } = opts;
  const g = new THREE.Group();

  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#faf7f0";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 70);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 36px 'DejaVu Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(month, 128, 49);
  ctx.fillStyle = "#161820";
  ctx.font = "900 108px 'DejaVu Sans', sans-serif";
  ctx.fillText(day, 128, 174);
  ctx.fillStyle = "#5c6270";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText(weekday, 128, 208);
  if (note) {
    ctx.fillStyle = accent;
    ctx.font = "900 17px sans-serif";
    ctx.fillText(note, 128, 236);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;

  // Tent easel stand
  const standMat = new THREE.MeshStandardMaterial({ color: "#2b2f3a", roughness: 0.65 });
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.016), standMat);
  front.position.set(0, 0.115, 0.038);
  front.rotation.x = -0.26;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.014), standMat);
  back.position.set(0, 0.115, -0.038);
  back.rotation.x = 0.26;
  const page = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({ map: tex }));
  page.position.set(0, 0.116, 0.049);
  page.rotation.x = -0.26;
  page.layers.set(NOINK);
  g.add(front, back, page);

  // Spiral wire rings along top spine
  const ringMat = new THREE.MeshStandardMaterial({ color: "#d4dce6", metalness: 0.85, roughness: 0.2 });
  for (let i = -3; i <= 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 12), ringMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(i * 0.03, 0.232, 0);
    g.add(ring);
  }
  return g;
}

/** 3D beveled framed wall/desk photo with painted cartoon portrait + readable plaque. */
export function buildFramedPhoto(opts: {
  title?: string;
  bgColor?: string;
  shirtColor?: string;
  frameColor?: string;
} = {}): THREE.Group {
  const { title = "EMPLOYEE #1", bgColor = "#89c4f4", shirtColor = "#2e64c4", frameColor = "#5e3e27" } = opts;
  const g = new THREE.Group();

  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 320;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 268);
  // Stylized white-headed cartoon bust portrait
  ctx.fillStyle = shirtColor;
  ctx.strokeStyle = "#0b0a0f";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(74, 178, 108, 100, 42);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fcfbfa";
  ctx.beginPath();
  ctx.ellipse(128, 126, 62, 58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#0b0a0f";
  ctx.beginPath();
  ctx.arc(106, 124, 6, 0, Math.PI * 2);
  ctx.arc(150, 124, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(128, 138, 14, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  // Bottom white matte caption strip
  ctx.fillStyle = "#faf7f0";
  ctx.fillRect(0, 262, 256, 58);
  ctx.fillStyle = "#161820";
  ctx.font = "900 22px 'DejaVu Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(title, 128, 298);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.40, 0.026),
    new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.55 })
  );
  const art = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.34), new THREE.MeshBasicMaterial({ map: tex }));
  art.position.z = 0.015;
  art.layers.set(NOINK);
  g.add(frame, art);
  return g;
}

/** Crisp unlit overhead/roadside highway sign with metallic support posts. */
export function buildRoadSign(opts: {
  header?: string;
  main?: string;
  sub?: string;
  bgColor?: string;
  width?: number;
  height?: number;
  gantry?: boolean;
} = {}): THREE.Group {
  const {
    header = "EXIT 42",
    main = "PACIFIC HWY",
    sub = "WEST  •  1/2 MILE  ↑",
    bgColor = "#0f6e44",
    width = 6.2,
    height = 2.35,
    gantry = true,
  } = opts;

  const cv = document.createElement("canvas");
  cv.width = 768; cv.height = 290;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 768, 290);
  ctx.strokeStyle = "#f4f8f5";
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 740, 262);
  ctx.fillStyle = "#f4f8f5";
  ctx.font = "900 44px 'DejaVu Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(header, 384, 78);
  ctx.font = "900 76px 'DejaVu Sans', sans-serif";
  ctx.fillText(main, 384, 168);
  ctx.fillStyle = "#ffdf70";
  ctx.font = "bold 36px 'DejaVu Sans', sans-serif";
  ctx.fillText(sub, 384, 232);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const grp = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: "#76808e", metalness: 0.72, roughness: 0.42 });
  const backing = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.14), metal);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.08, height - 0.08),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  face.position.z = 0.075;
  face.layers.set(NOINK);
  const faceBack = face.clone();
  faceBack.position.z = -0.075;
  faceBack.rotation.y = Math.PI;

  const yPos = gantry ? 6.6 : 3.2;
  const board = new THREE.Group();
  board.position.y = yPos;
  board.add(backing, face, faceBack);
  grp.add(board);

  if (gantry) {
    for (const sx of [-7.8, 7.8]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, yPos + 0.4, 10), metal);
      col.position.set(sx, (yPos + 0.4) / 2, 0);
      grp.add(col);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.24, 0.24), metal);
    beam.position.set(0, yPos + 0.1, -0.14);
    grp.add(beam);
  } else {
    for (const sx of [-width * 0.34, width * 0.34]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, yPos, 0.14), metal);
      p.position.set(sx, yPos / 2, -0.1);
      grp.add(p);
    }
  }
  return grp;
}
