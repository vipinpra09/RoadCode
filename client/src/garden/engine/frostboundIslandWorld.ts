import * as THREE from 'three';
import {
  FROSTBOUND_ISLAND_CENTER,
  FROST_DISCOVERIES,
  FROST_IGLOOS,
  FROST_LANDMARKS,
  FROST_PALETTE,
  FROST_TREASURES,
  YETI_TRACK_WAYPOINTS,
  frostboundBridgeDeckY,
  sampleFrostboundIslandMask,
  type FrostDiscoveryDef,
  type FrostTreasureDef,
} from '../core/frostboundIsland';
import { groundHeightAt, groundNormalAt } from '../core/terrain';
import type { QualityTier } from '../core/types';
import { WATER_LEVEL } from '../core/worldLayout';
import { SPECIES_CATALOG, WILDLIFE_SPAWNS, WildlifeAgent, type WildlifeSpeciesId } from '../core/wildlife';
import { ICE_AGE_RIG_BUILDERS, animateIceAgeRig, type FrostAnimalRigParts } from './frostboundRigs';
import { buildSculptedRockGeo, buildTaperedTube, safeMerge } from './geometryBuilders';
import {
  createGlowSpriteTexture,
  createMistPuffTexture,
  createStoneTexture,
  createWoodTexture,
} from './textures';

export interface FrostDiscoveryEntry {
  def: FrostDiscoveryDef;
  group: THREE.Group;
  orb: THREE.Mesh;
  found: boolean;
}

export interface FrostTreasureEntry {
  def: FrostTreasureDef;
  group: THREE.Group;
  lidPivot: THREE.Group;
  opened: boolean;
}

interface FrostAnimalEntry extends FrostAnimalRigParts {
  agent: WildlifeAgent;
  phase: number;
}

export interface FrostboundWorldBundle {
  group: THREE.Group;
  agents: WildlifeAgent[];
  discoveries: FrostDiscoveryEntry[];
  treasures: FrostTreasureEntry[];
  syncState: (foundIds: ReadonlySet<string>, openedChestIds: ReadonlySet<string>) => void;
  setDiscoveryFound: (id: string) => void;
  setTreasureOpened: (id: string) => void;
  setQuality: (quality: QualityTier) => void;
  applyAtmosphere: (auroraStrength: number, fogColor: string, fogDensity: number, sunDir: THREE.Vector3) => void;
  stampFootprint: (x: number, y: number, z: number, yaw: number) => void;
  findNearestSpecies: (px: number, pz: number) => { species: WildlifeSpeciesId; dist: number; agent: WildlifeAgent } | null;
  getActiveWarning: () => { species: WildlifeSpeciesId; title: string; subtitle: string } | null;
  update: (dt: number, elapsed: number, playerX: number, playerZ: number) => void;
  dispose: () => void;
}

function makeSnowflakeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 28);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(235,246,255,0.85)');
  grad.addColorStop(1, 'rgba(220,240,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeIglooBlockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#eef6fc');
  bg.addColorStop(1, '#d3e4f2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(130,165,198,0.42)';
  ctx.lineWidth = 3;
  const rows = 8;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    const offset = (r % 2) * 32;
    for (let x = offset; x < 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFrostSignTexture(title: string, l1: string, l2: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2a4158');
  grad.addColorStop(1, '#162535');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#7cc4e8';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.fillStyle = '#eef5fc';
  ctx.font = 'bold 38px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 86);
  ctx.fillStyle = '#bae6fd';
  ctx.font = '600 23px sans-serif';
  ctx.fillText(l1, 256, 136);
  ctx.fillStyle = '#ffd89c';
  ctx.font = '600 20px sans-serif';
  ctx.fillText(l2, 256, 194);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * LAZY-LOADED FROSTBOUND ISLAND — THE ICE AGE 3D BUNDLE
 * Dynamically imported ONLY when the player approaches or sails to Frostbound Island,
 * and completely disposed/unloaded when leaving to preserve memory across round trips.
 *
 * Includes all 7 distinct regions, 3 walkable cozy igloos with glowing fireplaces,
 * translucent glacial ice lake + frozen waterfall, Glacier Mountains arches/spires,
 * explorable Crystal Caverns with ice-sealed fossils, Yeti's Peak with giant tracks,
 * flowing Northern Lights aurora shader, preset-scaled wind snowfall, lightweight
 * instanced snow footprints, and all 6 stylized Ice Age & Mythical wildlife rigs.
 */
export function createFrostboundIslandWorld(
  seed: number,
  initialQuality: QualityTier,
): FrostboundWorldBundle {
  const group = new THREE.Group();
  group.name = 'FrostboundIslandWorld';
  const disposables: Array<{ dispose: () => void }> = [];

  const woodTex = createWoodTexture();
  const stoneTex = createStoneTexture();
  const glowTex = createGlowSpriteTexture();
  const mistTex = createMistPuffTexture();
  const snowTex = makeSnowflakeTexture();
  const iglooBlockTex = makeIglooBlockTexture();
  disposables.push(woodTex, stoneTex, glowTex, mistTex, snowTex, iglooBlockTex);

  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: '#9a7e64', roughness: 0.88 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: '#564131', roughness: 0.9 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#c4c9cf', roughness: 0.94 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: '#7b8c9e', roughness: 0.92 });
  const snowMat = new THREE.MeshStandardMaterial({ color: FROST_PALETTE.snowLight, roughness: 0.88 });
  const iglooBlockMat = new THREE.MeshStandardMaterial({
    map: iglooBlockTex,
    color: FROST_PALETTE.iglooBlock,
    roughness: 0.84,
    side: THREE.FrontSide,
  });
  const iglooWarmMat = new THREE.MeshStandardMaterial({
    color: '#ffe4bd',
    emissive: '#f59e0b',
    emissiveIntensity: 0.65,
    roughness: 0.85,
    side: THREE.BackSide,
  });
  const glacierMat = new THREE.MeshStandardMaterial({
    color: '#8fd2f0',
    emissive: '#1e5b88',
    emissiveIntensity: 0.24,
    roughness: 0.2,
    metalness: 0.12,
    transparent: true,
    opacity: 0.86,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#7ce8ff',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.05,
    roughness: 0.14,
    transparent: true,
    opacity: 0.92,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#fff4d6',
    emissive: '#ffad42',
    emissiveIntensity: 1.65,
    roughness: 0.3,
  });
  const boneMat = new THREE.MeshStandardMaterial({ color: '#e6edf4', roughness: 0.72 });
  const rugMat = new THREE.MeshStandardMaterial({ color: '#7a4530', roughness: 0.95 });
  const emberMat = new THREE.MeshBasicMaterial({ color: '#ff8c2e' });
  const rockGeo = buildSculptedRockGeo(4.8, true);
  const frostRockMat = new THREE.MeshStandardMaterial({ color: '#8ba0b4', roughness: 0.9 });
  const glowSpriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: '#ffcf86',
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(
    woodMat,
    darkWoodMat,
    ropeMat,
    stoneMat,
    snowMat,
    iglooBlockMat,
    iglooWarmMat,
    glacierMat,
    crystalMat,
    lanternMat,
    boneMat,
    rugMat,
    emberMat,
    rockGeo,
    frostRockMat,
    glowSpriteMat,
  );

  // ── 0. Icy Southern Sea Strait Water Plane + Drifting Ice Floes ───────────
  const seaUniforms = {
    uTime: { value: 0 },
    uFogColor: { value: new THREE.Color('#c8dce8') },
    uFogDensity: { value: 0.0044 },
    uSunDir: { value: new THREE.Vector3(0.5, 0.45, 0.5).normalize() },
  };
  const seaMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: seaUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.y += sin(p.x * 0.25 + uTime * 1.1) * 0.08 + cos(p.z * 0.22 - uTime * 0.9) * 0.07;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vFogDepth;
      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float radial = length(c);
        vec3 col = mix(vec3(0.08, 0.3, 0.44), vec3(0.32, 0.62, 0.78), smoothstep(0.28, 0.95, radial));
        float streak = sin(vWorld.x * 0.35 + uTime * 0.8 + sin(vWorld.z * 0.22) * 1.2) * 0.5 + 0.5;
        col = mix(col, vec3(0.84, 0.94, 1.0), smoothstep(0.76, 0.98, streak) * 0.18);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        vec3 halfV = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(vec3(0.0, 1.0, 0.0), halfV), 0.0), 48.0);
        col += vec3(0.92, 0.96, 1.0) * spec * 0.55;
        float alpha = 0.86 * (1.0 - smoothstep(0.9, 1.04, radial));
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const seaGeo = new THREE.PlaneGeometry(210, 210, 28, 28);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.set(FROSTBOUND_ISLAND_CENTER.x, WATER_LEVEL, FROSTBOUND_ISLAND_CENTER.z - 6);
  group.add(seaMesh);
  disposables.push(seaGeo, seaMat);

  // Drifting ice floes floating across the northern strait
  const floes: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
  const floeGeo = new THREE.CylinderGeometry(1.8, 2.1, 0.34, 7);
  disposables.push(floeGeo);
  for (const [fx, fz, sc] of [
    [-16, 130, 1.2],
    [10, 133, 1.45],
    [-26, 141, 1.1],
    [18, 127, 0.95],
    [-12, 138, 0.85],
    [6, 140, 1.0],
  ]) {
    const m = new THREE.Mesh(floeGeo, snowMat);
    m.scale.set(sc, 1, sc * 0.82);
    m.position.set(fx, WATER_LEVEL + 0.06, fz);
    m.rotation.y = fx * 0.7;
    m.receiveShadow = true;
    group.add(m);
    floes.push({ mesh: m, baseY: WATER_LEVEL + 0.06, phase: fx * 0.4 + fz * 0.2 });
  }

  // ── 1. Ferry Docks (Mainland Departure & Frosthaven Arrival) ──────────────
  const rafts: THREE.Group[] = [];
  const buildDock = (dx: number, dz: number, yaw: number, title: string, l1: string, l2: string) => {
    const dock = new THREE.Group();
    dock.position.set(dx, WATER_LEVEL + 0.65, dz);
    dock.rotation.y = yaw;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 6.6), woodMat);
    deck.position.set(0, 0, 1.2);
    deck.receiveShadow = true;
    deck.castShadow = true;
    dock.add(deck);
    for (const px of [-1.65, 1.65]) {
      for (const pz of [-1.5, 1.2, 4.0]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.8, 7), darkWoodMat);
        piling.position.set(px, -0.75, pz);
        dock.add(piling);
      }
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 5.7, 6), ropeMat);
      rope.rotation.x = Math.PI / 2;
      rope.position.set(px, 0.86, 1.2);
      dock.add(rope);
    }
    const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.55, 7), darkWoodMat);
    lPost.position.set(-1.6, 1.28, 3.8);
    const lOrb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), lanternMat);
    lOrb.position.set(-1.3, 2.38, 3.8);
    const lHalo = new THREE.Sprite(glowSpriteMat);
    lHalo.position.copy(lOrb.position);
    lHalo.scale.set(2.5, 2.5, 1);
    dock.add(lPost, lOrb, lHalo);

    const sTex = makeFrostSignTexture(title, l1, l2);
    disposables.push(sTex);
    const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.82 });
    disposables.push(sMat);
    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.1, 7), darkWoodMat);
    signPost.position.set(2.55, 1.0, -1.2);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.96, 0.12), sMat);
    board.position.set(2.55, 1.96, -1.2);
    board.rotation.y = Math.PI;
    dock.add(signPost, board);

    const raft = new THREE.Group();
    raft.position.set(0, -0.5, 6.2);
    for (let i = 0; i < 6; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 3.5, 7), darkWoodMat);
      log.rotation.x = Math.PI / 2;
      log.position.set((i - 2.5) * 0.44, 0, 0);
      raft.add(log);
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.5, 6), darkWoodMat);
    mast.position.set(-0.6, 1.3, -0.2);
    const sailMat = new THREE.MeshStandardMaterial({ color: '#dbeeff', roughness: 0.85, side: THREE.DoubleSide });
    disposables.push(sailMat);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.3), sailMat);
    sail.position.set(0, 1.7, -0.2);
    sail.rotation.y = 0.2;
    const rLantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lanternMat);
    rLantern.position.set(1.0, 0.72, 1.2);
    raft.add(mast, sail, rLantern);
    dock.add(raft);
    rafts.push(raft);
    group.add(dock);
  };

  buildDock(
    FROST_LANDMARKS.mainlandDock.x,
    FROST_LANDMARKS.mainlandDock.z,
    FROST_LANDMARKS.mainlandDock.yaw,
    'FROSTBOUND FERRY',
    'The Ice Age Sanctuary · With Zuno',
    'Press E to Sail to Frosthaven Village',
  );
  buildDock(
    FROST_LANDMARKS.islandDock.x,
    FROST_LANDMARKS.islandDock.z,
    FROST_LANDMARKS.islandDock.yaw,
    'RETURN FERRY',
    'Sail Back to Grand Flower Valley',
    'Press E to Return to Mainland',
  );

  // ── 1b. Frostbound Strait Bridge (Walkable Arched Timber & Ice-Stone Bridge beside the Ferry) ──
  const fb = FROST_LANDMARKS.bridgeCenter;
  const frostBridge = new THREE.Group();
  frostBridge.name = 'FrostboundStraitBridge';
  frostBridge.position.set(fb.x, 0, fb.z);
  frostBridge.rotation.y = fb.yaw;

  const fbPlankParts: THREE.BufferGeometry[] = [];
  const fbPostParts: THREE.BufferGeometry[] = [];
  const fbStoneParts: THREE.BufferGeometry[] = [];
  const fbIceParts: THREE.BufferGeometry[] = [];
  const fbPlankCount = 60;
  const fbLeftRopePts: THREE.Vector3[] = [];
  const fbRightRopePts: THREE.Vector3[] = [];
  const fbLeftLowRopePts: THREE.Vector3[] = [];
  const fbRightLowRopePts: THREE.Vector3[] = [];
  const fbSinYaw = Math.sin(fb.yaw);
  const fbCosYaw = Math.cos(fb.yaw);

  const fbSlopeAt = (s: number): number =>
    Math.atan(((fb.endY - fb.startY) + 4 * (1 - 2 * s) * fb.archHeight) / fb.length);

  for (let i = 0; i < fbPlankCount; i++) {
    const s = i / (fbPlankCount - 1);
    const lz = (s - 0.5) * fb.length;
    const deckY = frostboundBridgeDeckY(s);
    const slope = fbSlopeAt(s);
    const plank = new THREE.BoxGeometry(fb.width, 0.2, (fb.length / fbPlankCount) * 0.94);
    plank.rotateX(-slope);
    plank.translate(0, deckY - 0.1, lz);
    fbPlankParts.push(plank);

    if (i % 6 === 0 || i === fbPlankCount - 1) {
      for (const side of [-1, 1]) {
        const px = side * (fb.width * 0.49);
        const post = new THREE.CylinderGeometry(0.095, 0.115, 1.24, 8);
        post.translate(px, deckY + 0.52, lz);
        fbPostParts.push(post);
      }
      fbLeftRopePts.push(new THREE.Vector3(-fb.width * 0.49, deckY + 1.04, lz));
      fbRightRopePts.push(new THREE.Vector3(fb.width * 0.49, deckY + 1.04, lz));
      fbLeftLowRopePts.push(new THREE.Vector3(-fb.width * 0.49, deckY + 0.56, lz));
      fbRightLowRopePts.push(new THREE.Vector3(fb.width * 0.49, deckY + 0.56, lz));

      if (i > 0 && i < fbPlankCount - 1 && i % 12 === 0) {
        for (const side of [-1, 1]) {
          const lx = side * (fb.width * 0.49);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.28), darkWoodMat);
          cap.position.set(lx, deckY + 1.48, lz);
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lanternMat);
          orb.position.set(lx, deckY + 1.26, lz);
          const halo = new THREE.Sprite(glowSpriteMat);
          halo.position.set(lx, deckY + 1.26, lz);
          halo.scale.set(2.3, 2.3, 1);
          frostBridge.add(cap, orb, halo);
        }
      }
    }
  }

  // Twin curved structural timber stringers beneath the deck
  for (const side of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const s = i / 14;
      const lz = (s - 0.5) * fb.length;
      pts.push(new THREE.Vector3(side * (fb.width * 0.42), frostboundBridgeDeckY(s) - 0.28, lz));
    }
    fbPostParts.push(buildTaperedTube(new THREE.CatmullRomCurve3(pts), 24, 6, 0.2, 0.2));
  }

  // Frosted stone piers anchored solidly into the seabed with glacial ice collars
  for (const s of [0.18, 0.34, 0.5, 0.66, 0.82]) {
    const lz = (s - 0.5) * fb.length;
    const deckY = frostboundBridgeDeckY(s);
    const crossBeam = new THREE.BoxGeometry(fb.width + 0.4, 0.28, 0.56);
    crossBeam.translate(0, deckY - 0.36, lz);
    fbPostParts.push(crossBeam);

    for (const side of [-1, 1]) {
      const lx = side * (fb.width * 0.38);
      const wx = fb.x + lx * fbCosYaw + lz * fbSinYaw;
      const wz = fb.z - lx * fbSinYaw + lz * fbCosYaw;
      const bedY = Math.min(groundHeightAt(wx, wz, seed) - 1.2, WATER_LEVEL - 1.6);
      const pierH = Math.max(2.2, deckY - 0.32 - bedY);
      const pier = new THREE.CylinderGeometry(0.32, 0.44, pierH, 8);
      pier.translate(lx, bedY + pierH * 0.5, lz);
      fbStoneParts.push(pier);

      const iceCollar = new THREE.CylinderGeometry(0.56, 0.66, 0.78, 7);
      iceCollar.translate(lx, WATER_LEVEL + 0.1, lz);
      fbIceParts.push(iceCollar);
    }
  }

  // Shore abutments & frosted glacial archway portals welcoming travelers at both ends
  for (const [endS, signZ] of [[0, -1], [1, 1]] as const) {
    const endDeckY = frostboundBridgeDeckY(endS);
    const endLz = (endS - 0.5) * fb.length;
    const ab = new THREE.BoxGeometry(fb.width + 1.2, 2.2, 2.4);
    ab.translate(0, endDeckY - 1.15, endLz + signZ * 0.45);
    fbStoneParts.push(ab);

    for (const side of [-1, 1]) {
      const px = side * (fb.width * 0.52 + 0.25);
      const pillar = new THREE.BoxGeometry(0.58, 3.6, 0.58);
      pillar.translate(px, endDeckY + 1.6, endLz + signZ * 0.1);
      fbStoneParts.push(pillar);
      const iceCap = new THREE.ConeGeometry(0.46, 0.72, 6);
      iceCap.translate(px, endDeckY + 3.82, endLz + signZ * 0.1);
      fbIceParts.push(iceCap);
    }
    const lintel = new THREE.BoxGeometry(fb.width + 1.85, 0.36, 0.56);
    lintel.translate(0, endDeckY + 3.62, endLz + signZ * 0.1);
    fbPostParts.push(lintel);

    const archOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lanternMat);
    archOrb.position.set(0, endDeckY + 3.16, endLz + signZ * 0.1);
    const archHalo = new THREE.Sprite(glowSpriteMat);
    archHalo.position.copy(archOrb.position);
    archHalo.scale.set(2.9, 2.9, 1);
    frostBridge.add(archOrb, archHalo);
  }

  const fbPlankGeo = safeMerge(fbPlankParts);
  const fbPostGeo = safeMerge(fbPostParts);
  const fbStoneGeo = safeMerge(fbStoneParts);
  const fbIceGeo = safeMerge(fbIceParts);
  const fbRopeLGeo = buildTaperedTube(new THREE.CatmullRomCurve3(fbLeftRopePts), 32, 6, 0.055, 0.055);
  const fbRopeRGeo = buildTaperedTube(new THREE.CatmullRomCurve3(fbRightRopePts), 32, 6, 0.055, 0.055);
  const fbLowRopeLGeo = buildTaperedTube(new THREE.CatmullRomCurve3(fbLeftLowRopePts), 32, 6, 0.04, 0.04);
  const fbLowRopeRGeo = buildTaperedTube(new THREE.CatmullRomCurve3(fbRightLowRopePts), 32, 6, 0.04, 0.04);

  const fbPlankMesh = new THREE.Mesh(fbPlankGeo, woodMat);
  fbPlankMesh.castShadow = true;
  fbPlankMesh.receiveShadow = true;
  const fbPostMesh = new THREE.Mesh(fbPostGeo, darkWoodMat);
  fbPostMesh.castShadow = true;
  const fbStoneMesh = new THREE.Mesh(fbStoneGeo, stoneMat);
  fbStoneMesh.castShadow = true;
  fbStoneMesh.receiveShadow = true;
  const fbIceMesh = new THREE.Mesh(fbIceGeo, glacierMat);
  const fbRopeL = new THREE.Mesh(fbRopeLGeo, ropeMat);
  const fbRopeR = new THREE.Mesh(fbRopeRGeo, ropeMat);
  const fbLowRopeL = new THREE.Mesh(fbLowRopeLGeo, ropeMat);
  const fbLowRopeR = new THREE.Mesh(fbLowRopeRGeo, ropeMat);

  frostBridge.add(fbPlankMesh, fbPostMesh, fbStoneMesh, fbIceMesh, fbRopeL, fbRopeR, fbLowRopeL, fbLowRopeR);
  group.add(frostBridge);
  disposables.push(fbPlankGeo, fbPostGeo, fbStoneGeo, fbIceGeo, fbRopeLGeo, fbRopeRGeo, fbLowRopeLGeo, fbLowRopeRGeo);

  // ── 2. Frosthaven Village: 3 Walkable Cozy Igloos + Warm Glowing Hearths ──
  const fireMeshes: THREE.Mesh[] = [];
  for (const ig of FROST_IGLOOS) {
    const iy = groundHeightAt(ig.x, ig.z, seed);
    const igloo = new THREE.Group();
    igloo.position.set(ig.x, iy, ig.z);
    igloo.rotation.y = ig.doorYaw;

    // Outer snow dome shell leaving open doorway sector dead-center at +Z (phi = PI/2)
    const domeGeo = new THREE.SphereGeometry(ig.radius, 20, 14, Math.PI * 0.5 + 0.38, Math.PI * 2 - 0.76, 0, Math.PI * 0.52);
    const dome = new THREE.Mesh(domeGeo, iglooBlockMat);
    dome.castShadow = true;
    dome.receiveShadow = true;
    igloo.add(dome);

    // Warm glowing amber inner dome wall cleanly inset with zero z-fighting seam
    const innerGeo = new THREE.SphereGeometry(ig.radius - 0.16, 18, 12, Math.PI * 0.5 + 0.38, Math.PI * 2 - 0.76, 0, Math.PI * 0.52);
    const inner = new THREE.Mesh(innerGeo, iglooWarmMat);
    igloo.add(inner);

    // Arched vaulted snow-block tunnel entrance connecting cleanly to dome opening
    const archGeo = new THREE.TorusGeometry(1.22, 0.38, 8, 16, Math.PI);
    const arch1 = new THREE.Mesh(archGeo, iglooBlockMat);
    arch1.position.set(0, 0.04, ig.radius - 0.25);
    const arch2 = arch1.clone();
    arch2.position.z = ig.radius + 0.48;
    const tunnelRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(1.36, 1.36, 0.85, 14, 1, true, Math.PI * 0.5, Math.PI).rotateX(Math.PI / 2),
      iglooBlockMat,
    );
    tunnelRoof.position.set(0, 0.04, ig.radius + 0.12);
    igloo.add(arch1, arch2, tunnelRoof);

    // Warm interior woven rug floor, stone hearth ring & crackling embers!
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(ig.radius - 0.48, ig.radius - 0.48, 0.08, 16), rugMat);
    rug.position.y = 0.05;
    rug.receiveShadow = true;
    igloo.add(rug);

    const hearthRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.14, 7, 12), stoneMat);
    hearthRing.rotation.x = Math.PI / 2;
    hearthRing.position.set(0, 0.14, -0.5);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 7), emberMat);
    flame.position.set(0, 0.42, -0.5);
    fireMeshes.push(flame);
    const hGlow = new THREE.Sprite(glowSpriteMat);
    hGlow.position.set(0, 0.85, -0.5);
    hGlow.scale.set(3.4, 3.4, 1);
    const warmLight = new THREE.PointLight('#ffaa55', 2.4, 11.5);
    warmLight.position.set(0, 1.35, -0.35);
    igloo.add(hearthRing, flame, hGlow, warmLight);

    // Exterior door lantern inviting explorers inside
    const doorLantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lanternMat);
    doorLantern.position.set(1.38, 1.55, ig.radius + 0.55);
    const dHalo = new THREE.Sprite(glowSpriteMat);
    dHalo.position.copy(doorLantern.position);
    dHalo.scale.set(2.4, 2.4, 1);
    igloo.add(doorLantern, dHalo);

    // Cozy stacked snow block seat bench inside
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.62), woodMat);
    bench.position.set(-1.35, 0.25, -1.2);
    bench.rotation.y = 0.65;
    igloo.add(bench);

    group.add(igloo);
  }

  // Central Frosthaven Village campfire + welcome signpost
  const vc = FROST_LANDMARKS.villageCampfire;
  const vcY = groundHeightAt(vc.x, vc.z, seed);
  const camp = new THREE.Group();
  camp.position.set(vc.x, vcY, vc.z);
  const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.16, 7, 12), stoneMat);
  cRing.rotation.x = Math.PI / 2;
  cRing.position.y = 0.12;
  const cFlame = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.85, 7), emberMat);
  cFlame.position.y = 0.52;
  fireMeshes.push(cFlame);
  const cHalo = new THREE.Sprite(glowSpriteMat);
  cHalo.position.y = 1.0;
  cHalo.scale.set(3.8, 3.8, 1);
  camp.add(cRing, cFlame, cHalo);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.55, 7), darkWoodMat);
    log.rotation.set(0, a + Math.PI / 2, Math.PI / 2);
    log.position.set(Math.cos(a) * 1.9, 0.22, Math.sin(a) * 1.9);
    camp.add(log);
  }
  group.add(camp);

  const vs = FROST_LANDMARKS.villageSign;
  const vsTex = makeFrostSignTexture(
    'FROSTBOUND ISLAND',
    'The Ice Age Sanctuary',
    '← Mammoth Valley · Forest → · Peak ↑',
  );
  disposables.push(vsTex);
  const vsMat = new THREE.MeshStandardMaterial({ map: vsTex, roughness: 0.8 });
  disposables.push(vsMat);
  const vSign = new THREE.Group();
  vSign.position.set(vs.x, groundHeightAt(vs.x, vs.z, seed), vs.z);
  vSign.rotation.y = Math.PI;
  const vpL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.2, 7), darkWoodMat);
  vpL.position.set(-1.05, 1.0, 0);
  const vpR = vpL.clone();
  vpR.position.x = 1.05;
  const vBoard = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 0.14), vsMat);
  vBoard.position.set(0, 1.75, 0);
  vSign.add(vpL, vpR, vBoard);
  group.add(vSign);

  // ── 3. Frozen Crystal Lake Surface + Translucent Glacial Ice Shader ───────
  const fl = FROST_LANDMARKS.frozenLakeCenter;
  const lakeUniforms = {
    uTime: { value: 0 },
    uAuroraStrength: { value: 0 },
    uFogColor: seaUniforms.uFogColor,
    uFogDensity: seaUniforms.uFogDensity,
    uSunDir: seaUniforms.uSunDir,
  };
  const lakeMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: lakeUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAuroraStrength;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vFogDepth;
      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float ang = atan(c.y, c.x);
        float wobble = 0.07 * sin(ang * 3.0 + 0.4);
        float radial = length(c) + wobble;
        if (radial > 1.04) discard;

        vec3 deepIce = vec3(0.18, 0.52, 0.72);
        vec3 clearIce = vec3(0.58, 0.84, 0.96);
        vec3 snowRim = vec3(0.92, 0.96, 1.0);
        vec3 col = mix(deepIce, clearIce, smoothstep(0.08, 0.88, radial));

        // Subtle glacial fracture cracks & subsurface sheen
        float crackA = abs(sin(vWorld.x * 0.9 + sin(vWorld.z * 0.7) * 1.4));
        float crackB = abs(cos(vWorld.z * 0.85 - sin(vWorld.x * 0.55) * 1.2));
        float cracks = (1.0 - smoothstep(0.0, 0.055, crackA)) * 0.25 + (1.0 - smoothstep(0.0, 0.05, crackB)) * 0.2;
        col = mix(col, vec3(0.88, 0.97, 1.0), cracks * (1.0 - radial * 0.5));

        // Crisp Fresnel sky + aurora reflection tint
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - max(viewDir.y, 0.0), 3.0);
        vec3 reflCol = mix(vec3(0.76, 0.9, 1.0), vec3(0.28, 0.88, 0.72), uAuroraStrength * (0.4 + 0.35 * sin(vWorld.x * 0.14 + uTime * 0.5)));
        col = mix(col, reflCol, 0.12 + fresnel * 0.42);
        vec3 halfV = normalize(normalize(uSunDir) + viewDir);
        float glint = pow(max(dot(vec3(0.0, 1.0, 0.0), halfV), 0.0), 64.0);
        col += vec3(0.96, 0.98, 1.0) * glint * 0.95;

        // Soft frosted snow shoreline collar
        col = mix(col, snowRim, smoothstep(0.76, 0.99, radial) * 0.85);
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.94 * (1.0 - smoothstep(0.94, 1.04, radial)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const lakeGeo = new THREE.PlaneGeometry(fl.radiusX * 2.08, fl.radiusZ * 2.08, 1, 1);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.set(fl.x, 0.45, fl.z);
  lakeMesh.receiveShadow = true;
  group.add(lakeMesh);
  disposables.push(lakeGeo, lakeMat);

  // Frozen cascading waterfall plunging down into Frozen Crystal Lake
  const wfTop = FROST_LANDMARKS.frozenWaterfallTop;
  const wfBot = FROST_LANDMARKS.frozenWaterfallBottom;
  const wfCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(wfTop.x, wfTop.y, wfTop.z),
    new THREE.Vector3(wfTop.x - 0.6, wfTop.y * 0.65, wfTop.z - 2.2),
    new THREE.Vector3(wfBot.x + 0.2, wfBot.y + 1.8, wfBot.z + 1.4),
    new THREE.Vector3(wfBot.x, wfBot.y, wfBot.z),
  ]);
  const wfParts: THREE.BufferGeometry[] = [];
  for (let i = -2; i <= 2; i++) {
    const off = i * 0.72;
    const pts = wfCurve.getPoints(10).map((p) => new THREE.Vector3(p.x + off, p.y, p.z + Math.abs(i) * 0.14));
    wfParts.push(buildTaperedTube(new THREE.CatmullRomCurve3(pts), 12, 6, 0.42, 0.56));
  }
  const wfMesh = new THREE.Mesh(safeMerge(wfParts), glacierMat);
  wfMesh.castShadow = true;
  group.add(wfMesh);

  // ── 4. Glacier Mountains Spires & Scenic Ice Archway ──────────────────────
  const spireGeo = new THREE.ConeGeometry(1, 1, 6);
  const spireSpecs: Array<[number, number, number, number, number]> = [
    [-16, 229, 3.2, 11.5, 0.2],
    [-8, 236, 4.1, 14.5, -0.15],
    [-2, 234, 3.0, 10.2, 0.3],
    [16, 232, 3.6, 12.8, -0.2],
    [-22, 233, 2.8, 9.5, 0.12],
    [28, 226, 3.1, 10.0, -0.1],
  ];
  for (const [sx, sz, rad, ht, tilt] of spireSpecs) {
    const sy = groundHeightAt(sx, sz, seed);
    const sp = new THREE.Mesh(spireGeo, glacierMat);
    sp.scale.set(rad, ht, rad * 0.88);
    sp.position.set(sx, sy + ht * 0.36, sz);
    sp.rotation.set(tilt, sx * 0.6, -tilt * 0.6);
    sp.castShadow = true;
    group.add(sp);
  }
  disposables.push(spireGeo);

  // Scenic ice arch marking Glacier Pass
  const ga = FROST_LANDMARKS.glacierArch;
  const gaY = groundHeightAt(ga.x, ga.z, seed);
  const archGeo = new THREE.TorusGeometry(4.2, 1.05, 7, 14, Math.PI);
  const gArch = new THREE.Mesh(archGeo, glacierMat);
  gArch.position.set(ga.x, gaY + 0.1, ga.z);
  gArch.rotation.y = 0.45;
  gArch.castShadow = true;
  group.add(gArch);
  disposables.push(archGeo);

  // ── 5. Crystal Caverns (Explorable Ice Cave Chamber + Frozen Fossils) ─────
  const ce = FROST_LANDMARKS.cavernEntrance;
  const ci = FROST_LANDMARKS.cavernInterior;
  const cavY = groundHeightAt(ce.x, ce.z, seed);
  const cavern = new THREE.Group();
  cavern.position.set(ce.x, cavY, ce.z);
  const cavArch = new THREE.Mesh(new THREE.TorusGeometry(4.6, 1.35, 8, 16, Math.PI), glacierMat);
  cavArch.position.set(0, 0.2, 0.4);
  cavern.add(cavArch);
  // Sculpted frosted boulders & hanging icicle stalactites framing the glacier arch!
  for (const [bx, by, bz, sx, sy, sz] of [
    [-4.8, 0.8, 0.2, 1.4, 2.2, 1.3],
    [4.8, 0.8, 0.2, 1.4, 2.2, 1.3],
    [-3.1, 4.4, 0.4, 1.6, 1.1, 1.4],
    [3.1, 4.4, 0.4, 1.6, 1.1, 1.4],
    [0, 5.2, 0.3, 1.9, 1.0, 1.5],
  ]) {
    const rb = new THREE.Mesh(rockGeo, frostRockMat);
    rb.position.set(bx, by, bz);
    rb.scale.set(sx, sy, sz);
    rb.rotation.y = bx * 0.7;
    cavern.add(rb);
  }
  const icicleGeo = new THREE.ConeGeometry(0.24, 1.45, 5);
  icicleGeo.rotateX(Math.PI);
  disposables.push(icicleGeo);
  for (const [ix, iy, sc] of [[-2.1, 3.55, 0.9], [-0.9, 4.15, 1.15], [0.4, 4.2, 0.85], [1.9, 3.65, 1.05]]) {
    const ic = new THREE.Mesh(icicleGeo, crystalMat);
    ic.position.set(ix, iy, 0.35);
    ic.scale.setScalar(sc);
    cavern.add(ic);
  }
  const cavShellGeo = new THREE.CylinderGeometry(5.8, 6.2, 12.0, 12, 1, true, Math.PI * 0.5, Math.PI);
  cavShellGeo.rotateX(Math.PI / 2);
  const cavInnerMat = new THREE.MeshStandardMaterial({
    color: '#0e324d',
    roughness: 0.35,
    side: THREE.BackSide,
  });
  disposables.push(cavInnerMat);
  const cavShell = new THREE.Mesh(cavShellGeo, cavInnerMat);
  cavShell.position.set(0, 0.2, 6.2);
  cavern.add(cavShell);
  const cavBack = new THREE.Mesh(rockGeo, frostRockMat);
  cavBack.scale.set(2.4, 2.2, 1.4);
  cavBack.position.set(0, 2.0, 11.8);
  cavern.add(cavBack);

  // Sparkling sapphire crystal clusters inside Crystal Caverns
  for (const [cx, cz, sc] of [
    [-2.8, 3.2, 1.1],
    [3.1, 4.4, 1.35],
    [-2.4, 8.2, 1.45],
    [2.6, 7.6, 1.2],
    [0, 9.8, 1.65],
  ]) {
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.65 * sc, 0), crystalMat);
    cr.scale.set(0.65, 1.85, 0.65);
    cr.position.set(cx, 0.9 * sc, cz);
    cr.rotation.set(cx * 0.08, cz, -cx * 0.05);
    cavern.add(cr);
  }
  const cavLight = new THREE.PointLight('#67e8f9', 2.8, 16);
  cavLight.position.set(0, 2.8, ci.z - ce.z);
  cavern.add(cavLight);
  group.add(cavern);

  // ── 6. Yeti's Peak Cairns, Expedition Flags & Giant Yeti Footprint Trail ──
  const giantFootGeo = new THREE.CylinderGeometry(0.46, 0.54, 0.08, 10);
  giantFootGeo.scale(1.0, 1.0, 1.68);
  const giantFootMat = new THREE.MeshBasicMaterial({
    color: '#5c8ab5',
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const giantFootInst = new THREE.InstancedMesh(giantFootGeo, giantFootMat, YETI_TRACK_WAYPOINTS.length);
  const dummy = new THREE.Object3D();
  YETI_TRACK_WAYPOINTS.forEach((wp, i) => {
    const fx = wp.x + (i % 2 === 0 ? -0.52 : 0.52);
    const fz = wp.z;
    const wy = groundHeightAt(fx, fz, seed);
    const fn = groundNormalAt(fx, fz, seed);
    dummy.position.set(fx, wy + 0.04, fz);
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(fn.x, fn.y, fn.z).normalize());
    dummy.rotateY(wp.yaw);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    giantFootInst.setMatrixAt(i, dummy.matrix);
  });
  giantFootInst.instanceMatrix.needsUpdate = true;
  group.add(giantFootInst);
  disposables.push(giantFootGeo, giantFootMat);

  // Summit cairn & wind-swept flags at Yeti's Peak
  const yp = FROST_LANDMARKS.yetiPeak;
  const ypY = groundHeightAt(yp.x, yp.z, seed);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const cx = yp.x + Math.cos(a) * 6.5;
    const cz = yp.z + Math.sin(a) * 6.5;
    const cy = groundHeightAt(cx, cz, seed);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.5, 6), darkWoodMat);
    pole.position.set(cx, cy + 1.2, cz);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.52),
      new THREE.MeshBasicMaterial({ color: i === 0 ? '#7cc4e8' : '#ffd89c', side: THREE.DoubleSide }),
    );
    flag.position.set(cx + 0.48, cy + 2.05, cz);
    group.add(pole, flag);
  }
  const summitMist = new THREE.Points(
    (() => {
      const n = 26;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = yp.x + Math.sin(i * 2.1) * 7.5;
        arr[i * 3 + 1] = ypY + 0.8 + (i % 4) * 1.1;
        arr[i * 3 + 2] = yp.z + Math.cos(i * 1.7) * 7.5;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      disposables.push(g);
      return g;
    })(),
    new THREE.PointsMaterial({
      map: mistTex,
      color: '#dceeff',
      size: 6.2,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  disposables.push(summitMist.material);
  group.add(summitMist);

  // Mammoth Valley overlook wooden deck
  const mo = FROST_LANDMARKS.mammothOverlook;
  const moY = groundHeightAt(mo.x, mo.z, seed);
  const ovDeck = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.28, 12), woodMat);
  ovDeck.position.set(mo.x, moY + 0.14, mo.z);
  ovDeck.receiveShadow = true;
  group.add(ovDeck);

  // ── 7. Northern Lights (Aurora Borealis) GLSL Curtain Ribbons ─────────────
  const auroraUniforms = {
    uTime: { value: 0 },
    uStrength: { value: 0 },
  };
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: auroraUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(p.x * 0.045 + uTime * 0.45) * 9.0 + cos(p.x * 0.08 - uTime * 0.3) * 4.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        float vert = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
        float horiz = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        float wave = 0.55 + 0.45 * sin(vUv.x * 22.0 + uTime * 1.1 + sin(vUv.x * 9.0 - uTime * 0.4) * 2.0);
        vec3 colA = vec3(0.3, 0.95, 0.72);
        vec3 colB = vec3(0.24, 0.78, 0.96);
        vec3 colC = vec3(0.55, 0.43, 1.0);
        vec3 col = mix(colA, colB, smoothstep(0.15, 0.65, vUv.y));
        col = mix(col, colC, smoothstep(0.58, 0.95, vUv.y));
        gl_FragColor = vec4(col, vert * horiz * wave * uStrength * 0.62);
      }
    `,
  });
  const auroraGroup = new THREE.Group();
  const aGeo = new THREE.PlaneGeometry(185, 34, 40, 1);
  for (let i = 0; i < 2; i++) {
    const ribbon = new THREE.Mesh(aGeo, auroraMat);
    ribbon.position.set(FROSTBOUND_ISLAND_CENTER.x + (i === 0 ? -12 : 18), 38 + i * 9, FROSTBOUND_ISLAND_CENTER.z + 52 + i * 16);
    ribbon.rotation.y = i === 0 ? -0.18 : 0.22;
    auroraGroup.add(ribbon);
  }
  group.add(auroraGroup);
  disposables.push(aGeo, auroraMat);

  // ── 8. Wind-Driven Snowfall Particle Field (soft circular bokeh flakes!) ──
  const maxSnow = 1050;
  const snowPos = new Float32Array(maxSnow * 3);
  const snowSpd = new Float32Array(maxSnow);
  for (let i = 0; i < maxSnow; i++) {
    snowPos[i * 3] = ((i * 53) % 88) - 44;
    snowPos[i * 3 + 1] = ((i * 37) % 28) + 1;
    snowPos[i * 3 + 2] = ((i * 71) % 88) - 44;
    snowSpd[i] = 1.8 + (i % 5) * 0.45;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPartMat = new THREE.PointsMaterial({
    map: snowTex,
    color: '#eef6ff',
    size: 0.72,
    transparent: true,
    opacity: 0.85,
    alphaTest: 0.02,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowPartMat);
  snowPoints.frustumCulled = false;
  group.add(snowPoints);
  disposables.push(snowGeo, snowPartMat);

  let activeSnowCount = 480;
  const setQuality = (q: QualityTier) => {
    activeSnowCount = q === 'low' ? 220 : q === 'medium' ? 480 : q === 'high' ? 760 : 1050;
    snowGeo.setDrawRange(0, activeSnowCount);
    auroraGroup.visible = q !== 'low';
  };
  setQuality(initialQuality);

  // ── 9. Lightweight Ring-Buffer Snow Footprints (1 single InstancedMesh) ───
  const maxPrints = 48;
  const printGeo = new THREE.CircleGeometry(0.24, 8);
  printGeo.rotateX(-Math.PI / 2);
  const printMat = new THREE.MeshBasicMaterial({
    color: '#8aaec9',
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const printMesh = new THREE.InstancedMesh(printGeo, printMat, maxPrints);
  printMesh.count = 0;
  printMesh.frustumCulled = false;
  group.add(printMesh);
  disposables.push(printGeo, printMat);
  let printCursor = 0;
  let lastPrintX = Number.NaN;
  let lastPrintZ = Number.NaN;
  const stampFootprint = (x: number, y: number, z: number, yaw: number) => {
    if (Math.hypot(x - lastPrintX, z - lastPrintZ) < 0.95) return;
    if (sampleFrostboundIslandMask(x, z, seed) < 0.25) return;
    lastPrintX = x;
    lastPrintZ = z;
    dummy.position.set(x, y + 0.035, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(0.85, 1, 1.35);
    dummy.updateMatrix();
    printMesh.setMatrixAt(printCursor, dummy.matrix);
    printCursor = (printCursor + 1) % maxPrints;
    printMesh.count = Math.min(maxPrints, printMesh.count + 1);
    printMesh.instanceMatrix.needsUpdate = true;
  };

  // ── 10. Interactive Discoveries (8) & Hidden Treasure Chests (3) ──────────
  const discoveries: FrostDiscoveryEntry[] = [];
  for (const def of FROST_DISCOVERIES) {
    const g = new THREE.Group();
    const y = groundHeightAt(def.x, def.z, seed);
    g.position.set(def.x, y, def.z);
    let orb: THREE.Mesh;
    if (def.kind === 'fossil') {
      const iceBlock = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 0.92), glacierMat);
      iceBlock.position.y = 0.45;
      g.add(iceBlock);
      orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), boneMat);
      orb.position.y = 0.56;
    } else if (def.kind === 'crystal') {
      orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), crystalMat);
      orb.scale.set(0.68, 1.55, 0.68);
      orb.position.y = def.yOffset;
    } else if (def.kind === 'track') {
      orb = new THREE.Mesh(
        new THREE.CylinderGeometry(def.id.includes('track-2') ? 0.85 : 0.45, 0.88, 0.07, 7),
        giantFootMat,
      );
      orb.position.y = 0.05;
    } else {
      orb = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 12), lanternMat);
      orb.position.y = def.yOffset;
    }
    const beacon = new THREE.Sprite(glowSpriteMat);
    beacon.position.y = def.yOffset + 0.4;
    beacon.scale.set(1.5, 1.5, 1);
    g.add(orb, beacon);
    group.add(g);
    discoveries.push({ def, group: g, orb, found: false });
  }

  const treasures: FrostTreasureEntry[] = [];
  for (const def of FROST_TREASURES) {
    const g = new THREE.Group();
    g.position.set(def.x, groundHeightAt(def.x, def.z, seed), def.z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.68, 0.78), darkWoodMat);
    body.position.y = 0.34;
    body.castShadow = true;
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.68, -0.39);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.24, 0.82), crystalMat);
    lid.position.set(0, 0.12, 0.39);
    lidPivot.add(lid);
    g.add(body, lidPivot);
    group.add(g);
    treasures.push({ def, group: g, lidPivot, opened: false });
  }

  // ── 11. Lazy-Loaded Ice Age & Mythical Wildlife Rigs ──────────────────────
  const frostAnimals: FrostAnimalEntry[] = [];
  const frostAgents: WildlifeAgent[] = [];
  const isValidFrostGround = (x: number, z: number): boolean => {
    if (sampleFrostboundIslandMask(x, z, seed) < 0.22) return false;
    const n = groundNormalAt(x, z, seed);
    return n.y >= 0.76;
  };
  WILDLIFE_SPAWNS.filter((s) => SPECIES_CATALOG[s.species].areaId === 'frostbound_island').forEach(
    (def, idx) => {
      const agent = new WildlifeAgent(def, seed + 1200 + idx * 83);
      const builder = ICE_AGE_RIG_BUILDERS[def.species as keyof typeof ICE_AGE_RIG_BUILDERS];
      const built = builder(def.variant ?? 0, disposables);
      const y = def.species === 'snowy_owl' ? agent.flightY : groundHeightAt(agent.x, agent.z, seed);
      built.group.position.set(agent.x, y, agent.z);
      built.group.rotation.y = agent.yaw;
      group.add(built.group);
      frostAgents.push(agent);
      frostAnimals.push({ ...built, agent, phase: idx * 1.4 });
    },
  );

  let frameTick = 0;

  return {
    group,
    agents: frostAgents,
    discoveries,
    treasures,
    syncState: (foundIds, openedIds) => {
      for (const d of discoveries) {
        d.found = foundIds.has(d.def.id);
        d.group.visible = !d.found || d.def.kind === 'track';
      }
      for (const t of treasures) {
        t.opened = openedIds.has(t.def.id);
        t.lidPivot.rotation.x = t.opened ? -1.15 : 0;
      }
    },
    setDiscoveryFound: (id) => {
      const d = discoveries.find((e) => e.def.id === id);
      if (!d) return;
      d.found = true;
      d.group.visible = d.def.kind === 'track';
    },
    setTreasureOpened: (id) => {
      const t = treasures.find((e) => e.def.id === id);
      if (!t) return;
      t.opened = true;
      t.lidPivot.rotation.x = -1.15;
    },
    setQuality,
    applyAtmosphere: (auroraStrength, fogColor, fogDensity, sunDir) => {
      auroraUniforms.uStrength.value = auroraStrength;
      lakeUniforms.uAuroraStrength.value = auroraStrength;
      seaUniforms.uFogColor.value.set(fogColor);
      seaUniforms.uFogDensity.value = fogDensity;
      seaUniforms.uSunDir.value.copy(sunDir);
    },
    stampFootprint,
    findNearestSpecies: (px, pz) => {
      let best: { species: WildlifeSpeciesId; dist: number; agent: WildlifeAgent } | null = null;
      for (const a of frostAgents) {
        const d = Math.hypot(px - a.x, pz - a.z);
        if (d <= SPECIES_CATALOG[a.def.species].photoDist && (!best || d < best.dist)) {
          best = { species: a.def.species, dist: d, agent: a };
        }
      }
      return best;
    },
    getActiveWarning: () => {
      const active = frostAgents.find((a) => a.warningActive);
      if (!active) return null;
      const info = SPECIES_CATALOG[active.def.species];
      return {
        species: active.def.species,
        title: info.warningTitle ?? `${info.name} Warning`,
        subtitle: info.warningSubtitle ?? 'Observe safely from a respectful distance.',
      };
    },
    update: (dt, elapsed, playerX, playerZ) => {
      frameTick++;
      seaUniforms.uTime.value = elapsed;
      lakeUniforms.uTime.value = elapsed;
      auroraUniforms.uTime.value = elapsed;

      rafts.forEach((r, i) => {
        r.position.y = -0.5 + Math.sin(elapsed * 1.5 + i * 1.7) * 0.08;
        r.rotation.z = Math.sin(elapsed * 1.0 + i) * 0.03;
      });
      floes.forEach((f) => {
        f.mesh.position.y = f.baseY + Math.sin(elapsed * 1.2 + f.phase) * 0.06;
        f.mesh.rotation.z = Math.cos(elapsed * 0.7 + f.phase) * 0.025;
      });
      fireMeshes.forEach((fm, i) => {
        const s = 0.88 + Math.sin(elapsed * 11 + i * 2.3) * 0.14;
        fm.scale.set(s, 0.9 + Math.cos(elapsed * 14 + i) * 0.18, s);
      });
      for (const d of discoveries) {
        if (!d.found && d.def.kind !== 'track') {
          d.orb.rotation.y = elapsed * 1.1;
        }
      }

      // Wind-driven snowfall ONLY while player is actually on or entering Frostbound Island
      const onFrostIsland = sampleFrostboundIslandMask(playerX, playerZ, seed) > 0.05 || playerZ > 138;
      snowPoints.visible = onFrostIsland;
      if (onFrostIsland) {
        snowPoints.position.set(playerX, groundHeightAt(playerX, playerZ, seed), playerZ);
        const sAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = sAttr.array as Float32Array;
        for (let i = 0; i < activeSnowCount; i++) {
          let x = arr[i * 3] + dt * 1.25;
          let y = arr[i * 3 + 1] - snowSpd[i] * dt;
          if (y < -1.5) y = 26 + (i % 4) * 1.2;
          if (x > 44) x = -44;
          arr[i * 3] = x;
          arr[i * 3 + 1] = y;
        }
        sAttr.needsUpdate = true;
      }

      // Distance-based AI & animation update budget
      for (let i = 0; i < frostAnimals.length; i++) {
        const r = frostAnimals[i];
        const dist = Math.hypot(playerX - r.agent.x, playerZ - r.agent.z);
        if (dist > 65 && (frameTick + i) % 4 !== 0) continue;
        if (dist > 45 && (frameTick + i) % 3 !== 0) continue;
        const stepDt = dist > 65 ? dt * 4 : dist > 45 ? dt * 3 : dt;
        const st = r.agent.step(stepDt, playerX, playerZ, isValidFrostGround);
        const y = r.agent.def.species === 'snowy_owl'
          ? r.agent.flightY + (st === 'IDLE' ? groundHeightAt(r.agent.x, r.agent.z, seed) : 0)
          : groundHeightAt(r.agent.x, r.agent.z, seed);
        r.group.position.set(r.agent.x, y, r.agent.z);
        r.group.rotation.y = r.agent.yaw;
        animateIceAgeRig(r, st, stepDt, elapsed, i);
      }
    },
    dispose: () => {
      const disposedMats = new Set<THREE.Material>();
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if (!disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          });
        } else if (mat && !disposedMats.has(mat)) {
          disposedMats.add(mat);
          mat.dispose();
        }
      });
      disposables.forEach((d) => d.dispose());
    },
  };
}
