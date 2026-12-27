import * as THREE from 'three';
import { groundHeightAt } from '../core/terrain';
import {
  WILDLIFE_SPAWNS,
  WildlifeAgent,
  type WildlifeSpeciesId,
} from '../core/wildlife';

interface AnimalRig {
  agent: WildlifeAgent;
  group: THREE.Group;
  bodyRoot: THREE.Group;
  headPivot: THREE.Group;
  legs: THREE.Group[];
  tail: THREE.Object3D;
  phase: number;
}

export interface WildlifeEcosystemBundle {
  group: THREE.Group;
  agents: WildlifeAgent[];
  findNearestSpecies: (px: number, pz: number, maxDist: number) => { species: WildlifeSpeciesId; dist: number; agent: WildlifeAgent } | null;
  hasLionWarning: () => boolean;
  update: (dt: number, elapsed: number, playerX: number, playerZ: number) => void;
  dispose: () => void;
}

function buildDeerRig(variant: number, disposables: Array<{ dispose: () => void }>): Omit<AnimalRig, 'agent' | 'phase'> {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const coatMat = new THREE.MeshStandardMaterial({ color: variant === 1 ? '#b07b4f' : '#c69566', roughness: 0.85 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#f5e6d3', roughness: 0.9 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: '#2b211a', roughness: 0.8 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: '#d6c1a3', roughness: 0.85 });
  disposables.push(coatMat, bellyMat, hoofMat, antlerMat);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.78, 6, 10), coatMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.92;
  body.castShadow = true;
  bodyRoot.add(body);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), bellyMat);
  chest.position.set(0, 0.86, 0.42);
  bodyRoot.add(chest);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.15, 0.46);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.56, 8), coatMat);
  neck.position.set(0, 0.24, 0.12);
  neck.rotation.x = 0.35;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), coatMat);
  head.scale.set(0.9, 0.9, 1.28);
  head.position.set(0, 0.5, 0.28);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), hoofMat);
  nose.position.set(0, 0.47, 0.54);
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 5), coatMat);
  earL.position.set(-0.16, 0.68, 0.18);
  earL.rotation.z = 0.45;
  const earR = earL.clone();
  earR.position.x = 0.16;
  earR.rotation.z = -0.45;
  headPivot.add(neck, head, nose, earL, earR);

  if (variant === 1) {
    // Graceful antlers for stags
    const aL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.42, 5), antlerMat);
    aL.position.set(-0.12, 0.82, 0.22);
    aL.rotation.z = 0.38;
    const aR = aL.clone();
    aR.position.x = 0.12;
    aR.rotation.z = -0.38;
    headPivot.add(aL, aR);
  }
  bodyRoot.add(headPivot);

  const legGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.78, 6);
  const makeLeg = (lx: number, lz: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0.78, lz);
    const m = new THREE.Mesh(legGeo, coatMat);
    m.position.y = -0.38;
    m.castShadow = true;
    g.add(m);
    bodyRoot.add(g);
    return g;
  };
  const legs = [makeLeg(-0.19, 0.36), makeLeg(0.19, 0.36), makeLeg(-0.19, -0.36), makeLeg(0.19, -0.36)];

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 6), bellyMat);
  tail.position.set(0, 0.96, -0.62);
  tail.rotation.x = -0.8;
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs, tail };
}

