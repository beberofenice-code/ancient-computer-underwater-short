// Procedural PMREM environment map generator for glossy clearcoat car paint, metallic rims,
// chrome trim, reflective windshields, and wet asphalt puddles (no external HDRI files required).
import * as THREE from "three";
import { LightMode, PresetId, PRESET_LOOK, resolveLightMode } from "./lights";

const envCache = new Map<string, THREE.Texture>();

export function getPresetEnvMap(renderer: THREE.WebGLRenderer, mode: LightMode): THREE.Texture {
  const id: PresetId = resolveLightMode(mode);
  const key = `${renderer.domElement.width > 0 ? "r" : "r"}_${id}`;
  const cached = envCache.get(key);
  if (cached) return cached;

  const pal = PRESET_LOOK[id].env;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // Gradient sky dome
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color(pal.zenith) },
      uMid: { value: new THREE.Color(pal.mid) },
      uHor: { value: new THREE.Color(pal.horizon) },
      uGround: { value: new THREE.Color(pal.ground) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith, uMid, uHor, uGround;
      varying vec3 vDir;
      void main() {
        float y = normalize(vDir).y;
        vec3 col = y >= 0.0
          ? mix(mix(uHor, uMid, smoothstep(0.0, 0.35, y)), uZenith, smoothstep(0.28, 0.92, y))
          : mix(uHor * 0.55, uGround, smoothstep(0.0, -0.35, y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), skyMat));

  // Crisp studio/sky reflection highlight strips so car clearcoat roofs, hoods & curved doors gleam without blowing out
  const stripCol = new THREE.Color(pal.strip).multiplyScalar(id === "daylight_vivid" ? 1.55 : id === "dusk_purple_gold" ? 1.85 : 1.75);
  const stripMat = new THREE.MeshBasicMaterial({ color: stripCol, side: THREE.DoubleSide });
  const strips: [number, number, number, number, number, number, number, number][] = [
    [2.5, 11.0, 5, 11, 1.35, Math.PI / 2.2, 0.25, 0.28],
    [-8.5, 6.4, 6, 9, 1.15, 0.55, -0.8, 0.32],
    [8.8, 5.6, -5, 10, 1.15, 0.65, 2.2, -0.25],
    [0, 3.6, -12, 13, 1.25, 0.15, 0, 0],
  ];
  for (const [x, y, z, w, h, rx, ry, rz] of strips) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), stripMat);
    p.position.set(x, y, z);
    p.rotation.set(rx, ry, rz);
    envScene.add(p);
  }

  // Sun / key hotspot disc
  const sunCol = new THREE.Color(pal.sun).multiplyScalar(id === "dusk_purple_gold" ? 8.0 : id === "daylight_vivid" ? 6.0 : 2.8);
  const sunSpot = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 10), new THREE.MeshBasicMaterial({ color: sunCol }));
  if (id === "dusk_purple_gold") sunSpot.position.set(0.5, 2.2, -13);
  else if (id === "daylight_vivid") sunSpot.position.set(8, 10, 6);
  else sunSpot.position.set(5, 7, -8);
  envScene.add(sunSpot);

  // Warm road/streetlamp specular bounce dots for dusk/night/rain clearcoat sides
  if (id !== "daylight_vivid") {
    const warmDot = new THREE.Color(id === "rain_overcast" ? "#ff4e42" : "#ffae54").multiplyScalar(3.2);
    const dotMat = new THREE.MeshBasicMaterial({ color: warmDot });
    for (const [x, y, z] of [[-9, 1.2, 4], [9, 1.4, -3], [-6, 0.8, -8], [7, 2.5, 7]] as const) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), dotMat);
      s.position.set(x, y, z);
      envScene.add(s);
    }
  }

  const rt = pmrem.fromScene(envScene, 0.025);
  skyMat.dispose();
  stripMat.dispose();
  pmrem.dispose();

  envCache.set(key, rt.texture);
  return rt.texture;
}

export function clearEnvMapCache() {
  for (const tex of envCache.values()) tex.dispose();
  envCache.clear();
}
