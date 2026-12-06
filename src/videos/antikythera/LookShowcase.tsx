// 4-frame 720x1280 verification showcase for the Hybrid 2.5D Cinematic Look pipeline.
//   frame 0 -> daylight_vivid   : through-windshield quarter shot (outlined 2.5D driver + clearcoat car + stylized clouds)
//   frame 1 -> dusk_purple_gold : low rear-quarter highway sunset (blooming LED taillights & opposing headlights + warm tree rim)
//   frame 2 -> rain_overcast    : interior cockpit OTS + animated wipers + diagonal rain + wet asphalt taillight streaks + ● REC HUD
//   frame 3 -> night_warm_spill : moonlit navy exterior contrasted with warm amber interior/garage spill + desk micro-props
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { PRESET_LIGHTS, PRESET_LOOK, PresetId } from "./lights";
import { getPresetEnvMap } from "./envmap";
import { InkPass, NOINK, noInkFallback } from "./ink";
import { LensBlurPass } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { CHAR_CEL_UNIFORMS, HeroRig25D } from "./rig25d";
import { buildCarCockpit, buildDetailedCar } from "./vehicles";
import {
  addPainterlyTrees,
  addWetLightStreak,
  buildDeskFlipCalendar,
  buildFramedPhoto,
  buildHighwayRoad,
  buildInstancedGrass,
  buildRainStreaks,
  buildRoadSign,
  buildStylizedClouds,
  RainHandle,
} from "./env_props";
import { ctex } from "./paint";
import { untone } from "./shade";
import { CameraHUD, PopCaptions } from "./OverlayLayer";

export const LOOK_SHOWCASE_FRAMES = 4;

const FRAMES: PresetId[] = [
  "daylight_vivid",
  "dusk_purple_gold",
  "rain_overcast",
  "night_warm_spill",
];