function buildCowRig(variant: number, disposables: Array<{ dispose: () => void }>): Omit<AnimalRig, 'agent' | 'phase'> {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const baseMat = new THREE.MeshStandardMaterial({ color: variant === 0 ? '#f8fafc' : '#a1623b', roughness: 0.88 });
  const spotMat = new THREE.MeshStandardMaterial({ color: variant === 0 ? '#1e293b' : '#f3e8d8', roughness: 0.88 });
  const muzzleMat = new THREE.MeshStandardMaterial({ color: '#fbcfe8', roughness: 0.8 });
  const hornMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
  disposables.push(baseMat, spotMat, muzzleMat, hornMat);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.82, 1.52), baseMat);
  body.position.y = 0.96;
  body.castShadow = true;
  bodyRoot.add(body);

  const spot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.56), spotMat);
  spot.position.set(0, 1.04, -0.1);
  bodyRoot.add(spot);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.15, 0.78);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.62), baseMat);
  head.position.set(0, 0.08, 0.24);
  head.castShadow = true;
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.18), muzzleMat);
  muzzle.position.set(0, -0.05, 0.55);
  const hL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5), hornMat);
  hL.position.set(-0.24, 0.36, 0.14);
  hL.rotation.z = 0.55;
  const hR = hL.clone();
  hR.position.x = 0.24;
  hR.rotation.z = -0.55;
  headPivot.add(head, muzzle, hL, hR);
  bodyRoot.add(headPivot);

  const legGeo = new THREE.BoxGeometry(0.18, 0.62, 0.18);
  const makeLeg = (lx: number, lz: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0.6, lz);
    const m = new THREE.Mesh(legGeo, spotMat);
    m.position.y = -0.3;
    m.castShadow = true;
    g.add(m);
    bodyRoot.add(g);
    return g;
  };
  const legs = [makeLeg(-0.32, 0.5), makeLeg(0.32, 0.5), makeLeg(-0.32, -0.5), makeLeg(0.32, -0.5)];

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.55, 5), spotMat);
  tail.position.set(0, 0.85, -0.82);
  tail.rotation.x = 0.25;
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs, tail };
}

function buildLionRig(variant: number, disposables: Array<{ dispose: () => void }>): Omit<AnimalRig, 'agent' | 'phase'> {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const furMat = new THREE.MeshStandardMaterial({ color: '#d49d4c', roughness: 0.82 });
  const maneMat = new THREE.MeshStandardMaterial({ color: variant === 1 ? '#78350f' : '#92400e', roughness: 0.9 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.4 });
  disposables.push(furMat, maneMat, noseMat);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.95, 6, 12), furMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.88;
  body.castShadow = true;
  bodyRoot.add(body);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.04, 0.62);
  if (variant === 1) {
    const mane = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 1), maneMat);
    mane.position.set(0, 0.06, 0.12);
    mane.scale.set(1.05, 1.05, 0.85);
    mane.castShadow = true;
    headPivot.add(mane);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 10), furMat);
  head.position.set(0, 0.08, 0.26);
  head.castShadow = true;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), noseMat);
  nose.position.set(0, 0.04, 0.52);
  headPivot.add(head, nose);
  bodyRoot.add(headPivot);

  const legGeo = new THREE.CapsuleGeometry(0.11, 0.42, 4, 8);
  const makeLeg = (lx: number, lz: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0.62, lz);
    const m = new THREE.Mesh(legGeo, furMat);
    m.position.y = -0.28;
    m.castShadow = true;
    g.add(m);
    bodyRoot.add(g);
    return g;
  };
  const legs = [makeLeg(-0.24, 0.46), makeLeg(0.24, 0.46), makeLeg(-0.24, -0.44), makeLeg(0.24, -0.44)];

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.82, 6), maneMat);
  tail.position.set(0, 0.88, -0.82);
  tail.rotation.x = 1.0;
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs, tail };
}

/**
 * Living Wildlife Ecosystem (Deer, Cows, Lions) + Bamboo Forest Sanctuary Clearing
 * with soft golden volumetric sunlight shafts & rare glowing golden bamboo!
 */
