// Hand-painted HD Canvas2D textures for the starter template.
// Rich storybook hues (never neon, never lemon), per-tile HSL jitter, dark painted seams,
// anisotropy = 1 (fast software GL), and zero readable text/letters.
import * as THREE from "three";

export const rng = (seed: number) => {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
};

const cache = new Map<string, THREE.CanvasTexture>();
export const ctex = (
  key: string,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, r: () => number) => void,
  repeat = true
) => {
  let t = cache.get(key);
  if (!t) {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    let hseed = key.length * 131;
    for (let i = 0; i < key.length; i++) hseed = (hseed * 31 + key.charCodeAt(i)) % 233280;
    draw(cv.getContext("2d")!, rng(hseed));
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 1;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    cache.set(key, t);
  }
  return t;
};

export const rep = (t: THREE.Texture, x: number, y: number) => {
  const c = t.clone();
  c.repeat.set(x, y);
  c.needsUpdate = true;
  return c;
};

const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length) % a.length];
const _jc = new THREE.Color(), _hsl = { h: 0, s: 0, l: 0 };

export const jit = (r: () => number, hex: string, dv = 0.1, dh = 5, ds = 0.14) => {
  _jc.set(hex).getHSL(_hsl);
  const k = (a: number) => 1 + (r() * 2 - 1) * a;
  _jc.setHSL((_hsl.h + ((r() * 2 - 1) * dh) / 360 + 1) % 1, Math.min(1, _hsl.s * k(ds)), Math.min(0.96, _hsl.l * k(dv)));
  return "#" + _jc.getHexString();
};

export const grassHD = (key = "grassHD") =>
  ctex(key, 512, 512, (g, r) => {
    g.fillStyle = "#79b950";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 65; i++) {
      g.fillStyle = pick(r, ["rgba(96,160,60,0.34)", "rgba(140,205,95,0.28)"]);
      g.beginPath();
      g.ellipse(r() * 512, r() * 512, 28 + r() * 54, 16 + r() * 28, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.lineCap = "round";
    for (let i = 0; i < 1800; i++) {
      const x = r() * 512, y = r() * 512, l = 5 + r() * 8;
      g.strokeStyle = pick(r, ["#5f9c3d", "#8fcc5f", "#6aa844", "#9ad46a"]);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 4, y - l);
      g.stroke();
    }
  });

export const cobbleHD = (key = "cobbleHD") =>
  ctex(key, 512, 512, (g, r) => {
    g.fillStyle = "#5c5044";
    g.fillRect(0, 0, 512, 512);
    const rows = 10, rh = 512 / rows;
    const cols = ["#c4b094", "#b8a284", "#ccb99d", "#ae997e", "#bfa88a"];
    for (let row = 0; row < rows; row++) {
      const y = row * rh;
      let x = (row % 2) * -28;
      while (x < 512) {
        const w = 52 + r() * 36;
        g.fillStyle = jit(r, pick(r, cols), 0.08, 4, 0.1);
        g.beginPath();
        g.roundRect(x + 2, y + 2, w - 4, rh - 4, 7);
        g.fill();
        g.strokeStyle = "#473c32";
        g.lineWidth = 2.5;
        g.stroke();
        x += w;
      }
    }
  });

export const facadeHD = (key = "facadeHD", wall = "#e2cfb0") =>
  ctex(key, 512, 512, (g, r) => {
    g.fillStyle = wall;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 65; i++) {
      g.fillStyle = r() < 0.5 ? "rgba(255,248,232,0.14)" : "rgba(120,90,60,0.08)";
      g.fillRect(r() * 512, r() * 512, 26 + r() * 58, 14 + r() * 24);
    }
    // Stone plinth
    g.fillStyle = "#9e907a";
    g.fillRect(0, 390, 512, 122);
    // Warm glazed windows (no text)
    for (const wy of [64, 214]) {
      for (const wx of [54, 206, 358]) {
        g.fillStyle = "#482e1d";
        g.fillRect(wx - 6, wy - 6, 112, 112);
        g.fillStyle = pick(r, ["#f6e3b4", "#ecd293", "#f8ecc6"]);
        g.fillRect(wx, wy, 100, 100);
        g.strokeStyle = "#482e1d";
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(wx + 50, wy);
        g.lineTo(wx + 50, wy + 100);
        g.moveTo(wx, wy + 50);
        g.lineTo(wx + 100, wy + 50);
        g.stroke();
      }
    }
    // Wooden door
    g.fillStyle = "#3c2618";
    g.fillRect(200, 366, 112, 146);
    g.fillStyle = "#6e462b";
    g.fillRect(208, 374, 96, 138);
  });

export const roofHD = (key = "roofHD", base = "#b2583d") =>
  ctex(key, 512, 512, (g, r) => {
    g.fillStyle = "#6e3222";
    g.fillRect(0, 0, 512, 512);
    const rows = 10, cols = 12, rh = 512 / rows, cw = 512 / cols;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = i * cw + (j % 2 ? cw * 0.5 : 0) - cw * 0.5;
        const y = j * rh;
        g.fillStyle = jit(r, base, 0.11, 5, 0.12);
        g.beginPath();
        g.roundRect(x + 2, y + 2, cw - 4, rh - 3, 6);
        g.fill();
        g.fillStyle = "#4d2116";
        g.fillRect(x, y + rh - 5, cw, 5);
      }
    }
  });

export const stoneHD = (key = "stoneHD", base = "#c2b399") =>
  ctex(key, 512, 512, (g, r) => {
    g.fillStyle = "#6b5e4c";
    g.fillRect(0, 0, 512, 512);
    const rows = 8, rh = 512 / rows;
    for (let j = 0; j < rows; j++) {
      let x = (j % 2) * -48;
      while (x < 512) {
        const w = 96 + r() * 64;
        g.fillStyle = jit(r, base, 0.08, 4, 0.08);
        g.fillRect(x + 3, j * rh + 3, w - 6, rh - 6);
        g.strokeStyle = "#54483a";
        g.lineWidth = 3;
        g.strokeRect(x + 3, j * rh + 3, w - 6, rh - 6);
        x += w;
      }
    }
  });

/** Soft painted cumulus clouds parameterized by LOOK[light].cloud */
export const cloudHD = (k: number, pal: { lit: string; mid: string; shade: string }) =>
  ctex(
    `cloud_${k}_${pal.lit}_${pal.shade}`,
    512,
    256,
    (g, r) => {
      const puffs: [number, number, number, number][] = [
        [150, 152, 92, 62],
        [238, 126, 110, 78],
        [336, 148, 96, 64],
        [285, 166, 118, 52],
        [192, 168, 108, 48],
      ];
      for (const [x, y, rx, ry] of puffs) {
        const ox = (r() - 0.5) * 28, oy = (r() - 0.5) * 16;
        const gr = g.createLinearGradient(0, y - ry, 0, y + ry);
        gr.addColorStop(0, pal.lit);
        gr.addColorStop(0.55, pal.mid);
        gr.addColorStop(1, pal.shade);
        g.fillStyle = gr;
        g.beginPath();
        g.ellipse(x + ox, y + oy, rx * (0.9 + r() * 0.2), ry * (0.9 + r() * 0.2), 0, 0, Math.PI * 2);
        g.fill();
      }
    },
    false
  );
