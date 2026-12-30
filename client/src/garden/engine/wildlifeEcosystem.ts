import * as THREE from 'three';
import { groundHeightAt, groundNormalAt, isWalkableWater } from '../core/terrain';
import {
  DINOSAUR_ISLAND_CENTER,
  sampleDinosaurIslandMask,
  sampleIslandObservationHeight,
} from '../core/dinosaurIsland';
import {
  SPECIES_CATALOG,
  WILDLIFE_SPAWNS,
  WildlifeAgent,
  type WildlifeSpeciesId,
} from '../core/wildlife';
import {
  PREHISTORIC_RIG_BUILDERS,
  animatePrehistoricRig,
  type AnimalRigParts,
} from './dinosaurRigs';
import {
  buildCurvedBambooCulmGeo,
  buildTaperedTube,
  safeMerge,
} from './geometryBuilders';
import { createSoftFurTexture, createStoneTexture } from './textures';

interface AnimalRig extends AnimalRigParts {
  agent: WildlifeAgent;
  phase: number;
}

export interface WildlifeWarningInfo {
  species: WildlifeSpeciesId;
  title: string;
  subtitle: string;
}

export interface WildlifeEcosystemBundle {
  group: THREE.Group;
  agents: WildlifeAgent[];
  findNearestSpecies: (px: number, pz: number, maxDist?: number) => { species: WildlifeSpeciesId; dist: number; agent: WildlifeAgent } | null;
  hasLionWarning: () => boolean;
  getActiveWarning: () => WildlifeWarningInfo | null;
  update: (dt: number, elapsed: number, playerX: number, playerZ: number) => void;
  dispose: () => void;
}

/** Graceful sculpted Meadow Deer (zero boxy shapes). */
function buildDeerRig(variant: number, disposables: Array<{ dispose: () => void }>): Omit<AnimalRig, 'agent' | 'phase'> {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const furTex = createSoftFurTexture(
    variant === 1 ? '#a87448' : '#c69362',
    'rgba(244, 224, 198, 0.3)',
    variant === 0 ? 'rgba(248, 236, 214, 0.42)' : undefined,
  );
  const coatMat = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.85 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#f5e7d3', roughness: 0.9 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: '#2b211a', roughness: 0.72 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: '#d8c3a5', roughness: 0.82 });
  disposables.push(furTex, coatMat, bellyMat, hoofMat, antlerMat);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.76, 8, 14), coatMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.94;
  body.castShadow = true;
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 10), coatMat);
  rump.scale.set(0.96, 1.0, 1.08);
  rump.position.set(0, 0.95, -0.34);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), bellyMat);
  chest.position.set(0, 0.87, 0.41);
  bodyRoot.add(body, rump, chest);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.15, 0.44);
  const neckGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.05, 0),
      new THREE.Vector3(0, 0.24, 0.14),
      new THREE.Vector3(0, 0.5, 0.22),
    ]),
    8, 9, 0.19, 0.125,
  );
  const neck = new THREE.Mesh(neckGeo, coatMat);
  neck.castShadow = true;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), coatMat);
  cranium.scale.set(0.92, 0.92, 1.15);
  cranium.position.set(0, 0.52, 0.26);
  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.18, 5, 8), coatMat);
  snout.rotation.x = Math.PI / 2 + 0.15;
  snout.position.set(0, 0.47, 0.44);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), hoofMat);
  nose.position.set(0, 0.46, 0.56);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), hoofMat);
  eyeL.position.set(-0.14, 0.55, 0.32);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.14;
  const earGeo = new THREE.SphereGeometry(0.075, 8, 6);
  earGeo.scale(0.65, 1.9, 0.42);
  const earL = new THREE.Mesh(earGeo, coatMat);
  earL.position.set(-0.16, 0.66, 0.16);
  earL.rotation.set(-0.25, 0.25, 0.65);
  const earR = new THREE.Mesh(earGeo, coatMat);
  earR.position.set(0.16, 0.66, 0.16);
  earR.rotation.set(-0.25, -0.25, -0.65);
  headPivot.add(neck, cranium, snout, nose, eyeL, eyeR, earL, earR);

  // Branching curved stag antlers
  if (variant === 1) {
    const parts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const main = buildTaperedTube(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.08, 0.65, 0.22),
          new THREE.Vector3(side * 0.22, 0.85, 0.14),
          new THREE.Vector3(side * 0.31, 1.08, 0.2),
        ]),
        7, 5, 0.032, 0.012,
      );
      const tine1 = buildTaperedTube(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.18, 0.82, 0.16),
          new THREE.Vector3(side * 0.18, 0.96, 0.31),
        ]),
        4, 4, 0.02, 0.008,
      );
      const tine2 = buildTaperedTube(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.25, 0.94, 0.17),
          new THREE.Vector3(side * 0.38, 1.02, 0.12),
        ]),
        4, 4, 0.018, 0.008,
      );
      parts.push(main, tine1, tine2);
    }
    const antlers = new THREE.Mesh(safeMerge(parts), antlerMat);
    antlers.castShadow = true;
    headPivot.add(antlers);
  }
  bodyRoot.add(headPivot);

  const legGeo = new THREE.CylinderGeometry(0.06, 0.038, 0.74, 8);
  const hoofGeo = new THREE.CylinderGeometry(0.04, 0.048, 0.08, 8);
  const makeLeg = (lx: number, lz: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0.78, lz);
    const m = new THREE.Mesh(legGeo, coatMat);
    m.position.y = -0.35;
    m.castShadow = true;
    const h = new THREE.Mesh(hoofGeo, hoofMat);
    h.position.y = -0.74;
    g.add(m, h);
    bodyRoot.add(g);
    return g;
  };
  const legs = [makeLeg(-0.19, 0.36), makeLeg(0.19, 0.36), makeLeg(-0.19, -0.36), makeLeg(0.19, -0.36)];

  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), bellyMat);
  tail.scale.set(0.85, 1.35, 0.7);
  tail.position.set(0, 0.96, -0.68);
  tail.rotation.x = -0.5;
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs, tail };
}

