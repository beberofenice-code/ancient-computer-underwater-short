// Unified Three.js scene controller for "The Ancient Computer Found Underwater" (Antikythera Mechanism).
// Syncs lazy modular 3D sets, PMREM environment maps, the 4 named lighting/weather presets + underwater depth mode,
// CHAR_CEL_UNIFORMS for inverted-hull HeroRig25D characters, warm tungsten / lab / cosmos spill lights,
// and deterministic frame-locked choreography.
import * as THREE from "three";
import { BuiltSets, createBuiltSets, ensureSetBuilt } from "./build";
import { ctex } from "./paint";
import { LIGHTS, LOOK, LightMode, PresetId, resolveLightMode } from "./lights";
import { getPresetEnvMap } from "./envmap";
import { TONE, CHAR, untone } from "./shade";
import { NOINK } from "./ink";
import { CHAR_CEL_UNIFORMS } from "./rig25d";
import {
  F_ECLIPSE,
  F_FLIP,
  F_FREEZE,
  F_MOON,
  F_OLYMPICS,
  F_SPOT_STATUES,
  F_TOSS_ROCK,
  SHOTS,
  SetId,
  ShotDef,
  camAt,
  smooth,
} from "./story";

const discTex = () =>
  ctex(
    "sunDisc",
    128,
    128,
    (g) => {
      const gr = g.createRadialGradient(64, 64, 48, 64, 64, 64);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.84, "rgba(255,244,210,0.92)");
      gr.addColorStop(1, "rgba(255,220,160,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    },
    false
  );

const haloTex = () =>
  ctex(
    "sunHalo",
    256,
    256,
    (g) => {
      const im = g.createImageData(256, 256);
      for (let y = 0; y < 256; y++) {
        for (let x = 0; x < 256; x++) {
          const u = Math.hypot(x - 127.5, y - 127.5) / 128;
          const a =
            (0.60 * Math.exp(-((u / 0.24) ** 2)) + 0.36 * Math.exp(-((u / 0.58) ** 2))) *
            (1 - Math.min(1, Math.max(0, (u - 0.78) / 0.22)));
          const i = (y * 256 + x) * 4;
          im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
          im.data[i + 3] = Math.round(255 * Math.min(1, a));
        }
      }
      g.putImageData(im, 0, 0);
    },
    false
  );

export class World {
  root = new THREE.Group();
  private sets: BuiltSets;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private fill: THREE.DirectionalLight;
  private warmSpill: THREE.PointLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#9ad0ff", 45, 320);
  private sunDisc: THREE.Sprite;
  private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private lastPreset: PresetId | null = null;
  private tmpUp = new THREE.Vector3(0, 1, 0);
  private tmpTarget = new THREE.Vector3();
  private tmpHandPos = new THREE.Vector3();

  constructor() {
    const R = this.root;
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        c0: { value: new THREE.Color() },
        c1: { value: new THREE.Color() },
        c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() },
        c4: { value: new THREE.Color() },
        e: { value: new THREE.Vector4() },
        uGain: { value: 0.94 },
      },
      vertexShader:
        "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        uniform vec3 c0, c1, c2, c3, c4;
        uniform vec4 e;
        uniform float uGain;
        varying vec3 vP;
        void main() {
          float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(-0.25, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c * uGain, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), this.skyMat);
    this.sky.renderOrder = -2;
    this.sky.frustumCulled = false;
    this.sky.layers.set(NOINK);
    R.add(this.sky);

    this.sunDisc = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(4.5, 3.2, 1.8), fog: false, depthWrite: false, toneMapped: false })
    );
    this.sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haloTex(),
        color: new THREE.Color(1.4, 0.82, 0.42),
        fog: false,
        depthWrite: false,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    );
    this.sunDisc.renderOrder = -1;
    this.sunHalo.renderOrder = -0.5;
    for (const m of [this.sunDisc, this.sunHalo]) {
      m.frustumCulled = false;
      m.layers.set(NOINK);
      R.add(m);
    }

    this.hemi = new THREE.HemisphereLight("#bfe0ff", "#5b7d48", 0.85);
    this.sun = new THREE.DirectionalLight("#fff6df", 3.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1.0;
    this.sun.shadow.camera.far = 110;
    this.sun.shadow.camera.left = -18;
    this.sun.shadow.camera.right = 18;
    this.sun.shadow.camera.top = 18;
    this.sun.shadow.camera.bottom = -18;
    this.fill = new THREE.DirectionalLight("#7faeff", 0.55);
    this.warmSpill = new THREE.PointLight("#ff9e3d", 0, 14, 1.5);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target, this.warmSpill);

    this.sets = createBuiltSets();
  }

  private sunDirFor(id: number): THREE.Vector3 {
    let dir = this.sunCache.get(id);
    if (!dir) {
      const s = SHOTS[id - 1] ?? SHOTS[0];
      const L = LIGHTS[s.light];
      const az = ((s.sunAz ?? L.az) * Math.PI) / 180;
      const el = ((s.sunEl ?? L.el) * Math.PI) / 180;
      const c0 = camAt(id, s.a);
      const fw = new THREE.Vector3(c0.look[0] - c0.pos[0], 0, c0.look[2] - c0.pos[2]).normalize();
      if (fw.lengthSq() < 1e-4) fw.set(0, 0, 1);
      const rt = new THREE.Vector3().crossVectors(fw, this.tmpUp).normalize();
      const horiz = fw.clone().multiplyScalar(Math.cos(az)).addScaledVector(rt, Math.sin(az));
      dir = horiz.multiplyScalar(Math.cos(el)).addScaledVector(this.tmpUp, Math.sin(el)).normalize();
      this.sunCache.set(id, dir);
    }
    return dir;
  }

  private applyLight(shot: ShotDef, sdir: THREE.Vector3, scene: THREE.Scene, gl?: THREE.WebGLRenderer) {
    const light: LightMode = shot.light;
    const preset = resolveLightMode(light);
    const L = LIGHTS[preset];
    const K = LOOK[preset];

    TONE.uLitCol.value.set(...L.lit);
    TONE.uShadeCol.value.set(...L.shade);
    TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert;
    TONE.uSideK.value = L.sideK;
    TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(...K.bounce);
    TONE.uSat.value = K.sat;

    CHAR.uCharTint.value.set(...L.charTint);
    CHAR.uCharShade.value = L.charShade;
    CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad;
    CHAR.uSideTint.value.set(...L.sideTint);

    this.hemi.color.set(shot.underwater ? "#3598c4" : L.sky);
    this.hemi.groundColor.set(shot.underwater ? "#093047" : L.ground);
    this.hemi.intensity = shot.underwater ? 0.95 : L.hemiI;
    this.sun.color.set(shot.underwater ? "#88e6ff" : L.sunCol);
    this.sun.intensity = shot.underwater ? 2.4 : L.sunI;
    this.sun.shadow.bias = L.bias;
    this.sun.shadow.normalBias = L.normalBias;
    this.fill.color.set(shot.underwater ? "#1b5882" : L.fillCol);
    this.fill.intensity = shot.underwater ? 0.72 : L.fillI;

    if (shot.set === "museum_night" || shot.set === "gears_macro") {
      this.warmSpill.color.set("#ffaa48");
      this.warmSpill.intensity = 4.8;
      this.warmSpill.position.set(-0.28, 1.38, -1.04);
    } else if (shot.set === "xray_lab") {
      this.warmSpill.color.set("#5ce6ff");
      this.warmSpill.intensity = 2.4;
      this.warmSpill.position.set(0.0, 1.45, -0.35);
    } else if (shot.set === "cosmos_abyss") {
      this.warmSpill.color.set("#ffd478");
      this.warmSpill.intensity = 2.8;
      this.warmSpill.position.set(0.0, 1.05, 0.05);
    } else if (shot.set === "seabed_wreck") {
      this.warmSpill.color.set("#7ae4ff");
      this.warmSpill.intensity = 1.9;
      this.warmSpill.position.set(-0.2, 0.8, 0.2);
    } else {
      this.warmSpill.color.set(L.warmSpillCol);
      this.warmSpill.intensity = preset === "night_warm_spill" ? L.warmSpillI * 2.2 : 0;
      this.warmSpill.position.set(0, 2.2, 0);
    }

    CHAR_CEL_UNIFORMS.uSunDir.value.copy(sdir);
    const charTint: [number, number, number] = shot.underwater ? [0.88, 0.98, 1.04] : L.charTint;
    CHAR_CEL_UNIFORMS.uTint.value.set(charTint[0], charTint[1], charTint[2]);
    CHAR_CEL_UNIFORMS.uShadeCol.value.setRGB(
      Math.min(1, L.shade[0] * 1.9 + 0.25),
      Math.min(1, L.shade[1] * 1.9 + 0.25),
      Math.min(1, L.shade[2] * 1.9 + 0.28)
    );
    CHAR_CEL_UNIFORMS.uRimCol.value.set(shot.underwater ? "#7be8ff" : L.charRimCol);
    CHAR_CEL_UNIFORMS.uRimStrength.value = shot.underwater ? 0.45 : L.charRimStrength;
    CHAR_CEL_UNIFORMS.uWarmPos.value.copy(this.warmSpill.position);
    CHAR_CEL_UNIFORMS.uWarmCol.value.copy(this.warmSpill.color);
    CHAR_CEL_UNIFORMS.uWarmIntensity.value =
      shot.set === "museum_night" || shot.set === "gears_macro"
        ? 2.5
        : shot.set === "xray_lab"
        ? 1.15
        : shot.underwater
        ? 0.65
        : 0.0;
    CHAR_CEL_UNIFORMS.uExposureGain.value = preset === "daylight_vivid" ? 1.18 : 1.08;

    if (gl && this.lastPreset !== preset) {
      scene.environment = getPresetEnvMap(gl, preset);
      this.lastPreset = preset;
    }
    (scene as unknown as { environmentIntensity?: number }).environmentIntensity = L.envIntensity;

    const u = this.skyMat.uniforms;
    if (shot.underwater) {
      const uwFog = shot.set === "cosmos_abyss" ? "#041b36" : "#0b486b";
      untone(uwFog, this.fog.color);
      this.fog.near = 4.5;
      this.fog.far = 32;
      scene.fog = this.fog;

      const uwSky =
        shot.set === "cosmos_abyss"
          ? ["#020a18", "#041830", "#08294d", "#124273", "#1e5c8f"]
          : ["#03192e", "#083a59", "#116187", "#238eb3", "#4bc5dd"];
      uwSky.forEach((hex, idx) => untone(hex, u[`c${idx}`].value));
      u.e.value.set(0.0, (12 * Math.PI) / 180, (28 * Math.PI) / 180, (58 * Math.PI) / 180);
      u.uGain.value = 0.88;
    } else {
      untone(L.fog, this.fog.color);
      this.fog.near = preset === "dusk_purple_gold" ? 72 : L.fogNear;
      this.fog.far = preset === "dusk_purple_gold" ? 240 : L.fogFar;
      scene.fog = this.fog;

      K.sky.c.forEach((hex, idx) => untone(hex, u[`c${idx}`].value));
      u.e.value.set(
        (K.sky.e[1] * Math.PI) / 180,
        (K.sky.e[2] * Math.PI) / 180,
        (K.sky.e[3] * Math.PI) / 180,
        (K.sky.e[4] * Math.PI) / 180
      );
      u.uGain.value = preset === "daylight_vivid" ? 0.86 : preset === "dusk_purple_gold" ? 0.72 : 0.82;
    }
  }

  private animateProps(f: number, setId: SetId) {
    const d = this.sets.dyn;
    const blink = f % 95 >= 91 ? 1 : 0;

    if (setId === "boat_day" && d.boat && d.boatCaptain && d.boatDiver) {
      d.boat.setRock(f);
      const cs = d.boat.driverSeatPos;
      const scCap = 0.68;
      const capY = cs[1] - 0.14 + Math.sin(f * 0.14) * 0.008;
      d.boatCaptain.pose({
        pos: [cs[0], capY, cs[2] + 0.04],
        mode: "seated",
        lean: 0.05,
        headYaw: -0.24 + Math.sin(f * 0.06) * 0.06,
        headRoll: 0.04,
        expr: "grin",
        lookX: -0.20,
        blink,
        mouthOpen: f > 12 && f < 140 ? 0.18 + 0.22 * Math.abs(Math.sin(f * 0.55)) : 0,
        handL: [(d.boat.helmGripR[0] - cs[0]) / scCap, (d.boat.helmGripR[1] - capY) / scCap, (d.boat.helmGripR[2] - (cs[2] + 0.04)) / scCap],
        handR: [(d.boat.helmGripL[0] - cs[0]) / scCap, (d.boat.helmGripL[1] - capY) / scCap, (d.boat.helmGripL[2] - (cs[2] + 0.04)) / scCap],
      });

      const ps = d.boat.passSeatPos;
      d.boatDiver.pose({
        pos: [ps[0], ps[1] - 0.14 + Math.sin(f * 0.14 + 0.6) * 0.008, ps[2] + 0.04],
        mode: "seated",
        lean: 0.12,
        headYaw: 0.14 + Math.sin(f * 0.07) * 0.08,
        expr: "shock",
        lookX: 0.18,
        blink,
        handR: [0.32, 0.36, 0.52],
        handL: [-0.18, 0.30, 0.44],
      });
    } else if (setId === "seabed_wreck" && d.seaBubbles && d.seaDiver && d.diveLantern) {
      d.seaBubbles.update(f);
      const descend = smooth((f - 158) / 68);
      const hoverY = 0.08 + (1 - descend) * 0.72 + Math.sin(f * 0.12) * 0.035;
      const panBeam = smooth((f - 312) / 28);
      const aimX = -0.35 + panBeam * 0.85;
      const aimY = 0.35 - panBeam * 0.12;
      const aimZ = 0.10 + panBeam * 0.48;
      const isShocked = f >= F_SPOT_STATUES;

      d.seaDiver.pose({
        pos: [-0.46 + descend * 0.06, hoverY, -0.58 + descend * 0.14],
        mode: "stand",
        yaw: 0.48 + panBeam * 0.24,
        lean: 0.12,
        headYaw: -0.14 + panBeam * 0.12,
        expr: isShocked ? "shock" : "focused",
        sweat: isShocked,
        lookX: 0.16,
        blink,
        walkPhase: f * 0.012,
        handR: [aimX + 0.45, 0.62 + aimY * 0.25, 0.52 + aimZ * 0.2],
        handL: [-0.30, 0.58 + Math.sin(f * 0.12) * 0.04, 0.24],
      });
      d.seaDiver.handWorld("R", this.tmpHandPos);
      d.diveLantern.position.copy(this.tmpHandPos);
      d.diveLantern.lookAt(
        panBeam > 0.5 ? 0.68 : -0.92,
        panBeam > 0.5 ? 0.16 : 0.28,
        panBeam > 0.5 ? 0.96 : 0.58
      );
    } else if (setId === "deck_dusk" && d.deckCrew1 && d.deckCrew2 && d.deckTosser && d.deckLump && d.deckCratePos) {
      // Crew faces 3/4 toward the camera (-Z) cleanly separated across deck!
      d.deckCrew1.pose({
        pos: [-1.18, 0, 1.45],
        mode: "stand",
        yaw: 2.72,
        expr: "laugh",
        blink,
        handL: [-0.26, 1.05 + Math.sin(f * 0.28) * 0.08, 0.22],
        handR: [0.28, 1.02 + Math.cos(f * 0.28) * 0.08, 0.24],
      });
      d.deckCrew2.pose({
        pos: [0.18, 0, 1.62],
        mode: "stand",
        yaw: -2.62,
        expr: "grin",
        blink,
        handL: [-0.28, 0.96 + Math.cos(f * 0.25) * 0.06, 0.26],
        handR: [0.26, 0.98 + Math.sin(f * 0.25) * 0.06, 0.22],
      });

      const tossU = smooth((f - F_TOSS_ROCK) / 38);
      const throwArm = f < F_TOSS_ROCK ? 0.0 : Math.sin(Math.min(1, (f - F_TOSS_ROCK) / 20) * Math.PI);
      d.deckTosser.pose({
        pos: [1.02, 0, 0.58],
        mode: "stand",
        yaw: 2.48 - tossU * 0.45,
        lean: 0.08 + throwArm * 0.14,
        expr: "smug",
        lookX: 0.18,
        blink,
        handL: [-0.36, 0.80 + throwArm * 0.34, 0.28 + throwArm * 0.20],
        handR: [0.24, 0.58, 0.16],
      });

      if (f < F_TOSS_ROCK) {
        d.deckTosser.handWorld("L", this.tmpHandPos);
        d.deckLump.group.position.copy(this.tmpHandPos).add(new THREE.Vector3(-0.08, 0.02, 0.0));
        d.deckLump.group.rotation.set(0.2, 0.4, 0.1);
      } else {
        const [cx, cy, cz] = d.deckCratePos;
        const sx = 1.15, sy = 0.88, sz = 0.45;
        const arcY = Math.sin(tossU * Math.PI) * 0.72;
        d.deckLump.group.position.set(
          sx + (cx - sx) * tossU,
          sy + (cy - sy) * tossU + arcY,
          sz + (cz - sz) * tossU
        );
        d.deckLump.group.rotation.set(tossU * 2.8, 0.4 + tossU * 1.9, tossU * 1.6);
      }
    } else if (setId === "museum_night" && d.museumSpecimen && d.museumCurator) {
      const flipU = smooth((f - F_FLIP) / 28);
      const frozen = f >= F_FREEZE;
      d.museumSpecimen.group.rotation.set(flipU * 0.55, 0.25 + flipU * 0.4, flipU * 0.2);
      d.museumCurator.pose({
        pos: [0.42, 0, -0.58],
        mode: "stand",
        yaw: -2.26,
        lean: frozen ? -0.05 : 0.12,
        headYaw: frozen ? 0.36 : 0.20,
        headPitch: frozen ? -0.04 : 0.14,
        expr: frozen ? "shock" : f >= F_FLIP ? "suspicious" : "focused",
        sweat: frozen,
        lookX: -0.18,
        blink,
        handL: [-0.24, 0.88 + flipU * 0.08, 0.36],
        handR: [0.22, 0.90 + (frozen ? 0.12 : 0), 0.34],
      });
    } else if (setId === "gears_macro" && d.macroSpecimen) {
      d.macroSpecimen.update(f);
      d.macroSpecimen.group.rotation.y = 0.25 + Math.sin(f * 0.04) * 0.08;
    } else if (setId === "mechanism_cutaway" && d.cutawayMechanism) {
      const expIn = smooth((f - 682) / 42);
      const expOut = smooth((f - 782) / 40);
      const explode = expIn * 0.72 * (1 - 0.55 * expOut);
      d.cutawayMechanism.update(f, explode);
      d.cutawayMechanism.group.rotation.y = Math.sin((f - 670) * 0.025) * 0.36;
    } else if (setId === "xray_lab" && d.xrayLab && d.xrayScientist) {
      const mode: "moon" | "eclipse" | "olympics" =
        f >= F_OLYMPICS ? "olympics" : f >= F_ECLIPSE ? "eclipse" : f >= F_MOON ? "moon" : "moon";
      d.xrayLab.update(f, mode);
      d.xrayScientist.pose({
        pos: [-0.68, 0, -0.45],
        mode: "stand",
        yaw: 0.48,
        lean: 0.06,
        headYaw: -0.14,
        expr: f >= F_ECLIPSE ? "grin" : "shock",
        lookX: 0.22,
        blink,
        handR: [0.28, 0.92 + Math.sin(f * 0.08) * 0.03, 0.34],
        handL: [-0.22, 0.62, 0.18],
      });
    } else if (setId === "cosmos_abyss" && d.cosmosFinale) {
      d.cosmosFinale.device.update(f);
      d.cosmosFinale.bubbles.update(f);
      d.cosmosFinale.orrery.rotation.y = (f - 1008) * 0.032;
      d.cosmosFinale.orrery.position.y = 1.08 + Math.sin(f * 0.08) * 0.035;
    }
  }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene, gl?: THREE.WebGLRenderer): THREE.Vector3 {
    const s = SHOTS[id - 1] ?? SHOTS[0];
    const preset = resolveLightMode(s.light);
    const L = LIGHTS[preset];

    ensureSetBuilt(this.sets, s.set, this.root);
    for (const [k, grp] of Object.entries(this.sets.groups)) {
      if (grp) grp.visible = k === s.set;
    }

    const c = camAt(id, f);
    cam.position.set(...c.pos);
    cam.fov = c.fov;
    cam.updateProjectionMatrix();
    this.tmpTarget.set(...c.look);
    cam.lookAt(this.tmpTarget);
    if (c.roll) cam.rotateZ((c.roll * Math.PI) / 180);
    cam.updateMatrixWorld();

    const sdir = this.sunDirFor(id);
    this.applyLight(s, sdir, scene, gl);

    this.sun.position.copy(this.tmpTarget).addScaledVector(sdir, 36);
    this.sun.target.position.copy(this.tmpTarget);
    this.sun.target.updateMatrixWorld();
    this.fill.position.copy(this.tmpTarget).addScaledVector(sdir, -24).add(new THREE.Vector3(0, 14, 0));
    this.fill.target.position.copy(this.tmpTarget);
    this.fill.target.updateMatrixWorld();

    this.sky.position.copy(cam.position);
    const hasSun = L.sunDisc !== "#000000" && !s.underwater && preset !== "rain_overcast" && preset !== "night_warm_spill";
    this.sunDisc.visible = hasSun;
    this.sunHalo.visible = hasSun;
    if (hasSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sdir, 780);
      this.sunDisc.scale.set(L.sunDiscScale * 0.74, L.sunDiscScale * 0.74, 1);
      (this.sunDisc.material as THREE.SpriteMaterial).color
        .set(preset === "dusk_purple_gold" ? "#ffbe68" : L.sunDisc)
        .multiplyScalar(preset === "dusk_purple_gold" ? 2.4 : 2.1);
      this.sunHalo.position.copy(cam.position).addScaledVector(sdir, 720);
      this.sunHalo.scale.set(L.sunHaloScale * 0.90, L.sunHaloScale * 0.90, 1);
      const hm = this.sunHalo.material as THREE.SpriteMaterial;
      hm.color
        .set(preset === "dusk_purple_gold" ? "#ff7d3b" : "#ffeec2")
        .multiplyScalar(preset === "dusk_purple_gold" ? 0.85 : 0.55);
      hm.opacity = preset === "dusk_purple_gold" ? 0.44 : 0.45;
    }

    this.animateProps(f, s.set);
    return this.tmpTarget;
  }
}
