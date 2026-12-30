import * as THREE from 'three';
import { SpatialCircleGrid } from '../core/collision';
import type { WorldPalette } from '../core/palette';
import { SeededRng } from '../core/random';
import { groundHeightAt, groundNormalAt } from '../core/terrain';
import type { QualityPresetConfig } from '../core/types';
import {
  WATER_LEVEL,
  WORLD_LANDMARKS,
  detectAreaAt,
  samplePondMask,
  sampleRoadDistance,
} from '../core/worldLayout';
import {
  buildBambooSprigClusterGeo,
  buildBranchingTreeTrunkGeo,
  buildCurvedBambooCulmGeo,
  buildFernRosetteGeo,
  buildGrassTuftGeo,
  buildLayeredCanopyGeo,
  buildPineCanopyGeo,
  buildSculptedRockGeo,
  buildShrubGeo,
  safeMerge,
} from './geometryBuilders';
import {
  createBambooLeafCardTexture,
  createBarkTexture,
  createSoftPetalTexture,
} from './textures';

export interface VegetationBundle {
  group: THREE.Group;
  applyPalette: (palette: WorldPalette, fogMultiplier: number, fogScale: number) => void;
  update: (
    elapsed: number,
    windMult: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    zunoX: number,
    zunoY: number,
    zunoZ: number,
  ) => void;
  dispose: () => void;
}

/**
 * Lush instanced Enchanted Bamboo Sanctuary vegetation:
 * - Sculpted branching trees with irregular vertex-AO canopies (oak, blossom, wisteria, pine)
 * - Tapered curved bamboo culms with built-in nodes & alpha-cutout feathery leaf sprays
 * - Multi-blade curved grass tufts with wind waves, trampling, sun lighting & distance fog
 * - Sculpted mossy boulders, fern rosettes, layered shrubs, fallen bamboo logs & rich flower clusters
 * - Soft textured drifting blossom petals (zero square particles)
 * - Batched wooden country fences (1 draw call) positioned clear of wildlife herds
 */