/**
 * Coherent sculpted Highland / Meadow Cow (100% replaces boxy cubes!).
 * Smooth rounded barrel torso, curved neck, soft rounded muzzle, curved horns,
 * floppy ears, jointed tapered legs with hooves & organic fur coat!
 */
function buildCowRig(variant: number, disposables: Array<{ dispose: () => void }>): Omit<AnimalRig, 'agent' | 'phase'> {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const furTex = createSoftFurTexture(
    variant === 0 ? '#f6f3ec' : '#9e6238',
    variant === 0 ? 'rgba(180, 174, 160, 0.35)' : 'rgba(120, 72, 42, 0.4)',
    variant === 0 ? '#2b323d' : '#eee3cf',
  );
  const coatMat = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.88 });
  const darkMat = new THREE.MeshStandardMaterial({ color: variant === 0 ? '#2a303a' : '#704428', roughness: 0.88 });
  const muzzleMat = new THREE.MeshStandardMaterial({ color: '#f2c4ce', roughness: 0.82 });
  const hornMat = new THREE.MeshStandardMaterial({ color: '#e6dcc8', roughness: 0.62 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#141920', roughness: 0.16 });
  disposables.push(furTex, coatMat, darkMat, muzzleMat, hornMat, eyeMat);

  // Sculpted rounded barrel torso + shoulder & hip rounding
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.78, 10, 16), coatMat);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.02, 1.0, 0.96);
  torso.position.y = 0.96;
  torso.castShadow = true;
  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.43, 14, 10), coatMat);
  shoulder.position.set(0, 1.02, 0.36);
  shoulder.scale.set(1.0, 0.98, 0.92);
  const hip = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), coatMat);
  hip.position.set(0, 0.98, -0.38);
  bodyRoot.add(torso, shoulder, hip);

  // Sculpted rounded head + floppy ears + soft muzzle + curved horns
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.12, 0.68);
  const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.24, 6, 12), coatMat);
  neck.rotation.x = Math.PI / 2 - 0.35;
  neck.position.set(0, 0.02, 0.08);
  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.24, 8, 12), coatMat);
  head.rotation.x = Math.PI / 2 + 0.18;
  head.position.set(0, 0.07, 0.3);
  head.castShadow = true;
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), muzzleMat);
  muzzle.scale.set(1.12, 0.78, 0.85);
  muzzle.position.set(0, -0.02, 0.5);
  const nostrilL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeMat);
  nostrilL.position.set(-0.07, -0.01, 0.64);
  const nostrilR = nostrilL.clone();
  nostrilR.position.x = 0.07;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), eyeMat);
  eyeL.position.set(-0.18, 0.14, 0.36);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.18;
  // Soft rounded ears
  const earGeo = new THREE.SphereGeometry(0.11, 8, 6);
  earGeo.scale(1.5, 0.52, 0.78);
  const earL = new THREE.Mesh(earGeo, darkMat);
  earL.position.set(-0.27, 0.18, 0.18);
  earL.rotation.z = 0.28;
  const earR = new THREE.Mesh(earGeo, darkMat);
  earR.position.set(0.27, 0.18, 0.18);
  earR.rotation.z = -0.28;
  // Sweeping curved horns
  const hornParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    hornParts.push(
      buildTaperedTube(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.16, 0.25, 0.2),
          new THREE.Vector3(side * 0.3, 0.32, 0.18),
          new THREE.Vector3(side * 0.36, 0.44, 0.24),
        ]),
        6, 6, 0.045, 0.012,
      ),
    );
  }
  const horns = new THREE.Mesh(safeMerge(hornParts), hornMat);
  headPivot.add(neck, head, muzzle, nostrilL, nostrilR, eyeL, eyeR, earL, earR, horns);
  bodyRoot.add(headPivot);

  // Tapered organic legs with rounded joints & hooves
  const legGeo = new THREE.CylinderGeometry(0.095, 0.068, 0.58, 9);
  const hoofGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.09, 9);
  const makeLeg = (lx: number, lz: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0.64, lz);
    const m = new THREE.Mesh(legGeo, variant === 0 ? coatMat : darkMat);
    m.position.y = -0.27;
    m.castShadow = true;
    const h = new THREE.Mesh(hoofGeo, darkMat);
    h.position.y = -0.59;
    g.add(m, h);
    bodyRoot.add(g);
    return g;
  };
  const legs = [makeLeg(-0.3, 0.44), makeLeg(0.3, 0.44), makeLeg(-0.3, -0.44), makeLeg(0.3, -0.44)];

  const tail = new THREE.Group();
  tail.position.set(0, 0.94, -0.78);
  const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.56, 6), coatMat);
  tStem.position.y = -0.26;
  tStem.rotation.x = 0.22;
  const tTuft = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), darkMat);
  tTuft.scale.set(0.85, 1.4, 0.85);
  tTuft.position.set(0, -0.54, -0.06);
  tail.add(tStem, tTuft);
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs, tail };
}

