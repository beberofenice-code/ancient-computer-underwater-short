// Detailed procedural 3D vehicles (glossy clearcoat paint, metallic rims, grooved rubber tire treads,
// recessed honeycomb grilles, semi-transparent diagonal-reflection windshields, HDR emissive LED headlights/taillights)
// plus a reusable high-detail 3D car interior cockpit template (steering wheel, backlit speedometer dials,
// readable infotainment UI, A-pillars, rearview mirror, stitched seats, animated twin windshield wipers).
// Forward axis convention: local +Z is the front of the vehicle (matches HeroRig25D facing +Z).
// Left-hand-drive: driver sits at +X (left side when facing +Z), passenger at -X.
import * as THREE from "three";
import { NOINK } from "./ink";

// ---------------- Procedural Canvas2D Vehicle Textures ----------------

const texCache = new Map<string, THREE.CanvasTexture>();
function mkTex(
  key: string,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
  opts: { srgb?: boolean; repeat?: boolean; rx?: number; ry?: number } = {}
): THREE.CanvasTexture {
  const cached = texCache.get(key);
  if (cached) return cached;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (opts.rx || opts.ry) t.repeat.set(opts.rx ?? 1, opts.ry ?? 1);
  } else {
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  }
  texCache.set(key, t);
  return t;
}

function getTireTreadMaps() {
  const albedo = mkTex(
    "tire_tread_alb",
    256,
    512,
    (g) => {
      g.fillStyle = "#1c1e24";
      g.fillRect(0, 0, 256, 512);
      // Center circumferential channels
      g.fillStyle = "#0e0f13";
      for (const x of [68, 120, 174]) g.fillRect(x, 0, 14, 512);
      // Directional angled chevron tread blocks
      g.strokeStyle = "#0b0c10";
      g.lineWidth = 8;
      for (let y = -32; y < 544; y += 32) {
        g.beginPath();
        g.moveTo(0, y + 18); g.lineTo(68, y);
        g.moveTo(256, y + 18); g.lineTo(188, y);
        g.moveTo(82, y + 10); g.lineTo(120, y);
        g.moveTo(174, y + 10); g.lineTo(134, y);
        g.stroke();
        // Subtle raised rubber highlight
        g.fillStyle = "rgba(255,255,255,0.045)";
        g.fillRect(8, y + 6, 52, 10);
        g.fillRect(196, y + 6, 52, 10);
      }
    },
    { repeat: true, rx: 1, ry: 4 }
  );
  const bump = mkTex(
    "tire_tread_bump",
    256,
    512,
    (g) => {
      g.fillStyle = "#d8d8d8";
      g.fillRect(0, 0, 256, 512);
      g.fillStyle = "#181818";
      for (const x of [68, 120, 174]) g.fillRect(x, 0, 14, 512);
      g.strokeStyle = "#141414";
      g.lineWidth = 9;
      for (let y = -32; y < 544; y += 32) {
        g.beginPath();
        g.moveTo(0, y + 18); g.lineTo(68, y);
        g.moveTo(256, y + 18); g.lineTo(188, y);
        g.moveTo(82, y + 10); g.lineTo(120, y);
        g.moveTo(174, y + 10); g.lineTo(134, y);
        g.stroke();
      }
    },
    { srgb: false, repeat: true, rx: 1, ry: 4 }
  );
  return { albedo, bump };
}

function getGrilleTex() {
  return mkTex("car_grille_hex", 512, 256, (g) => {
    g.fillStyle = "#0e1015";
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = "#2b303c";
    g.lineWidth = 4;
    const dx = 28, dy = 20;
    for (let row = 0; row < 15; row++) {
      for (let col = 0; col < 20; col++) {
        const cx = col * dx + (row % 2 ? dx / 2 : 0);
        const cy = row * dy;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const px = cx + Math.cos(a) * 12;
          const py = cy + Math.sin(a) * 9;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        g.stroke();
      }
    }
    // Horizontal chrome accent slat
    const gr = g.createLinearGradient(0, 114, 0, 142);
    gr.addColorStop(0, "#7a8596");
    gr.addColorStop(0.5, "#eef4fa");
    gr.addColorStop(1, "#4e5664");
    g.fillStyle = gr;
    g.fillRect(0, 118, 512, 18);
  });
}

function getLicensePlateTex(text: string) {
  return mkTex(`plate_${text}`, 256, 128, (g) => {
    g.fillStyle = "#f2f4f8";
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "#1c4ea6";
    g.fillRect(0, 0, 256, 26);
    g.strokeStyle = "#1c2029";
    g.lineWidth = 8;
    g.strokeRect(4, 4, 248, 120);
    g.fillStyle = "#d9e6ff";
    g.font = "bold 14px sans-serif";
    g.textAlign = "center";
    g.fillText("STATE MOTOR", 128, 18);
    g.fillStyle = "#162442";
    g.font = "900 50px 'DejaVu Sans', sans-serif";
    g.textBaseline = "middle";
    g.fillText(text, 128, 79);
  });
}

function getSeatLeatherTex(baseHex: string) {
  return mkTex(
    `seat_${baseHex}`,
    256,
    256,
    (g) => {
      g.fillStyle = baseHex;
      g.fillRect(0, 0, 256, 256);
      // Fine grain speckles
      for (let i = 0; i < 1400; i++) {
        const x = (i * 73) % 256;
        const y = (i * 151) % 256;
        g.fillStyle = i % 2 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.07)";
        g.fillRect(x, y, 2, 2);
      }
      // Ribbed horizontal stitching channels
      for (let y = 24; y < 256; y += 36) {
        g.fillStyle = "rgba(0,0,0,0.22)";
        g.fillRect(0, y, 256, 4);
        g.strokeStyle = "rgba(255,255,255,0.16)";
        g.lineWidth = 2;
        g.setLineDash([6, 5]);
        g.beginPath();
        g.moveTo(0, y + 6);
        g.lineTo(256, y + 6);
        g.stroke();
      }
      g.setLineDash([]);
    },
    { repeat: true, rx: 1, ry: 2 }
  );
}

/** Stylized semi-transparent windshield texture with diagonal sky reflection bands and optional rain droplets + cleared wiper arcs. */
export function makeWindshieldGlassTex(opts: {
  key: string;
  tintRgba?: string;
  streakRgba?: string;
  reflectionStrength?: number;
  rainDrops?: boolean;
  wiperCleared?: boolean;
}): THREE.CanvasTexture {
  const {
    key,
    tintRgba = "rgba(130, 198, 255, 0.20)",
    streakRgba = "rgba(236, 248, 255, 0.52)",
    reflectionStrength = 1.0,
    rainDrops = false,
    wiperCleared = false,
  } = opts;
  return mkTex(key, 512, 512, (g) => {
    g.clearRect(0, 0, 512, 512);
    // Subtle sky-tinted glass base
    g.fillStyle = tintRgba;
    g.fillRect(0, 0, 512, 512);

    // Top tinted visor sun-band gradient
    const topGr = g.createLinearGradient(0, 0, 0, 130);
    topGr.addColorStop(0, "rgba(18, 36, 66, 0.44)");
    topGr.addColorStop(1, "rgba(18, 36, 66, 0.0)");
    g.fillStyle = topGr;
    g.fillRect(0, 0, 512, 130);

    // Crisp diagonal stylized sky reflection ribbons (positioned to keep driver face crisp!)
    if (reflectionStrength > 0.01) {
      g.save();
      g.globalAlpha = Math.min(1, reflectionStrength);
      g.fillStyle = streakRgba;
      const bands: [number, number][] = [
        [20, 62],
        [102, 22],
        [345, 76],
        [442, 26],
      ];
      for (const [x0, w] of bands) {
        g.beginPath();
        g.moveTo(x0 - 95, 512);
        g.lineTo(x0 + 135, 0);
        g.lineTo(x0 + 135 + w, 0);
        g.lineTo(x0 - 95 + w, 512);
        g.closePath();
        g.fill();
      }
      // Soft upper-edge horizon sheen
      const edgeGr = g.createLinearGradient(0, 0, 0, 260);
      edgeGr.addColorStop(0, "rgba(225, 242, 255, 0.24)");
      edgeGr.addColorStop(1, "rgba(225, 242, 255, 0.0)");
      g.fillStyle = edgeGr;
      g.fillRect(0, 0, 512, 260);
      g.restore();
    }

    // Rain droplets + faint wet fan arcs cleared by twin wipers
    if (rainDrops) {
      let s = 1337;
      const rand = () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
      };
      for (let i = 0; i < 420; i++) {
        const x = rand() * 512;
        const y = rand() * 512;
        // Fewer drops inside the twin cleared wiper arcs when wiperCleared = true
        const d1 = Math.hypot(x - 160, y - 505);
        const d2 = Math.hypot(x - 365, y - 505);
        const inArc = (d1 < 355 && d1 > 55 && y > 130) || (d2 < 345 && d2 > 55 && y > 135);
        if (wiperCleared && inArc && rand() < 0.78) continue;
        const r = 1.6 + rand() * 3.8;
        g.fillStyle = rand() < 0.22 ? "rgba(255, 195, 195, 0.42)" : "rgba(218, 236, 255, 0.44)";
        g.beginPath();
        g.ellipse(x, y, r * 0.72, r * (1.2 + rand() * 1.4), 0.16, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "rgba(255,255,255,0.65)";
        g.beginPath();
        g.arc(x - r * 0.2, y - r * 0.3, Math.max(0.8, r * 0.28), 0, Math.PI * 2);
        g.fill();
      }
      if (wiperCleared) {
        g.strokeStyle = "rgba(210, 232, 255, 0.26)";
        g.lineWidth = 4;
        g.beginPath();
        g.arc(160, 505, 355, Math.PI * 1.12, Math.PI * 1.88);
        g.stroke();
        g.beginPath();
        g.arc(365, 505, 345, Math.PI * 1.12, Math.PI * 1.88);
        g.stroke();
      }
    }

    // Subtle dark ceramic frit perimeter border
    g.strokeStyle = "rgba(12, 16, 22, 0.72)";
    g.lineWidth = 22;
    g.strokeRect(6, 6, 500, 500);
  });
}

