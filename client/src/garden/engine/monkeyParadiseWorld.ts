import * as THREE from 'three';
import {
  MONKEY_BRIDGES,
  MONKEY_LANDMARKS,
  MONKEY_PALETTE,
  MONKEY_PARADISE_CENTER,
  MONKEY_POPULATION_BY_QUALITY,
  MONKEY_STREAM_POINTS,
  MONKEY_STREAM_WATER_Y,
  TROPICAL_FRUIT_PICKUPS,
  buildMonkeyTreeAndVineGraph,
  isClearForMonkeyFlora,
  monkeyBridgeDeckY,
  sampleMonkeyBridgeHeight,
  sampleMonkeyParadiseMask,
  sampleMonkeyStreamMask,
  sampleVinePoint,
  type MonkeyTreeAnchor,
  type TropicalFruitPickupDef,
} from '../core/monkeyParadise';
import {
  MONKEY_TROOP_SPAWNS,
  MonkeyAgent,
  getMonkeyUpdateStride,
  type MonkeySpeciesKind,
} from '../core/monkeyAI';
import { SeededRng } from '../core/random';
import { groundHeightAt, groundNormalAt } from '../core/terrain';
import type { QualityTier } from '../core/types';
import { SPECIES_CATALOG } from '../core/wildlife';
import {
  applyVerticalAOColors,
  buildFernRosetteGeo,
  buildSculptedRockGeo,
  buildTaperedTube,
  safeMerge,
} from './geometryBuilders';
import {
  animateMonkeyRig,
  buildMonkeyRig,
  createSharedMonkeyMaterials,
  type MonkeyRigParts,
} from './monkeyRigs';
import {
  createBarkTexture,
  createGlowSpriteTexture,
  createMistPuffTexture,
  createStoneTexture,
  createWoodTexture,
} from './textures';

export interface MonkeyFruitEntry {
  def: TropicalFruitPickupDef;
  group: THREE.Group;
  baseY: number;
  collected: boolean;
}

interface LiveMonkeyEntry {
  agent: MonkeyAgent;
  rig: MonkeyRigParts;
}

export interface MonkeyParadiseWorldBundle {
  group: THREE.Group;
  agents: MonkeyAgent[];
  fruits: MonkeyFruitEntry[];
  syncState: (collectedFruitIds: ReadonlySet<string>) => void;
  markFruitCollected: (id: string) => void;
  setQuality: (quality: QualityTier) => void;
  applyAtmosphere: (fogColor: string, fogDensity: number, lanternEmissive: number) => void;
  findNearestSpecies: (
    px: number,
    pz: number,
  ) => { species: MonkeySpeciesKind; dist: number; agent: MonkeyAgent } | null;
  findNearestMonkeyForOffer: (px: number, pz: number, maxDist?: number) => MonkeyAgent | null;
  offerBananaToMonkey: (agent: MonkeyAgent) => boolean;
  spawnHeartBurst: (x: number, y: number, z: number) => void;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    playerSpeed: number,
    playerSprinting: boolean,
    playerHasBanana: boolean,
    zunoX: number,
    zunoZ: number,
  ) => void;
  dispose: () => void;
}

/** Curved banana tree trunk (segmented tapered pseudostem). */
function buildBananaTrunkGeo(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.15, 0),
    new THREE.Vector3(0.08, 1.3, 0.06),
    new THREE.Vector3(-0.04, 2.55, 0.1),
    new THREE.Vector3(0.02, 3.65, 0.04),
  ]);
  const trunk = buildTaperedTube(curve, 10, 7, 0.34, 0.19);
  return applyVerticalAOColors(trunk, 0x3b4e27, 0x6c8d3b, -0.1, 3.7);
}

/** Broad arching banana leaf rosette crown (multi-frond stylized tropical silhouette). */
function buildBananaCrownGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.22;
    const len = 2.55 + (i % 3) * 0.42;
    const leaf = new THREE.PlaneGeometry(0.95, len, 2, 6);
    leaf.rotateX(-Math.PI / 2);
    leaf.translate(0, 0, len * 0.5);
    const p = leaf.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const lx = p.getX(k);
      const lz = p.getZ(k);
      const t = lz / len;
      const widthMask = Math.sin(Math.min(1, t * 1.05) * Math.PI) * 1.08 + 0.08;
      // Gentle arched banana frond droop + midrib V-fold
      const arch = Math.sin(t * Math.PI * 0.72) * 1.05 - t * t * 1.25;
      const vFold = Math.abs(lx) * 0.18;
      p.setXYZ(k, lx * widthMask, arch - vFold, lz);
    }
    leaf.rotateX(i % 2 === 0 ? -0.12 : 0.14);
    leaf.rotateY(ang);
    leaf.translate(0.02, 3.58 + (i % 2) * 0.18, 0.04);
    leaf.computeVertexNormals();
    parts.push(leaf);
  }
  return applyVerticalAOColors(safeMerge(parts), 0x26632a, 0x79cf4f, 2.2, 4.9);
}

/** Hanging banana bunch cluster (curved tiered yellow/green hands + crimson heart tip). */
function buildBananaBunchGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stem = new THREE.CylinderGeometry(0.04, 0.03, 0.95, 6);
  stem.translate(0, -0.45, 0);
  parts.push(stem);
  for (let tier = 0; tier < 3; tier++) {
    const ty = -0.25 - tier * 0.24;
    const count = 5;
    for (let j = 0; j < count; j++) {
      const a = (j / count) * Math.PI * 2 + tier * 0.4;
      const b = new THREE.CapsuleGeometry(0.046, 0.22, 4, 6);
      b.rotateZ(0.42);
      b.rotateY(a);
      b.translate(Math.cos(a) * 0.16, ty, Math.sin(a) * 0.16);
      parts.push(b);
    }
  }
  return safeMerge(parts);
}

