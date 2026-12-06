// Modular lazy 3D set builders for "The Ancient Computer Found Underwater" (Antikythera Mechanism).
// Supports per-shot lazy construction (buildSetById) so each per-shot Remotion worker only constructs
// the set it actually renders, cutting startup time and memory under software GL (swangle).
import * as THREE from "three";
import { NOINK } from "./ink";
import { HeroRig25D } from "./rig25d";
import { addPainterlyTrees, buildInstancedGrass, buildStylizedClouds } from "./env_props";
import {
  AntikytheraHandle,
  attachDivingHelmet,
  BoatHandle,
  BubbleHandle,
  buildAntikytheraDevice,
  buildCosmosAbyssScene,
  buildDiveLantern,
  buildDuskDeckScene,
  buildGreekDivingBoat,
  buildMuseumWorkshop,
  buildSeafloorWreck,
  buildXrayLabScene,
} from "./props_antikythera";
import type { SetId } from "./story";

export type BuiltSets = {
  groups: Partial<Record<SetId, THREE.Group>>;
  dyn: {
    boat?: BoatHandle;
    boatCaptain?: HeroRig25D;
    boatDiver?: HeroRig25D;
    boatRelic?: AntikytheraHandle;
    seaBubbles?: BubbleHandle;
    seaDiver?: HeroRig25D;
    seaLump?: AntikytheraHandle;
    diveLantern?: THREE.Group;
    deckCrew1?: HeroRig25D;
    deckCrew2?: HeroRig25D;
    deckTosser?: HeroRig25D;
    deckLump?: AntikytheraHandle;
    deckCratePos?: [number, number, number];
    museumCurator?: HeroRig25D;
    museumSpecimen?: AntikytheraHandle;
    macroSpecimen?: AntikytheraHandle;
    cutawayMechanism?: AntikytheraHandle;
    xrayLab?: ReturnType<typeof buildXrayLabScene>;
    xrayScientist?: HeroRig25D;
    cosmosFinale?: ReturnType<typeof buildCosmosAbyssScene>;
  };
};

export function createBuiltSets(): BuiltSets {
  return { groups: {}, dyn: {} };
}