const discTex = () =>
  ctex(
    "lookSunDisc",
    128,
    128,
    (g) => {
      const gr = g.createRadialGradient(64, 64, 48, 64, 64, 64);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.82, "rgba(255,244,210,0.92)");
      gr.addColorStop(1, "rgba(255,220,160,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    },
    false
  );

const haloTex = () =>
  ctex(
    "lookSunHalo",
    256,
    256,
    (g) => {
      const im = g.createImageData(256, 256);
      for (let y = 0; y < 256; y++) {
        for (let x = 0; x < 256; x++) {
          const u = Math.hypot(x - 127.5, y - 127.5) / 128;
          const a =
            (0.62 * Math.exp(-((u / 0.22) ** 2)) + 0.36 * Math.exp(-((u / 0.58) ** 2))) *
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

const makeBloom = () => {
  const b = new BloomEffect({
    blendFunction: BlendFunction.ADD,
    intensity: 0.65,
    luminanceThreshold: 0.92,
    luminanceSmoothing: 0.24,
    mipmapBlur: true,
    levels: 4,
    radius: 0.68,
  });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((720 * w) / Math.max(h, 1)), 720);
  return b;
};

type ShowcaseRig = {
  root: THREE.Group;
  groups: Record<PresetId, THREE.Group>;
  sky: THREE.Mesh;
  skyMat: THREE.ShaderMaterial;
  sunDisc: THREE.Sprite;
  sunHalo: THREE.Sprite;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  warmSpill: THREE.PointLight;
  rain: RainHandle;
  fog: THREE.Fog;
};

function buildShowcaseRig(): ShowcaseRig {
  const root = new THREE.Group();

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      c0: { value: new THREE.Color() },
      c1: { value: new THREE.Color() },
      c2: { value: new THREE.Color() },
      c3: { value: new THREE.Color() },
      c4: { value: new THREE.Color() },
      e: { value: new THREE.Vector4() },
      uGain: { value: 1.0 },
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
        vec3 c = mix(c0, c1, smoothstep(-0.04, e.x, el));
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
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), skyMat);
  sky.renderOrder = -2;
  sky.frustumCulled = false;
  sky.layers.set(NOINK);
  root.add(sky);

  const sunDisc = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: discTex(),
      color: new THREE.Color(4.8, 3.2, 1.6),
      fog: false,
      depthWrite: false,
      toneMapped: false,
    })
  );
  const sunHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex(),
      color: new THREE.Color(1.4, 0.78, 0.36),
      fog: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  sunDisc.renderOrder = -1;
  sunHalo.renderOrder = -0.5;
  sunDisc.layers.set(NOINK);
  sunHalo.layers.set(NOINK);
  root.add(sunDisc, sunHalo);

  const hemi = new THREE.HemisphereLight("#bfe0ff", "#5b7d48", 0.9);
  const sun = new THREE.DirectionalLight("#fff6df", 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 110;
  sun.shadow.camera.left = -20;
  sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  const fill = new THREE.DirectionalLight("#7faeff", 0.65);
  const warmSpill = new THREE.PointLight("#ff9e3d", 0, 14, 1.6);
  root.add(hemi, sun, sun.target, fill, fill.target, warmSpill);

  const fog = new THREE.Fog("#9ad0ff", 45, 320);

  // =========================================================================
  // 0) DAYLIGHT_VIVID — Through-windshield front-quarter shot
  // =========================================================================
  const gDay = new THREE.Group();
  root.add(gDay);
  {
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: "#4da33b", roughness: 0.94 })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.y = -0.04;
    lawn.receiveShadow = true;
    lawn.layers.set(NOINK);
    gDay.add(lawn);

    const road = buildHighwayRoad({
      width: 14.2,
      length: 170,
      wet_road: false,
      guardrails: true,
      soundWalls: false,
      streetlamps: true,
      lampsLit: false,
      lampSpacing: 26,
    });
    gDay.add(road);

    gDay.add(
      buildInstancedGrass({
        count: 950,
        xRange: [-28, 28],
        zRange: [-55, 22],
        excludeX: [-7.5, 7.5],
        scaleRange: [0.95, 2.05],
        y: -0.02,
        seed: 101,
      })
    );

    addPainterlyTrees(
      gDay,
      [
        [-11.8, -4, 1.25],
        [-15.2, -16, 1.55],
        [-12.4, -29, 1.38],
        [-19.5, -42, 1.75],
        [11.4, -6, 1.32],
        [14.8, -19, 1.52],
        [11.8, -33, 1.44],
        [18.2, -46, 1.8],
        [-10.8, 10, 1.15],
        [11.6, 11, 1.22],
      ],
      "daylight_vivid"
    );

    // Stylized flat-shaded puffy 3D clouds arranged right behind the hero car in upper vertical frame
    gDay.add(
      buildStylizedClouds("daylight_vivid", [
        [-18, 22, -78, 3.6],
        [16, 28, -94, 4.3],
        [-3, 35, -112, 4.9],
        [-34, 17, -68, 2.8],
        [32, 20, -80, 3.2],
      ])
    );

    // Subtle suburban roofline silhouettes far left/right for rich depth
    const houseColors = ["#f4ebd9", "#f0c9a8", "#d6e2f0"];
    const roofMat = new THREE.MeshStandardMaterial({ color: "#b64d36", roughness: 0.78 });
    [
      [-23, -24, 0.25, 0],
      [23, -27, -0.2, 1],
      [-26, -39, 0.12, 2],
    ].forEach(([hx, hz, yaw, ci]) => {
      const hg = new THREE.Group();
      hg.position.set(hx, 0, hz);
      hg.rotation.y = yaw;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 4.4, 5.2),
        new THREE.MeshStandardMaterial({ color: houseColors[ci], roughness: 0.85 })
      );
      body.position.y = 2.2;
      body.castShadow = true;
      body.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.2, 4), roofMat);
      roof.position.y = 5.45;
      roof.rotation.y = Math.PI / 4;
      hg.add(body, roof);
      gDay.add(hg);
    });

    // Hero glossy crimson clearcoat sedan in crisp front-quarter showing full grille, LEDs, 5-spoke rims & windshield
    const car = buildDetailedCar({
      color: "#c81d25",
      bodyStyle: "sedan",
      rimColor: "#eef3fa",
      caliperColor: "#f5b800",
      interiorColor: "#1f2430",
      plateText: "DAY-25D",
      headlightsOn: true,
      headlightPower: 2.8,
      taillightPower: 1.6,
      glassOpacity: 0.34,
      glassTintRgba: "rgba(95, 168, 240, 0.12)",
      glassStreakRgba: "rgba(255, 255, 255, 0.56)",
      reflectionStrength: 0.72,
      mph: 36,
      infotainmentTitle: "SUNSET BLVD",
      infotainmentSub: "1.2 MI • CLEAR",
    });
    car.group.position.set(0.35, 0, -0.15);
    car.group.rotation.y = 0.08;
    car.setFrontSteer(0.24);
    gDay.add(car.group);

    // Hybrid 2.5D outlined driver seated cleanly under sedan roof with eyes/mouth above steering wheel
    const driver = new HeroRig25D(car.group, {
      outfit: "#1e6ef0",
      collar: "#ffffff",
      belt: "#1d1a1f",
      buckleColor: "#f2c144",
      seatbelt: true,
      hairStyle: "swept",
      hairColor: "#241b18",
      glassesOnForehead: true,
      glassesColor: "#14161e",
      earbuds: true,
      scale: 0.67,
      outlineScale: 1.25,
    });
    const ds = car.driverSeatPos;
    const sc = 0.67;
    const dy = ds[1] + 0.01;
    // rig25d local: shL is at -X, shR is at +X; match wheelGripR (-X) and wheelGripL (+X) so arms stay uncrossed
    driver.pose({
      pos: [ds[0], dy, ds[2] + 0.04],
      mode: "seated",
      lean: 0.05,
      headYaw: -0.34,
      headPitch: 0.0,
      headRoll: 0.04,
      expr: "smug",
      lookX: -0.24,
      lookY: 0.02,
      sweat: false,
      handL: [(car.wheelGripR[0] - ds[0]) / sc, (car.wheelGripR[1] - dy) / sc, (car.wheelGripR[2] - (ds[2] + 0.04)) / sc],
      handR: [(car.wheelGripL[0] - ds[0]) / sc, (car.wheelGripL[1] - dy) / sc, (car.wheelGripL[2] - (ds[2] + 0.04)) / sc],
    });

    // Companion passenger grinning cleanly behind windshield
    const pass = new HeroRig25D(car.group, {
      outfit: "#f59e0b",
      hoodie: true,
      seatbelt: true,
      hairStyle: "bob",
      hairColor: "#4a2c20",
      scale: 0.64,
      outlineScale: 1.22,
    });
    const ps = car.passengerSeatPos;
    pass.pose({
      pos: [ps[0], ps[1] + 0.02, ps[2] + 0.01],
      mode: "seated",
      lean: 0.04,
      headYaw: -0.22,
      headRoll: -0.05,
      expr: "grin",
      lookX: -0.18,
      handL: [-0.20, 0.42, 0.28],
      handR: [0.16, 0.56, 0.24],
    });

    // Distant second car on opposing lane for living highway context
    const bgCar = buildDetailedCar({
      color: "#1b9e68",
      bodyStyle: "suv",
      headlightsOn: true,
      headlightPower: 1.8,
      glassOpacity: 0.55,
      plateText: "HWY-09",
    });
    bgCar.group.position.set(-3.4, 0, -24);
    bgCar.group.rotation.y = Math.PI;
    gDay.add(bgCar.group);
  }

  // =========================================================================
  // 1) DUSK_PURPLE_GOLD — Low rear-quarter highway sunset with blooming lights
  // =========================================================================
  const gDusk = new THREE.Group();
  root.add(gDusk);
  {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 260),
      new THREE.MeshStandardMaterial({ color: "#273047", roughness: 0.94 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.receiveShadow = true;
    ground.layers.set(NOINK);
    gDusk.add(ground);

    const road = buildHighwayRoad({
      width: 15.0,
      length: 190,
      wet_road: false,
      guardrails: true,
      soundWalls: false,
      streetlamps: true,
      lampsLit: true,
      lampColor: "#ffb95e",
      lampSpacing: 22,
    });
    gDusk.add(road);

    gDusk.add(
      buildInstancedGrass({
        count: 900,
        xRange: [-28, 28],
        zRange: [-18, 72],
        excludeX: [-7.8, 7.8],
        baseColors: ["#2d4e3e", "#3d6245", "#243b38", "#4d6e42"],
        scaleRange: [1.0, 2.1],
        y: -0.02,
        seed: 202,
      })
    );

    addPainterlyTrees(
      gDusk,
      [
        [-11.4, 8, 1.48],
        [-13.8, 22, 1.78],
        [-11.2, 36, 1.62],
        [-15.8, 52, 1.95],
        [11.2, 10, 1.52],
        [13.8, 24, 1.82],
        [11.4, 39, 1.65],
        [16.2, 56, 2.0],
      ],
      "dusk_purple_gold"
    );

    // Overhead highway exit gantry sign ahead
    const sign = buildRoadSign({
      header: "EXIT 42",
      main: "PACIFIC HWY",
      sub: "WEST  •  1/2 MILE  ↑",
      bgColor: "#0e6641",
      width: 6.4,
      height: 2.3,
      gantry: true,
    });
    sign.position.set(1.2, 0, 34);
    sign.rotation.y = Math.PI; // face camera looking toward +Z
    gDusk.add(sign);

    // Golden-rimmed sunset cumulus clouds flanking low sun toward +Z
    gDusk.add(
      buildStylizedClouds("dusk_purple_gold", [
        [-22, 18, 92, 4.1],
        [24, 21, 96, 4.5],
        [0, 31, 118, 5.2],
        [-38, 14, 78, 3.1],
        [36, 16, 84, 3.4],
      ])
    );

    // Hero glossy deep sapphire-blue coupe cleanly centered in lower-left/center showing FULL blazing ruby taillight bar + 5-spoke wheels!
    const heroCar = buildDetailedCar({
      color: "#143884",
      bodyStyle: "coupe",
      rimColor: "#e8eef8",
      caliperColor: "#ff332b",
      plateText: "DUSK-77",
      headlightsOn: true,
      headlightPower: 5.2,
      taillightPower: 7.4,
      volumetricBeams: true,
      glassOpacity: 0.44,
      glassTintRgba: "rgba(62, 50, 110, 0.24)",
      glassStreakRgba: "rgba(255, 198, 130, 0.55)",
      reflectionStrength: 0.85,
    });
    heroCar.group.position.set(0.42, 0, 7.3);
    heroCar.group.rotation.y = -0.06;
    gDusk.add(heroCar.group);

    // Warm ruby taillight bounce streaks behind hero coupe on sunset asphalt
    addWetLightStreak(gDusk, {
      x: -0.15,
      z: 2.4,
      width: 1.45,
      length: 5.8,
      color: "#ff1612",
      intensity: 3.4,
      seed: 12,
    });
    addWetLightStreak(gDusk, {
      x: 1.02,
      z: 2.5,
      width: 1.45,
      length: 5.8,
      color: "#ff1612",
      intensity: 3.4,
      seed: 19,
    });

    // Driver cleanly seated inside hero coupe
    const duskDriver = new HeroRig25D(heroCar.group, {
      outfit: "#e63946",
      hairStyle: "spiky",
      hairColor: "#1b161b",
      glassesOnForehead: true,
      scale: 0.64,
    });
    duskDriver.pose({
      pos: [heroCar.driverSeatPos[0], heroCar.driverSeatPos[1] - 0.08, heroCar.driverSeatPos[2]],
      mode: "seated",
      headYaw: 0.14,
      expr: "focused",
    });

    // Opposing crimson sedan in right lane with blazing HDR warm-white LED headlights + silky volumetric beams
    const oppCar = buildDetailedCar({
      color: "#b8242e",
      bodyStyle: "sedan",
      plateText: "SUN-99",
      headlightsOn: true,
      headlightPower: 7.2,
      taillightPower: 4.5,
      volumetricBeams: true,
      glassOpacity: 0.50,
    });
    oppCar.group.position.set(-2.65, 0, 16.5);
    oppCar.group.rotation.y = Math.PI + 0.04;
    gDusk.add(oppCar.group);

    // Warm headlight sheen in front of opposing car
    addWetLightStreak(gDusk, {
      x: -2.05,
      z: 9.8,
      width: 1.45,
      length: 8.8,
      color: "#ffe4b0",
      intensity: 2.0,
      seed: 31,
    });
    addWetLightStreak(gDusk, {
      x: -3.25,
      z: 9.8,
      width: 1.45,
      length: 8.8,
      color: "#ffe4b0",
      intensity: 2.0,
      seed: 37,
    });

    // Lead SUV further ahead showing glowing red taillight bar in distance
    const leadCar = buildDetailedCar({
      color: "#dfe6f0",
      bodyStyle: "suv",
      headlightsOn: true,
      headlightPower: 4.0,
      taillightPower: 6.8,
      glassOpacity: 0.55,
    });
    leadCar.group.position.set(2.35, 0, 26.5);
    gDusk.add(leadCar.group);
  }

  // =========================================================================
  // 2) RAIN_OVERCAST — Interior cockpit + wipers + rain streaks + wet reflections
  // =========================================================================
  const gRain = new THREE.Group();
  root.add(gRain);
  {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: "#1d2730", roughness: 0.9 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.layers.set(NOINK);
    gRain.add(ground);

    const wetRoad = buildHighwayRoad({
      width: 15.2,
      length: 175,
      wet_road: true,
      guardrails: true,
      soundWalls: true,
      streetlamps: true,
      lampsLit: true,
      lampColor: "#ffd18a",
      lampSpacing: 20,
    });
    gRain.add(wetRoad);

    addPainterlyTrees(
      gRain,
      [
        [-11.8, 12, 1.5],
        [-13.2, 28, 1.75],
        [-12.0, 44, 1.65],
        [11.8, 14, 1.55],
        [13.4, 30, 1.8],
        [12.2, 48, 1.7],
      ],
      "rain_overcast"
    );

    gRain.add(
      buildStylizedClouds("rain_overcast", [
        [-16, 17, 74, 4.2],
        [18, 19, 80, 4.6],
        [0, 22, 92, 5.4],
      ])
    );

    // Reusable 3D Car Cockpit Interior (hidePassengerSeat keeps OTS dash, driver & infotainment 100% unobstructed!)
    const cockpit = buildCarCockpit({
      hoodColor: "#1a3058",
      dashColor: "#161b25",
      seatColor: "#252b38",
      mph: 48,
      rpm: 2450,
      gear: "D",
      gaugeAccent: "#3ce8ff",
      screenTitle: "WET ROAD",
      screenSubtitle: "0.6 MI • SLOW DOWN",
      screenClock: "18:42",
      screenMode: "alert",
      rainDrops: true,
      glassOpacity: 0.66,
      glassStreakRgba: "rgba(186, 210, 236, 0.30)",
      domeLightIntensity: 1.8,
      hidePassengerSeat: true,
    });
    cockpit.setSteer(-0.08);
    cockpit.setWiperPhase(0.26); // sleek twin blades clearly angled mid-sweep across rain-beaded windshield!
    gRain.add(cockpit.group);

    // Outlined Hybrid 2.5D driver seated on left (+X when camera looks toward +Z), peering 3/4 so nervous face & sweat drop read!
    const rainDriver = new HeroRig25D(cockpit.group, {
      outfit: "#e85d2a",
      collar: "#f4f6fa",
      seatbelt: true,
      hairStyle: "parted",
      hairColor: "#201919",
      glassesOnForehead: true,
      earbuds: true,
      scale: 0.62,
      outlineScale: 1.22,
    });
    const cs = cockpit.driverSeatPos;
    const csc = 0.62;
    const cy = cs[1] - 0.04;
    rainDriver.pose({
      pos: [cs[0] + 0.04, cy + 0.03, cs[2] + 0.10],
      mode: "seated",
      lean: 0.08,
      headYaw: -1.78, // crisp side-glance so wide nervous eye + blue sweat drop show from rear-seat OTS!
      headPitch: 0.02,
      headRoll: 0.03,
      expr: "nervous",
      lookX: 0.35,
      lookY: 0.02,
      sweat: true,
      handL: [(cockpit.wheelGripR[0] - (cs[0] + 0.04)) / csc, (cockpit.wheelGripR[1] - (cy + 0.03)) / csc, (cockpit.wheelGripR[2] - (cs[2] + 0.10)) / csc],
      handR: [(cockpit.wheelGripL[0] - (cs[0] + 0.04)) / csc, (cockpit.wheelGripL[1] - (cy + 0.03)) / csc, (cockpit.wheelGripL[2] - (cs[2] + 0.10)) / csc],
    });

    // Lead SUV ahead with blazing full-width ruby-red LED taillight bar (positioned to show long wet streaks!)
    const leadRain = buildDetailedCar({
      color: "#222938",
      bodyStyle: "suv",
      plateText: "WET-404",
      headlightsOn: true,
      headlightPower: 4.0,
      taillightPower: 8.6,
      glassOpacity: 0.65,
    });
    leadRain.group.position.set(-0.22, 0, 18.8);
    gRain.add(leadRain.group);

    // Second sedan ahead-left for rich double red reflection lanes
    const leadRain2 = buildDetailedCar({
      color: "#8e2228",
      bodyStyle: "sedan",
      plateText: "R-812",
      headlightsOn: true,
      headlightPower: 3.4,
      taillightPower: 8.0,
      glassOpacity: 0.65,
    });
    leadRain2.group.position.set(2.95, 0, 24.2);
    gRain.add(leadRain2.group);

    // Opposing sedan in right-hand lane (-X from camera's view toward +Z) with glowing white LED headlights
    const oppRain = buildDetailedCar({
      color: "#cad4e0",
      bodyStyle: "sedan",
      plateText: "ON-21",
      headlightsOn: true,
      headlightPower: 7.8,
      taillightPower: 3.5,
      volumetricBeams: true,
      glassOpacity: 0.65,
    });
    oppRain.group.position.set(-3.45, 0, 22.8);
    oppRain.group.rotation.y = Math.PI;
    gRain.add(oppRain.group);

    // Vivid rippled red taillight, white headlight & amber lamp reflection streaks stretched down the wet asphalt!
    addWetLightStreak(gRain, { x: -0.92, z: 10.6, width: 1.95, length: 14.5, color: "#ff100c", intensity: 7.5, y: 0.02, seed: 3 });
    addWetLightStreak(gRain, { x: 0.45, z: 10.6, width: 1.95, length: 14.5, color: "#ff100c", intensity: 7.5, y: 0.02, seed: 9 });
    addWetLightStreak(gRain, { x: -0.22, z: 11.4, width: 2.95, length: 13.0, color: "#ff1d16", intensity: 4.2, y: 0.018, seed: 15 });

    addWetLightStreak(gRain, { x: 2.35, z: 14.2, width: 1.75, length: 18.0, color: "#ff1410", intensity: 6.2, y: 0.02, seed: 22 });
    addWetLightStreak(gRain, { x: 3.55, z: 14.2, width: 1.75, length: 18.0, color: "#ff1410", intensity: 6.2, y: 0.02, seed: 27 });

    addWetLightStreak(gRain, { x: -2.85, z: 12.8, width: 1.75, length: 16.5, color: "#e8f2ff", intensity: 5.2, y: 0.02, seed: 41 });
    addWetLightStreak(gRain, { x: -4.05, z: 12.8, width: 1.75, length: 16.5, color: "#e8f2ff", intensity: 5.2, y: 0.02, seed: 47 });

    // Amber streetlamp wet puddle streaks along curbs
    addWetLightStreak(gRain, { x: -5.4, z: 13.5, width: 1.5, length: 15.0, color: "#ffb85c", intensity: 3.2, y: 0.02, seed: 61 });
    addWetLightStreak(gRain, { x: 5.4, z: 13.5, width: 1.5, length: 15.0, color: "#ffb85c", intensity: 3.2, y: 0.02, seed: 68 });

    // Dense animated diagonal 3D rain streaks OUTSIDE windshield (z >= 3.0 so zero streaks inside cabin)
    const rain = buildRainStreaks({
      count: 960,
      center: [0, 3.6, 15.8],
      spanX: 20,
      spanY: 11,
      spanZ: 24,
      tiltRad: 0.26,
      color: "#d9ebff",
      opacity: 0.58,
      seed: 909,
    });
    rain.update(14);
    gRain.add(rain.mesh);

    var rainRef = rain;
  }

  // =========================================================================
  // 3) NIGHT_WARM_SPILL — Bonus 4th preset: moonlit garage + amber spill + micro-props
  // =========================================================================
  const gNight = new THREE.Group();
  root.add(gNight);
  {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({ color: "#1d2230", roughness: 0.52, metalness: 0.1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    gNight.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: "#2b3244", roughness: 0.85 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10, 4.4, 0.3), wallMat);
    backWall.position.set(0, 2.2, -3.2);
    backWall.receiveShadow = true;
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.85, 1.0),
      new THREE.MeshStandardMaterial({ color: "#68462c", roughness: 0.62 })
    );
    desk.position.set(0, 0.425, -1.6);
    desk.castShadow = true;
    desk.receiveShadow = true;
    gNight.add(backWall, desk);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(5.0, 2.8, 0.9), toneMapped: false })
    );
    bulb.position.set(0, 2.45, -1.4);
    bulb.layers.set(NOINK);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.24, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: "#222630", roughness: 0.45, side: THREE.DoubleSide })
    );
    shade.position.set(0, 2.58, -1.4);
    gNight.add(bulb, shade);

    const cal = buildDeskFlipCalendar({
      month: "NOV",
      day: "14",
      weekday: "FRIDAY",
      note: "FINAL NOTICE",
      accent: "#d93638",
    });
    cal.position.set(-0.55, 0.85, -1.42);
    cal.rotation.y = 0.28;
    cal.scale.setScalar(1.35);
    gNight.add(cal);

    const photo = buildFramedPhoto({
      title: "EMPLOYEE #1",
      bgColor: "#8ec5f4",
      shirtColor: "#1f62cc",
    });
    photo.position.set(0.62, 1.08, -1.55);
    photo.rotation.y = -0.32;
    photo.scale.setScalar(1.25);
    gNight.add(photo);

    const nightHero = new HeroRig25D(gNight, {
      outfit: "#1e3a5f",
      suit: true,
      tie: "#d62828",
      belt: true,
      hairStyle: "swept",
      hairColor: "#231a18",
      glasses: true,
      handProp: { side: "R", kind: "coffee" },
      scale: 0.95,
    });
    nightHero.pose({
      pos: [0.04, 0, -0.55],
      mode: "stand",
      yaw: 0.14,
      expr: "suspicious",
      sweat: true,
      handR: [0.28, 0.92, 0.34],
      handL: [-0.26, 0.62, 0.18],
    });

    const nightCar = buildDetailedCar({
      color: "#d9262e",
      bodyStyle: "sedan",
      headlightsOn: true,
      headlightPower: 4.5,
      taillightPower: 4.0,
      volumetricBeams: true,
    });
    nightCar.group.position.set(-3.2, 0, 1.4);
    nightCar.group.rotation.y = 0.72;
    gNight.add(nightCar.group);
  }

  return {
    root,
    groups: {
      daylight_vivid: gDay,
      dusk_purple_gold: gDusk,
      rain_overcast: gRain,
      night_warm_spill: gNight,
    },
    sky,
    skyMat,
    sunDisc,
    sunHalo,
    hemi,
    sun,
    fill,
    warmSpill,
    rain: rainRef!,
    fog,
  };
}