/** Tall slender papaya trunk with faint leaf-scar rings. */
function buildPapayaTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.15, 0),
    new THREE.Vector3(-0.06, 1.8, 0.04),
    new THREE.Vector3(0.05, 3.4, -0.04),
    new THREE.Vector3(0, 4.9, 0),
  ]);
  parts.push(buildTaperedTube(curve, 12, 7, 0.25, 0.14));
  for (let r = 0; r < 6; r++) {
    const ring = new THREE.TorusGeometry(0.21 - r * 0.012, 0.028, 5, 8);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, 0.8 + r * 0.65, 0);
    parts.push(ring);
  }
  return applyVerticalAOColors(safeMerge(parts), 0x5c4a32, 0x8f8a58, -0.1, 5.0);
}

/** Umbrella crown of broad palmately-lobed papaya leaves. */
function buildPapayaCrownGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + (i % 2) * 0.2;
    const petiole = new THREE.CylinderGeometry(0.022, 0.036, 1.55, 5);
    petiole.rotateZ(Math.PI * 0.36);
    petiole.rotateY(ang);
    petiole.translate(Math.cos(ang) * 0.65, 4.9 + (i % 2) * 0.18, -Math.sin(ang) * 0.65);
    parts.push(petiole);

    const blade = new THREE.CircleGeometry(0.68, 7);
    blade.rotateX(-Math.PI / 2 + 0.32);
    blade.scale(1.15, 1.0, 1.0);
    blade.rotateY(ang);
    blade.translate(Math.cos(ang) * 1.48, 5.18 + (i % 2) * 0.18, -Math.sin(ang) * 1.48);
    parts.push(blade);
  }
  return applyVerticalAOColors(safeMerge(parts), 0x265e2d, 0x73bf48, 4.4, 5.8);
}

/** Cluster of 4 oval papayas nestled beneath the leaf crown. */
function buildPapayaClusterGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    const fruit = new THREE.SphereGeometry(0.18, 9, 8);
    fruit.scale(0.82, 1.28, 0.82);
    fruit.translate(Math.cos(a) * 0.27, 4.22 - (i % 2) * 0.22, Math.sin(a) * 0.27);
    parts.push(fruit);
  }
  return safeMerge(parts);
}

/** Colorful stylized tropical flower cluster (hibiscus / orchid / bird-of-paradise). */
function buildTropicalFlowerGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.16, 7, 5);
    petal.scale(0.9, 0.28, 1.55);
    petal.rotateY(a);
    petal.translate(Math.cos(a) * 0.14, 0.34, Math.sin(a) * 0.14);
    parts.push(petal);
  }
  const stem = new THREE.CylinderGeometry(0.03, 0.045, 0.36, 5);
  stem.translate(0, 0.16, 0);
  parts.push(stem);
  return safeMerge(parts);
}

function makeMonkeySignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#3a5a2c');
  grad.addColorStop(1, '#1d361d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Monkey Paradise', 256, 86);
  ctx.fillStyle = '#bef264';
  ctx.font = '600 22px sans-serif';
  ctx.fillText('Banana Grove · Papaya Terrace · Twin Falls', 256, 138);
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 20px sans-serif';
  ctx.fillText('Offer bananas (E) · Stay gentle near the troop!', 256, 194);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Smoothly builds a curved turquoise stream ribbon right inside the carved channel. */
function buildStreamRibbonGeo(seed: number): THREE.BufferGeometry {
  const pts = MONKEY_STREAM_POINTS.map((p) => new THREE.Vector3(p.x, MONKEY_STREAM_WATER_Y, p.z));
  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = 40;
  const halfW = 3.2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPoint(t);
    const tang = curve.getTangent(t);
    side.crossVectors(up, tang).normalize();
    const w = halfW * (0.9 + 0.25 * Math.sin(t * Math.PI * 3));
    const l = p.clone().addScaledVector(side, w);
    const r = p.clone().addScaledVector(side, -w);
    positions.push(l.x, MONKEY_STREAM_WATER_Y, l.z, r.x, MONKEY_STREAM_WATER_Y, r.z);
    uvs.push(0, t * 8, 1, t * 8);
    if (i < segs) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  void seed;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a walkable arched wooden jungle bridge matching core MONKEY_BRIDGES math. */
function buildWoodenBridgeMesh(
  bridge: (typeof MONKEY_BRIDGES)[number],
  woodMat: THREE.MeshStandardMaterial,
  ropeMat: THREE.MeshStandardMaterial,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const bGroup = new THREE.Group();
  const abx = bridge.end.x - bridge.start.x;
  const abz = bridge.end.z - bridge.start.z;
  const len = Math.hypot(abx, abz);
  const yaw = Math.atan2(abx, abz);
  const plankCount = Math.max(10, Math.round(len / 0.56));
  const plankGeo = new THREE.BoxGeometry(bridge.width, 0.14, 0.48);
  const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.35, 7);
  disposables.push(plankGeo, postGeo);

  const plankInst = new THREE.InstancedMesh(plankGeo, woodMat, plankCount);
  plankInst.castShadow = true;
  plankInst.receiveShadow = true;
  const dummy = new THREE.Object3D();

  const leftPts: THREE.Vector3[] = [];
  const rightPts: THREE.Vector3[] = [];
  const perpX = Math.cos(yaw) * (bridge.width * 0.48);
  const perpZ = -Math.sin(yaw) * (bridge.width * 0.48);

  for (let i = 0; i < plankCount; i++) {
    const s = i / (plankCount - 1);
    const x = bridge.start.x + abx * s;
    const z = bridge.start.z + abz * s;
    const y = monkeyBridgeDeckY(bridge, s);
    const yNext = monkeyBridgeDeckY(bridge, Math.min(1, s + 0.04));
    const slopePitch = -Math.atan2(yNext - y, len * 0.04);

    dummy.position.set(x, y - 0.07, z);
    dummy.rotation.set(slopePitch, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    plankInst.setMatrixAt(i, dummy.matrix);

    if (i % 4 === 0 || i === plankCount - 1) {
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, woodMat);
        post.position.set(x + perpX * side, y + 0.52, z + perpZ * side);
        post.castShadow = true;
        bGroup.add(post);
      }
      leftPts.push(new THREE.Vector3(x - perpX, y + 0.96, z - perpZ));
      rightPts.push(new THREE.Vector3(x + perpX, y + 0.96, z + perpZ));
    }
  }
  plankInst.instanceMatrix.needsUpdate = true;
  bGroup.add(plankInst);

  // Draped rope handrails
  for (const pts of [leftPts, rightPts]) {
    if (pts.length >= 2) {
      const ropeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.042, 6, false);
      const rope = new THREE.Mesh(ropeGeo, ropeMat);
      bGroup.add(rope);
      disposables.push(ropeGeo);
    }
  }

  return bGroup;
}