export function ensureSetBuilt(sets: BuiltSets, setId: SetId, root: THREE.Object3D) {
  if (sets.groups[setId]) return;
  const d = sets.dyn;

  if (setId === "boat_day") {
    const gBoat = new THREE.Group();
    root.add(gBoat);
    sets.groups.boat_day = gBoat;

    const seaDay = new THREE.Mesh(
      new THREE.PlaneGeometry(280, 280).rotateX(-Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        color: "#1584ba",
        roughness: 0.16,
        metalness: 0.14,
        clearcoat: 0.92,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.45,
      })
    );
    seaDay.receiveShadow = true;
    seaDay.layers.set(NOINK);
    gBoat.add(seaDay);

    const islandMat = new THREE.MeshStandardMaterial({ color: "#b89f78", roughness: 0.9, flatShading: true });
    const hillL = new THREE.Mesh(new THREE.ConeGeometry(16, 11, 8), islandMat);
    hillL.scale.set(1.6, 1.0, 1.1);
    hillL.position.set(-14, 4.2, -26);
    const hillR = new THREE.Mesh(new THREE.ConeGeometry(14, 9.5, 8), islandMat);
    hillR.scale.set(1.5, 1.0, 1.1);
    hillR.position.set(15, 3.6, -29);
    const shoreStrip = new THREE.Mesh(
      new THREE.BoxGeometry(58, 2.2, 16),
      new THREE.MeshStandardMaterial({ color: "#559c42", roughness: 0.92 })
    );
    shoreStrip.position.set(0, 0.2, -23);
    gBoat.add(hillL, hillR, shoreStrip);
    gBoat.add(buildInstancedGrass({ count: 420, xRange: [-22, 22], zRange: [-28, -16], y: 1.25, seed: 108 }));
    addPainterlyTrees(
      gBoat,
      [
        [-10.5, -19, 1.35],
        [-5.2, -21, 1.2],
        [6.5, -20, 1.3],
        [11.8, -18.5, 1.45],
      ],
      "daylight_vivid"
    );
    gBoat.add(
      buildStylizedClouds("daylight_vivid", [
        [-18, 19, -75, 3.5],
        [15, 24, -88, 4.2],
        [-2, 30, -104, 4.8],
      ])
    );

    const boat = buildGreekDivingBoat();
    boat.group.rotation.y = -0.18;
    gBoat.add(boat.group);

    d.boat = boat;
    d.boatCaptain = new HeroRig25D(boat.group, {
      outfit: "#1e50a2",
      collar: "#ffffff",
      belt: "#241e1c",
      buckleColor: "#e6b842",
      hat: "cap",
      hatColor: "#143873",
      glassesOnForehead: true,
      scale: 0.68,
      outlineScale: 1.25,
    });
    d.boatDiver = new HeroRig25D(boat.group, {
      outfit: "#e66a24",
      hoodie: true,
      hat: "beanie",
      hatColor: "#c82d2d",
      scale: 0.66,
      outlineScale: 1.22,
    });
    const boatRelic = buildAntikytheraDevice({ mode: "encrusted", scale: 0.56, outlined: true });
    boatRelic.group.position.set(-0.12, 1.38, 0.62);
    boat.group.add(boatRelic.group);
    d.boatRelic = boatRelic;
  } else if (setId === "seabed_wreck") {
    const gSea = new THREE.Group();
    root.add(gSea);
    sets.groups.seabed_wreck = gSea;

    const wreck = buildSeafloorWreck();
    gSea.add(wreck.group);
    d.seaBubbles = wreck.bubbles;
    d.seaLump = wreck.lump;

    const seaDiver = new HeroRig25D(gSea, {
      outfit: "#8f856b",
      vest: "#5c5342",
      belt: "#3b2c20",
      buckleColor: "#e2b242",
      scale: 0.92,
      outlineScale: 1.22,
    });
    attachDivingHelmet(seaDiver, 1.2);
    d.seaDiver = seaDiver;
    d.diveLantern = buildDiveLantern();
    gSea.add(d.diveLantern);
  } else if (setId === "deck_dusk") {
    const gDusk = new THREE.Group();
    root.add(gDusk);
    sets.groups.deck_dusk = gDusk;

    const duskDeck = buildDuskDeckScene();
    gDusk.add(duskDeck.group);
    gDusk.add(
      buildStylizedClouds("dusk_purple_gold", [
        [-18, 15, 78, 3.8],
        [20, 18, 84, 4.2],
        [0, 26, 98, 4.9],
      ])
    );

    d.deckLump = duskDeck.tossedLump;
    d.deckCratePos = duskDeck.cratePos;
    d.deckCrew1 = new HeroRig25D(gDusk, {
      outfit: "#1e56a8",
      collar: "#f4f6fa",
      belt: true,
      hat: "beanie",
      hatColor: "#d93636",
      scale: 0.88,
      outlineScale: 1.2,
    });
    d.deckCrew2 = new HeroRig25D(gDusk, {
      outfit: "#f0f2f7",
      vest: "#2a4a78",
      belt: true,
      hairStyle: "swept",
      hairColor: "#241a18",
      scale: 0.90,
      outlineScale: 1.2,
    });
    d.deckTosser = new HeroRig25D(gDusk, {
      outfit: "#d97b24",
      collar: "#ffffff",
      belt: "#1d1a1f",
      hat: "cap",
      hatColor: "#1d3d6e",
      scale: 0.82,
      outlineScale: 1.22,
    });
  } else if (setId === "museum_night") {
    const gMuseum = new THREE.Group();
    root.add(gMuseum);
    sets.groups.museum_night = gMuseum;

    const museum = buildMuseumWorkshop();
    museum.specimen.group.scale.setScalar(0.62);
    gMuseum.add(museum.group);
    d.museumSpecimen = museum.specimen;
    d.museumCurator = new HeroRig25D(gMuseum, {
      outfit: "#2d3b59",
      suit: true,
      tie: "#b82e2e",
      belt: true,
      hairStyle: "parted",
      hairColor: "#332622",
      glasses: true,
      scale: 0.84,
      outlineScale: 1.22,
    });
  } else if (setId === "gears_macro") {
    const gMacro = new THREE.Group();
    root.add(gMacro);
    sets.groups.gears_macro = gMacro;

    const macroDesk = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.88, 1.6),
      new THREE.MeshStandardMaterial({ color: "#54341e", roughness: 0.56 })
    );
    macroDesk.position.set(0, 0.44, -1.15);
    macroDesk.receiveShadow = true;
    const macroTray = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.04, 0.68),
      new THREE.MeshStandardMaterial({ color: "#195238", roughness: 0.9 })
    );
    macroTray.position.set(0.05, 0.90, -1.04);
    macroTray.receiveShadow = true;
    const macroLampGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5, 3.2, 1.0), toneMapped: false })
    );
    macroLampGlow.position.set(-0.35, 1.55, -1.25);
    macroLampGlow.layers.set(NOINK);
    gMacro.add(macroDesk, macroTray, macroLampGlow);

    const macroSpecimen = buildAntikytheraDevice({ mode: "cracked_open", scale: 0.92, outlined: true });
    macroSpecimen.group.position.set(0.06, 0.93, -1.04);
    macroSpecimen.group.rotation.set(0.10, 0.25, 0.0);
    gMacro.add(macroSpecimen.group);
    d.macroSpecimen = macroSpecimen;
  } else if (setId === "mechanism_cutaway") {
    const gCut = new THREE.Group();
    root.add(gCut);
    sets.groups.mechanism_cutaway = gCut;

    const rotundaFloor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 36).rotateX(-Math.PI / 2),
      new THREE.MeshPhysicalMaterial({ color: "#1c2033", roughness: 0.22, clearcoat: 0.8, envMapIntensity: 1.3 })
    );
    rotundaFloor.receiveShadow = true;
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.55, 0.52, 20),
      new THREE.MeshStandardMaterial({ color: "#2d3247", roughness: 0.45, metalness: 0.2 })
    );
    pedestal.position.y = 0.26;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    gCut.add(rotundaFloor, pedestal);

    const colMat = new THREE.MeshStandardMaterial({ color: "#cfc9be", roughness: 0.68 });
    for (let i = 0; i < 8; i++) {
      const a = Math.PI + (i / 7 - 0.5) * Math.PI * 0.95;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 5.8, 14), colMat);
      col.position.set(Math.sin(a) * 6.5, 2.9, Math.cos(a) * 6.5);
      col.castShadow = true;
      gCut.add(col);
    }
    gCut.add(
      buildStylizedClouds("dusk_purple_gold", [
        [-16, 12, -55, 3.2],
        [18, 15, -62, 3.8],
      ])
    );

    const cutawayMechanism = buildAntikytheraDevice({ mode: "cutaway_working", scale: 1.68, outlined: true });
    cutawayMechanism.group.position.set(0, 1.24, 0);
    gCut.add(cutawayMechanism.group);
    d.cutawayMechanism = cutawayMechanism;
  } else if (setId === "xray_lab") {
    const gXray = new THREE.Group();
    root.add(gXray);
    sets.groups.xray_lab = gXray;

    const xrayLab = buildXrayLabScene();
    gXray.add(xrayLab.group);
    d.xrayLab = xrayLab;
    d.xrayScientist = new HeroRig25D(gXray, {
      outfit: "#eef2f9",
      collar: "#2a62b8",
      tie: "#1d4ed8",
      belt: "#202530",
      hairStyle: "bob",
      hairColor: "#2e1f1c",
      glasses: true,
      nameTag: "DR. CT",
      scale: 0.86,
      outlineScale: 1.22,
    });
  } else if (setId === "cosmos_abyss") {
    const gCosmos = new THREE.Group();
    root.add(gCosmos);
    sets.groups.cosmos_abyss = gCosmos;

    const cosmosFinale = buildCosmosAbyssScene();
    gCosmos.add(cosmosFinale.group);
    d.cosmosFinale = cosmosFinale;
  }
}