const CAM_FOR: Record<
  PresetId,
  { pos: [number, number, number]; look: [number, number, number]; fov: number; roll: number; sunDir: [number, number, number]; dofCInf: number; focusDist: number }
> = {
  // Full front-quarter through-windshield shot: candy crimson clearcoat sedan, honeycomb grille, glowing LEDs, 5-spoke metallic rims,
  // crisp outlined white-head driver & passenger with full headroom, cobalt sky + flat-shaded puffy clouds, painterly trees & instanced grass!
  daylight_vivid: {
    pos: [-2.85, 1.56, 5.55],
    look: [0.22, 0.94, -0.05],
    fov: 40,
    roll: -1.1,
    sunDir: [0.68, 0.60, 0.42],
    dofCInf: 3.0,
    focusDist: 6.2,
  },
  // Low rear-quarter highway chase shot: full hero blue coupe + blazing ruby-red LED taillight bar + 5-spoke alloys + opposing white headlights + purple-gold sunset!
  dusk_purple_gold: {
    pos: [-1.05, 1.00, -0.55],
    look: [0.05, 1.18, 16.5],
    fov: 47,
    roll: 1.1,
    sunDir: [0.02, 0.14, 0.99],
    dofCInf: 2.5,
    focusDist: 8.2,
  },
  // Rear-seat interior OTS cockpit POV: outlined nervous driver + sweat drop on left, glowing cyan speedometer, crisp WET ROAD screen,
  // sleek twin animated wipers mid-sweep, diagonal rain streaks & dramatic wet asphalt taillight reflections!
  rain_overcast: {
    pos: [0.02, 1.38, -1.26],
    look: [0.14, 0.96, 4.2],
    fov: 64,
    roll: -0.5,
    sunDir: [-0.28, 0.82, 0.50],
    dofCInf: 0.0,
    focusDist: 3.2,
  },
  // Night warm tungsten spill garage shot with readable calendar & framed photo
  night_warm_spill: {
    pos: [0.35, 1.45, 2.25],
    look: [-0.08, 1.05, -1.35],
    fov: 42,
    roll: 0,
    sunDir: [-0.45, 0.65, -0.60],
    dofCInf: 3.0,
    focusDist: 3.6,
  },
};