/** High-resolution glowing backlit speedometer & tachometer gauge cluster texture. */
export function makeGaugeClusterTex(mph = 48, rpm = 2600, gear = "D", accent = "#46e4ff"): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 256;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#080c14";
  g.fillRect(0, 0, 512, 256);

  const drawDial = (cx: number, cy: number, r: number, valFrac: number, labels: string[], unit: string, redZone = false) => {
    // Soft backlit radial glow
    const bg = g.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.12);
    bg.addColorStop(0, "rgba(42, 148, 220, 0.26)");
    bg.addColorStop(0.75, "rgba(18, 48, 86, 0.16)");
    bg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = bg;
    g.beginPath();
    g.arc(cx, cy, r * 1.12, 0, Math.PI * 2);
    g.fill();

    // Glowing outer arc ring
    g.strokeStyle = accent;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    g.stroke();

    if (redZone) {
      g.strokeStyle = "#ff3b3b";
      g.lineWidth = 8;
      g.beginPath();
      g.arc(cx, cy, r - 6, Math.PI * 1.92, Math.PI * 2.25);
      g.stroke();
    }

    // Ticks & numerals
    const n = labels.length - 1;
    for (let i = 0; i <= n * 2; i++) {
      const a = Math.PI * 0.75 + (Math.PI * 1.5 * i) / (n * 2);
      const major = i % 2 === 0;
      const r0 = r - (major ? 18 : 10);
      g.strokeStyle = redZone && i >= n * 2 - 3 ? "#ff5252" : "#e8f8ff";
      g.lineWidth = major ? 3.5 : 1.8;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
      g.stroke();
      if (major) {
        g.fillStyle = "#e8f8ff";
        g.font = "bold 14px 'DejaVu Sans', sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(labels[i / 2], cx + Math.cos(a) * (r - 31), cy + Math.sin(a) * (r - 31));
      }
    }

    g.fillStyle = "#8bc8e8";
    g.font = "bold 11px sans-serif";
    g.textAlign = "center";
    g.fillText(unit, cx, cy + r * 0.56);

    // Glowing red needle
    const na = Math.PI * 0.75 + Math.PI * 1.5 * Math.max(0, Math.min(1, valFrac));
    g.strokeStyle = "#ff2e2e";
    g.lineWidth = 6;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(cx - Math.cos(na) * 14, cy - Math.sin(na) * 14);
    g.lineTo(cx + Math.cos(na) * (r - 12), cy + Math.sin(na) * (r - 12));
    g.stroke();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fill();
  };

  drawDial(124, 134, 92, rpm / 7000, ["0", "1", "2", "3", "4", "5", "6", "7"], "RPM x1000", true);
  drawDial(388, 134, 92, mph / 140, ["0", "20", "40", "60", "80", "100", "120", "140"], "MPH", false);

  // Center digital readout box
  g.fillStyle = "#0e1928";
  g.strokeStyle = accent;
  g.lineWidth = 2.5;
  g.fillRect(216, 62, 80, 128);
  g.strokeRect(216, 62, 80, 128);
  g.fillStyle = "#ffffff";
  g.font = "900 36px 'DejaVu Sans', sans-serif";
  g.textAlign = "center";
  g.fillText(String(Math.round(mph)), 256, 114);
  g.fillStyle = accent;
  g.font = "bold 12px sans-serif";
  g.fillText("MPH", 256, 132);
  g.fillStyle = "#69ff9c";
  g.font = "900 24px sans-serif";
  g.fillText(gear, 256, 170);

  // Small warning indicator dots
  g.fillStyle = "#48f088";
  g.beginPath(); g.arc(236, 40, 5, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#ffaa2e";
  g.beginPath(); g.arc(276, 40, 5, 0, Math.PI * 2); g.fill();

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Readable center infotainment display texture (map navigation, alerts, music, or call UI). */
export function makeInfotainmentTex(opts: {
  title?: string;
  subtitle?: string;
  clock?: string;
  mode?: "nav" | "alert" | "music" | "call";
  temp?: string;
} = {}): THREE.CanvasTexture {
  const {
    title = "EXIT 42  WEST",
    subtitle = "0.6 MI  •  WET ROAD",
    clock = "18:42",
    mode = "nav",
    temp = "70°",
  } = opts;
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 320;
  const g = cv.getContext("2d")!;

  // Dark slate bezel background
  g.fillStyle = "#0e1624";
  g.fillRect(0, 0, 512, 320);

  // Top status bar
  g.fillStyle = "#16243a";
  g.fillRect(0, 0, 512, 46);
  g.fillStyle = "#e8f4ff";
  g.font = "bold 22px 'DejaVu Sans', sans-serif";
  g.textAlign = "left";
  g.fillText(clock, 22, 31);
  g.textAlign = "right";
  g.fillStyle = "#5ee7ff";
  g.fillText("5G  ●●●○  88%", 490, 31);

  if (mode === "alert") {
    g.fillStyle = "#3a141b";
    g.fillRect(22, 66, 468, 192);
    g.strokeStyle = "#ff4e50";
    g.lineWidth = 6;
    g.strokeRect(22, 66, 468, 192);
    g.fillStyle = "#ffd15c";
    g.beginPath();
    g.moveTo(256, 86); g.lineTo(294, 150); g.lineTo(218, 150);
    g.closePath();
    g.fill();
    g.fillStyle = "#141418";
    g.font = "900 38px sans-serif";
    g.textAlign = "center";
    g.fillText("!", 256, 141);
    g.fillStyle = "#ffffff";
    g.font = "900 34px 'DejaVu Sans', sans-serif";
    g.fillText(title, 256, 196);
    g.fillStyle = "#ffb8b8";
    g.font = "bold 22px sans-serif";
    g.fillText(subtitle, 256, 232);
  } else {
    // Stylized GPS map panel
    g.fillStyle = "#16293d";
    g.fillRect(20, 62, 260, 198);
    g.strokeStyle = "#2b4a69";
    g.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      g.beginPath(); g.moveTo(20, 90 + i * 34); g.lineTo(280, 90 + i * 34); g.stroke();
      g.beginPath(); g.moveTo(54 + i * 44, 62); g.lineTo(54 + i * 44, 260); g.stroke();
    }
    // Glowing cyan GPS route line + vehicle arrow
    g.strokeStyle = "#3ce8ff";
    g.lineWidth = 14;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(140, 252);
    g.lineTo(140, 148);
    g.lineTo(228, 102);
    g.stroke();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.moveTo(140, 206); g.lineTo(158, 236); g.lineTo(122, 236);
    g.closePath();
    g.fill();

    // Right instruction card
    g.fillStyle = "#14263b";
    g.fillRect(296, 62, 196, 198);
    g.strokeStyle = "#3ce8ff";
    g.lineWidth = 3;
    g.strokeRect(296, 62, 196, 198);
    g.fillStyle = "#56f2a6";
    g.font = "900 48px sans-serif";
    g.textAlign = "center";
    g.fillText("↗", 394, 122);
    g.fillStyle = "#ffffff";
    g.font = "900 22px 'DejaVu Sans', sans-serif";
    g.fillText(title.slice(0, 14), 394, 166);
    g.fillStyle = "#8ed8ff";
    g.font = "bold 15px sans-serif";
    g.fillText(subtitle.slice(0, 20), 394, 198);
    g.fillStyle = "#ffcb59";
    g.font = "bold 16px sans-serif";
    g.fillText("ETA  6 MIN", 394, 232);
  }

  // Bottom climate bar
  g.fillStyle = "#101b2c";
  g.fillRect(0, 274, 512, 46);
  g.fillStyle = "#ffffff";
  g.font = "bold 22px sans-serif";
  g.textAlign = "left";
  g.fillText(`❄ ${temp}`, 24, 305);
  g.textAlign = "center";
  g.fillStyle = "#7ab4e8";
  g.fillText("NAV   •   MEDIA   •   CAM", 256, 305);
  g.textAlign = "right";
  g.fillStyle = "#ffffff";
  g.fillText(`${temp} ☀`, 488, 305);

  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------- Shared Wheel Builder ----------------

function buildAlloyWheel(radius = 0.34, width = 0.25, rimHex = "#dce3ee", caliperHex = "#d92b2b"): THREE.Group {
  const grp = new THREE.Group();
  const { albedo, bump } = getTireTreadMaps();

  const rubberMat = new THREE.MeshStandardMaterial({
    map: albedo,
    bumpMap: bump,
    bumpScale: 0.018,
    roughness: 0.78,
    metalness: 0.04,
  });
  const sidewallMat = new THREE.MeshStandardMaterial({
    color: "#1a1c22",
    roughness: 0.72,
    metalness: 0.05,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: rimHex,
    metalness: 0.90,
    roughness: 0.16,
    envMapIntensity: 1.5,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: "#8f98a6",
    metalness: 0.85,
    roughness: 0.34,
  });
  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: caliperHex,
    clearcoat: 0.9,
    roughness: 0.28,
    metalness: 0.2,
  });

  // Main grooved tire drum (rotated so axle lies along X)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 32, 1, false);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, [rubberMat, sidewallMat, sidewallMat]);
  tire.castShadow = true;
  tire.receiveShadow = true;
  grp.add(tire);

  // Rounded tire shoulder bevel rings
  for (const s of [-1, 1] as const) {
    const sh = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.032, 0.032, 8, 28), sidewallMat);
    sh.rotation.y = Math.PI / 2;
    sh.position.x = s * (width * 0.44);
    grp.add(sh);
  }

  // Inner dark recessed rim barrel + backplate (recessed behind outer 5-twin-spokes!)
  const rimR = radius * 0.66;
  const darkRimMat = new THREE.MeshStandardMaterial({ color: "#12151e", metalness: 0.45, roughness: 0.55 });
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(rimR, rimR, width * 0.68, 24).rotateZ(Math.PI / 2),
    darkRimMat
  );
  grp.add(barrel);
  // Open-ended inner barrel wall running to outer lip
  const wallBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(rimR, rimR, width * 1.01, 24, 1, true).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#1a1f2b", metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide })
  );
  grp.add(wallBarrel);

  // Brake rotor disc + painted caliper clearly visible behind alloy spokes
  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, width * 0.76, 20).rotateZ(Math.PI / 2),
    rotorMat
  );
  grp.add(rotor);
  const cal = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, rimR * 0.44, rimR * 0.28), caliperMat);
  cal.position.set(0, rimR * 0.14, -rimR * 0.44);
  grp.add(cal);

  // Outer machined metallic lip + 5 twin alloy spokes + hub cap proud on BOTH sides
  for (const s of [-1, 1] as const) {
    const ox = s * (width * 0.525);
    const faceBack = new THREE.Mesh(
      new THREE.CircleGeometry(rimR * 0.98, 24),
      darkRimMat
    );
    faceBack.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    faceBack.position.x = s * (width * 0.502);
    grp.add(faceBack);

    const calFace = new THREE.Mesh(new THREE.BoxGeometry(0.012, rimR * 0.42, rimR * 0.24), caliperMat);
    calFace.position.set(s * (width * 0.510), rimR * 0.14, -rimR * 0.42);
    grp.add(calFace);

    const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.020, 10, 28), alloyMat);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = ox;
    grp.add(lip);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.026, 18).rotateZ(Math.PI / 2), alloyMat);
    hub.position.x = ox + s * 0.004;
    grp.add(hub);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.032, 14).rotateZ(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: "#1b202b", metalness: 0.6, roughness: 0.25 })
    );
    cap.position.x = ox + s * 0.006;
    grp.add(cap);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      for (const delta of [-0.15, 0.15]) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.016, rimR * 0.90, 0.022), alloyMat);
        const sa = a + delta;
        spoke.position.set(ox + s * 0.002, Math.cos(sa) * rimR * 0.50, Math.sin(sa) * rimR * 0.50);
        spoke.rotation.x = sa;
        grp.add(spoke);
      }
    }
  }
  return grp;
}

