import * as THREE from 'three';
import {
  EXCAVATION_PEDESTALS,
  ISLAND_DISCOVERIES,
  ISLAND_LANDMARKS,
  dinosaurBridgeDeckY,
  type IslandDiscoveryDef,
} from '../core/dinosaurIsland';
import { groundHeightAt } from '../core/terrain';
import { WATER_LEVEL } from '../core/worldLayout';
import { buildSculptedRockGeo, buildTaperedTube, safeMerge } from './geometryBuilders';
import {
  createGlowSpriteTexture,
  createMistPuffTexture,
  createStoneTexture,
  createWoodTexture,
} from './textures';

export interface IslandDiscoveryEntry {
  def: IslandDiscoveryDef;
  group: THREE.Group;
  orb: THREE.Mesh;
  found: boolean;
}

export interface ExcavationEntry {
  id: string;
  label: string;
  x: number;
  z: number;
  pivot: THREE.Group;
  gem: THREE.Mesh;
  step: number;
  targetYaw: number;
}

export interface DinosaurIslandWorldBundle {
  group: THREE.Group;
  discoveries: IslandDiscoveryEntry[];
  pedestals: ExcavationEntry[];
  syncState: (foundIds: ReadonlySet<string>, excSteps: Record<string, number>) => void;
  setDiscoveryFound: (id: string) => void;
  setExcavationStep: (id: string, step: number) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

function makeSignTexture(title: string, line1: string, line2: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#4f3a29');
  grad.addColorStop(1, '#312318');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#E4A34D';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.fillStyle = '#FFF4DA';
  ctx.font = 'bold 38px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 86);
  ctx.fillStyle = '#a8e6b4';
  ctx.font = '600 23px sans-serif';
  ctx.fillText(line1, 256, 136);
  ctx.fillStyle = '#ffd89c';
  ctx.font = '600 20px sans-serif';
  ctx.fillText(line2, 256, 194);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Handcrafted landmarks & exploration props for DINOSAUR ISLAND (11th region):
 * - Mainland Ferry Dock & Amber Cove Return Dock with moored wooden rafts & lanterns
 * - Amber Cove giant driftwood, fossil cliffs & welcome signpost
 * - High Sauropod Valley Observation Deck + climbing ramp + brass binoculars stand
 * - Fossil Canyon giant weathered sauropod skeleton, amber deposits & 3 excavation pedestals
 * - Volcanic Ridge hexagonal basalt caldera crown + billowing rising steam plumes
 * - Raptor Forest timber observation blind & fern framing
 * - Waterfall Lagoon hidden crystal cave behind the stepping stones
 * - 10 interactive island discovery markers (fossils, amber, footprints, empty eggshell shards)
 */
export function createDinosaurIslandWorld(seed: number): DinosaurIslandWorldBundle {
  const group = new THREE.Group();
  group.name = 'DinosaurIslandWorld';
  const disposables: Array<{ dispose: () => void }> = [];

  const woodTex = createWoodTexture();
  const stoneTex = createStoneTexture();
  const glowTex = createGlowSpriteTexture();
  const mistTex = createMistPuffTexture();
  disposables.push(woodTex, stoneTex, glowTex, mistTex);

  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: '#6b4c35', roughness: 0.88 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#c4aa7c', roughness: 0.94 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: '#8f948c', roughness: 0.9 });
  const boneMat = new THREE.MeshStandardMaterial({ color: '#e6dcc5', roughness: 0.82 });
  const basaltMat = new THREE.MeshStandardMaterial({ color: '#444d52', roughness: 0.92 });
  const amberMat = new THREE.MeshStandardMaterial({
    color: '#E4A34D',
    emissive: '#b46918',
    emissiveIntensity: 0.45,
    roughness: 0.2,
    transparent: true,
    opacity: 0.92,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#fff2cc',
    emissive: '#ffb85c',
    emissiveIntensity: 1.45,
    roughness: 0.35,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#58bfc2',
    emissive: '#22a6b3',
    emissiveIntensity: 1.15,
    roughness: 0.18,
    transparent: true,
    opacity: 0.92,
  });
  const mossRockGeo = buildSculptedRockGeo(5.2, true);
  const mossRockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const glowSpriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: '#ffd89c',
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(
    woodMat,
    darkWoodMat,
    ropeMat,
    stoneMat,
    boneMat,
    basaltMat,
    amberMat,
    lanternMat,
    crystalMat,
    mossRockGeo,
    mossRockMat,
    glowSpriteMat,
  );

  // ── Helper: Wooden Ferry Dock + Moored Timber Raft ────────────────────────
  const rafts: THREE.Group[] = [];
  const buildDock = (dx: number, dz: number, yaw: number, title: string, l1: string, l2: string) => {
    const dock = new THREE.Group();
    dock.position.set(dx, WATER_LEVEL + 0.55, dz);
    dock.rotation.y = yaw;

    // Plank pier deck extending toward the sea strait
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 6.8), woodMat);
    deck.position.set(0, 0, 1.4);
    deck.castShadow = true;
    deck.receiveShadow = true;
    dock.add(deck);

    // Timber pilings anchored into the seabed
    for (const px of [-1.65, 1.65]) {
      for (const pz of [-1.6, 1.2, 4.2]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 3.8, 8), darkWoodMat);
        piling.position.set(px, -0.75, pz);
        piling.castShadow = true;
        dock.add(piling);
        // Side rope bollards at pier tip
        if (pz === 4.2) {
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.14, 8), ropeMat);
          cap.position.set(px, 1.12, pz);
          dock.add(cap);
        }
      }
      // Side guide ropes
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 5.9, 6), ropeMat);
      rope.rotation.x = Math.PI / 2;
      rope.position.set(px, 0.85, 1.3);
      dock.add(rope);
    }

    // Warm lantern post welcoming explorers
    const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.55, 7), darkWoodMat);
    lPost.position.set(-1.6, 1.28, 3.9);
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), darkWoodMat);
    lArm.position.set(-1.32, 2.48, 3.9);
    const lOrb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), lanternMat);
    lOrb.position.set(-1.1, 2.26, 3.9);
    const lHalo = new THREE.Sprite(glowSpriteMat);
    lHalo.position.copy(lOrb.position);
    lHalo.scale.set(2.4, 2.4, 1);
    dock.add(lPost, lArm, lOrb, lHalo);

    // Painted wooden ferry signpost
    const sTex = makeSignTexture(title, l1, l2);
    disposables.push(sTex);
    const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.82 });
    disposables.push(sMat);
    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.1, 7), darkWoodMat);
    signPost.position.set(-2.65, 1.0, -1.2);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.95, 0.12), sMat);
    board.position.set(-2.65, 1.95, -1.2);
    board.rotation.y = Math.PI;
    dock.add(signPost, board);

    // Moored ferry raft gently bobbing beside pier tip
    const raft = new THREE.Group();
    raft.position.set(0.2, -0.45, 6.2);
    for (let i = 0; i < 6; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.6, 8), darkWoodMat);
      log.rotation.x = Math.PI / 2;
      log.position.set((i - 2.5) * 0.45, 0, 0);
      log.castShadow = true;
      raft.add(log);
    }
    const crossA = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.28), woodMat);
    crossA.position.set(0, 0.2, -1.1);
    const crossB = crossA.clone();
    crossB.position.z = 1.1;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 7), darkWoodMat);
    mast.position.set(-0.7, 1.35, -0.2);
    const sailCanvas = document.createElement('canvas');
    sailCanvas.width = 128;
    sailCanvas.height = 128;
    const sCtx = sailCanvas.getContext('2d')!;
    sCtx.fillStyle = '#fbf0d8';
    sCtx.fillRect(0, 0, 128, 128);
    sCtx.fillStyle = '#183D32';
    sCtx.fillRect(0, 18, 128, 14);
    sCtx.fillRect(0, 96, 128, 14);
    sCtx.fillStyle = '#E4A34D';
    sCtx.beginPath();
    sCtx.arc(64, 64, 22, 0, Math.PI * 2);
    sCtx.fill();
    sCtx.strokeStyle = '#6B4C35';
    sCtx.lineWidth = 4;
    sCtx.strokeRect(2, 2, 124, 124);
    const sailTex = new THREE.CanvasTexture(sailCanvas);
    sailTex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(sailTex);
    const sailMat = new THREE.MeshStandardMaterial({
      map: sailTex,
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    disposables.push(sailMat);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.35), sailMat);
    sail.position.set(-0.15, 1.75, -0.2);
    sail.rotation.y = 0.25;
    const rLantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lanternMat);
    rLantern.position.set(1.0, 0.72, 1.35);
    raft.add(crossA, crossB, mast, sail, rLantern);
    dock.add(raft);
    rafts.push(raft);

    group.add(dock);
  };

  buildDock(
    ISLAND_LANDMARKS.mainlandDock.x,
    ISLAND_LANDMARKS.mainlandDock.z,
    ISLAND_LANDMARKS.mainlandDock.yaw,
    'DINOSAUR FERRY',
    'Amber Cove Crossing · With Zuno',
    'Press E to Board the Sanctuary Raft',
  );
  buildDock(
    ISLAND_LANDMARKS.islandDock.x,
    ISLAND_LANDMARKS.islandDock.z,
    ISLAND_LANDMARKS.islandDock.yaw,
    'RETURN FERRY',
    'Sail Back to Ancient Wilderness',
    'Press E to Return to Mainland',
  );

  // ── Amber Strait Bridge (Walkable Arched Timber & Stone Bridge to Dinosaur Island) ──
  const br = ISLAND_LANDMARKS.bridgeCenter;
  const dinoBridge = new THREE.Group();
  dinoBridge.name = 'DinosaurIslandBridge';
  dinoBridge.position.set(br.x, 0, br.z);
  dinoBridge.rotation.y = br.yaw;

  const brPlankParts: THREE.BufferGeometry[] = [];
  const brPostParts: THREE.BufferGeometry[] = [];
  const brStoneParts: THREE.BufferGeometry[] = [];
  const brPlankCount = 68;
  const brLeftRopePts: THREE.Vector3[] = [];
  const brRightRopePts: THREE.Vector3[] = [];
  const brLeftLowRopePts: THREE.Vector3[] = [];
  const brRightLowRopePts: THREE.Vector3[] = [];
  const sinYaw = Math.sin(br.yaw);
  const cosYaw = Math.cos(br.yaw);

  const deckSlopeAt = (s: number): number =>
    Math.atan(((br.endY - br.startY) + 4 * (1 - 2 * s) * br.archHeight) / br.length);

  for (let i = 0; i < brPlankCount; i++) {
    const s = i / (brPlankCount - 1);
    const lz = (s - 0.5) * br.length;
    const deckY = dinosaurBridgeDeckY(s);
    const slope = deckSlopeAt(s);
    const plankDepth = (br.length / brPlankCount) * 0.94;
    const plank = new THREE.BoxGeometry(br.width, 0.2, plankDepth);
    plank.rotateX(-slope);
    plank.translate(0, deckY - 0.1, lz);
    brPlankParts.push(plank);

    if (i % 6 === 0 || i === brPlankCount - 1) {
      const postH = 1.24;
      for (const side of [-1, 1]) {
        const px = side * (br.width * 0.49);
        const post = new THREE.CylinderGeometry(0.095, 0.115, postH, 8);
        post.translate(px, deckY + postH * 0.42, lz);
        brPostParts.push(post);
      }
      brLeftRopePts.push(new THREE.Vector3(-br.width * 0.49, deckY + 1.04, lz));
      brRightRopePts.push(new THREE.Vector3(br.width * 0.49, deckY + 1.04, lz));
      brLeftLowRopePts.push(new THREE.Vector3(-br.width * 0.49, deckY + 0.56, lz));
      brRightLowRopePts.push(new THREE.Vector3(br.width * 0.49, deckY + 0.56, lz));

      // Warm amber lanterns on every other post pair so the bridge glows across the strait
      if (i > 0 && i < brPlankCount - 1 && i % 12 === 0) {
        for (const side of [-1, 1]) {
          const lx = side * (br.width * 0.49);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.28), darkWoodMat);
          cap.position.set(lx, deckY + 1.48, lz);
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lanternMat);
          orb.position.set(lx, deckY + 1.26, lz);
          const halo = new THREE.Sprite(glowSpriteMat);
          halo.position.set(lx, deckY + 1.26, lz);
          halo.scale.set(2.2, 2.2, 1);
          dinoBridge.add(cap, orb, halo);
        }
      }
    }
  }

  // Twin curved structural timber stringers beneath the deck
  for (const side of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const s = i / 16;
      const lz = (s - 0.5) * br.length;
      pts.push(new THREE.Vector3(side * (br.width * 0.42), dinosaurBridgeDeckY(s) - 0.28, lz));
    }
    brPostParts.push(buildTaperedTube(new THREE.CatmullRomCurve3(pts), 28, 6, 0.2, 0.2));
  }

  // Heavy stone piers anchored solidly down into the seabed beneath the sea strait
  for (const s of [0.16, 0.33, 0.5, 0.67, 0.84]) {
    const lz = (s - 0.5) * br.length;
    const deckY = dinosaurBridgeDeckY(s);
    const crossBeam = new THREE.BoxGeometry(br.width + 0.4, 0.28, 0.58);
    crossBeam.translate(0, deckY - 0.36, lz);
    brPostParts.push(crossBeam);

    for (const side of [-1, 1]) {
      const lx = side * (br.width * 0.38);
      const wx = br.x + lx * cosYaw + lz * sinYaw;
      const wz = br.z - lx * sinYaw + lz * cosYaw;
      const bedY = Math.min(groundHeightAt(wx, wz, seed) - 1.2, WATER_LEVEL - 1.6);
      const topY = deckY - 0.32;
      const pierH = Math.max(2.2, topY - bedY);
      const pier = new THREE.CylinderGeometry(0.32, 0.44, pierH, 8);
      pier.translate(lx, bedY + pierH * 0.5, lz);
      brStoneParts.push(pier);

      // Wider waterline plinth collar for grounded engineering weight
      const collar = new THREE.CylinderGeometry(0.54, 0.62, 0.85, 8);
      collar.translate(lx, WATER_LEVEL + 0.1, lz);
      brStoneParts.push(collar);
    }
  }

  // Stone bank abutments & entry approach ramps anchored into both shores
  for (const [endS, signZ] of [[0, -1], [1, 1]] as const) {
    const endDeckY = dinosaurBridgeDeckY(endS);
    const endLz = (endS - 0.5) * br.length;
    const ab = new THREE.BoxGeometry(br.width + 1.2, 2.2, 2.4);
    ab.translate(0, endDeckY - 1.15, endLz + signZ * 0.45);
    brStoneParts.push(ab);

    // Grand sanctuary archway portals welcoming explorers onto the bridge
    for (const side of [-1, 1]) {
      const px = side * (br.width * 0.52 + 0.25);
      const pillar = new THREE.BoxGeometry(0.58, 3.6, 0.58);
      pillar.translate(px, endDeckY + 1.6, endLz + signZ * 0.1);
      brStoneParts.push(pillar);
      const cap = new THREE.BoxGeometry(0.78, 0.26, 0.78);
      cap.translate(px, endDeckY + 3.45, endLz + signZ * 0.1);
      brStoneParts.push(cap);
    }
    const lintel = new THREE.BoxGeometry(br.width + 1.85, 0.36, 0.56);
    lintel.translate(0, endDeckY + 3.68, endLz + signZ * 0.1);
    brPostParts.push(lintel);

    const archOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lanternMat);
    archOrb.position.set(0, endDeckY + 3.22, endLz + signZ * 0.1);
    const archHalo = new THREE.Sprite(glowSpriteMat);
    archHalo.position.copy(archOrb.position);
    archHalo.scale.set(2.8, 2.8, 1);
    dinoBridge.add(archOrb, archHalo);
  }

  const brPlankGeo = safeMerge(brPlankParts);
  const brPostGeo = safeMerge(brPostParts);
  const brStoneGeo = safeMerge(brStoneParts);
  const brRopeLGeo = buildTaperedTube(new THREE.CatmullRomCurve3(brLeftRopePts), 36, 6, 0.055, 0.055);
  const brRopeRGeo = buildTaperedTube(new THREE.CatmullRomCurve3(brRightRopePts), 36, 6, 0.055, 0.055);
  const brLowRopeLGeo = buildTaperedTube(new THREE.CatmullRomCurve3(brLeftLowRopePts), 36, 6, 0.04, 0.04);
  const brLowRopeRGeo = buildTaperedTube(new THREE.CatmullRomCurve3(brRightLowRopePts), 36, 6, 0.04, 0.04);

  const brPlankMesh = new THREE.Mesh(brPlankGeo, woodMat);
  brPlankMesh.castShadow = true;
  brPlankMesh.receiveShadow = true;
  const brPostMesh = new THREE.Mesh(brPostGeo, darkWoodMat);
  brPostMesh.castShadow = true;
  brPostMesh.receiveShadow = true;
  const brStoneMesh = new THREE.Mesh(brStoneGeo, stoneMat);
  brStoneMesh.castShadow = true;
  brStoneMesh.receiveShadow = true;
  const brRopeL = new THREE.Mesh(brRopeLGeo, ropeMat);
  const brRopeR = new THREE.Mesh(brRopeRGeo, ropeMat);
  const brLowRopeL = new THREE.Mesh(brLowRopeLGeo, ropeMat);
  const brLowRopeR = new THREE.Mesh(brLowRopeRGeo, ropeMat);

  dinoBridge.add(brPlankMesh, brPostMesh, brStoneMesh, brRopeL, brRopeR, brLowRopeL, brLowRopeR);
  group.add(dinoBridge);
  disposables.push(brPlankGeo, brPostGeo, brStoneGeo, brRopeLGeo, brRopeRGeo, brLowRopeLGeo, brLowRopeRGeo);

  // ── Amber Cove Welcome Sign & Giant Driftwood ─────────────────────────────
  const cs = ISLAND_LANDMARKS.coveSign;
  const coveSignTex = makeSignTexture(
    'DINOSAUR ISLAND',
    'Peaceful Prehistoric Sanctuary',
    '← Lagoon · Overlook ↑ · Fossil Canyon →',
  );
  disposables.push(coveSignTex);
  const coveSignMat = new THREE.MeshStandardMaterial({ map: coveSignTex, roughness: 0.8 });
  disposables.push(coveSignMat);
  const coveSign = new THREE.Group();
  coveSign.position.set(cs.x, groundHeightAt(cs.x, cs.z, seed), cs.z);
  coveSign.rotation.y = Math.PI * 0.72;
  const cPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.2, 7), darkWoodMat);
  cPostL.position.set(-1.05, 1.0, 0);
  const cPostR = cPostL.clone();
  cPostR.position.x = 1.05;
  const cBoard = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 0.14), coveSignMat);
  cBoard.position.set(0, 1.75, 0);
  coveSign.add(cPostL, cPostR, cBoard);
  group.add(coveSign);

  // Giant weathered driftwood along Amber Cove beach
  const driftGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.6, 0.28, -0.3),
      new THREE.Vector3(0, 0.42, 0.2),
      new THREE.Vector3(2.8, 0.25, -0.15),
    ]),
    8, 7, 0.46, 0.26,
  );
  const driftMat = new THREE.MeshStandardMaterial({ color: '#9c8b76', roughness: 0.94 });
  const drift = new THREE.Mesh(driftGeo, driftMat);
  drift.position.set(-152, groundHeightAt(-152, -130, seed) - 0.05, -130);
  drift.rotation.y = 0.95;
  drift.castShadow = true;
  drift.receiveShadow = true;
  group.add(drift);
  disposables.push(driftGeo, driftMat);

  // ── Elevated Sauropod Valley Observation Deck + Ramp ──────────────────────
  const deck = ISLAND_LANDMARKS.observationDeck;
  const deckGroup = new THREE.Group();
  const deckTop = new THREE.Mesh(new THREE.CylinderGeometry(deck.radius, deck.radius + 0.2, 0.34, 16), woodMat);
  deckTop.position.set(deck.x, deck.platformY - 0.17, deck.z);
  deckTop.castShadow = true;
  deckTop.receiveShadow = true;
  deckGroup.add(deckTop);

  // Tall timber stilt legs anchored cleanly down into the ground (keep clear of ramp opening!)
  const rampDirX = ISLAND_LANDMARKS.observationRampEnd.x - deck.x;
  const rampDirZ = ISLAND_LANDMARKS.observationRampEnd.z - deck.z;
  const rampAng = Math.atan2(rampDirZ, rampDirX);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.42;
    const lx = deck.x + Math.cos(a) * (deck.radius - 0.55);
    const lz = deck.z + Math.sin(a) * (deck.radius - 0.55);
    if (Math.hypot(lx - ISLAND_LANDMARKS.observationRampEnd.x, lz - ISLAND_LANDMARKS.observationRampEnd.z) > 1.7) {
      const gH = groundHeightAt(lx, lz, seed);
      const h = Math.max(1.5, deck.platformY - gH + 0.6);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, h, 8), darkWoodMat);
      leg.position.set(lx, gH + h * 0.5 - 0.35, lz);
      leg.castShadow = true;
      deckGroup.add(leg);
    }
    // Railings around deck perimeter (leave opening facing the ramp)
    const nx = deck.x + Math.cos(a + 0.52) * (deck.radius - 0.18);
    const nz = deck.z + Math.sin(a + 0.52) * (deck.radius - 0.18);
    if (Math.hypot(nx - ISLAND_LANDMARKS.observationRampEnd.x, nz - ISLAND_LANDMARKS.observationRampEnd.z) > 2.1) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.05, 6), darkWoodMat);
      post.position.set(nx, deck.platformY + 0.5, nz);
      deckGroup.add(post);
    }
  }
  const railRing = new THREE.Mesh(new THREE.TorusGeometry(deck.radius - 0.18, 0.065, 6, 28, Math.PI * 1.66), darkWoodMat);
  railRing.rotation.x = Math.PI / 2;
  railRing.rotation.z = rampAng + 0.52;
  railRing.position.set(deck.x, deck.platformY + 0.98, deck.z);
  deckGroup.add(railRing);

  // Brass lookout binoculars aimed straight at Sauropod Valley!
  const binoStand = new THREE.Group();
  binoStand.position.set(deck.x - 2.6, deck.platformY, deck.z - 0.8);
  binoStand.rotation.y = Math.atan2(-196 - deck.x, -138 - deck.z);
  const bPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 1.28, 7), stoneMat);
  bPole.position.y = 0.64;
  const bScope = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.14, 0.52),
    new THREE.MeshStandardMaterial({ color: '#d9a452', metalness: 0.72, roughness: 0.28 }),
  );
  bScope.position.y = 1.32;
  binoStand.add(bPole, bScope);
  deckGroup.add(binoStand);

  // Grounded coastal Amber Cove boulders framing the sandy landing beach
  for (const [bx, bz, sx, sy, sz] of [
    [-149.5, -128.5, 1.7, 0.95, 1.4],
    [-161.2, -132.0, 2.0, 1.15, 1.65],
    [-154.0, -116.8, 1.4, 0.8, 1.2],
  ]) {
    const r = new THREE.Mesh(mossRockGeo, mossRockMat);
    r.position.set(bx, groundHeightAt(bx, bz, seed) - 0.12, bz);
    r.scale.set(sx, sy, sz);
    r.rotation.y = bx;
    r.castShadow = true;
    r.receiveShadow = true;
    group.add(r);
  }

  // Gentle wooden climbing ramp + side handrails
  const rs = ISLAND_LANDMARKS.observationRampStart;
  const re = ISLAND_LANDMARKS.observationRampEnd;
  const rampStartY = groundHeightAt(rs.x, rs.z, seed);
  const rampVec = new THREE.Vector3(re.x - rs.x, deck.platformY - rampStartY, re.z - rs.z);
  const rampLen = rampVec.length();
  const rampGroup = new THREE.Group();
  rampGroup.position.set((rs.x + re.x) * 0.5, (rampStartY + deck.platformY) * 0.5 - 0.08, (rs.z + re.z) * 0.5);
  rampGroup.lookAt(re.x, deck.platformY - 0.08, re.z);
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, rampLen + 0.35), woodMat);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  rampGroup.add(rampMesh);
  for (const side of [-1.22, 1.22]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, rampLen + 0.3), darkWoodMat);
    rail.position.set(side, 0.85, 0);
    rampGroup.add(rail);
  }
  deckGroup.add(rampGroup);
  group.add(deckGroup);

  // ── Fossil Canyon Giant Exposed Skeleton & Amber Clusters ──────────────────
  const fs = ISLAND_LANDMARKS.fossilSkeleton;
  const fsY = groundHeightAt(fs.x, fs.z, seed);
  const skeleton = new THREE.Group();
  skeleton.position.set(fs.x, fsY, fs.z);
  skeleton.rotation.y = 0.42;

  const ribParts: THREE.BufferGeometry[] = [];
  // Spine vertebrae curve
  const spineGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.2, 0.65, 0.2),
      new THREE.Vector3(-1.2, 1.35, -0.1),
      new THREE.Vector3(2.2, 1.0, 0.1),
      new THREE.Vector3(4.6, 0.45, -0.25),
    ]),
    12, 7, 0.34, 0.18,
  );
  ribParts.push(spineGeo);
  for (let i = 0; i < 6; i++) {
    const rx = -2.2 + i * 0.85;
    for (const side of [-1, 1]) {
      ribParts.push(
        buildTaperedTube(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(rx, 1.15, 0),
            new THREE.Vector3(rx + 0.1, 2.05 - Math.abs(i - 2.5) * 0.14, side * 1.15),
            new THREE.Vector3(rx + 0.18, 0.35, side * 1.95),
          ]),
          7, 5, 0.14, 0.08,
        ),
      );
    }
  }
  const skull = new THREE.SphereGeometry(0.95, 10, 8);
  skull.scale(1.35, 0.82, 0.72);
  skull.translate(-5.1, 0.72, 0.25);
  ribParts.push(skull);
  const skelMesh = new THREE.Mesh(safeMerge(ribParts), boneMat);
  skelMesh.castShadow = true;
  skelMesh.receiveShadow = true;
  skeleton.add(skelMesh);
  group.add(skeleton);

  // Glowing Fossil Canyon Amber Crystal Clusters
  for (const [ax, az, sc] of [
    [-168.5, -169, 1.1],
    [-184.5, -166, 1.3],
    [-177, -177.5, 1.2],
  ]) {
    const ay = groundHeightAt(ax, az, seed);
    const ag = new THREE.Group();
    ag.position.set(ax, ay, az);
    for (let k = 0; k < 3; k++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.42 * sc * (1 - k * 0.18), 0), amberMat);
      shard.scale.set(0.7, 1.5, 0.7);
      shard.position.set((k - 1) * 0.34, 0.45 * sc, (k % 2) * 0.25);
      shard.rotation.set(0.15 * k, k * 1.4, (k - 1) * 0.22);
      ag.add(shard);
    }
    group.add(ag);
  }

  // ── Fossil Canyon 3-Pedestal Excavation Alignment Puzzle ──────────────────
  const pedestals: ExcavationEntry[] = [];
  for (const pDef of EXCAVATION_PEDESTALS) {
    const baseY = groundHeightAt(pDef.x, pDef.z, seed);
    const container = new THREE.Group();
    container.position.set(pDef.x, baseY, pDef.z);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 1.02, 0.44, 6), stoneMat);
    plinth.position.y = 0.22;
    container.add(plinth);
    const pivot = new THREE.Group();
    pivot.position.y = 0.44;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.65, 0.55), basaltMat);
    pillar.position.y = 0.82;
    pillar.castShadow = true;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.46, 4), amberMat.clone());
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 1.15, 0.42);
    const gMat = new THREE.MeshStandardMaterial({
      color: '#E4A34D',
      emissive: '#b46918',
      emissiveIntensity: 0.7,
      roughness: 0.22,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), gMat);
    gem.position.y = 2.05;
    pivot.add(pillar, arrow, gem);
    container.add(pivot);
    group.add(container);
    pedestals.push({
      id: pDef.id,
      label: pDef.label,
      x: pDef.x,
      z: pDef.z,
      pivot,
      gem,
      step: 0,
      targetYaw: 0,
    });
  }

  // ── Volcanic Ridge Basalt Crown & Rising Steam Plumes ─────────────────────
  const vp = ISLAND_LANDMARKS.volcanoPeak;
  const steamCount = 32;
  const steamPos = new Float32Array(steamCount * 3);
  const steamSeed = new Float32Array(steamCount);
  const vpY = groundHeightAt(vp.x, vp.z, seed);
  for (let i = 0; i < steamCount; i++) {
    steamSeed[i] = i / steamCount;
    steamPos[i * 3] = vp.x + Math.sin(i * 2.9) * 3.2;
    steamPos[i * 3 + 1] = vpY + 0.5;
    steamPos[i * 3 + 2] = vp.z + Math.cos(i * 2.3) * 3.2;
  }
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steamMat = new THREE.PointsMaterial({
    map: mistTex,
    color: '#d4dce0',
    size: 5.5,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const steam = new THREE.Points(steamGeo, steamMat);
  group.add(steam);
  disposables.push(steamGeo, steamMat);

  // Hexagonal basalt columns ringing the extinct caldera rim
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rx = vp.x + Math.cos(a) * 6.8;
    const rz = vp.z + Math.sin(a) * 6.8;
    const ry = groundHeightAt(rx, rz, seed);
    const colH = 2.4 + (i % 3) * 1.15;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, colH, 6), basaltMat);
    col.position.set(rx, ry + colH * 0.42, rz);
    col.rotation.set(Math.sin(i) * 0.08, a, Math.cos(i) * 0.08);
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);
  }

  // ── Raptor Forest Timber Observation Blind ────────────────────────────────
  const rl = ISLAND_LANDMARKS.raptorLookout;
  const rlY = groundHeightAt(rl.x, rl.z, seed);
  const blind = new THREE.Group();
  blind.position.set(rl.x, rlY, rl.z);
  blind.rotation.y = Math.atan2(-232 - rl.x, -120 - rl.z);
  const bFloor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 2.4), woodMat);
  bFloor.position.y = 0.1;
  const bFrontWall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 0.18), darkWoodMat);
  bFrontWall.position.set(0, 0.62, 1.1);
  const bPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.3, 6), darkWoodMat);
  bPostL.position.set(-1.55, 1.15, 1.05);
  const bPostR = bPostL.clone();
  bPostR.position.x = 1.55;
  const bRoof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.16, 2.8), darkWoodMat);
  bRoof.position.set(0, 2.32, 0.1);
  bRoof.rotation.x = 0.12;
  const bLantern = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), lanternMat);
  bLantern.position.set(-1.3, 2.05, 1.0);
  blind.add(bFloor, bFrontWall, bPostL, bPostR, bRoof, bLantern);
  group.add(blind);

  // ── Waterfall Lagoon Hidden Crystal Cave (grounded solidly into lagoon bank!) ──
  const cc = ISLAND_LANDMARKS.crystalCave;
  const ccBankY = Math.min(
    groundHeightAt(cc.x, cc.z, seed),
    groundHeightAt(cc.x + 2.2, cc.z - 1.0, seed),
    WATER_LEVEL + 0.1,
  );
  const cave = new THREE.Group();
  cave.position.set(cc.x, ccBankY, cc.z);
  cave.rotation.y = Math.atan2(-206 - cc.x, -98 - cc.z);
  const rockL = new THREE.Mesh(mossRockGeo, mossRockMat);
  rockL.position.set(-2.25, 0.7, -0.35);
  rockL.scale.set(1.65, 2.75, 1.85);
  const rockR = new THREE.Mesh(mossRockGeo, mossRockMat);
  rockR.position.set(2.25, 0.75, -0.35);
  rockR.scale.set(1.65, 2.75, 1.85);
  const rockTop = new THREE.Mesh(mossRockGeo, mossRockMat);
  rockTop.position.set(0, 2.25, -0.5);
  rockTop.scale.set(3.4, 1.35, 2.1);
  const caveBase = new THREE.Mesh(mossRockGeo, mossRockMat);
  caveBase.position.set(0, -0.65, -0.45);
  caveBase.scale.set(3.4, 0.9, 2.2);
  const interior = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.5, 3.4, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: '#0b2c35', side: THREE.BackSide }),
  );
  interior.position.set(0, 1.15, -1.6);
  interior.rotation.x = Math.PI / 2;
  const cGlow = new THREE.Sprite(glowSpriteMat);
  cGlow.position.set(0, 1.15, 0.35);
  cGlow.scale.set(4.0, 4.0, 1);
  cave.add(caveBase, rockL, rockR, rockTop, interior, cGlow);
  for (const [cx, cz, s] of [[-1.05, 0.85, 0.52], [1.1, 0.8, 0.46], [0, -0.4, 0.65]]) {
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(s, 0), crystalMat);
    cr.scale.set(0.65, 1.65, 0.65);
    cr.position.set(cx, 0.72 * s + 0.05, cz);
    cave.add(cr);
  }
  group.add(cave);

  // ── 10 Interactive Island Discovery Markers ───────────────────────────────
  const discoveries: IslandDiscoveryEntry[] = [];
  for (const def of ISLAND_DISCOVERIES) {
    const g = new THREE.Group();
    const y = groundHeightAt(def.x, def.z, seed);
    g.position.set(def.x, y, def.z);

    let orb: THREE.Mesh;
    if (def.kind === 'amber') {
      orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), amberMat);
      orb.scale.set(0.85, 1.3, 0.72);
      orb.position.y = def.yOffset;
    } else if (def.kind === 'fossil') {
      // Sculpted ammonite fossil embedded in a grounded mossy sandstone slab (no floating donut!)
      const slab = new THREE.Mesh(mossRockGeo, stoneMat);
      slab.scale.set(0.68, 0.42, 0.56);
      slab.position.y = 0.14;
      slab.castShadow = true;
      slab.receiveShadow = true;
      g.add(slab);
      const coilParts: THREE.BufferGeometry[] = [];
      const outer = new THREE.TorusGeometry(0.28, 0.085, 7, 16);
      outer.rotateX(Math.PI * 0.48);
      coilParts.push(outer);
      const inner = new THREE.TorusGeometry(0.14, 0.06, 6, 12);
      inner.rotateX(Math.PI * 0.48);
      inner.translate(0.04, 0.02, 0);
      coilParts.push(inner);
      const core = new THREE.SphereGeometry(0.09, 7, 6);
      coilParts.push(core);
      orb = new THREE.Mesh(safeMerge(coilParts), boneMat);
      orb.position.y = 0.42;
    } else if (def.kind === 'footprint') {
      orb = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.68, 0.08, 7),
        new THREE.MeshStandardMaterial({ color: '#5c4e3a', roughness: 0.95 }),
      );
      orb.position.y = 0.06;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.75, 0.04, 6, 18),
        new THREE.MeshBasicMaterial({ color: '#ffd89c', transparent: true, opacity: 0.62 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.08;
      g.add(ring);
    } else {
      // Empty fossilized stone eggshell shard — never stealing from active nests!
      orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 10, 8, 0, Math.PI * 1.4, 0, Math.PI * 0.62),
        boneMat,
      );
      orb.position.y = def.yOffset;
      orb.rotation.set(0.65, 0.8, 0.4);
    }
    const beacon = new THREE.Sprite(glowSpriteMat);
    beacon.position.y = def.yOffset + 0.35;
    beacon.scale.set(1.6, 1.6, 1);
    g.add(orb, beacon);
    group.add(g);
    discoveries.push({ def, group: g, orb, found: false });
  }

  const setDiscoveryFound = (id: string) => {
    const entry = discoveries.find((d) => d.def.id === id);
    if (!entry) return;
    entry.found = true;
    entry.group.visible = entry.def.kind === 'footprint'; // Keep trackway visible in soil!
  };

  const setExcavationStep = (id: string, step: number) => {
    const entry = pedestals.find((p) => p.id === id);
    if (!entry) return;
    entry.step = ((step % 4) + 4) % 4;
    entry.targetYaw = entry.step * (Math.PI / 2);
    const mat = entry.gem.material as THREE.MeshStandardMaterial;
    if (entry.step === 0) {
      mat.color.set('#7be098');
      mat.emissive.set('#22c55e');
      mat.emissiveIntensity = 1.65;
    } else {
      mat.color.set('#E4A34D');
      mat.emissive.set('#b46918');
      mat.emissiveIntensity = 0.7;
    }
  };

  return {
    group,
    discoveries,
    pedestals,
    syncState: (foundIds, excSteps) => {
      for (const d of discoveries) {
        if (foundIds.has(d.def.id)) {
          d.found = true;
          d.group.visible = d.def.kind === 'footprint';
        } else {
          d.found = false;
          d.group.visible = true;
        }
      }
      for (const p of pedestals) {
        setExcavationStep(p.id, excSteps[p.id] ?? 0);
        p.pivot.rotation.y = p.targetYaw;
      }
    },
    setDiscoveryFound,
    setExcavationStep,
    update: (dt, elapsed) => {
      rafts.forEach((raft, i) => {
        raft.position.y = -0.45 + Math.sin(elapsed * 1.6 + i * 1.8) * 0.08;
        raft.rotation.z = Math.sin(elapsed * 1.1 + i) * 0.035;
      });
      for (const d of discoveries) {
        if (!d.found && d.def.kind !== 'footprint' && d.def.kind !== 'fossil') {
          d.orb.rotation.y = elapsed * 1.15;
          d.orb.position.y = d.def.yOffset + Math.sin(elapsed * 2.4 + d.def.x) * 0.1;
        }
      }
      const k = 1 - Math.exp(-8 * dt);
      for (const p of pedestals) {
        let diff = ((p.targetYaw - p.pivot.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        p.pivot.rotation.y += diff * k;
        p.gem.rotation.y = elapsed * 1.3;
      }
      // Rising caldera volcanic steam plumes
      const attr = steamGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < steamCount; i++) {
        const ph = (elapsed * 0.16 + steamSeed[i] * 2.2) % 1;
        arr[i * 3] = vp.x + Math.sin(i * 2.9 + elapsed * 0.25) * (2.6 + ph * 3.8);
        arr[i * 3 + 1] = vpY + 0.4 + ph * 14.5;
      }
      attr.needsUpdate = true;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
    },
  };
}