export function createWildlifeEcosystem(seed: number): WildlifeEcosystemBundle {
  const group = new THREE.Group();
  group.name = 'WildlifeEcosystem';
  const disposables: Array<{ dispose: () => void }> = [];

  const rigs: AnimalRig[] = [];
  const agents: WildlifeAgent[] = [];

  WILDLIFE_SPAWNS.forEach((def, idx) => {
    const agent = new WildlifeAgent(def, seed + 500 + idx * 71);
    const built =
      def.species === 'deer'
        ? buildDeerRig(def.variant ?? 0, disposables)
        : def.species === 'cow'
          ? buildCowRig(def.variant ?? 0, disposables)
          : buildLionRig(def.variant ?? 0, disposables);
    const y = groundHeightAt(agent.x, agent.z, seed);
    built.group.position.set(agent.x, y, agent.z);
    built.group.rotation.y = agent.yaw;
    group.add(built.group);
    agents.push(agent);
    rigs.push({ ...built, agent, phase: idx * 1.3 });
  });

  // ── Bamboo Forest Peaceful Sanctuary Clearing + Golden Sun Shafts ─────────
  const sanctuaryX = 25.5;
  const sanctuaryZ = 2.0;
  const sY = groundHeightAt(sanctuaryX, sanctuaryZ, seed);
  const sanctuary = new THREE.Group();
  sanctuary.position.set(sanctuaryX, sY, sanctuaryZ);

  const matMoss = new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.95 });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.0, 0.08, 16), matMoss);
  pad.position.y = 0.04;
  sanctuary.add(pad);

  // Soft volumetric sunlight beam shafts filtering through the bamboo canopy
  const shaftMat = new THREE.MeshBasicMaterial({
    color: '#fef9c3',
    transparent: true,
    opacity: 0.085,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shaftGeo = new THREE.ConeGeometry(2.6, 15, 10, 1, true);
  const shaftCoords = [
    [0, 7.2, 0],
    [4.5, 7.2, -3.5],
    [-3.2, 7.2, 4.2],
  ];
  for (const [sx, sy, sz] of shaftCoords) {
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(sx, sy, sz);
    shaft.rotation.z = 0.22;
    sanctuary.add(shaft);
  }

  // Decorative rare golden bamboo clump at the heart of the sanctuary
  const goldBambooMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#ca8a04',
    emissiveIntensity: 0.45,
    roughness: 0.42,
    metalness: 0.25,
  });
  for (let i = 0; i < 3; i++) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.8 + i * 0.6, 8), goldBambooMat);
    stalk.position.set((i - 1) * 0.35 + 1.8, 1.9, -1.6 + (i % 2) * 0.3);
    stalk.rotation.z = (i - 1) * 0.08;
    sanctuary.add(stalk);
  }
  group.add(sanctuary);
  disposables.push(matMoss, shaftMat, shaftGeo, goldBambooMat);

  let frameCounter = 0;

  return {
    group,
    agents,
    hasLionWarning: () => agents.some((a) => a.def.species === 'lion' && a.warningActive),
    findNearestSpecies: (px, pz, maxDist) => {
      let best: { species: WildlifeSpeciesId; dist: number; agent: WildlifeAgent } | null = null;
      for (const a of agents) {
        const d = Math.hypot(px - a.x, pz - a.z);
        if (d <= maxDist && (!best || d < best.dist)) {
          best = { species: a.def.species, dist: d, agent: a };
        }
      }
      return best;
    },
    update: (dt, elapsed, playerX, playerZ) => {
      frameCounter++;
      const k = 1 - Math.exp(-8 * dt);

      for (let i = 0; i < rigs.length; i++) {
        const r = rigs[i];
        const dist = Math.hypot(playerX - r.agent.x, playerZ - r.agent.z);

        // Distance-based AI throttling for smooth performance across the open world
        if (dist > 48 && (frameCounter + i) % 3 !== 0) continue;

        const st = r.agent.step(dist > 48 ? dt * 3 : dt, playerX, playerZ);
        const y = groundHeightAt(r.agent.x, r.agent.z, seed);
        r.group.position.set(r.agent.x, y, r.agent.z);
        r.group.rotation.y = r.agent.yaw;

        // Smooth articulated poses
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
          targetHeadPitch = 0.65 + Math.sin(elapsed * 3.5 + i) * 0.08;
        } else if (st === 'REST') {
          targetBodyY = -0.36;
          targetHeadPitch = 0.18;
        } else if (st === 'ROAR' || st === 'DEFEND_TERRITORY') {
          targetHeadPitch = -0.22 + Math.sin(elapsed * 9.0) * 0.07;
        } else if (st === 'LOOK_AROUND') {
          targetHeadPitch = -0.05;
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