// ---------------- Detailed Exterior + Hollow-Cabin Car ----------------

export type DetailedCarOptions = {
  color?: string;
  bodyStyle?: "sedan" | "coupe" | "suv";
  rimColor?: string;
  caliperColor?: string;
  interiorColor?: string;
  plateText?: string;
  headlightsOn?: boolean;
  headlightPower?: number;
  taillightPower?: number;
  volumetricBeams?: boolean;
  glassOpacity?: number;
  glassTintRgba?: string;
  glassStreakRgba?: string;
  reflectionStrength?: number;
  rainDrops?: boolean;
  infotainmentTitle?: string;
  infotainmentSub?: string;
  mph?: number;
};

export type DetailedCarHandle = {
  group: THREE.Group;
  driverSeatPos: [number, number, number];
  passengerSeatPos: [number, number, number];
  wheelGripL: [number, number, number];
  wheelGripR: [number, number, number];
  setWheelSpin: (rad: number) => void;
  setFrontSteer: (rad: number) => void;
  setWiperPhase: (t: number) => void;
  setLightsIntensity: (headK: number, tailK?: number) => void;
};

export function buildDetailedCar(opts: DetailedCarOptions = {}): DetailedCarHandle {
  const {
    color = "#d62d32",
    bodyStyle = "sedan",
    rimColor = "#e0e6f0",
    caliperColor = "#e02c2c",
    interiorColor = "#242833",
    plateText = "CAR-402",
    headlightsOn = true,
    headlightPower = 4.6,
    taillightPower = 5.8,
    volumetricBeams = false,
    glassOpacity = 0.88,
    glassTintRgba = "rgba(125, 198, 255, 0.16)",
    glassStreakRgba = "rgba(240, 250, 255, 0.44)",
    reflectionStrength = 0.92,
    rainDrops = false,
    infotainmentTitle = "EXIT 42 WEST",
    infotainmentSub = "0.8 MI • CLEAR",
    mph = 52,
  } = opts;

  const isSuv = bodyStyle === "suv";
  const roofY = isSuv ? 1.62 : bodyStyle === "coupe" ? 1.38 : 1.46;
  const beltY = isSuv ? 0.94 : 0.85;
  const bodyW = 1.90;
  const halfW = bodyW / 2;

  const root = new THREE.Group();

  // Materials
  const paintMat = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.24,
    roughness: 0.20,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.35,
  });
  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: "#16181f",
    roughness: 0.56,
    metalness: 0.15,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: "#e8edf5",
    metalness: 0.92,
    roughness: 0.12,
    envMapIntensity: 1.5,
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: interiorColor,
    roughness: 0.72,
    metalness: 0.06,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    map: getSeatLeatherTex("#2e3442"),
    roughness: 0.68,
    metalness: 0.04,
  });

  // 1) Sculpted lower body silhouette via ExtrudeGeometry with bevel (profile in YZ, extruded along X)
  // Using coordinates: shape.x = z (rear -2.22 -> front +2.22), shape.y = y
  const addShadowMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = root) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Hollow cabin: build front hood block, rear trunk block, and left/right sculpted door side panels
  // so the cockpit interior between z = -0.92 and z = +0.76 is genuinely OPEN for our HeroRig25D!
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0.72, 0.27);
  hoodShape.lineTo(2.10, 0.28);
  hoodShape.quadraticCurveTo(2.26, 0.36, 2.24, 0.62);
  hoodShape.quadraticCurveTo(2.20, 0.78, 1.98, 0.80);
  hoodShape.lineTo(0.72, beltY + 0.03);
  hoodShape.closePath();
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: bodyW - 0.14,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.055,
    bevelSegments: 4,
  });
  hoodGeo.translate(0, 0, -(bodyW - 0.14) / 2);
  hoodGeo.rotateY(-Math.PI / 2); // maps shape.x -> +z, extrude depth -> x
  addShadowMesh(hoodGeo, paintMat);

  // Sculpted subtle hood power-bulge ridge
  const bulge = addShadowMesh(new THREE.BoxGeometry(1.06, 0.055, 1.12), paintMat);
  bulge.position.set(0, beltY - 0.005, 1.38);
  bulge.rotation.x = 0.05;

  // Rear trunk / quarter mass
  const trunkShape = new THREE.Shape();
  trunkShape.moveTo(-2.16, 0.32);
  trunkShape.lineTo(-0.88, 0.27);
  trunkShape.lineTo(-0.88, beltY + 0.03);
  trunkShape.lineTo(isSuv ? -2.06 : -1.96, isSuv ? beltY + 0.04 : beltY + 0.01);
  trunkShape.quadraticCurveTo(-2.22, beltY - 0.02, -2.23, 0.64);
  trunkShape.quadraticCurveTo(-2.23, 0.40, -2.16, 0.32);
  trunkShape.closePath();
  const trunkGeo = new THREE.ExtrudeGeometry(trunkShape, {
    depth: bodyW - 0.14,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.055,
    bevelSegments: 4,
  });
  trunkGeo.translate(0, 0, -(bodyW - 0.14) / 2);
  trunkGeo.rotateY(-Math.PI / 2);
  addShadowMesh(trunkGeo, paintMat);

  // Subtle glossy trunk lip spoiler
  if (!isSuv) {
    const lip = addShadowMesh(new THREE.BoxGeometry(bodyW - 0.26, 0.065, 0.16), trimDarkMat);
    lip.position.set(0, beltY + 0.075, -2.06);
    lip.rotation.x = 0.24;
  }

  // Left & right solid door skins flanking the hollow cabin
  for (const s of [-1, 1] as const) {
    const door = addShadowMesh(new THREE.BoxGeometry(0.14, beltY - 0.22, 1.72), paintMat);
    door.position.set(s * (halfW - 0.07), (beltY + 0.24) / 2, -0.08);
    // Lower dark rocker skirt
    const skirt = addShadowMesh(new THREE.BoxGeometry(0.16, 0.11, 2.26), trimDarkMat);
    skirt.position.set(s * (halfW - 0.06), 0.25, -0.02);
    // Chrome beltline window trim strip
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.028, 2.02), chromeMat);
    belt.position.set(s * (halfW + 0.004), beltY + 0.02, -0.18);
    root.add(belt);
    // Crisp door handles (front + rear)
    for (const hz of [0.05, -0.68]) {
      const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.038, 0.19), chromeMat);
      hdl.position.set(s * (halfW + 0.015), beltY - 0.10, hz);
      root.add(hdl);
    }
    // Crisp side door seam vertical lines
    for (const sz of [0.66, -0.14, -0.88]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, beltY - 0.30, 0.014), trimDarkMat);
      seam.position.set(s * (halfW + 0.002), (beltY + 0.26) / 2, sz);
      root.add(seam);
    }
    // Sculpted wing mirrors
    const mGrp = new THREE.Group();
    mGrp.position.set(s * (halfW + 0.04), beltY + 0.06, 0.56);
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.06), trimDarkMat);
    stalk.position.set(s * 0.04, -0.02, 0);
    const cap = addShadowMesh(new THREE.BoxGeometry(0.20, 0.12, 0.11), paintMat, mGrp);
    cap.position.set(s * 0.11, 0.02, 0);
    const mFace = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.088), chromeMat);
    mFace.position.set(s * 0.11, 0.02, -0.058);
    mFace.rotation.y = Math.PI;
    mGrp.add(stalk, mFace);
    root.add(mGrp);
  }

  // Underbody chassis floor pan (dark)
  const floorPan = addShadowMesh(new THREE.BoxGeometry(bodyW - 0.16, 0.09, 4.15), trimDarkMat);
  floorPan.position.set(0, 0.23, 0);

  // Dark inner wheel-well tubs & subtle fender flare arches
  const wheelZ = [1.36, -1.34];
  for (const wz of wheelZ) {
    for (const s of [-1, 1] as const) {
      const well = new THREE.Mesh(
        new THREE.CylinderGeometry(0.395, 0.395, 0.28, 22, 1, false, 0, Math.PI).rotateZ(Math.PI / 2),
        trimDarkMat
      );
      well.position.set(s * (halfW - 0.11), 0.34, wz);
      root.add(well);
      const flare = new THREE.Mesh(
        new THREE.TorusGeometry(0.395, 0.028, 8, 22, Math.PI),
        paintMat
      );
      flare.rotation.y = Math.PI / 2;
      flare.position.set(s * (halfW + 0.008), 0.34, wz);
      root.add(flare);
    }
  }

  // 2) Hollow Cabin Greenhouse: Sleek Roof + Angled A/B/C Pillars
  const roofZFront = 0.24;
  const roofZRear = isSuv ? -1.64 : -0.96;
  const roofW = 1.44;
  const roofLen = roofZFront - roofZRear;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(roofZRear, roofY);
  roofShape.lineTo(roofZFront, roofY);
  roofShape.quadraticCurveTo(roofZFront + 0.06, roofY + 0.04, roofZFront - 0.06, roofY + 0.07);
  roofShape.lineTo(roofZRear + 0.06, roofY + 0.07);
  roofShape.quadraticCurveTo(roofZRear - 0.06, roofY + 0.04, roofZRear, roofY);
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: roofW - 0.08,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  roofGeo.translate(0, 0, -(roofW - 0.08) / 2);
  roofGeo.rotateY(-Math.PI / 2);
  addShadowMesh(roofGeo, paintMat);

  // Shark-fin roof antenna
  const fin = addShadowMesh(new THREE.ConeGeometry(0.045, 0.14, 4), trimDarkMat);
  fin.scale.set(0.55, 1.0, 1.8);
  fin.position.set(0, roofY + 0.11, roofZRear + 0.36);
  fin.rotation.x = -0.45;

  // Pillar tube builder connecting exact 3D points
  const addPillar = (a: THREE.Vector3, b: THREE.Vector3, w = 0.072, d = 0.078, mat: THREE.Material = paintMat) => {
    const diff = new THREE.Vector3().subVectors(b, a);
    const len = diff.length();
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const m = addShadowMesh(new THREE.BoxGeometry(w, len, d), mat);
    m.position.copy(mid);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    return m;
  };

  for (const s of [-1, 1] as const) {
    // A-pillar (front windshield frame)
    addPillar(
      new THREE.Vector3(s * (halfW - 0.09), beltY + 0.01, 0.84),
      new THREE.Vector3(s * (roofW / 2 - 0.03), roofY + 0.02, roofZFront + 0.02),
      0.068,
      0.074,
      paintMat
    );
    // B-pillar (gloss black vertical divider)
    addPillar(
      new THREE.Vector3(s * (halfW - 0.09), beltY + 0.01, -0.22),
      new THREE.Vector3(s * (roofW / 2 - 0.03), roofY + 0.01, -0.22),
      0.048,
      0.092,
      trimDarkMat
    );
    // C-pillar (swept rear fastback frame)
    addPillar(
      new THREE.Vector3(s * (halfW - 0.09), beltY + 0.01, isSuv ? -1.96 : -1.58),
      new THREE.Vector3(s * (roofW / 2 - 0.03), roofY + 0.02, roofZRear - 0.01),
      0.095,
      0.14,
      paintMat
    );
  }
  // Upper windshield header crossbar
  const headerBar = addShadowMesh(new THREE.BoxGeometry(roofW - 0.04, 0.055, 0.09), paintMat);
  headerBar.position.set(0, roofY + 0.02, roofZFront + 0.01);

  // 3) Interior Cabin (so through-windshield quarter shots show rich seats, dash, gauges, wheel & mirror!)
  const dash = addShadowMesh(new THREE.BoxGeometry(bodyW - 0.30, 0.30, 0.42), cabinMat);
  dash.position.set(0, beltY - 0.09, 0.56);
  const binnacle = addShadowMesh(new THREE.BoxGeometry(0.50, 0.14, 0.24), cabinMat);
  binnacle.position.set(0.38, beltY + 0.06, 0.54);

  const gaugeTex = makeGaugeClusterTex(mph, Math.round(1200 + mph * 34), "D");
  const gaugeScr = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.12),
    new THREE.MeshBasicMaterial({ map: gaugeTex, color: new THREE.Color(1.4, 1.4, 1.4) })
  );
  gaugeScr.position.set(0.38, beltY + 0.055, 0.415);
  gaugeScr.rotation.y = Math.PI;
  gaugeScr.layers.set(NOINK);
  root.add(gaugeScr);

  const infoTex = makeInfotainmentTex({ title: infotainmentTitle, subtitle: infotainmentSub });
  const infoScr = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.19),
    new THREE.MeshBasicMaterial({ map: infoTex, color: new THREE.Color(1.35, 1.35, 1.35) })
  );
  infoScr.position.set(0, beltY + 0.09, 0.46);
  infoScr.rotation.y = Math.PI;
  infoScr.layers.set(NOINK);
  root.add(infoScr);

  // Center console
  const consoleBox = addShadowMesh(new THREE.BoxGeometry(0.28, 0.32, 0.96), cabinMat);
  consoleBox.position.set(0, 0.46, 0.04);

  // Steering wheel (driver side = +X)
  const swGroup = new THREE.Group();
  swGroup.position.set(0.38, beltY + 0.01, 0.25);
  swGroup.rotation.x = -0.36;
  const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 10, 26), trimDarkMat);
  const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.036, 14).rotateX(Math.PI / 2), trimDarkMat);
  const swSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.026, 0.020), chromeMat);
  const swSpokeB = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.16, 0.020), chromeMat);
  swSpokeB.position.y = -0.08;
  swGroup.add(swRim, swHub, swSpoke, swSpokeB);
  root.add(swGroup);

  // Hanging rearview mirror
  const rvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.068, 0.032), trimDarkMat);
  rvMirror.position.set(0, roofY - 0.11, roofZFront + 0.08);
  const rvGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.054), chromeMat);
  rvGlass.position.set(0, roofY - 0.11, roofZFront + 0.062);
  rvGlass.rotation.y = Math.PI;
  root.add(rvMirror, rvGlass);

  // Driver (+X) & Passenger (-X) bolstered bucket seats
  for (const sx of [0.38, -0.38]) {
    const base = addShadowMesh(new THREE.BoxGeometry(0.50, 0.14, 0.48), seatMat);
    base.position.set(sx, 0.40, -0.14);
    const back = addShadowMesh(new THREE.BoxGeometry(0.48, 0.56, 0.12), seatMat);
    back.position.set(sx, 0.72, -0.36);
    back.rotation.x = -0.18;
    const hrest = addShadowMesh(new THREE.BoxGeometry(0.26, 0.18, 0.10), seatMat);
    hrest.position.set(sx, 1.07, -0.43);
  }
  // Rear bench seat
  const rearSeat = addShadowMesh(new THREE.BoxGeometry(bodyW - 0.36, 0.46, 0.24), seatMat);
  rearSeat.position.set(0, 0.66, -0.82);

  // 4) Recessed Front Grille, Bumpers, Exhaust & License Plates (proud of hood bevel at z=+2.315 and trunk bevel at z=-2.285!)
  const grilleRecess = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.27, 0.08), trimDarkMat);
  grilleRecess.position.set(0, 0.50, 2.305);
  const grilleFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.00, 0.23),
    new THREE.MeshStandardMaterial({ map: getGrilleTex(), roughness: 0.42, metalness: 0.45 })
  );
  grilleFace.position.set(0, 0.50, 2.348);
  root.add(grilleRecess, grilleFace);

  // Chrome surround border + side struts + emblem around grille
  const gTop = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.026, 0.045), chromeMat);
  gTop.position.set(0, 0.635, 2.342);
  const gBot = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.026, 0.045), chromeMat);
  gBot.position.set(0, 0.365, 2.342);
  for (const gs of [-1, 1] as const) {
    const gSide = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.28, 0.045), chromeMat);
    gSide.position.set(gs * 0.54, 0.50, 2.342);
    root.add(gSide);
  }
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.024, 20).rotateX(Math.PI / 2), chromeMat);
  emblem.position.set(0, 0.50, 2.356);
  root.add(gTop, gBot, emblem);

  // Front lower splitter & intake vents
  const splitter = addShadowMesh(new THREE.BoxGeometry(bodyW - 0.04, 0.075, 0.24), trimDarkMat);
  splitter.position.set(0, 0.25, 2.26);

  // Rear dark diffuser + twin chrome exhaust tips
  const diffuser = addShadowMesh(new THREE.BoxGeometry(bodyW - 0.12, 0.17, 0.16), trimDarkMat);
  diffuser.position.set(0, 0.31, -2.275);
  for (const ex of [-0.56, 0.56]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.18, 16).rotateX(Math.PI / 2), chromeMat);
    pipe.position.set(ex, 0.29, -2.335);
    root.add(pipe);
  }

  // Front & rear readable license plates (unlit crisp face, proud of bumper bevels)
  const plateMat = new THREE.MeshBasicMaterial({ map: getLicensePlateTex(plateText) });
  const plateR = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.19), plateMat);
  plateR.position.set(0, 0.49, -2.325);
  plateR.rotation.y = Math.PI;
  plateR.layers.set(NOINK);
  const plateF = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.145), plateMat);
  plateF.position.set(0, 0.338, 2.355);
  plateF.layers.set(NOINK);
  root.add(plateR, plateF);

  // 5) High-Emission HDR LED Headlight & Taillight Strips (triggers Bloom Glow!)
  const hpwr = headlightsOn ? headlightPower : 0.4;
  const tpwr = headlightsOn ? taillightPower : 0.35;
  const headLedMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.96, 0.86).multiplyScalar(hpwr), toneMapped: false });
  const amberLedMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.56, 0.10).multiplyScalar(hpwr * 0.78), toneMapped: false });
  const tailLedMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.06, 0.05).multiplyScalar(tpwr), toneMapped: false });
  const tailCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.18, 0.10).multiplyScalar(tpwr * 1.32), toneMapped: false });
  const beamMats: { opacity: number }[] = [];

  for (const s of [-1, 1] as const) {
    // Front dark recessed headlight housing proud of beveled nose
    const hBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.145, 0.12), trimDarkMat);
    hBox.position.set(s * 0.67, 0.66, 2.275);
    hBox.rotation.y = s * -0.10;
    root.add(hBox);
    // Bright DRL signature strip
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.036, 0.042), headLedMat);
    drl.position.set(s * 0.67, 0.608, 2.332);
    drl.rotation.y = s * -0.10;
    drl.layers.set(NOINK);
    root.add(drl);
    // Dual LED projector bulbs
    for (const dx of [-0.085, 0.085]) {
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.036, 14).rotateX(Math.PI / 2), headLedMat);
      bulb.position.set(s * 0.67 + dx, 0.678, 2.332);
      bulb.layers.set(NOINK);
      root.add(bulb);
    }
    // Amber outer corner marker
    const amb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.08), amberLedMat);
    amb.position.set(s * 0.87, 0.66, 2.265);
    amb.layers.set(NOINK);
    root.add(amb);

    // Optional silky soft-edged volumetric headlight haze (no hard cone rim!)
    if (volumetricBeams && headlightsOn) {
      const uOp = { value: 0.18 };
      const bMat = new THREE.ShaderMaterial({
        uniforms: {
          uCol: { value: new THREE.Color("#ffeed0") },
          uOpacity: uOp,
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uCol;
          uniform float uOpacity;
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            // Smooth longitudinal falloff (bright near headlamp vUv.y=1, fades to 0 by vUv.y=0) + Fresnel edge feather
            float lenFade = pow(smoothstep(0.0, 0.92, vUv.y), 1.9) * smoothstep(1.0, 0.94, vUv.y);
            float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.8);
            float a = lenFade * edge * uOpacity;
            gl_FragColor = vec4(uCol * a, a);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });
      beamMats.push({
        get opacity() { return uOp.value; },
        set opacity(v: number) { uOp.value = v; },
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 6.2, 20, 1, true), bMat);
      cone.rotation.x = -Math.PI / 2 + 0.08;
      cone.position.set(s * 0.66, 0.44, 5.45);
      cone.layers.set(NOINK);
      cone.renderOrder = 7;
      root.add(cone);
    }
  }

  // Rear full-width sleek dark housing + blazing HDR LED taillight light-bar & twin outer brake pods (proud of z=-2.285!)
  const tHousing = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.08, 0.165, 0.09), trimDarkMat);
  tHousing.position.set(0, 0.72, -2.285);
  root.add(tHousing);
  const tBar = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.16, 0.048, 0.042), tailLedMat);
  tBar.position.set(0, 0.73, -2.332);
  tBar.layers.set(NOINK);
  root.add(tBar);
  for (const s of [-1, 1] as const) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.105, 0.048), tailCoreMat);
    pod.position.set(s * 0.66, 0.72, -2.336);
    pod.layers.set(NOINK);
    const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.085, 0.24), tailLedMat);
    wrap.position.set(s * (halfW - 0.01), 0.72, -2.14);
    wrap.layers.set(NOINK);
    root.add(pod, wrap);
  }
  // High-mount third brake light strip
  const chmsl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.024, 0.024), tailLedMat);
  chmsl.position.set(0, roofY - 0.02, roofZRear - 0.04);
  chmsl.layers.set(NOINK);
  root.add(chmsl);

  // 6) Semi-Transparent Reflective Windshield, Side & Rear Glass (NOINK, depthWrite: false, renderOrder: 6)
  const wsTex = makeWindshieldGlassTex({
    key: `ws_${glassTintRgba}_${glassStreakRgba}_${reflectionStrength.toFixed(2)}_${rainDrops ? 1 : 0}`,
    tintRgba: glassTintRgba,
    streakRgba: glassStreakRgba,
    reflectionStrength,
    rainDrops,
    wiperCleared: rainDrops,
  });
  const glassMat = new THREE.MeshBasicMaterial({
    map: wsTex,
    transparent: true,
    opacity: glassOpacity,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const sideGlassMat = new THREE.MeshBasicMaterial({
    map: makeWindshieldGlassTex({
      key: `sg_${glassTintRgba}_${reflectionStrength.toFixed(2)}`,
      tintRgba: glassTintRgba,
      streakRgba: glassStreakRgba,
      reflectionStrength: reflectionStrength * 0.55,
    }),
    transparent: true,
    opacity: glassOpacity * 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Exact front windshield plane geometry matching A-pillars
  const wsDy = roofY + 0.02 - (beltY + 0.01);
  const wsDz = 0.84 - (roofZFront + 0.02);
  const wsLen = Math.hypot(wsDy, wsDz);
  const wsTilt = Math.atan2(wsDz, wsDy); // angle back from vertical
  const wsGeo = new THREE.PlaneGeometry(1.52, wsLen);
  // Subtle trapezoidal taper from bottom cowl (1.66) to roof header (1.38)
  const wpos = wsGeo.attributes.position;
  for (let i = 0; i < wpos.count; i++) {
    const isTop = wpos.getY(i) > 0;
    wpos.setX(i, wpos.getX(i) * (isTop ? 0.90 : 1.07));
  }
  const wsMesh = new THREE.Mesh(wsGeo, glassMat);
  wsMesh.position.set(0, (beltY + 0.01 + roofY + 0.02) / 2, (0.84 + roofZFront + 0.02) / 2 + 0.008);
  wsMesh.rotation.x = -wsTilt;
  wsMesh.layers.set(NOINK);
  wsMesh.renderOrder = 6;
  root.add(wsMesh);

  // Rear window glass
  const rwZBot = isSuv ? -1.96 : -1.58;
  const rwDy = roofY + 0.02 - (beltY + 0.01);
  const rwDz = roofZRear - rwZBot;
  const rwLen = Math.hypot(rwDy, rwDz);
  const rwTilt = Math.atan2(rwDz, rwDy);
  const rwMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.44, rwLen), sideGlassMat);
  rwMesh.position.set(0, (beltY + roofY) / 2 + 0.01, (rwZBot + roofZRear) / 2 - 0.005);
  rwMesh.rotation.set(-rwTilt, Math.PI, 0);
  rwMesh.layers.set(NOINK);
  rwMesh.renderOrder = 6;
  root.add(rwMesh);

  // Left & right side glass (light tint so character inside reads clearly from side angles too)
  const sideWinH = roofY - beltY;
  const sideWinTilt = Math.atan2((halfW - 0.09) - (roofW / 2 - 0.03), sideWinH);
  for (const s of [-1, 1] as const) {
    const swm = new THREE.Mesh(new THREE.PlaneGeometry(roofLen + 0.54, sideWinH * 0.98), sideGlassMat);
    swm.position.set(s * (halfW - 0.16), (beltY + roofY) / 2 + 0.01, (roofZFront + roofZRear) / 2 - 0.04);
    swm.rotation.set(0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    swm.rotateX(-sideWinTilt);
    swm.layers.set(NOINK);
    swm.renderOrder = 6;
    root.add(swm);
  }

  // 7) Animated Twin Front Windshield Wipers (mounted directly onto windshield plane coordinates)
  const wiperPivots: THREE.Group[] = [];
  const wiperPlane = new THREE.Group();
  wiperPlane.position.copy(wsMesh.position);
  wiperPlane.rotation.copy(wsMesh.rotation);
  root.add(wiperPlane);
  for (const wx of [0.46, -0.06]) {
    const piv = new THREE.Group();
    piv.position.set(wx, -wsLen * 0.47, 0.024);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.018, 0.016), trimDarkMat);
    arm.position.set(-0.27, 0.015, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.024, 0.022), trimDarkMat);
    blade.position.set(-0.34, 0.018, -0.006);
    piv.add(arm, blade);
    wiperPlane.add(piv);
    wiperPivots.push(piv);
  }

  // 8) 4 Rotating Detailed Wheels (front 2 inside steer pivots)
  const spinWheels: THREE.Group[] = [];
  const steerPivots: THREE.Group[] = [];
  for (const wz of wheelZ) {
    const isFront = wz > 0;
    for (const s of [-1, 1] as const) {
      const sp = new THREE.Group();
      sp.position.set(s * (halfW - 0.03), 0.34, wz);
      const wh = buildAlloyWheel(0.34, 0.25, rimColor, caliperColor);
      sp.add(wh);
      root.add(sp);
      spinWheels.push(wh);
      if (isFront) steerPivots.push(sp);
    }
  }

  const setWiperPhase = (t: number) => {
    const u = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
    const ang = -0.06 - u * 1.38; // sweeps smoothly up across the windshield
    for (const p of wiperPivots) p.rotation.z = ang;
  };
  setWiperPhase(0);

  return {
    group: root,
    driverSeatPos: [0.38, 0.42, -0.16],
    passengerSeatPos: [-0.38, 0.42, -0.16],
    wheelGripL: [0.54, beltY + 0.05, 0.25],
    wheelGripR: [0.22, beltY + 0.05, 0.25],
    setWheelSpin: (rad: number) => {
      for (const w of spinWheels) w.rotation.x = rad;
    },
    setFrontSteer: (rad: number) => {
      for (const sp of steerPivots) sp.rotation.y = rad;
    },
    setWiperPhase,
    setLightsIntensity: (headK: number, tailK = headK) => {
      headLedMat.color.setRGB(1.0 * headK, 0.96 * headK, 0.86 * headK);
      amberLedMat.color.setRGB(1.0 * headK * 0.72, 0.56 * headK * 0.72, 0.10 * headK * 0.72);
      tailLedMat.color.setRGB(1.0 * tailK, 0.08 * tailK, 0.06 * tailK);
      tailCoreMat.color.setRGB(1.0 * tailK * 1.25, 0.22 * tailK * 1.25, 0.12 * tailK * 1.25);
      for (const bm of beamMats) bm.opacity = Math.min(0.24, headK * 0.035);
    },
  };
}