const Inner: React.FC<{ preset: PresetId }> = ({ preset }) => {
  const { camera, scene, gl } = useThree();
  const rig = useMemo(() => buildShowcaseRig(), []);
  const fx = useMemo(
    () => ({
      ink: new InkPass(scene, camera as THREE.PerspectiveCamera, { resScale: 1.0 }),
      lens: new LensBlurPass(camera as THREE.PerspectiveCamera, { maxCoC: 20, nearScale: 1.1 }),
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
  const cfg = CAM_FOR[preset];
  const L = PRESET_LIGHTS[preset];
  const K = PRESET_LOOK[preset];

  for (const [k, grp] of Object.entries(rig.groups)) {
    grp.visible = k === preset;
  }

  cam.position.set(...cfg.pos);
  cam.fov = cfg.fov;
  cam.updateProjectionMatrix();
  cam.lookAt(...cfg.look);
  if (cfg.roll) cam.rotateZ((cfg.roll * Math.PI) / 180);
  cam.updateMatrixWorld();

  // Procedural PMREM environment reflections for glossy clearcoat car paint, alloy rims & wet asphalt
  scene.environment = getPresetEnvMap(gl, preset);
  (scene as unknown as { environmentIntensity?: number }).environmentIntensity = L.envIntensity;

  const sdir = new THREE.Vector3(...cfg.sunDir).normalize();
  rig.hemi.color.set(L.sky);
  rig.hemi.groundColor.set(L.ground);
  rig.hemi.intensity = L.hemiI;

  rig.sun.color.set(L.sunCol);
  rig.sun.intensity = L.sunI;
  rig.sun.position.set(...cfg.look).addScaledVector(sdir, 40);
  rig.sun.target.position.set(...cfg.look);
  rig.sun.target.updateMatrixWorld();
  rig.sun.shadow.bias = L.bias;
  rig.sun.shadow.normalBias = L.normalBias;

  rig.fill.color.set(L.fillCol);
  rig.fill.intensity = L.fillI;
  rig.fill.position.set(...cfg.look).addScaledVector(sdir, -28).add(new THREE.Vector3(0, 14, 0));
  rig.fill.target.position.set(...cfg.look);
  rig.fill.target.updateMatrixWorld();

  rig.warmSpill.color.set(L.warmSpillCol);
  rig.warmSpill.intensity = preset === "night_warm_spill" ? L.warmSpillI * 2.4 : preset === "rain_overcast" ? 1.8 : 0;
  rig.warmSpill.position.set(preset === "rain_overcast" ? 0.1 : 0.0, preset === "rain_overcast" ? 1.38 : 2.32, preset === "rain_overcast" ? -0.15 : -1.35);

  // Sync Hybrid 2.5D character cel uniforms
  CHAR_CEL_UNIFORMS.uSunDir.value.copy(sdir);
  CHAR_CEL_UNIFORMS.uTint.value.set(...L.charTint);
  CHAR_CEL_UNIFORMS.uShadeCol.value.setRGB(
    Math.min(1, L.shade[0] * 1.9 + 0.25),
    Math.min(1, L.shade[1] * 1.9 + 0.25),
    Math.min(1, L.shade[2] * 1.9 + 0.28)
  );
  CHAR_CEL_UNIFORMS.uRimCol.value.set(L.charRimCol);
  CHAR_CEL_UNIFORMS.uRimStrength.value = L.charRimStrength;
  CHAR_CEL_UNIFORMS.uWarmPos.value.copy(rig.warmSpill.position);
  CHAR_CEL_UNIFORMS.uWarmCol.value.set(L.warmSpillCol);
  CHAR_CEL_UNIFORMS.uWarmIntensity.value = preset === "night_warm_spill" ? 2.4 : preset === "rain_overcast" ? 0.65 : 0.0;
  CHAR_CEL_UNIFORMS.uExposureGain.value = preset === "daylight_vivid" ? 1.18 : preset === "rain_overcast" ? 1.05 : 1.08;

  // Sky gradient dome (controlled gain under AgX so cobalt blue and purple-gold sunset stay rich, never washed out)
  rig.sky.position.copy(cam.position);
  const su = rig.skyMat.uniforms;
  K.sky.c.forEach((hex, idx) => untone(hex, su[`c${idx}`].value));
  su.e.value.set(
    (K.sky.e[1] * Math.PI) / 180,
    (K.sky.e[2] * Math.PI) / 180,
    (K.sky.e[3] * Math.PI) / 180,
    (K.sky.e[4] * Math.PI) / 180
  );
  su.uGain.value = preset === "daylight_vivid" ? 0.86 : preset === "dusk_purple_gold" ? 0.72 : 0.82;

  // Fog (push dusk fog farther back so dark blue-violet road shadows & taillights keep vivid contrast)
  untone(L.fog, rig.fog.color);
  rig.fog.near = preset === "dusk_purple_gold" ? 80 : L.fogNear;
  rig.fog.far = preset === "dusk_purple_gold" ? 280 : L.fogFar;
  scene.fog = rig.fog;

  // Crisp glowing sun disc & feathered halo (never blasts out the entire horizon)
  const hasSun = L.sunDisc !== "#000000" && preset !== "rain_overcast";
  rig.sunDisc.visible = hasSun;
  rig.sunHalo.visible = hasSun;
  if (hasSun) {
    rig.sunDisc.position.copy(cam.position).addScaledVector(sdir, 780);
    rig.sunDisc.scale.set(L.sunDiscScale * 0.74, L.sunDiscScale * 0.74, 1);
    (rig.sunDisc.material as THREE.SpriteMaterial).color
      .set(preset === "dusk_purple_gold" ? "#ffbe68" : L.sunDisc)
      .multiplyScalar(preset === "dusk_purple_gold" ? 2.4 : 2.1);
    rig.sunHalo.position.copy(cam.position).addScaledVector(sdir, 720);
    rig.sunHalo.scale.set(L.sunHaloScale * 0.90, L.sunHaloScale * 0.90, 1);
    const hm = rig.sunHalo.material as THREE.SpriteMaterial;
    hm.color.set(preset === "dusk_purple_gold" ? "#ff7d3b" : "#ffeec2").multiplyScalar(preset === "dusk_purple_gold" ? 0.85 : 0.55);
    hm.opacity = preset === "dusk_purple_gold" ? 0.44 : 0.45;
  }

  noInkFallback(rig.root);

  // Sync post-processing per preset
  fx.ink.set({ strength: L.inkStrength, color: L.inkColor });
  fx.bloom.intensity = L.bloomIntensity;
  fx.bloom.luminanceMaterial.threshold = L.bloomThreshold;
  fx.bloom.luminanceMaterial.smoothing = L.bloomSmoothing;
  fx.bloom.mipmapBlurPass.radius = L.bloomRadius;
  fx.lens.focus = cfg.focusDist;
  fx.lens.cInf = cfg.dofCInf;
  gradeFor(fx.grade, preset);

  return (
    <>
      <primitive object={rig.root} dispose={null} />
      {post}
    </>
  );
};

export const LookShowcase: React.FC = () => {
  const f = useCurrentFrame();
  const preset = FRAMES[Math.max(0, Math.min(FRAMES.length - 1, f))];
  const bg =
    preset === "daylight_vivid"
      ? "#165dd1"
      : preset === "dusk_purple_gold"
      ? "#2a235e"
      : preset === "rain_overcast"
      ? "#34465e"
      : "#09122b";

  return (
    <AbsoluteFill style={{ background: bg }}>
      <ThreeCanvas
        width={720}
        height={1280}
        dpr={[1, 2]}
        shadows
        gl={{
          antialias: false,
          stencil: false,
          powerPreference: "high-performance",
          toneMappingExposure: 1.0,
        }}
        camera={{ fov: 44, near: 0.12, far: 1500 }}
      >
        <Inner preset={preset} />
      </ThreeCanvas>

      {/* Diegetic camera HUD demonstrated cleanly on the rain cockpit POV still */}
      <CameraHUD
        enabled={preset === "rain_overcast"}
        mode="dashcam"
        mph={48}
        timestamp="2026/11/14  18:42:"
        forceRecOn
      />

      {/* Crisp lower-third 1-3 word bold white outlined caption demonstrated on frame 1 (dusk highway) */}
      <PopCaptions
        enabled={preset === "dusk_purple_gold"}
        staticText="ZERO BRAKES."
        bottomPct={13}
      />
    </AbsoluteFill>
  );
};