/**
 * LAZY-LOADED MONKEY PARADISE 3D WORLD BUNDLE
 * Dynamically imported ONLY when approaching or fast-traveling to Monkey Paradise,
 * and completely disposed when leaving the active exploration area.
 */
export function createMonkeyParadiseWorld(
  seed: number,
  initialQuality: QualityTier,
): MonkeyParadiseWorldBundle {
  const group = new THREE.Group();
  group.name = 'MonkeyParadiseWorld';
  const disposables: Array<{ dispose: () => void }> = [];
  const rng = new SeededRng(seed + 9203);

  const windUniforms = { uWindTime: { value: 0 } };
  const streamUniforms = {
    uTime: { value: 0 },
    uFogColor: { value: new THREE.Color('#dce8e0') },
    uFogDensity: { value: 0.0044 },
  };

  // Shared procedural textures & reusable materials
  const barkTex = createBarkTexture();
  const woodTex = createWoodTexture();
  const stoneTex = createStoneTexture();
  const glowTex = createGlowSpriteTexture();
  const mistTex = createMistPuffTexture();
  const signTex = makeMonkeySignTexture();
  const monkeyMats = createSharedMonkeyMaterials();
  disposables.push(barkTex, woodTex, stoneTex, glowTex, mistTex, signTex);

  const patchFoliageWind = (mat: THREE.MeshStandardMaterial, swayStart: number, swayAmp: number, key: string) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniforms.uWindTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            vec2 mwp = instanceMatrix[3].xz;
          #else
            vec2 mwp = vec2(0.0);
          #endif
          float mwH = clamp((position.y - ${swayStart.toFixed(2)}) / 2.2, 0.0, 1.0);
          float mwWave = sin(uWindTime * 1.45 + mwp.x * 0.09 + mwp.y * 0.07);
          transformed.x += mwWave * mwH * ${swayAmp.toFixed(3)};
          transformed.z += cos(uWindTime * 1.1 + mwp.y * 0.08) * mwH * ${(swayAmp * 0.6).toFixed(3)};
        `,
        );
    };
    mat.customProgramCacheKey = () => key;
  };

  const bananaTrunkMat = new THREE.MeshStandardMaterial({ map: barkTex, vertexColors: true, roughness: 0.88 });
  const bananaLeafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, side: THREE.DoubleSide });
  patchFoliageWind(bananaLeafMat, 2.3, 0.24, 'monkey-banana-wind-v1');
  const papayaTrunkMat = new THREE.MeshStandardMaterial({ map: barkTex, vertexColors: true, roughness: 0.9 });
  const papayaLeafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide });
  patchFoliageWind(papayaLeafMat, 4.1, 0.22, 'monkey-papaya-wind-v1');
  const bananaRipeMat = new THREE.MeshStandardMaterial({ color: MONKEY_PALETTE.bananaRipe, roughness: 0.48 });
  const bananaGreenMat = new THREE.MeshStandardMaterial({ color: MONKEY_PALETTE.bananaGreen, roughness: 0.56 });
  const bananaHeartMat = new THREE.MeshStandardMaterial({ color: '#7a2540', roughness: 0.65 });
  const papayaRipeMat = new THREE.MeshStandardMaterial({ color: MONKEY_PALETTE.papayaRipe, roughness: 0.52 });
  const papayaGreenMat = new THREE.MeshStandardMaterial({ color: MONKEY_PALETTE.papayaGreen, roughness: 0.58 });
  const fernMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  patchFoliageWind(fernMat, 0.1, 0.09, 'monkey-fern-wind-v1');
  const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.62 });
  const vineMat = new THREE.MeshStandardMaterial({ color: '#2f6a34', roughness: 0.86 });
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: '#9c6e46', roughness: 0.9 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#c4a672', roughness: 0.95 });
  const rockMat = new THREE.MeshStandardMaterial({ map: stoneTex, vertexColors: true, roughness: 0.92 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#fff4d2',
    emissive: '#ffb84d',
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });
  const totemMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: '#d8c49a',
    roughness: 0.78,
  });

  disposables.push(
    bananaTrunkMat,
    bananaLeafMat,
    papayaTrunkMat,
    papayaLeafMat,
    bananaRipeMat,
    bananaGreenMat,
    bananaHeartMat,
    papayaRipeMat,
    papayaGreenMat,
    fernMat,
    flowerMat,
    vineMat,
    woodMat,
    ropeMat,
    rockMat,
    lanternMat,
    totemMat,
  );

  // Shared prototype geometries
  const bananaTrunkGeo = buildBananaTrunkGeo();
  const bananaCrownGeo = buildBananaCrownGeo();
  const bananaBunchGeo = buildBananaBunchGeo();
  const bananaHeartGeo = new THREE.ConeGeometry(0.11, 0.34, 7);
  bananaHeartGeo.rotateX(Math.PI);
  const papayaTrunkGeo = buildPapayaTrunkGeo();
  const papayaCrownGeo = buildPapayaCrownGeo();
  const papayaClusterGeo = buildPapayaClusterGeo();
  const fernGeo = buildFernRosetteGeo();
  const flowerGeo = buildTropicalFlowerGeo();
  const rockGeo = buildSculptedRockGeo(1.4, true);
  disposables.push(
    bananaTrunkGeo,
    bananaCrownGeo,
    bananaBunchGeo,
    bananaHeartGeo,
    papayaTrunkGeo,
    papayaCrownGeo,
    papayaClusterGeo,
    fernGeo,
    flowerGeo,
    rockGeo,
  );

  // ── 1. Build Climbable Tree + Vine Graph (shared with MonkeyAgent!) ──────
  const { trees: heroTrees, vines: heroVines } = buildMonkeyTreeAndVineGraph(seed);
  const treeMap = new Map<string, MonkeyTreeAnchor>(heroTrees.map((t) => [t.id, t]));

  const bananaTreeMats: THREE.Matrix4[] = [];
  const bananaRipeMats: THREE.Matrix4[] = [];
  const bananaGreenMats: THREE.Matrix4[] = [];
  const bananaHeartMats: THREE.Matrix4[] = [];
  const papayaTreeMats: THREE.Matrix4[] = [];
  const papayaRipeMats: THREE.Matrix4[] = [];
  const papayaGreenMats: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const pushTreeInstance = (
    kind: 'banana' | 'papaya',
    x: number,
    z: number,
    scale: number,
    yaw: number,
    ripe: boolean,
    fruitAngle: number,
  ) => {
    const wy = groundHeightAt(x, z, seed);
    dummy.position.set(x, wy - 0.08, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    const mat = dummy.matrix.clone();

    if (kind === 'banana') {
      bananaTreeMats.push(mat);
      const bx = x + Math.cos(fruitAngle) * 0.42 * scale;
      const bz = z + Math.sin(fruitAngle) * 0.42 * scale;
      dummy.position.set(bx, wy + 3.15 * scale, bz);
      dummy.rotation.set(0, fruitAngle, 0);
      dummy.scale.setScalar(scale * 1.05);
      dummy.updateMatrix();
      if (ripe) bananaRipeMats.push(dummy.matrix.clone());
      else bananaGreenMats.push(dummy.matrix.clone());

      dummy.position.set(bx, wy + 2.02 * scale, bz);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      bananaHeartMats.push(dummy.matrix.clone());
    } else {
      papayaTreeMats.push(mat);
      if (ripe) papayaRipeMats.push(mat);
      else papayaGreenMats.push(mat);
    }
  };

  // Hero interactive trees first
  for (const t of heroTrees) {
    pushTreeInstance(t.kind, t.x, t.z, t.scale, t.yaw, t.hasRipeFruit, t.fruitOffsetAngle);
  }

  // Dense scenic tropical forest surround (instanced!)
  const extraTreeAttempts = 220;
  for (let i = 0; i < extraTreeAttempts && bananaTreeMats.length + papayaTreeMats.length < 118; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = 10 + Math.sqrt(rng.next()) * 42;
    const x = MONKEY_PARADISE_CENTER.x + Math.cos(a) * r;
    const z = MONKEY_PARADISE_CENTER.z + Math.sin(a) * r;
    if (sampleMonkeyParadiseMask(x, z, seed) < 0.25) continue;
    if (!isClearForMonkeyFlora(x, z)) continue;
    const n = groundNormalAt(x, z, seed);
    if (n.y < 0.8) continue;
    // Keep clear of hero trees and narrow walking trails
    if (heroTrees.some((ht) => Math.hypot(x - ht.x, z - ht.z) < 4.5)) continue;
    const isPapaya = z < -16 ? rng.chance(0.65) : rng.chance(0.32);
    pushTreeInstance(
      isPapaya ? 'papaya' : 'banana',
      x,
      z,
      rng.range(0.82, 1.3),
      rng.range(0, Math.PI * 2),
      rng.chance(0.62),
      rng.range(0, Math.PI * 2),
    );
  }

  const addInst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    mats: THREE.Matrix4[],
    colors: THREE.Color[] | null,
    castShadow = false,
  ): THREE.InstancedMesh | null => {
    if (mats.length === 0) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, mats.length);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    for (let i = 0; i < mats.length; i++) {
      mesh.setMatrixAt(i, mats[i]);
      if (colors && colors[i]) mesh.setColorAt(i, colors[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    disposables.push(mesh);
    return mesh;
  };

  const shadowsOn = initialQuality !== 'low';
  const instBananaTrunks = addInst(bananaTrunkGeo, bananaTrunkMat, bananaTreeMats, null, shadowsOn);
  const instBananaCrowns = addInst(bananaCrownGeo, bananaLeafMat, bananaTreeMats, null, shadowsOn);
  addInst(bananaBunchGeo, bananaRipeMat, bananaRipeMats, null, false);
  addInst(bananaBunchGeo, bananaGreenMat, bananaGreenMats, null, false);
  addInst(bananaHeartGeo, bananaHeartMat, bananaHeartMats, null, false);
  const instPapayaTrunks = addInst(papayaTrunkGeo, papayaTrunkMat, papayaTreeMats, null, shadowsOn);
  const instPapayaCrowns = addInst(papayaCrownGeo, papayaLeafMat, papayaTreeMats, null, shadowsOn);
  addInst(papayaClusterGeo, papayaRipeMat, papayaRipeMats, null, false);
  addInst(papayaClusterGeo, papayaGreenMat, papayaGreenMats, null, false);

  // ── 2. Instanced Tropical Ferns, Colorful Flowers & Mossy Boulders ───────
  const fernMats: THREE.Matrix4[] = [];
  const flowerMats: THREE.Matrix4[] = [];
  const flowerColors: THREE.Color[] = [];
  const rockMats: THREE.Matrix4[] = [];
  const flowerPalette = [
    new THREE.Color(MONKEY_PALETTE.hibiscus),
    new THREE.Color(MONKEY_PALETTE.orchid),
    new THREE.Color(MONKEY_PALETTE.birdOfParadise),
    new THREE.Color(MONKEY_PALETTE.heliconia),
  ];

  for (let i = 0; i < 240; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * 49;
    const x = MONKEY_PARADISE_CENTER.x + Math.cos(a) * r;
    const z = MONKEY_PARADISE_CENTER.z + Math.sin(a) * r;
    if (sampleMonkeyParadiseMask(x, z, seed) < 0.22) continue;
    if (sampleMonkeyStreamMask(x, z) > 0.14 || sampleMonkeyBridgeHeight(x, z) !== null) continue;
    const wy = groundHeightAt(x, z, seed);
    if (wy < MONKEY_STREAM_WATER_Y + 0.12) continue;

    dummy.position.set(x, wy - 0.03, z);
    dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
    if (i < 130) {
      dummy.scale.setScalar(rng.range(1.1, 2.1));
      dummy.updateMatrix();
      fernMats.push(dummy.matrix.clone());
    } else if (i < 218) {
      dummy.scale.setScalar(rng.range(0.95, 1.75));
      dummy.updateMatrix();
      flowerMats.push(dummy.matrix.clone());
      flowerColors.push(flowerPalette[i % flowerPalette.length]);
    } else {
      dummy.scale.set(rng.range(0.75, 1.65), rng.range(0.45, 1.15), rng.range(0.75, 1.6));
      dummy.updateMatrix();
      rockMats.push(dummy.matrix.clone());
    }
  }

  const instFerns = addInst(fernGeo, fernMat, fernMats, null, false);
  const instFlowers = addInst(flowerGeo, flowerMat, flowerMats, flowerColors, false);
  addInst(rockGeo, rockMat, rockMats, null, false);

  // ── 3. Swingable & Hanging Canopy Vines (matches MonkeyAgent anchors!) ───
  for (const v of heroVines) {
    const fromT = treeMap.get(v.fromTreeId);
    const toT = treeMap.get(v.toTreeId);
    if (!fromT || !toT) continue;
    const sy = groundHeightAt(fromT.x, fromT.z, seed) + fromT.branchY;
    const ey = groundHeightAt(toT.x, toT.z, seed) + toT.branchY;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const p = sampleVinePoint(fromT.x, sy, fromT.z, toT.x, ey, toT.z, v.midDip, s / 10);
      pts.push(new THREE.Vector3(p.x, p.y, p.z));
    }
    const vineGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.048, 5, false);
    const vineMesh = new THREE.Mesh(vineGeo, vineMat);
    group.add(vineMesh);
    disposables.push(vineGeo);
  }

  // ── 4. Animated Turquoise Jungle Stream, Twin Waterfalls & Mist ──────────
  const streamShaderMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: streamUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying float vFogDepth;
      void main() {
        float flow = sin(vUv.y * 10.0 - uTime * 3.8 + sin(vUv.x * 8.0) * 1.4) * 0.5 + 0.5;
        float foam = smoothstep(0.68, 0.96, abs(vUv.x - 0.5) * 2.0 + flow * 0.25);
        vec3 base = mix(vec3(0.08, 0.48, 0.52), vec3(0.24, 0.78, 0.74), flow);
        vec3 col = mix(base, vec3(0.88, 0.98, 0.96), foam * 0.65);
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.84);
      }
    `,
  });
  const streamGeo = buildStreamRibbonGeo(seed);
  const streamMesh = new THREE.Mesh(streamGeo, streamShaderMat);
  group.add(streamMesh);

  // Upper and lower sparkling plunge pools
  const poolMat = streamShaderMat;
  const upperPoolGeo = new THREE.CircleGeometry(MONKEY_LANDMARKS.upperPoolCenter.radiusX, 24);
  upperPoolGeo.rotateX(-Math.PI / 2);
  upperPoolGeo.scale(1, 1, MONKEY_LANDMARKS.upperPoolCenter.radiusZ / MONKEY_LANDMARKS.upperPoolCenter.radiusX);
  const upperPool = new THREE.Mesh(upperPoolGeo, poolMat);
  upperPool.position.set(MONKEY_LANDMARKS.upperPoolCenter.x, MONKEY_STREAM_WATER_Y + 0.01, MONKEY_LANDMARKS.upperPoolCenter.z);
  const lowerPoolGeo = new THREE.CircleGeometry(MONKEY_LANDMARKS.lowerPoolCenter.radiusX, 24);
  lowerPoolGeo.rotateX(-Math.PI / 2);
  lowerPoolGeo.scale(1, 1, MONKEY_LANDMARKS.lowerPoolCenter.radiusZ / MONKEY_LANDMARKS.lowerPoolCenter.radiusX);
  const lowerPool = new THREE.Mesh(lowerPoolGeo, poolMat);
  lowerPool.position.set(MONKEY_LANDMARKS.lowerPoolCenter.x, MONKEY_STREAM_WATER_Y + 0.01, MONKEY_LANDMARKS.lowerPoolCenter.z);
  group.add(upperPool, lowerPool);
  disposables.push(streamShaderMat, streamGeo, upperPoolGeo, lowerPoolGeo);

  // Twin animated waterfall ribbons
  const fallMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: streamUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float streak = sin(vUv.x * 26.0) * 0.35 + sin(vUv.y * 14.0 + uTime * 7.5) * 0.65;
        float foam = smoothstep(0.25, 0.92, streak);
        float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        vec3 col = mix(vec3(0.32, 0.82, 0.84), vec3(0.94, 1.0, 0.98), foam * 0.78);
        float alpha = edgeFade * (0.58 + foam * 0.35);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const fallGeoA = new THREE.PlaneGeometry(3.4, 10.2, 1, 8);
  const fallA = new THREE.Mesh(fallGeoA, fallMat);
  fallA.position.set(MONKEY_LANDMARKS.waterfallTopA.x - 0.6, 4.4, MONKEY_LANDMARKS.waterfallTopA.z + 2.1);
  fallA.rotation.x = -0.34;
  const fallGeoB = new THREE.PlaneGeometry(2.8, 9.4, 1, 8);
  const fallB = new THREE.Mesh(fallGeoB, fallMat);
  fallB.position.set(MONKEY_LANDMARKS.waterfallTopB.x, 4.1, MONKEY_LANDMARKS.waterfallTopB.z + 2.1);
  fallB.rotation.x = -0.34;
  group.add(fallA, fallB);
  disposables.push(fallMat, fallGeoA, fallGeoB);

  // Soft billowing waterfall mist sprites + warm sun shafts
  const mistSprites: THREE.Sprite[] = [];
  const mistMat = new THREE.SpriteMaterial({
    map: mistTex,
    color: MONKEY_PALETTE.mistWarm,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(mistMat);
    sp.position.set(
      MONKEY_LANDMARKS.upperPoolCenter.x + rng.range(-5.5, 5.5),
      MONKEY_STREAM_WATER_Y + rng.range(1.1, 3.2),
      MONKEY_LANDMARKS.upperPoolCenter.z - rng.range(0.5, 3.8),
    );
    sp.scale.setScalar(rng.range(4.2, 7.5));
    group.add(sp);
    mistSprites.push(sp);
  }

  const shaftMat = new THREE.MeshBasicMaterial({
    color: MONKEY_PALETTE.sunShaft,
    transparent: true,
    opacity: 0.058,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shaftGeo = new THREE.ConeGeometry(2.6, 15, 12, 1, true);
  for (const [sx, sz] of [
    [196, 4],
    [204, -30],
    [MONKEY_LANDMARKS.sanctuaryCenter.x, MONKEY_LANDMARKS.sanctuaryCenter.z],
  ]) {
    const sy = groundHeightAt(sx, sz, seed);
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(sx, sy + 7.2, sz);
    shaft.rotation.z = 0.2;
    group.add(shaft);
  }
  disposables.push(mistMat, shaftMat, shaftGeo);

  // ── 5. Two Walkable Arched Wooden Jungle Bridges ─────────────────────────
  for (const br of MONKEY_BRIDGES) {
    group.add(buildWoodenBridgeMesh(br, woodMat, ropeMat, disposables));
  }

  // ── 6. Entrance Canopy Gate Arch & Welcome Signpost ──────────────────────
  const archX = MONKEY_LANDMARKS.entranceArch.x;
  const archZ = MONKEY_LANDMARKS.entranceArch.z;
  const archY = groundHeightAt(archX, archZ, seed);
  const archGroup = new THREE.Group();
  archGroup.position.set(archX, archY, archZ);
  archGroup.rotation.y = Math.PI / 2;
  const postGeo = new THREE.CylinderGeometry(0.24, 0.3, 4.8, 8);
  const beamGeo = new THREE.CylinderGeometry(0.2, 0.2, 6.2, 8);
  beamGeo.rotateZ(Math.PI / 2);
  const archPostL = new THREE.Mesh(postGeo, woodMat);
  archPostL.position.set(-2.7, 2.3, 0);
  const archPostR = archPostL.clone();
  archPostR.position.x = 2.7;
  const archBeam = new THREE.Mesh(beamGeo, woodMat);
  archBeam.position.set(0, 4.5, 0);
  const lanternGeo = new THREE.SphereGeometry(0.22, 10, 8);
  const archLanL = new THREE.Mesh(lanternGeo, lanternMat);
  archLanL.position.set(-2.1, 3.85, 0.25);
  const archLanR = archLanL.clone();
  archLanR.position.x = 2.1;
  archGroup.add(archPostL, archPostR, archBeam, archLanL, archLanR);
  group.add(archGroup);

  const signX = MONKEY_LANDMARKS.welcomeSign.x;
  const signZ = MONKEY_LANDMARKS.welcomeSign.z;
  const signY = groundHeightAt(signX, signZ, seed);
  const signGroup = new THREE.Group();
  signGroup.position.set(signX, signY, signZ);
  signGroup.rotation.y = -Math.PI * 0.4;
  const signBoardGeo = new THREE.BoxGeometry(2.4, 1.2, 0.14);
  const signBoardMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 });
  const signBoard = new THREE.Mesh(signBoardGeo, signBoardMat);
  signBoard.position.y = 1.65;
  const sPostGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.6, 7);
  const sPost = new THREE.Mesh(sPostGeo, woodMat);
  sPost.position.y = 0.75;
  signGroup.add(sPost, signBoard);
  group.add(signGroup);
  disposables.push(postGeo, beamGeo, lanternGeo, signBoardGeo, signBoardMat, sPostGeo);

  // ── 7. Hidden Monkey Sanctuary Clearing (Totem, Offering Bowl & Lanterns) ─
  const sancX = MONKEY_LANDMARKS.sanctuaryCenter.x;
  const sancZ = MONKEY_LANDMARKS.sanctuaryCenter.z;
  const sancY = groundHeightAt(sancX, sancZ, seed);
  const sanctuaryGroup = new THREE.Group();
  const daisGeo = new THREE.CylinderGeometry(4.6, 5.1, 0.16, 20);
  const daisMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: '#9ca892', roughness: 0.9 });
  const dais = new THREE.Mesh(daisGeo, daisMat);
  dais.position.set(sancX, sancY + 0.04, sancZ);
  dais.receiveShadow = true;
  sanctuaryGroup.add(dais);

  // Carved Stone Monkey Totem
  const tx = MONKEY_LANDMARKS.sanctuaryTotem.x;
  const tz = MONKEY_LANDMARKS.sanctuaryTotem.z;
  const ty = groundHeightAt(tx, tz, seed);
  const totem = new THREE.Group();
  totem.position.set(tx, ty, tz);
  totem.rotation.y = Math.atan2(sancX - tx, sancZ - tz);
  const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.8, 10), totemMat);
  tBase.position.y = 0.4;
  const tCol = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 2.2, 10), totemMat);
  tCol.position.y = 1.75;
  const tHead = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 12), totemMat);
  tHead.position.y = 3.2;
  const tEarL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), totemMat);
  tEarL.position.set(-0.72, 3.25, 0);
  const tEarR = tEarL.clone();
  tEarR.position.x = 0.72;
  const tGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), lanternMat);
  tGem.position.set(0, 2.2, 0.65);
  totem.add(tBase, tCol, tHead, tEarL, tEarR, tGem);
  sanctuaryGroup.add(totem);

  // Stone fruit offering bowl
  const bowlX = MONKEY_LANDMARKS.sanctuaryBowl.x;
  const bowlZ = MONKEY_LANDMARKS.sanctuaryBowl.z;
  const bowlY = groundHeightAt(bowlX, bowlZ, seed);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.48, 0.46, 12), totemMat);
  bowl.position.set(bowlX, bowlY + 0.22, bowlZ);
  sanctuaryGroup.add(bowl);
  for (let i = 0; i < 4; i++) {
    const ba = (i / 4) * Math.PI * 2;
    const ban = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 10, Math.PI * 0.8), bananaRipeMat);
    ban.position.set(bowlX + Math.cos(ba) * 0.22, bowlY + 0.49, bowlZ + Math.sin(ba) * 0.22);
    ban.rotation.set(0.3, ba, 0.9);
    sanctuaryGroup.add(ban);
  }

  // Ring of warm glowing sanctuary stone lanterns
  for (let i = 0; i < 4; i++) {
    const la = (i / 4) * Math.PI * 2 + 0.4;
    const lx = sancX + Math.cos(la) * 4.4;
    const lz = sancZ + Math.sin(la) * 4.4;
    const ly = groundHeightAt(lx, lz, seed);
    const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.45, 6), totemMat);
    lPost.position.set(lx, ly + 0.72, lz);
    const lOrb = new THREE.Mesh(lanternGeo, lanternMat);
    lOrb.position.set(lx, ly + 1.55, lz);
    sanctuaryGroup.add(lPost, lOrb);
  }
  group.add(sanctuaryGroup);
  disposables.push(daisGeo, daisMat);

  // ── 8. Collectible Tropical Fruit Pickups (Bananas & Papayas) ─────────────
  const fruits: MonkeyFruitEntry[] = [];
  const fruitGlowGeo = new THREE.SphereGeometry(0.46, 10, 8);
  const fruitGlowMat = new THREE.MeshBasicMaterial({
    color: '#ffe07d',
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pickupBananaGeo = new THREE.TorusGeometry(0.24, 0.075, 7, 12, Math.PI * 0.82);
  const pickupPapayaGeo = new THREE.SphereGeometry(0.24, 10, 9);
  pickupPapayaGeo.scale(0.84, 1.32, 0.84);
  disposables.push(fruitGlowGeo, fruitGlowMat, pickupBananaGeo, pickupPapayaGeo);

  for (const def of TROPICAL_FRUIT_PICKUPS) {
    const fg = new THREE.Group();
    const baseY = groundHeightAt(def.x, def.z, seed) + def.yOffset;
    if (def.kind === 'banana') {
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(pickupBananaGeo, bananaRipeMat);
        b.position.set((i - 1) * 0.12, 0, (i % 2) * 0.08);
        b.rotation.set(0.2, i * 0.35, 0.9);
        fg.add(b);
      }
    } else {
      const p = new THREE.Mesh(pickupPapayaGeo, papayaRipeMat);
      fg.add(p);
    }
    const halo = new THREE.Mesh(fruitGlowGeo, fruitGlowMat);
    fg.add(halo);
    fg.position.set(def.x, baseY, def.z);
    group.add(fg);
    fruits.push({ def, group: fg, baseY, collected: false });
  }

  // ── 9. Joyful Heart/Sparkle Burst Pool when Offering Bananas ─────────────
  const burstSprites: Array<{ sprite: THREE.Sprite; vx: number; vy: number; vz: number; life: number }> = [];
  const burstMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: '#ffe07d',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(burstMat);

  const spawnHeartBurst = (x: number, y: number, z: number) => {
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Sprite(burstMat);
      const a = (i / 10) * Math.PI * 2;
      sp.position.set(x, y + 0.6, z);
      sp.scale.setScalar(0.32);
      group.add(sp);
      burstSprites.push({
        sprite: sp,
        vx: Math.cos(a) * 1.4,
        vy: 1.6 + rng.range(0.3, 1.2),
        vz: Math.sin(a) * 1.4,
        life: 0.95,
      });
    }
  };

  // ── 10. Intelligent Live Monkey Troop (capped by quality preset!) ────────
  const liveMonkeys: LiveMonkeyEntry[] = [];
  const allAgents: MonkeyAgent[] = [];
  const heightAt = (x: number, z: number) => groundHeightAt(x, z, seed);
  const isValidMonkeyGround = (x: number, z: number) => {
    if (sampleMonkeyParadiseMask(x, z, seed) < 0.16) return false;
    if (sampleMonkeyStreamMask(x, z) > 0.12) return false;
    if (groundNormalAt(x, z, seed).y < 0.78) return false;
    return true;
  };

  MONKEY_TROOP_SPAWNS.forEach((cfg, idx) => {
    const agent = new MonkeyAgent(cfg, heroTrees, heroVines, heightAt, seed + 1200 + idx * 97);
    const rig = buildMonkeyRig(cfg.species, cfg.variant, monkeyMats);
    rig.group.position.set(agent.x, agent.y, agent.z);
    rig.group.rotation.y = agent.yaw;
    group.add(rig.group);
    liveMonkeys.push({ agent, rig });
    allAgents.push(agent);
  });

  let maxMonkeys = MONKEY_POPULATION_BY_QUALITY[initialQuality];
  const applyQualityTier = (quality: QualityTier) => {
    maxMonkeys = MONKEY_POPULATION_BY_QUALITY[quality];
    const ratio =
      quality === 'low' ? 0.52 : quality === 'medium' ? 0.76 : quality === 'high' ? 0.94 : 1.0;
    if (instFerns) instFerns.count = Math.max(12, Math.floor(fernMats.length * ratio));
    if (instFlowers) instFlowers.count = Math.max(12, Math.floor(flowerMats.length * ratio));
    if (instBananaTrunks && instBananaCrowns) {
      const n = Math.max(heroTrees.length, Math.floor(bananaTreeMats.length * Math.max(0.65, ratio)));
      instBananaTrunks.count = n;
      instBananaCrowns.count = n;
    }
    if (instPapayaTrunks && instPapayaCrowns) {
      const n = Math.max(8, Math.floor(papayaTreeMats.length * Math.max(0.65, ratio)));
      instPapayaTrunks.count = n;
      instPapayaCrowns.count = n;
    }
    const cast = quality !== 'low';
    if (instBananaTrunks) instBananaTrunks.castShadow = cast;
    if (instBananaCrowns) instBananaCrowns.castShadow = cast;
    if (instPapayaTrunks) instPapayaTrunks.castShadow = cast;
    if (instPapayaCrowns) instPapayaCrowns.castShadow = cast;
    mistSprites.forEach((s, i) => {
      s.visible = quality === 'low' ? i < 3 : quality === 'medium' ? i < 5 : true;
    });
  };
  applyQualityTier(initialQuality);

  let frameCounter = 0;

  return {
    group,
    agents: allAgents,
    fruits,
    syncState: (collectedFruitIds) => {
      for (const f of fruits) {
        f.collected = collectedFruitIds.has(f.def.id);
        f.group.visible = !f.collected;
      }
    },
    markFruitCollected: (id) => {
      const entry = fruits.find((f) => f.def.id === id);
      if (entry) {
        entry.collected = true;
        entry.group.visible = false;
      }
    },
    setQuality: applyQualityTier,
    applyAtmosphere: (fogColor, fogDensity, lanternEmissive) => {
      streamUniforms.uFogColor.value.set(fogColor);
      streamUniforms.uFogDensity.value = fogDensity;
      lanternMat.emissiveIntensity = Math.max(0.85, lanternEmissive);
    },
    findNearestSpecies: (px, pz) => {
      let best: { species: MonkeySpeciesKind; dist: number; agent: MonkeyAgent } | null = null;
      for (let i = 0; i < Math.min(maxMonkeys, liveMonkeys.length); i++) {
        const a = liveMonkeys[i].agent;
        const limit = SPECIES_CATALOG[a.species].photoDist;
        const d = Math.hypot(px - a.x, pz - a.z);
        if (d <= limit && (!best || d < best.dist)) {
          best = { species: a.species, dist: d, agent: a };
        }
      }
      return best;
    },
    findNearestMonkeyForOffer: (px, pz, maxDist = 4.6) => {
      let best: MonkeyAgent | null = null;
      let bestD = maxDist;
      for (let i = 0; i < Math.min(maxMonkeys, liveMonkeys.length); i++) {
        const a = liveMonkeys[i].agent;
        const d = Math.hypot(px - a.x, pz - a.z);
        // Allow offering to monkeys on the ground OR low on a trunk/perch within reach
        if (d <= bestD && Math.abs(a.y - groundHeightAt(px, pz, seed)) < 4.5) {
          bestD = d;
          best = a;
        }
      }
      return best;
    },
    offerBananaToMonkey: (agent) => {
      const ok = agent.offerBanana();
      if (ok) {
        spawnHeartBurst(agent.x, agent.y, agent.z);
      }
      return ok;
    },
    spawnHeartBurst,
    update: (
      dt,
      elapsed,
      playerX,
      playerZ,
      playerSpeed,
      playerSprinting,
      playerHasBanana,
      zunoX,
      zunoZ,
    ) => {
      frameCounter++;
      windUniforms.uWindTime.value = elapsed;
      streamUniforms.uTime.value = elapsed;

      // Gentle mist drifting over Twin Falls plunge pool
      for (let i = 0; i < mistSprites.length; i++) {
        const sp = mistSprites[i];
        if (!sp.visible) continue;
        sp.position.y = MONKEY_STREAM_WATER_Y + 1.4 + Math.sin(elapsed * 0.65 + i) * 0.45;
      }

      // Floating collectible fruits
      for (let i = 0; i < fruits.length; i++) {
        const f = fruits[i];
        if (f.collected) continue;
        f.group.position.y = f.baseY + Math.sin(elapsed * 2.2 + i) * 0.12;
        f.group.rotation.y = elapsed * 0.85 + i;
      }

      // Update sparkle burst particles
      for (let i = burstSprites.length - 1; i >= 0; i--) {
        const b = burstSprites[i];
        b.life -= dt;
        b.sprite.position.x += b.vx * dt;
        b.sprite.position.y += b.vy * dt;
        b.sprite.position.z += b.vz * dt;
        b.vy -= 1.8 * dt;
        b.sprite.scale.setScalar(Math.max(0.01, b.life * 0.34));
        if (b.life <= 0) {
          group.remove(b.sprite);
          burstSprites.splice(i, 1);
        }
      }

      // Pause detailed monkey AI completely when player is far outside Monkey Paradise
      const distToCenter = Math.hypot(
        playerX - MONKEY_PARADISE_CENTER.x,
        playerZ - MONKEY_PARADISE_CENTER.z,
      );
      if (distToCenter > 135) {
        for (const m of liveMonkeys) m.rig.group.visible = false;
        return;
      }

      const peerPositions = liveMonkeys
        .slice(0, maxMonkeys)
        .map((m) => ({
          id: m.agent.id,
          x: m.agent.x,
          y: m.agent.y,
          z: m.agent.z,
          state: m.agent.state,
        }));

      for (let i = 0; i < liveMonkeys.length; i++) {
        const { agent, rig } = liveMonkeys[i];
        if (i >= maxMonkeys) {
          rig.group.visible = false;
          continue;
        }
        const dist = Math.hypot(playerX - agent.x, playerZ - agent.z);
        const stride = getMonkeyUpdateStride(dist);
        if (stride === 0) {
          rig.group.visible = false;
          continue;
        }
        rig.group.visible = true;
        if (stride > 1 && (frameCounter + i) % stride !== 0) continue;

        const stepDt = dt * stride;
        agent.step({
          dt: stepDt,
          playerX,
          playerZ,
          playerSpeed,
          playerSprinting,
          playerHasBanana,
          zunoX,
          zunoZ,
          heightAt,
          isValidGround: isValidMonkeyGround,
          peerPositions,
        });

        rig.group.position.set(agent.x, agent.y, agent.z);
        rig.group.rotation.y = agent.yaw;
        animateMonkeyRig(
          rig,
          agent.state,
          agent.subAction,
          agent.animPhase,
          elapsed,
          stepDt,
          agent.bananaVisible,
          agent.bananaPeelProgress,
          agent.bananaEatProgress,
          i,
        );
      }
    },
    dispose: () => {
      for (const b of burstSprites) group.remove(b.sprite);
      burstSprites.length = 0;
      monkeyMats.dispose();
      disposables.forEach((d) => d.dispose());
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry && typeof (obj as THREE.Mesh).geometry.dispose === 'function') {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
    },
  };
}