export function createVegetation(
  seed: number,
  collision: SpatialCircleGrid,
  quality: QualityPresetConfig,
): VegetationBundle {
  const group = new THREE.Group();
  group.name = 'GardenVegetation';
  const rng = new SeededRng(seed + 777);
  const disposables: Array<{ dispose: () => void }> = [];

  const barkTex = createBarkTexture();
  const bambooLeafTex = createBambooLeafCardTexture();
  const petalTex = createSoftPetalTexture();
  disposables.push(barkTex, bambooLeafTex, petalTex);

  const windUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 0.22 },
  };
  const envUniforms = {
    uFogColor: { value: new THREE.Color('#dce8e0') },
    uFogDensity: { value: 0.0058 },
    uSunColor: { value: new THREE.Color('#ffe1ad') },
    uHemiSky: { value: new THREE.Color('#b9e2f5') },
    uHemiGround: { value: new THREE.Color('#32523e') },
    uSunDir: { value: new THREE.Vector3(0.6, 0.5, 0.5).normalize() },
    uAmbientScale: { value: 1.0 },
  };

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  // Keep-out checks shared by trees, bamboo, shrubs & rocks
  const isNearLandmark = (x: number, z: number, extra = 0): boolean => {
    if (Math.hypot(x - WORLD_LANDMARKS.fountain.x, z - WORLD_LANDMARKS.fountain.z) < 7.6 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.spawn.x, z - WORLD_LANDMARKS.spawn.z) < 4.6 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.cabin.x, z - WORLD_LANDMARKS.cabin.z) < 6.6 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.treehouse.x, z - WORLD_LANDMARKS.treehouse.z) < 7.0 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.secretShrine.x, z - WORLD_LANDMARKS.secretShrine.z) < 5.8 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.secretGate.x, z - WORLD_LANDMARKS.secretGate.z) < 5.0 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.bridgeCenter.x, z - WORLD_LANDMARKS.bridgeCenter.z) < 8.8 + extra) return true;
    if (Math.hypot(x - -33.5, z - -5.0) < 6.8 + extra) return true; // Keep waterfall face open
    if (samplePondMask(x, z) > 0.06) return true;
    if (sampleRoadDistance(x, z) < 3.25 + extra * 0.4) return true;
    if (x > 2.2 && x < 9.2 && z < -13.5 && z > -25.0) return true; // Treehouse ramp corridor
    return false;
  };

  // ── 1. Stylized Branching Trees (Oak / Blossom / Wisteria / Alpine Pine) ──
  const treeCount = Math.round(165 * quality.treeDensity);
  const placedOak: Array<{ x: number; y: number; z: number; scale: number; rot: number; kind: number }> = [];
  const placedPine: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
  const treeRng = rng.fork();

  let attempts = 0;
  while (placedOak.length + placedPine.length < treeCount && attempts < treeCount * 16) {
    attempts++;
    const angle = treeRng.range(0, Math.PI * 2);
    const dist = Math.sqrt(treeRng.next()) * 115;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    // Keep Bamboo Kingdom clearing open for bamboo groves
    if (Math.hypot(x - 24.5, z - 1.5) < 14.5) continue;
    if (isNearLandmark(x, z, 0.9)) continue;

    const y = groundHeightAt(x, z, seed);
    if (y < WATER_LEVEL + 0.35) continue;
    const normal = groundNormalAt(x, z, seed);
    if (normal.y < 0.78) continue;

    let tooClose = false;
    for (let i = 0; i < placedOak.length; i++) {
      if (Math.hypot(x - placedOak[i].x, z - placedOak[i].z) < 5.0) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      for (let i = 0; i < placedPine.length; i++) {
        if (Math.hypot(x - placedPine[i].x, z - placedPine[i].z) < 4.8) {
          tooClose = true;
          break;
        }
      }
    }
    if (tooClose) continue;

    const scale = treeRng.range(0.88, 1.46);
    const rot = treeRng.range(0, Math.PI * 2);
    const nearEntrance = Math.hypot(x, z - 18) < 28;
    const nearSecret = Math.hypot(x - WORLD_LANDMARKS.secretShrine.x, z - WORLD_LANDMARKS.secretShrine.z) < 18;
    const area = detectAreaAt(x, z);

    if (area.id === 'mountain' || (!nearEntrance && !nearSecret && treeRng.chance(0.24))) {
      placedPine.push({ x, y, z, scale, rot });
      collision.add(x, z, 0.56 * scale, 'tree');
    } else {
      const kind = nearEntrance && treeRng.chance(0.46) ? 1 : nearSecret && treeRng.chance(0.58) ? 2 : 0;
      placedOak.push({ x, y, z, scale, rot, kind });
      collision.add(x, z, 0.58 * scale, 'tree');
    }
  }

  const trunkGeo = buildBranchingTreeTrunkGeo(3.45);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: '#8f6c50',
    roughness: 0.94,
  });
  const oakCanopyGeo = buildLayeredCanopyGeo(10);
  const pineCanopyGeo = buildPineCanopyGeo();

  const canopyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.0,
  });
  canopyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;\nuniform float uWindStrength;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float swayH = clamp((position.y - 2.3) / 3.4, 0.0, 1.0);
        #ifdef USE_INSTANCING
          vec2 wp = instanceMatrix[3].xz;
        #else
          vec2 wp = vec2(0.0);
        #endif
        float gust = sin(uWindTime * 1.35 + wp.x * 0.11 + wp.y * 0.085);
        transformed.x += gust * swayH * uWindStrength * 0.65;
        transformed.z += cos(uWindTime * 1.05 + wp.y * 0.13) * swayH * uWindStrength * 0.38;
      `,
      );
  };
  canopyMat.customProgramCacheKey = () => 'sanctuary-tree-crown-wind-v2';

  const oakTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, placedOak.length));
  const oakCrowns = new THREE.InstancedMesh(oakCanopyGeo, canopyMat, Math.max(1, placedOak.length));
  oakTrunks.count = oakCrowns.count = placedOak.length;
  oakTrunks.castShadow = true;
  oakTrunks.receiveShadow = true;
  oakCrowns.castShadow = true;
  oakCrowns.receiveShadow = true;

  const leafColors = [
    new THREE.Color('#4f8f47'), // Sanctuary lush oak
    new THREE.Color('#efa8ba'), // Sanctuary blossom pink
    new THREE.Color('#9f8fd6'), // Secret garden wisteria lavender
  ];
  placedOak.forEach((t, i) => {
    dummy.position.set(t.x, t.y - 0.12, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    oakTrunks.setMatrixAt(i, dummy.matrix);
    oakCrowns.setMatrixAt(i, dummy.matrix);
    cTmp.copy(leafColors[t.kind]).offsetHSL(((i % 7) - 3) * 0.008, 0, ((i % 5) - 2) * 0.025);
    oakCrowns.setColorAt(i, cTmp);
  });
  oakTrunks.instanceMatrix.needsUpdate = true;
  oakCrowns.instanceMatrix.needsUpdate = true;
  if (oakCrowns.instanceColor) oakCrowns.instanceColor.needsUpdate = true;

  const pineTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, placedPine.length));
  const pineCrowns = new THREE.InstancedMesh(pineCanopyGeo, canopyMat, Math.max(1, placedPine.length));
  pineTrunks.count = pineCrowns.count = placedPine.length;
  pineTrunks.castShadow = true;
  pineCrowns.castShadow = true;
  pineCrowns.receiveShadow = true;
  placedPine.forEach((t, i) => {
    dummy.position.set(t.x, t.y - 0.14, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(t.scale * 0.88, t.scale * 1.15, t.scale * 0.88);
    dummy.updateMatrix();
    pineTrunks.setMatrixAt(i, dummy.matrix);
    pineCrowns.setMatrixAt(i, dummy.matrix);
    cTmp.set('#225243').offsetHSL(((i % 5) - 2) * 0.01, 0, ((i % 4) - 1.5) * 0.02);
    pineCrowns.setColorAt(i, cTmp);
  });
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineCrowns.instanceMatrix.needsUpdate = true;
  if (pineCrowns.instanceColor) pineCrowns.instanceColor.needsUpdate = true;

  group.add(oakTrunks, oakCrowns, pineTrunks, pineCrowns);
  disposables.push(trunkGeo, trunkMat, oakCanopyGeo, pineCanopyGeo, canopyMat);

  // ── 2. Lush Layered Bamboo Kingdom Groves (Curved Culms + Feathered Sprigs) ──
  const bambooCount = Math.round(145 * quality.bambooDensity);
  const bambooPlaced: Array<{ x: number; y: number; z: number; h: number; leanX: number; leanZ: number; rotY: number }> = [];
  const bambooRng = rng.fork();

  let bAttempts = 0;
  while (bambooPlaced.length < bambooCount && bAttempts < bambooCount * 12) {
    bAttempts++;
    const a = bambooRng.range(0, Math.PI * 2);
    const r = Math.sqrt(bambooRng.next()) * 19.5;
    const x = 25.0 + Math.cos(a) * r;
    const z = 1.0 + Math.sin(a) * r;
    if (sampleRoadDistance(x, z) < 2.35) continue;
    if (samplePondMask(x, z) > 0.05) continue;
    if (Math.hypot(x - 25.5, z - 2.0) < 3.4) continue; // Keep sanctuary clearing serene & open

    const y = groundHeightAt(x, z, seed);
    const h = bambooRng.range(6.4, 11.2);
    bambooPlaced.push({
      x,
      y,
      z,
      h,
      leanX: bambooRng.range(-0.075, 0.075),
      leanZ: bambooRng.range(-0.075, 0.075),
      rotY: bambooRng.range(0, Math.PI * 2),
    });
    if (bambooPlaced.length % 2 === 0) {
      collision.add(x, z, 0.24, 'bamboo');
    }
  }

  const stalkGeo = buildCurvedBambooCulmGeo();
  const stalkMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.56,
  });
  const bambooStalks = new THREE.InstancedMesh(stalkGeo, stalkMat, bambooPlaced.length);
  bambooStalks.castShadow = true;
  bambooStalks.receiveShadow = true;

  const sprigGeo = buildBambooSprigClusterGeo();
  const sprigMat = new THREE.MeshStandardMaterial({
    map: bambooLeafTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.72,
  });
  sprigMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;\nuniform float uWindStrength;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 bwp = instanceMatrix[3].xz;
        #else
          vec2 bwp = vec2(0.0);
        #endif
        float bGust = sin(uWindTime * 1.9 + bwp.x * 0.2 + bwp.y * 0.16);
        transformed.x += bGust * uWindStrength * 0.45 * (position.y * 0.6 + 0.2);
      `,
      );
  };
  sprigMat.customProgramCacheKey = () => 'sanctuary-bamboo-sprig-wind-v2';

  // 2 lush feathery sprig tiers per stalk (mid-high & crown)
  const bambooSprigs = new THREE.InstancedMesh(sprigGeo, sprigMat, bambooPlaced.length * 2);
  bambooSprigs.castShadow = false;
  bambooSprigs.receiveShadow = true;

  const culmPalette = [0x6dad53, 0x5c9b47, 0x7bc25d, 0x4f8a40];
  bambooPlaced.forEach((b, i) => {
    dummy.position.set(b.x, b.y - 0.12, b.z);
    dummy.rotation.set(b.leanX, b.rotY, b.leanZ);
    dummy.scale.set(1.05, b.h, 1.05);
    dummy.updateMatrix();
    bambooStalks.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(culmPalette[i % culmPalette.length]);
    bambooStalks.setColorAt(i, cTmp);

    // Mid sprig tier (around 66% up the gently curved culm)
    const tipLocalX = Math.pow(0.88, 1.8) * 0.38 * 1.05;
    const midLocalX = Math.pow(0.64, 1.8) * 0.38 * 1.05;
    const cosY = Math.cos(b.rotY);
    const sinY = Math.sin(b.rotY);

    dummy.position.set(b.x + midLocalX * cosY + b.leanZ * b.h * 0.4, b.y + b.h * 0.64, b.z - midLocalX * sinY + b.leanX * b.h * 0.4);
    dummy.rotation.set(0.08, b.rotY + 1.2, 0.06);
    dummy.scale.setScalar(1.05 + (i % 3) * 0.15);
    dummy.updateMatrix();
    bambooSprigs.setMatrixAt(i * 2, dummy.matrix);
    bambooSprigs.setColorAt(i * 2, cTmp.setHex(0x88c96b).offsetHSL(0, 0, ((i % 3) - 1) * 0.03));

    // Crown sprig tier
    dummy.position.set(b.x + tipLocalX * cosY + b.leanZ * b.h * 0.65, b.y + b.h * 0.89, b.z - tipLocalX * sinY + b.leanX * b.h * 0.65);
    dummy.rotation.set(0, b.rotY + 0.4, 0);
    dummy.scale.setScalar(1.38 + (i % 4) * 0.12);
    dummy.updateMatrix();
    bambooSprigs.setMatrixAt(i * 2 + 1, dummy.matrix);
    bambooSprigs.setColorAt(i * 2 + 1, cTmp.setHex(0x9bd67b).offsetHSL(0, 0, ((i % 4) - 1.5) * 0.025));
  });
  bambooStalks.instanceMatrix.needsUpdate = true;
  bambooSprigs.instanceMatrix.needsUpdate = true;
  if (bambooStalks.instanceColor) bambooStalks.instanceColor.needsUpdate = true;
  if (bambooSprigs.instanceColor) bambooSprigs.instanceColor.needsUpdate = true;
  group.add(bambooStalks, bambooSprigs);
  disposables.push(stalkGeo, stalkMat, sprigGeo, sprigMat);

  // Fallen bamboo logs & mossy stepping stones inside Bamboo Kingdom (dedicated mat — no missing vertex colors!)
  const logGeo = new THREE.CylinderGeometry(0.14, 0.15, 2.3, 8);
  logGeo.rotateZ(Math.PI / 2);
  const logMat = new THREE.MeshStandardMaterial({ color: '#789c52', roughness: 0.76 });
  const logCoords: Array<[number, number, number]> = [
    [20.2, 5.2, 0.45],
    [29.2, 4.6, -0.82],
    [22.4, -4.5, 1.1],
    [28.8, -1.8, 0.25],
  ];
  const logs = new THREE.InstancedMesh(logGeo, logMat, logCoords.length);
  logs.castShadow = true;
  logs.receiveShadow = true;
  logCoords.forEach(([lx, lz, rot], i) => {
    const ly = groundHeightAt(lx, lz, seed);
    dummy.position.set(lx, ly + 0.11, lz);
    dummy.rotation.set(0, rot, 0.04);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    logs.setMatrixAt(i, dummy.matrix);
    logs.setColorAt(i, cTmp.set(i % 2 === 0 ? '#7fa856' : '#6b9149'));
  });
  logs.instanceMatrix.needsUpdate = true;
  if (logs.instanceColor) logs.instanceColor.needsUpdate = true;
  group.add(logs);
  disposables.push(logGeo, logMat);

  // ── 3. Sculpted Mossy Rocks & Boulders (with extra framing near Pond & Cliff) ──
  const rockCount = 92;
  const rockGeo = buildSculptedRockGeo(0.9, true);
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  const rockRng = rng.fork();
  let placedRocks = 0;

  // Hand-curated shoreline rocks around the Waterfall Valley pond & entrance plaza rim
  const curatedRocks: Array<[number, number, number, number, number, number]> = [
    [-16.2, -5.8, 1.35, 0.72, 1.1, 0.4],
    [-19.2, -8.8, 1.45, 0.85, 1.2, 1.2],
    [-25.4, 5.2, 1.65, 0.92, 1.3, 0.9],
    [-28.8, 3.6, 1.85, 1.1, 1.4, 2.0],
    [-15.8, 5.9, 1.15, 0.58, 0.95, 0.2],
    [-22.2, 6.2, 1.05, 0.52, 0.95, 1.5],
    [23.2, 3.6, 0.95, 0.46, 0.85, 0.7],
    [27.8, 0.6, 1.05, 0.52, 0.95, 2.2],
  ];
  for (const [rx, rz, sx, sy, sz, rot] of curatedRocks) {
    const ry = groundHeightAt(rx, rz, seed);
    dummy.position.set(rx, ry + sy * 0.14, rz);
    dummy.rotation.set(0.05, rot, -0.04);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(placedRocks, dummy.matrix);
    placedRocks++;
  }

  let rAttempts = 0;
  while (placedRocks < rockCount && rAttempts < 500) {
    rAttempts++;
    const a = rockRng.range(0, Math.PI * 2);
    const r = Math.sqrt(rockRng.next()) * 110;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (sampleRoadDistance(x, z) < 2.95) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.spawn.x, z - WORLD_LANDMARKS.spawn.z) < 4.5) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.fountain.x, z - WORLD_LANDMARKS.fountain.z) < 6.0) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.treehouse.x, z - WORLD_LANDMARKS.treehouse.z) < 6.2) continue;
    if (samplePondMask(x, z) > 0.25) continue;

    const y = groundHeightAt(x, z, seed);
    const sx = rockRng.range(0.55, 1.55);
    const sy = rockRng.range(0.42, 0.96);
    const sz = rockRng.range(0.55, 1.45);
    dummy.position.set(x, y + sy * 0.12, z);
    dummy.rotation.set(rockRng.range(-0.15, 0.15), rockRng.range(0, Math.PI * 2), rockRng.range(-0.15, 0.15));
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(placedRocks, dummy.matrix);
    if (sx > 0.95) {
      collision.add(x, z, Math.max(sx, sz) * 0.62, 'rock');
    }
    placedRocks++;
  }
  rocks.count = placedRocks;
  rocks.instanceMatrix.needsUpdate = true;
  group.add(rocks);
  disposables.push(rockGeo, rockMat);

  // ── 4. Lush Understory Shrubs & Ferns (framing paths, pond, bamboo & cabin) ──
  const shrubCount = Math.round(110 * quality.treeDensity);
  const shrubGeo = buildShrubGeo();
  const shrubMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount);
  shrubs.castShadow = true;
  shrubs.receiveShadow = true;
  const sRng = rng.fork();
  let placedShrubs = 0;
  for (let i = 0; i < shrubCount * 4 && placedShrubs < shrubCount; i++) {
    const a = sRng.range(0, Math.PI * 2);
    const r = Math.sqrt(sRng.next()) * 78;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (sampleRoadDistance(x, z) < 2.65 || samplePondMask(x, z) > 0.08) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.fountain.x, z - WORLD_LANDMARKS.fountain.z) < 5.6) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.spawn.x, z - WORLD_LANDMARKS.spawn.z) < 4.0) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.cabin.x, z - WORLD_LANDMARKS.cabin.z) < 4.8) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.treehouse.x, z - WORLD_LANDMARKS.treehouse.z) < 5.2) continue;
    const y = groundHeightAt(x, z, seed);
    if (y < WATER_LEVEL + 0.2 || y > 10.5) continue;
    dummy.position.set(x, y - 0.06, z);
    dummy.rotation.set(0, sRng.range(0, Math.PI * 2), 0);
    const sc = sRng.range(0.68, 1.38);
    dummy.scale.set(sc, sc * sRng.range(0.82, 1.12), sc);
    dummy.updateMatrix();
    shrubs.setMatrixAt(placedShrubs, dummy.matrix);
    const isBlossom = Math.hypot(x, z - 18) < 24 && sRng.chance(0.28);
    cTmp.setHex(isBlossom ? 0xefa8ba : sRng.chance(0.5) ? 0x457d42 : 0x5c9c4a);
    shrubs.setColorAt(placedShrubs, cTmp);
    placedShrubs++;
  }
  shrubs.count = placedShrubs;
  shrubs.instanceMatrix.needsUpdate = true;
  if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
  group.add(shrubs);
  disposables.push(shrubGeo, shrubMat);

  // Fern rosettes around Waterfall Valley, Bamboo Kingdom & shaded trees
  const fernCount = Math.round(180 * quality.treeDensity);
  const fernGeo = buildFernRosetteGeo();
  const fernMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const ferns = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
  ferns.receiveShadow = true;
  const fernRng = rng.fork();
  let placedFerns = 0;
  for (let i = 0; i < fernCount * 4 && placedFerns < fernCount; i++) {
    const pickZone = i % 3;
    let x: number;
    let z: number;
    if (pickZone === 0) {
      x = -24 + fernRng.range(-14, 14);
      z = -2 + fernRng.range(-14, 12);
    } else if (pickZone === 1) {
      x = 24.5 + fernRng.range(-16, 16);
      z = 1.5 + fernRng.range(-16, 16);
    } else {
      const a = fernRng.range(0, Math.PI * 2);
      const r = Math.sqrt(fernRng.next()) * 62;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }
    if (sampleRoadDistance(x, z) < 2.1 || samplePondMask(x, z) > 0.08) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.fountain.x, z - WORLD_LANDMARKS.fountain.z) < 4.5) continue;
    const y = groundHeightAt(x, z, seed);
    if (y < WATER_LEVEL + 0.14 || y > 9.0) continue;
    dummy.position.set(x, y - 0.02, z);
    dummy.rotation.set(0, fernRng.range(0, Math.PI * 2), 0);
    dummy.scale.setScalar(fernRng.range(0.85, 1.55));
    dummy.updateMatrix();
    ferns.setMatrixAt(placedFerns, dummy.matrix);
    cTmp.setHex(fernRng.chance(0.5) ? 0x4f8c4a : 0x6dad53);
    ferns.setColorAt(placedFerns, cTmp);
    placedFerns++;
  }
  ferns.count = placedFerns;
  ferns.instanceMatrix.needsUpdate = true;
  if (ferns.instanceColor) ferns.instanceColor.needsUpdate = true;
  group.add(ferns);
  disposables.push(fernGeo, fernMat);

  // ── 5. Grand Flower Valley Wildflower Clusters ────────────────────────────
  const flowerCount = Math.round(1450 * quality.treeDensity);
  const flowerPositions: number[] = [];
  const flowerIndices: number[] = [];
  for (let petal = 0; petal < 5; petal++) {
    const angle = (petal * Math.PI * 2) / 5;
    const a = Math.cos(angle);
    const b = Math.sin(angle);
    const start = flowerPositions.length / 3;
    flowerPositions.push(
      0, 0.27, 0,
      a * 0.1 - b * 0.08, 0.31, b * 0.1 + a * 0.08,
      a * 0.2, 0.34, b * 0.2,
      a * 0.1 + b * 0.08, 0.31, b * 0.1 - a * 0.08,
      a * 0.11, 0.345, b * 0.11,
    );
    flowerIndices.push(
      start, start + 1, start + 4,
      start + 1, start + 2, start + 4,
      start + 2, start + 3, start + 4,
      start + 3, start, start + 4,
    );
  }
  const flowerGeo = new THREE.BufferGeometry();
  flowerGeo.setAttribute('position', new THREE.Float32BufferAttribute(flowerPositions, 3));
  flowerGeo.setIndex(flowerIndices);
  flowerGeo.computeVertexNormals();
  const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.65, side: THREE.DoubleSide });
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const stemGeo = new THREE.CylinderGeometry(0.011, 0.017, 0.28, 4);
  stemGeo.translate(0, 0.14, 0);
  const stemMat = new THREE.MeshStandardMaterial({ color: '#457a39', roughness: 0.9 });
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, flowerCount);
  const centerGeo = new THREE.IcosahedronGeometry(0.05, 0);
  centerGeo.translate(0, 0.33, 0);
  const centerMat = new THREE.MeshStandardMaterial({ color: '#ffd89c', roughness: 0.6 });
  const centers = new THREE.InstancedMesh(centerGeo, centerMat, flowerCount);
  const fRng = rng.fork();
  const fPalette = [0xefa8ba, 0xffe48f, 0xcab6f2, 0xf7c2d2, 0xfff8ed, 0xf7b279, 0x9ec8e8];
  let placedFlowers = 0;
  for (let i = 0; i < flowerCount * 3 && placedFlowers < flowerCount; i++) {
    const inValley = fRng.chance(0.58);
    let x: number;
    let z: number;
    if (inValley) {
      const a = fRng.range(0, Math.PI * 2);
      const r = Math.sqrt(fRng.next()) * 36;
      x = -4 + Math.cos(a) * r;
      z = 24 + Math.sin(a) * r;
    } else {
      const a = fRng.range(0, Math.PI * 2);
      const r = Math.sqrt(fRng.next()) * 82;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }
    if (sampleRoadDistance(x, z) < 2.05 || samplePondMask(x, z) > 0.08) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.fountain.x, z - WORLD_LANDMARKS.fountain.z) < WORLD_LANDMARKS.fountain.radius + 0.85) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.cabin.x, z - WORLD_LANDMARKS.cabin.z) < 4.2) continue;
    const y = groundHeightAt(x, z, seed);
    if (y < WATER_LEVEL + 0.2 || y > 9.0) continue;
    dummy.position.set(x, y - 0.01, z);
    dummy.rotation.set(fRng.range(-0.1, 0.1), fRng.range(0, Math.PI * 2), fRng.range(-0.1, 0.1));
    const sc = fRng.range(0.7, 1.38);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    flowers.setMatrixAt(placedFlowers, dummy.matrix);
    stems.setMatrixAt(placedFlowers, dummy.matrix);
    centers.setMatrixAt(placedFlowers, dummy.matrix);
    const patchIdx = Math.abs(Math.floor(Math.sin(x * 0.16) * 3 + Math.cos(z * 0.16) * 4)) % fPalette.length;
    cTmp.setHex(fRng.chance(0.78) ? fPalette[patchIdx] : fRng.pick(fPalette));
    flowers.setColorAt(placedFlowers, cTmp);
    placedFlowers++;
  }
  flowers.count = stems.count = centers.count = placedFlowers;
  flowers.instanceMatrix.needsUpdate = stems.instanceMatrix.needsUpdate = centers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  group.add(flowers, stems, centers);
  disposables.push(flowerGeo, flowerMat, stemGeo, stemMat, centerGeo, centerMat);

  // ── 6. Batched Country Timber Fences (1 draw call, clear of cow spawns!) ──
  const fenceWoodMat = new THREE.MeshStandardMaterial({ color: '#7a5436', roughness: 0.9 });
  const fenceParts: THREE.BufferGeometry[] = [];
  const fenceCoords: Array<[number, number, number]> = [
    [13.5, 19.5, 0.52], [15.7, 21.0, 0.52], [17.9, 22.5, 0.52],
    [32.5, 23.4, -0.35], [34.8, 24.3, -0.35], [37.1, 25.2, -0.35],
    [-10.2, 34.8, -0.35], [-12.5, 35.6, -0.35], [-14.8, 36.4, -0.35],
  ];
  for (const [fx, fz, frot] of fenceCoords) {
    const fy = groundHeightAt(fx, fz, seed);
    const segMat = new THREE.Matrix4().compose(
      new THREE.Vector3(fx, fy, fz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, frot, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    const p1 = new THREE.CylinderGeometry(0.095, 0.11, 1.1, 7);
    p1.translate(-1.24, 0.53, 0);
    p1.applyMatrix4(segMat);
    const p2 = new THREE.CylinderGeometry(0.095, 0.11, 1.1, 7);
    p2.translate(1.24, 0.53, 0);
    p2.applyMatrix4(segMat);
    const rTop = new THREE.CylinderGeometry(0.075, 0.075, 2.7, 7);
    rTop.rotateZ(Math.PI / 2);
    rTop.translate(0, 0.84, 0);
    rTop.applyMatrix4(segMat);
    const rBot = new THREE.CylinderGeometry(0.075, 0.075, 2.7, 7);
    rBot.rotateZ(Math.PI / 2);
    rBot.translate(0, 0.44, 0);
    rBot.applyMatrix4(segMat);
    fenceParts.push(p1, p2, rTop, rBot);
  }
  const mergedFencesGeo = safeMerge(fenceParts);
  const fencesMesh = new THREE.Mesh(mergedFencesGeo, fenceWoodMat);
  fencesMesh.castShadow = true;
  fencesMesh.receiveShadow = true;
  group.add(fencesMesh);
  disposables.push(mergedFencesGeo, fenceWoodMat);

  // ── 7. Delicate Textured Drifting Blossom Petals (1 Points draw call) ─────
  const petalCount = Math.round(95 * quality.treeDensity);
  const petalPos = new Float32Array(petalCount * 3);
  for (let i = 0; i < petalCount; i++) {
    petalPos[i * 3] = rng.range(-42, 42);
    petalPos[i * 3 + 1] = rng.range(0.8, 15);
    petalPos[i * 3 + 2] = rng.range(-36, 42);
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const petalMat = new THREE.PointsMaterial({
    map: petalTex,
    color: '#ffe8ee',
    size: 0.42,
    alphaTest: 0.14,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const petals = new THREE.Points(petalGeo, petalMat);
  petals.frustumCulled = false;
  group.add(petals);
  disposables.push(petalGeo, petalMat);

  // Stepping stone pavers along Entrance Plaza -> Fountain ring (1 InstancedMesh!)
  const paverGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.07, 7);
  const paverMat = new THREE.MeshStandardMaterial({ color: '#b4bcc4', roughness: 0.92 });
  const paverCoords: Array<[number, number, number]> = [
    [0, 27.6, 0.2], [0.22, 26.2, 1.1], [-0.18, 24.8, 0.6], [0.15, 21.8, 1.9],
    [-0.12, 20.4, 0.8], [0, 19.1, 0.3], [-1.8, 18.6, 1.5], [1.8, 18.6, 2.2],
    [-3.1, 17.6, 0.5], [3.1, 17.6, 1.7], [-4.2, 15.8, 2.6], [4.2, 15.8, 0.4],
  ];
  const pavers = new THREE.InstancedMesh(paverGeo, paverMat, paverCoords.length);
  pavers.receiveShadow = true;
  paverCoords.forEach(([px, pz, rot], i) => {
    dummy.position.set(px, groundHeightAt(px, pz, seed) + 0.015, pz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1.0 + (i % 3) * 0.14, 1, 0.85 + (i % 2) * 0.18);
    dummy.updateMatrix();
    pavers.setMatrixAt(i, dummy.matrix);
  });
  pavers.instanceMatrix.needsUpdate = true;
  group.add(pavers);
  disposables.push(paverGeo, paverMat);

  // ── 8. Lush Curved Multi-Blade Grass Tufts (wind + trample + sun + fog!) ──
  const tuftGeo = buildGrassTuftGeo();
  const grassCount = Math.min(quality.grassCount, 8200);
  const grassUniforms = {
    uWindTime: windUniforms.uWindTime,
    uWindStrength: windUniforms.uWindStrength,
    uTramplers: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uFogColor: envUniforms.uFogColor,
    uFogDensity: envUniforms.uFogDensity,
    uSunColor: envUniforms.uSunColor,
    uHemiSky: envUniforms.uHemiSky,
    uHemiGround: envUniforms.uHemiGround,
    uSunDir: envUniforms.uSunDir,
    uAmbientScale: envUniforms.uAmbientScale,
  };
  const grassMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: grassUniforms,
    vertexShader: /* glsl */ `
      uniform float uWindTime;
      uniform float uWindStrength;
      uniform vec4 uTramplers[2];
      varying float vH;
      varying vec3 vColor;
      varying float vFogDepth;
      void main() {
        vH = clamp(position.y / 0.54, 0.0, 1.0);
        vec3 base = instanceMatrix[3].xyz;
        float gust = sin(uWindTime * 1.9 + base.x * 0.21 + base.z * 0.17) * 0.5 + 0.5;
        float sway = (sin(uWindTime * 2.4 + base.x * 0.55) * 0.08 + gust * 0.12) * uWindStrength * 2.1 * vH * vH;
        vec4 worldPos = instanceMatrix * vec4(position, 1.0);
        worldPos.x += sway;
        worldPos.z += sway * 0.45;
        for (int i = 0; i < 2; i++) {
          vec4 tr = uTramplers[i];
          if (tr.w > 0.5) {
            vec2 diff = base.xz - tr.xz;
            float d = length(diff);
            float rad = 1.5;
            if (d < rad && d > 0.001) {
              float push = (1.0 - d / rad) * vH;
              worldPos.xz += (diff / d) * push * 0.52;
              worldPos.y -= push * 0.26;
            }
          }
        }
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.45, 0.65, 0.34);
        #endif
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSunColor;
      uniform vec3 uHemiSky;
      uniform vec3 uHemiGround;
      uniform vec3 uSunDir;
      uniform float uAmbientScale;
      varying float vH;
      varying vec3 vColor;
      varying float vFogDepth;
      void main() {
        vec3 litTint = mix(uHemiGround * 1.2, uHemiSky * 0.9 + uSunColor * 0.45, vH) * uAmbientScale;
        vec3 root = vColor * 0.52 * litTint;
        vec3 tip = vColor * 1.18 * litTint + uSunColor * 0.08 * vH;
        vec3 col = mix(root, tip, smoothstep(0.0, 1.0, vH));
        // Exponential squared fog matching scene.fog seamlessly
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const grass = new THREE.InstancedMesh(tuftGeo, grassMat, grassCount);
  grass.frustumCulled = false;
  const gRng = rng.fork();
  let placedGrass = 0;
  for (let i = 0; i < grassCount * 2.5 && placedGrass < grassCount; i++) {
    const a = gRng.range(0, Math.PI * 2);
    const r = Math.sqrt(gRng.next()) * 78;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (sampleRoadDistance(x, z) < 1.52) continue;
    if (samplePondMask(x, z) > 0.04) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.fountain.x, z - WORLD_LANDMARKS.fountain.z) < WORLD_LANDMARKS.fountain.radius + 0.95) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.cabin.x, z - WORLD_LANDMARKS.cabin.z) < 4.1) continue;
    const y = groundHeightAt(x, z, seed);
    if (y < WATER_LEVEL + 0.14) continue;

    dummy.position.set(x, y - 0.03, z);
    dummy.rotation.set(0, gRng.range(0, Math.PI * 2), 0);
    const sc = gRng.range(0.72, 1.32);
    dummy.scale.set(sc, sc * gRng.range(0.78, 1.24), sc);
    dummy.updateMatrix();
    grass.setMatrixAt(placedGrass, dummy.matrix);
    // Harmonized Sanctuary meadow green hues (#91B965 / #6DAD53)
    const isBamboo = Math.hypot(x - 24.5, z - 1.5) < 18;
    if (isBamboo) {
      cTmp.setHSL(gRng.range(0.26, 0.34), gRng.range(0.32, 0.46), gRng.range(0.26, 0.36));
    } else {
      cTmp.setHSL(gRng.range(0.21, 0.29), gRng.range(0.36, 0.5), gRng.range(0.36, 0.48));
    }
    grass.setColorAt(placedGrass, cTmp);
    placedGrass++;
  }
  grass.count = placedGrass;
  grass.instanceMatrix.needsUpdate = true;
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  group.add(grass);
  disposables.push(tuftGeo, grassMat);

  return {
    group,
    applyPalette: (palette, fogMultiplier, fogScale) => {
      envUniforms.uFogColor.value.set(palette.fogColor);
      envUniforms.uFogDensity.value = palette.fogDensity * fogMultiplier * fogScale;
      envUniforms.uSunColor.value.set(palette.sunColor);
      envUniforms.uHemiSky.value.set(palette.hemiSky);
      envUniforms.uHemiGround.value.set(palette.hemiGround);
      envUniforms.uAmbientScale.value =
        palette.id === 'night' ? 0.52 : palette.id === 'sunset' ? 0.84 : 0.92;
      const cosEl = Math.cos(palette.sunElevation);
      envUniforms.uSunDir.value
        .set(
          Math.cos(palette.sunAzimuth) * cosEl,
          Math.sin(palette.sunElevation),
          Math.sin(palette.sunAzimuth) * cosEl,
        )
        .normalize();
      petalMat.color.set(palette.id === 'night' ? '#8c9ec2' : palette.id === 'sunset' ? '#ffd7c7' : '#ffe8ee');
    },
    update: (elapsed, windMult, playerX, playerY, playerZ, zunoX, zunoY, zunoZ) => {
      windUniforms.uWindTime.value = elapsed;
      windUniforms.uWindStrength.value = 0.22 * windMult;
      grassUniforms.uTramplers.value[0].set(playerX, playerY, playerZ, 1);
      grassUniforms.uTramplers.value[1].set(zunoX, zunoY, zunoZ, 1);

      const pAttr = petalGeo.getAttribute('position') as THREE.BufferAttribute;
      const pArr = pAttr.array as Float32Array;
      for (let i = 0; i < petalCount; i++) {
        const o = i * 3;
        pArr[o] += Math.sin(elapsed * 0.72 + i * 1.1) * 0.011 * windMult;
        pArr[o + 1] -= 0.015 * (0.72 + (i % 3) * 0.18);
        pArr[o + 2] += Math.cos(elapsed * 0.58 + i * 0.9) * 0.006 * windMult;
        if (pArr[o + 1] < 0.2) pArr[o + 1] = 15;
      }
      pAttr.needsUpdate = true;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