// ---------------- Reusable High-Detail 3D Car Cockpit Interior Template ----------------

export type CockpitOptions = {
  hoodColor?: string;
  dashColor?: string;
  seatColor?: string;
  mph?: number;
  rpm?: number;
  gear?: string;
  gaugeAccent?: string;
  screenTitle?: string;
  screenSubtitle?: string;
  screenClock?: string;
  screenMode?: "nav" | "alert" | "music" | "call";
  rainDrops?: boolean;
  glassOpacity?: number;
  glassStreakRgba?: string;
  domeLightIntensity?: number;
  hidePassengerSeat?: boolean;
};

export type CockpitHandle = {
  group: THREE.Group;
  driverSeatPos: [number, number, number];
  passengerSeatPos: [number, number, number];
  wheelGripL: [number, number, number];
  wheelGripR: [number, number, number];
  setSteer: (rad: number) => void;
  setWiperPhase: (t: number) => void;
  setDashReadout: (mph: number, rpm?: number, gear?: string) => void;
};

export function buildCarCockpit(opts: CockpitOptions = {}): CockpitHandle {
  const {
    hoodColor = "#243b66",
    dashColor = "#1b1f29",
    seatColor = "#2c313f",
    mph = 48,
    rpm = 2400,
    gear = "D",
    gaugeAccent = "#46e4ff",
    screenTitle = "EXIT 42  WEST",
    screenSubtitle = "0.6 MI • WET ROAD",
    screenClock = "18:42",
    screenMode = "nav",
    rainDrops = false,
    glassOpacity = 0.72,
    glassStreakRgba = "rgba(210, 230, 250, 0.24)",
    domeLightIntensity = 0.0,
    hidePassengerSeat = false,
  } = opts;

  const g = new THREE.Group();

  const dashMat = new THREE.MeshStandardMaterial({ color: dashColor, roughness: 0.62, metalness: 0.10 });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#11141c", roughness: 0.45, metalness: 0.25 });
  const silverMat = new THREE.MeshStandardMaterial({ color: "#cfd6e3", roughness: 0.22, metalness: 0.85, envMapIntensity: 1.4 });
  const seatMat = new THREE.MeshStandardMaterial({ map: getSeatLeatherTex(seatColor), roughness: 0.66, metalness: 0.04 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: "#282e3b", roughness: 0.78, metalness: 0.05 });
  const hoodMat = new THREE.MeshPhysicalMaterial({
    color: hoodColor,
    metalness: 0.28,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.4,
  });

  // Exterior visible hood peeking right below the windshield so driver/passenger POV feels grounded
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.08, 1.42), hoodMat);
  hood.position.set(0, 0.77, 1.56);
  hood.rotation.x = 0.06;
  hood.receiveShadow = true;
  g.add(hood);

  // Subtle hood contour ridges catching sky/rain light
  for (const sx of [-0.52, 0.52]) {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 1.28), hoodMat);
    ridge.position.set(sx, 0.80, 1.52);
    ridge.rotation.x = 0.06;
    g.add(ridge);
  }

  // Padded upper dashboard cowl spanning cabin width
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 0.56), dashMat);
  dashUpper.position.set(0, 0.85, 0.64);
  dashUpper.receiveShadow = true;
  g.add(dashUpper);

  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.42, 0.46), trimMat);
  dashLower.position.set(0, 0.58, 0.68);
  g.add(dashLower);

  // Silver horizontal dashboard accent trim bar
  const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.022, 0.025), silverMat);
  accentStrip.position.set(0, 0.80, 0.36);
  g.add(accentStrip);

  // Subtle ambient cyan/amber LED dash strip glow
  const ambientDashLed = new THREE.Mesh(
    new THREE.BoxGeometry(1.76, 0.012, 0.018),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(gaugeAccent).multiplyScalar(2.4), toneMapped: false })
  );
  ambientDashLed.position.set(0, 0.785, 0.356);
  ambientDashLed.layers.set(NOINK);
  g.add(ambientDashLed);

  // Driver instrument binnacle hood (+X side)
  const cowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.30, 0.24, 20, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2),
    dashMat
  );
  cowl.scale.set(1.08, 0.58, 1.0);
  cowl.position.set(0.42, 0.90, 0.58);
  g.add(cowl);

  // Glowing backlit speedometer & tachometer dials (HDR emissive!)
  const gaugeMat = new THREE.MeshBasicMaterial({
    map: makeGaugeClusterTex(mph, rpm, gear, gaugeAccent),
    color: new THREE.Color(2.1, 2.1, 2.1),
    toneMapped: false,
  });
  const gaugePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.22), gaugeMat);
  gaugePlane.position.set(0.42, 0.92, 0.475);
  gaugePlane.rotation.set(0.14, Math.PI, 0);
  gaugePlane.layers.set(NOINK);
  g.add(gaugePlane);

  // Center infotainment touchscreen with readable diegetic UI
  const scrHousing = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.29, 0.045), trimMat);
  scrHousing.position.set(-0.02, 0.99, 0.52);
  scrHousing.rotation.y = 0.08;
  const scrBezel = new THREE.Mesh(new THREE.BoxGeometry(0.452, 0.302, 0.028), silverMat);
  scrBezel.position.set(-0.02, 0.99, 0.53);
  scrBezel.rotation.y = 0.08;
  const scrTex = makeInfotainmentTex({
    title: screenTitle,
    subtitle: screenSubtitle,
    clock: screenClock,
    mode: screenMode,
  });
  const scrFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.41, 0.255),
    new THREE.MeshBasicMaterial({ map: scrTex, color: new THREE.Color(1.55, 1.55, 1.55), toneMapped: false })
  );
  scrFace.position.set(-0.022, 0.99, 0.494);
  scrFace.rotation.y = Math.PI + 0.08;
  scrFace.layers.set(NOINK);
  g.add(scrBezel, scrHousing, scrFace);

  // HVAC air vents + glowing red hazard button
  for (const vx of [-0.14, 0.10, -0.68, 0.78]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 0.03), trimMat);
    vent.position.set(vx, 0.74, 0.44);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.085, 0.015), silverMat);
    frame.position.set(vx, 0.74, 0.446);
    g.add(frame, vent);
  }
  const hazard = new THREE.Mesh(
    new THREE.BoxGeometry(0.044, 0.034, 0.02),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 0.28, 0.22), toneMapped: false })
  );
  hazard.position.set(-0.02, 0.74, 0.435);
  hazard.layers.set(NOINK);
  g.add(hazard);

  // Center console bridge + gear shifter + cupholder
  const cConsole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 1.15), dashMat);
  cConsole.position.set(-0.02, 0.46, 0.08);
  const shiftBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.068, 0.14, 12), trimMat);
  shiftBoot.position.set(-0.02, 0.68, 0.24);
  const shiftKnob = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.068, 0.078), silverMat);
  shiftKnob.position.set(-0.02, 0.77, 0.24);
  g.add(cConsole, shiftBoot, shiftKnob);

  // Animated Steering Wheel (+X driver side)
  const swCol = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.24, 14).rotateX(Math.PI / 2), trimMat);
  swCol.position.set(0.42, 0.85, 0.42);
  swCol.rotation.x = -0.34;
  g.add(swCol);

  const swGroup = new THREE.Group();
  swGroup.position.set(0.42, 0.89, 0.29);
  swGroup.rotation.x = -0.34;
  const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.024, 12, 32), trimMat);
  const swTopMarker = new THREE.Mesh(
    new THREE.TorusGeometry(0.185, 0.026, 8, 8, 0.22),
    new THREE.MeshBasicMaterial({ color: "#e83438" })
  );
  swTopMarker.rotation.z = Math.PI / 2 - 0.11;
  const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.044, 18).rotateX(Math.PI / 2), trimMat);
  const swBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.048, 14).rotateX(Math.PI / 2), silverMat);
  const spL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.034, 0.024), silverMat);
  spL.position.set(-0.09, -0.01, 0);
  const spR = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.034, 0.024), silverMat);
  spR.position.set(0.09, -0.01, 0);
  const spB = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.17, 0.024), silverMat);
  spB.position.set(0, -0.095, 0);
  swGroup.add(swRim, swTopMarker, swHub, swBadge, spL, spR, spB);
  g.add(swGroup);

  // Textured bolstered driver & passenger bucket seats
  for (const sx of hidePassengerSeat ? [0.42] : [0.42, -0.44]) {
    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.52), seatMat);
    seatBase.position.set(sx, 0.38, -0.22);
    seatBase.receiveShadow = true;
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.13), seatMat);
    seatBack.position.set(sx, 0.72, -0.46);
    seatBack.rotation.x = -0.16;
    seatBack.receiveShadow = true;
    seatBack.castShadow = true;
    for (const bs of [-1, 1] as const) {
      const bol = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.44, 6, 10), seatMat);
      bol.position.set(sx + bs * 0.24, 0.70, -0.39);
      bol.rotation.x = -0.16;
      g.add(bol);
    }
    if (!hidePassengerSeat) {
      const hrest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.19, 0.10), seatMat);
      hrest.position.set(sx, 1.09, -0.53);
      g.add(hrest);
    }
    g.add(seatBase, seatBack);
  }

  // Interior floor & side door cards
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 1.85), trimMat);
  floor.position.set(0, 0.14, -0.05);
  g.add(floor);
  for (const s of [-1, 1] as const) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.74, 1.75), dashMat);
    door.position.set(s * 0.94, 0.52, 0.02);
    const armRest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.76), seatMat);
    armRest.position.set(s * 0.88, 0.62, 0.08);
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.032, 0.10), silverMat);
    latch.position.set(s * 0.88, 0.74, 0.24);
    g.add(door, armRest, latch);
  }

  // Sculpted A-pillars, header bar, roof headliner, sun visors
  const addPillar = (a: THREE.Vector3, b: THREE.Vector3) => {
    const diff = new THREE.Vector3().subVectors(b, a);
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.095, diff.length(), 0.095), pillarMat);
    m.position.copy(mid);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    g.add(m);
  };
  const wsBotY = 0.88, wsBotZ = 0.94;
  const wsTopY = 1.62, wsTopZ = 0.34;
  addPillar(new THREE.Vector3(0.92, wsBotY, wsBotZ), new THREE.Vector3(0.76, wsTopY, wsTopZ));
  addPillar(new THREE.Vector3(-0.92, wsBotY, wsBotZ), new THREE.Vector3(-0.76, wsTopY, wsTopZ));

  const header = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.11, 0.18), pillarMat);
  header.position.set(0, wsTopY + 0.02, wsTopZ - 0.02);
  const headliner = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 1.48), pillarMat);
  headliner.position.set(0, wsTopY + 0.04, wsTopZ - 0.74);
  g.add(header, headliner);

  // Sun visors folded neatly against top header
  for (const vx of [-0.42, 0.42]) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.024), dashMat);
    visor.position.set(vx, wsTopY - 0.06, wsTopZ - 0.02);
    visor.rotation.x = 0.28;
    g.add(visor);
  }

  // Hanging rearview mirror + subtle chrome reflection
  const rvStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 8), trimMat);
  rvStalk.position.set(0, wsTopY - 0.06, wsTopZ + 0.09);
  const rvCase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.088, 0.036), trimMat);
  rvCase.position.set(0, wsTopY - 0.125, wsTopZ + 0.09);
  const rvFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.29, 0.068),
    new THREE.MeshBasicMaterial({ color: "#3b4c63" })
  );
  rvFace.position.set(0, wsTopY - 0.125, wsTopZ + 0.070);
  rvFace.rotation.y = Math.PI;
  rvFace.layers.set(NOINK);
  g.add(rvStalk, rvCase, rvFace);

  // Optional warm amber overhead dome spill light (great for night_warm_spill!)
  if (domeLightIntensity > 0) {
    const domeBulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.02, 0.08),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.72, 0.34).multiplyScalar(3.5), toneMapped: false })
    );
    domeBulb.position.set(0, wsTopY - 0.005, wsTopZ - 0.26);
    domeBulb.layers.set(NOINK);
    const pt = new THREE.PointLight("#ffaa48", domeLightIntensity, 5.5, 1.4);
    pt.position.set(0, wsTopY - 0.08, wsTopZ - 0.22);
    g.add(domeBulb, pt);
  }

  // Curved semi-transparent windshield with optional raindrops & cleared wiper fan arcs
  const wsDy = wsTopY - wsBotY;
  const wsDz = wsBotZ - wsTopZ;
  const wsLen = Math.hypot(wsDy, wsDz);
  const wsTilt = Math.atan2(wsDz, wsDy);
  const wsTex = makeWindshieldGlassTex({
    key: `cockpit_ws_${rainDrops ? "rain" : "dry"}_${glassStreakRgba}`,
    tintRgba: rainDrops ? "rgba(110, 140, 175, 0.14)" : "rgba(140, 200, 255, 0.12)",
    streakRgba: glassStreakRgba,
    reflectionStrength: rainDrops ? 0.42 : 0.65,
    rainDrops,
    wiperCleared: rainDrops,
  });
  const wsMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.74, wsLen),
    new THREE.MeshBasicMaterial({
      map: wsTex,
      transparent: true,
      opacity: glassOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  wsMesh.position.set(0, (wsBotY + wsTopY) / 2, (wsBotZ + wsTopZ) / 2);
  wsMesh.rotation.x = -wsTilt;
  wsMesh.layers.set(NOINK);
  wsMesh.renderOrder = 6;
  g.add(wsMesh);

  // Animated twin windshield wipers (visible cleanly right outside the curved windshield glass!)
  const wiperFrame = new THREE.Group();
  wiperFrame.position.copy(wsMesh.position);
  wiperFrame.rotation.copy(wsMesh.rotation);
  g.add(wiperFrame);

  const wiperPivots: THREE.Group[] = [];
  const wiperMat = new THREE.MeshStandardMaterial({ color: "#0b0d12", roughness: 0.42, metalness: 0.45 });
  for (const wx of [0.58, -0.04]) {
    const piv = new THREE.Group();
    piv.position.set(wx, -wsLen * 0.48, 0.036);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.013, 0.012), wiperMat);
    arm.position.set(-0.31, 0.012, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.018, 0.014), wiperMat);
    blade.position.set(-0.40, 0.015, -0.006);
    const joint = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.024, 0.020), silverMat);
    joint.position.set(-0.40, 0.015, 0.002);
    piv.add(arm, blade, joint);
    piv.traverse((o) => {
      o.layers.set(NOINK);
      o.renderOrder = 7;
    });
    wiperFrame.add(piv);
    wiperPivots.push(piv);
  }

  const setWiperPhase = (t: number) => {
    const u = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
    const ang = -0.08 - u * 1.48;
    for (const p of wiperPivots) p.rotation.z = ang;
  };
  setWiperPhase(0);

  return {
    group: g,
    driverSeatPos: [0.42, 0.40, -0.22],
    passengerSeatPos: [-0.44, 0.40, -0.22],
    wheelGripL: [0.58, 0.94, 0.27],
    wheelGripR: [0.25, 0.94, 0.27],
    setSteer: (rad: number) => {
      swGroup.rotation.z = rad;
    },
    setWiperPhase,
    setDashReadout: (newMph: number, newRpm = Math.round(1100 + newMph * 36), newGear = "D") => {
      gaugeMat.map?.dispose();
      gaugeMat.map = makeGaugeClusterTex(newMph, newRpm, newGear, gaugeAccent);
      gaugeMat.needsUpdate = true;
    },
  };
}