/** Noble sculpted Savannah Lion with multi-tuft layered mane & muscular silhouette. */
function buildLionRig(variant: number, disposables: Array<{ dispose: () => void }>): Omit<AnimalRig, 'agent' | 'phase'> {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const furTex = createSoftFurTexture('#d69e4f', 'rgba(176, 120, 48, 0.35)');
  const furMat = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.82 });
  const maneMat = new THREE.MeshStandardMaterial({ color: variant === 1 ? '#703814' : '#8a4a1d', roughness: 0.92 });
  const muzzleMat = new THREE.MeshStandardMaterial({ color: '#eed7b0', roughness: 0.85 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#211c19', roughness: 0.32 });
  disposables.push(furTex, furMat, maneMat, muzzleMat, noseMat);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.94, 8, 14), furMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.88;
  body.castShadow = true;
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 12), furMat);
  chest.position.set(0, 0.92, 0.42);
  bodyRoot.add(body, chest);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.04, 0.6);
  if (variant === 1) {
    // Layered sculpted multi-tuft mane (no raw icosahedron!)
    const maneParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const tuft = new THREE.SphereGeometry(0.24, 9, 8);
      tuft.scale(1.0, 1.15, 0.9);
      tuft.translate(Math.cos(a) * 0.24, 0.08 + Math.sin(a) * 0.26, 0.14);
      maneParts.push(tuft);
    }
    const core = new THREE.SphereGeometry(0.36, 12, 10);
    core.scale(1.08, 1.12, 0.86);
    core.translate(0, 0.08, 0.08);
    maneParts.push(core);
    const mane = new THREE.Mesh(safeMerge(maneParts), maneMat);
    mane.castShadow = true;
    headPivot.add(mane);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), furMat);
  head.position.set(0, 0.08, 0.26);
  head.scale.set(1.02, 0.96, 1.06);
  head.castShadow = true;
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), muzzleMat);
  muzzle.scale.set(1.15, 0.82, 1.0);
  muzzle.position.set(0, 0.0, 0.46);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), noseMat);
  nose.position.set(0, 0.05, 0.56);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), noseMat);
  eyeL.position.set(-0.12, 0.15, 0.48);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.12;
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), furMat);
  earL.position.set(-0.2, 0.3, 0.18);
  const earR = earL.clone();
  earR.position.x = 0.2;
  headPivot.add(head, muzzle, nose, eyeL, eyeR, earL, earR);
  bodyRoot.add(headPivot);

  const legGeo = new THREE.CapsuleGeometry(0.105, 0.4, 6, 10);
  const pawGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const makeLeg = (lx: number, lz: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0.62, lz);
    const m = new THREE.Mesh(legGeo, furMat);
    m.position.y = -0.26;
    m.castShadow = true;
    const p = new THREE.Mesh(pawGeo, furMat);
    p.scale.set(1.05, 0.62, 1.25);
    p.position.set(0, -0.52, 0.04);
    g.add(m, p);
    bodyRoot.add(g);
    return g;
  };
  const legs = [makeLeg(-0.24, 0.44), makeLeg(0.24, 0.44), makeLeg(-0.24, -0.44), makeLeg(0.24, -0.44)];

  const tail = new THREE.Group();
  tail.position.set(0, 0.86, -0.78);
  const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.85, 6), furMat);
  tStem.position.set(0, -0.02, -0.4);
  tStem.rotation.x = 1.2;
  const tTuft = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), maneMat);
  tTuft.scale.set(0.85, 0.85, 1.45);
  tTuft.position.set(0, -0.18, -0.8);
  tail.add(tStem, tTuft);
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs, tail };
}

/**
 * Living Wildlife Ecosystem (Sculpted Deer, Highland Cows, Savannah Lions) +
 * Serene Bamboo Sanctuary Clearing with stone meditation ring, curved golden bamboo
 * & soft dappled sunlight shafts.
 */
export function createWildlifeEcosystem(seed: number): WildlifeEcosystemBundle {
  const group = new THREE.Group();
  group.name = 'WildlifeEcosystem';
  const disposables: Array<{ dispose: () => void }> = [];

  const rigs: AnimalRig[] = [];
  const agents: WildlifeAgent[] = [];

  // Exhaustive species registry for eager mainland & Dinosaur Island wildlife
  // (Frostbound Island Ice Age species are lazy-loaded in frostboundIslandWorld.ts!)
  const rigRegistry: Partial<Record<
    WildlifeSpeciesId,
    (variant: number, disp: Array<{ dispose: () => void }>) => AnimalRigParts
  >> = {
    deer: buildDeerRig,
    cow: buildCowRig,
    lion: buildLionRig,
    ...PREHISTORIC_RIG_BUILDERS,
  };

  // Keep terrestrial wildlife out of deep water, steep cliffs, and the island observation deck
  const isValidAnimalGround = (x: number, z: number): boolean => {
    if (isWalkableWater(x, z, seed)) return false;
    if (sampleIslandObservationHeight(x, z) !== null) return false;
    const n = groundNormalAt(x, z, seed);
    if (n.y < 0.78) return false;
    return true;
  };

  const isValidIslandAnimalGround = (x: number, z: number): boolean => {
    if (!isValidAnimalGround(x, z)) return false;
    return sampleDinosaurIslandMask(x, z, seed) > 0.25;
  };

  WILDLIFE_SPAWNS.forEach((def, idx) => {
    const builder = rigRegistry[def.species];
    if (!builder) return; // Skip lazy-loaded Frostbound Island species
    const agent = new WildlifeAgent(def, seed + 500 + idx * 71);
    const built = builder(def.variant ?? 0, disposables);
    const y = def.species === 'pteranodon' ? agent.flightY : groundHeightAt(agent.x, agent.z, seed);
    built.group.position.set(agent.x, y, agent.z);
    built.group.rotation.y = agent.yaw;
    group.add(built.group);
    agents.push(agent);
    rigs.push({ ...built, agent, phase: idx * 1.3 });
  });

  // ── Bamboo Sanctuary Stone Clearing + Soft Dappled Sun Shafts ─────────────
  const sanctuaryX = 25.5;
  const sanctuaryZ = 2.0;
  const sY = groundHeightAt(sanctuaryX, sanctuaryZ, seed);
  const sanctuary = new THREE.Group();
  sanctuary.position.set(sanctuaryX, sY, sanctuaryZ);

  const stoneTex = createStoneTexture();
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: '#9aa4a0', roughness: 0.9 });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.9, 0.14, 18), stoneMat);
  pad.position.y = 0.04;
  pad.receiveShadow = true;
  sanctuary.add(pad);

  // Soft translucent golden dappled light shafts
  const shaftMat = new THREE.MeshBasicMaterial({
    color: '#ffd89c',
    transparent: true,
    opacity: 0.068,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shaftGeo = new THREE.ConeGeometry(2.5, 16, 12, 1, true);
  for (const [sx, sy, sz] of [[0, 7.6, 0], [4.5, 7.6, -3.5], [-3.2, 7.6, 4.2]]) {
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(sx, sy, sz);
    shaft.rotation.z = 0.24;
    sanctuary.add(shaft);
  }

  // Sculpted curved golden bamboo centerpiece cluster (no broomsticks!)
  const goldCulmGeo = buildCurvedBambooCulmGeo();
  const goldBambooMat = new THREE.MeshStandardMaterial({
    color: '#f2c75a',
    emissive: '#c48a20',
    emissiveIntensity: 0.34,
    roughness: 0.42,
    metalness: 0.22,
    vertexColors: true,
  });
  for (let i = 0; i < 3; i++) {
    const stalk = new THREE.Mesh(goldCulmGeo, goldBambooMat);
    stalk.position.set((i - 1) * 0.36 + 1.85, 0.05, -1.6 + (i % 2) * 0.3);
    stalk.scale.set(0.95, 4.4 + i * 0.75, 0.95);
    stalk.rotation.y = i * 1.9;
    stalk.rotation.z = (i - 1) * 0.06;
    sanctuary.add(stalk);
  }
  group.add(sanctuary);
  disposables.push(stoneTex, stoneMat, shaftMat, shaftGeo, goldCulmGeo, goldBambooMat);

  let frameCounter = 0;
  const isIslandSpecies = (sp: WildlifeSpeciesId) => SPECIES_CATALOG[sp].areaId === 'dinosaur_island';

  return {
    group,
    agents,
    hasLionWarning: () => agents.some((a) => a.def.species === 'lion' && a.warningActive),
    getActiveWarning: () => {
      const active = agents.find((a) => a.warningActive);
      if (!active) return null;
      const info = SPECIES_CATALOG[active.def.species];
      return {
        species: active.def.species,
        title: info.warningTitle ?? `${info.name} Warning`,
        subtitle: info.warningSubtitle ?? 'Keep a safe distance to observe peacefully.',
      };
    },
    findNearestSpecies: (px, pz, maxDistOverride) => {
      let best: { species: WildlifeSpeciesId; dist: number; agent: WildlifeAgent } | null = null;
      for (const a of agents) {
        const info = SPECIES_CATALOG[a.def.species];
        const limit = maxDistOverride ?? info.photoDist;
        const d = Math.hypot(px - a.x, pz - a.z);
        if (d <= limit && (!best || d < best.dist)) {
          best = { species: a.def.species, dist: d, agent: a };
        }
      }
      return best;
    },
    update: (dt, elapsed, playerX, playerZ) => {
      frameCounter++;
      const k = 1 - Math.exp(-8 * dt);
      const distToIsland = Math.hypot(playerX - DINOSAUR_ISLAND_CENTER.x, playerZ - DINOSAUR_ISLAND_CENTER.z);

      for (let i = 0; i < rigs.length; i++) {
        const r = rigs[i];
        const islandSp = isIslandSpecies(r.agent.def.species);

        // Lazy visibility & simulation gating so mainland incurs zero Dinosaur Island AI overhead
        if (islandSp && distToIsland > 165) {
          r.group.visible = false;
          continue;
        }
        r.group.visible = true;

        const dist = Math.hypot(playerX - r.agent.x, playerZ - r.agent.z);
        // Distance-based AI & animation update rate
        if (dist > 65 && (frameCounter + i) % 4 !== 0) continue;
        if (dist > 48 && (frameCounter + i) % 3 !== 0) continue;

        const stepDt = dist > 65 ? dt * 4 : dist > 48 ? dt * 3 : dt;
        const st = r.agent.step(
          stepDt,
          playerX,
          playerZ,
          islandSp ? isValidIslandAnimalGround : isValidAnimalGround,
        );

        if (r.agent.def.species === 'pteranodon') {
          r.group.position.set(r.agent.x, r.agent.flightY, r.agent.z);
          r.group.rotation.y = r.agent.yaw;
          animatePrehistoricRig(r, st, stepDt, elapsed, i);
          continue;
        }

        const y = groundHeightAt(r.agent.x, r.agent.z, seed);
        r.group.position.set(r.agent.x, y, r.agent.z);
        r.group.rotation.y = r.agent.yaw;

        if (islandSp) {
          animatePrehistoricRig(r, st, stepDt, elapsed, i);
          continue;
        }

        const moving = r.agent.speed > 0.2;
        if (moving) {
          r.phase += dt * (st === 'FLEE' ? 14 : 6.5);
        }
        const legAmp = st === 'FLEE' ? 0.72 : moving ? 0.36 : 0;
        const swing = Math.sin(r.phase) * legAmp;
        r.legs[0].rotation.x = swing;
        r.legs[3].rotation.x = swing;
        r.legs[1].rotation.x = -swing;
        r.legs[2].rotation.x = -swing;

        let targetBodyY = moving ? Math.abs(Math.cos(r.phase)) * 0.05 : Math.sin(elapsed * 1.8 + i) * 0.015;
        let targetHeadPitch = 0;
        if (st === 'GRAZE') {
          targetHeadPitch = 0.62 + Math.sin(elapsed * 3.5 + i) * 0.08;
        } else if (st === 'REST') {
          targetBodyY = -0.34;
          targetHeadPitch = 0.16;
        } else if (st === 'ROAR' || st === 'DEFEND_TERRITORY') {
          targetHeadPitch = -0.2 + Math.sin(elapsed * 9.0) * 0.07;
        } else if (st === 'LOOK_AROUND') {
          targetHeadPitch = -0.04;
        }

        r.bodyRoot.position.y += (targetBodyY - r.bodyRoot.position.y) * k;
        r.headPivot.rotation.x += (targetHeadPitch - r.headPivot.rotation.x) * k;
        r.tail.rotation.y = Math.sin(elapsed * (st === 'ROAR' ? 10 : 3.2) + i) * 0.28;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
    },
  };
}
