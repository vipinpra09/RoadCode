import * as THREE from 'three';
import { SeededRng } from '../core/random';
import { SpatialCircleGrid } from '../core/collision';
import { groundHeightAt, groundNormalAt } from '../core/terrain';
import {
  WATER_LEVEL,
  WORLD_LANDMARKS,
  WORLD_RADIUS,
  samplePondMask,
  sampleRoadDistance,
} from '../core/worldLayout';
import type { QualityPresetConfig } from '../core/types';

export interface VegetationBundle {
  group: THREE.Group;
  update: (elapsed: number, windMult: number, playerX: number, playerY: number, playerZ: number, zunoX: number, zunoY: number, zunoZ: number) => void;
  dispose: () => void;
}

/**
 * Instanced vegetation with traveling world-space wind gusts and interactive
 * Float32Array grass trampling (water-nature-effects + procedural-environment skills).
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

  const windUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 0.22 },
  };

  // Interactive trampler buffer: [x, y, z, active] for player (0) and Zuno (1)
  const trampleBuffer = new Float32Array(2 * 4);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  // Keep-out checks shared by trees, bamboo & rocks
  const isNearLandmark = (x: number, z: number, extra = 0): boolean => {
    if (Math.hypot(x - WORLD_LANDMARKS.fountain.x, z - WORLD_LANDMARKS.fountain.z) < 7.2 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.spawn.x, z - WORLD_LANDMARKS.spawn.z) < 4.5 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.cabin.x, z - WORLD_LANDMARKS.cabin.z) < 6.4 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.treehouse.x, z - WORLD_LANDMARKS.treehouse.z) < 6.8 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.secretShrine.x, z - WORLD_LANDMARKS.secretShrine.z) < 5.5 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.secretGate.x, z - WORLD_LANDMARKS.secretGate.z) < 4.6 + extra) return true;
    if (Math.hypot(x - WORLD_LANDMARKS.bridgeCenter.x, z - WORLD_LANDMARKS.bridgeCenter.z) < 8.6 + extra) return true;
    if (samplePondMask(x, z) > 0.08) return true;
    if (sampleRoadDistance(x, z) < 3.15 + extra * 0.4) return true;
    // Keep the treehouse ramp corridor clear
    if (x > 2.2 && x < 9.2 && z < -13.5 && z > -25.0) return true;
    return false;
  };

  // ── 1. Stylized Layered Trees (Oak / Blossom / Wisteria / Alpine Pine) ──
  const treeCount = Math.round(185 * quality.treeDensity);
  const placedTrees: Array<{ x: number; y: number; z: number; scale: number; rot: number; kind: number }> = [];
  const treeRng = rng.fork();

  let attempts = 0;
  while (placedTrees.length < treeCount && attempts < treeCount * 16) {
    attempts++;
    const angle = treeRng.range(0, Math.PI * 2);
    const dist = Math.sqrt(treeRng.next()) * (WORLD_RADIUS - 28);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    // Avoid crowding the interior of Bamboo Forest (bamboo owns that clearing)
    if (Math.hypot(x - 24, z - 2) < 12.5) continue;
    if (isNearLandmark(x, z, 0.8)) continue;

    const y = groundHeightAt(x, z, seed);
    if (y < WATER_LEVEL + 0.35) continue;
    const normal = groundNormalAt(x, z, seed);
    if (normal.y < 0.78) continue;

    // Minimum spacing between trees
    let tooClose = false;
    for (let i = 0; i < placedTrees.length; i++) {
      if (Math.hypot(x - placedTrees[i].x, z - placedTrees[i].z) < 4.6) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    // Blossom trees near Entrance & Secret Garden
    const nearEntrance = Math.hypot(x, z - 18) < 22;
    const nearSecret = Math.hypot(x - WORLD_LANDMARKS.secretShrine.x, z - WORLD_LANDMARKS.secretShrine.z) < 15;
    const kind = nearEntrance && treeRng.chance(0.45) ? 1 : nearSecret ? 2 : treeRng.chance(0.32) ? 3 : 0;
    const scale = treeRng.range(0.88, 1.48);

    placedTrees.push({ x, y, z, scale, rot: treeRng.range(0, Math.PI * 2), kind });
    collision.add(x, z, 0.58 * scale, 'tree');
  }

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 3.2, 7);
  trunkGeo.translate(0, 1.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4931', roughness: 0.92 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, placedTrees.length);
  trunks.castShadow = true;
  trunks.receiveShadow = true;

  const crownGeo = new THREE.SphereGeometry(1.75, 14, 10);
  // Uneven but smooth foliage silhouette, with no extra texture or draw call.
  const canopyPos = crownGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < canopyPos.count; i++) {
    const x = canopyPos.getX(i), y = canopyPos.getY(i), z = canopyPos.getZ(i);
    const ripple = 1 + 0.09 * Math.sin(x * 3.7 + y * 2.1) * Math.cos(z * 3.1 - y * 2.6);
    canopyPos.setXYZ(i, x * ripple, y * ripple, z * ripple);
  }
  crownGeo.computeVertexNormals();
  crownGeo.translate(0, 4.1, 0);
  const crownMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.0 });
  crownMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uWindTime;
        uniform float uWindStrength;
      `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float swayH = clamp((position.y - 2.4) / 3.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          vec2 wp = instanceMatrix[3].xz;
        #else
          vec2 wp = vec2(0.0);
        #endif
        float gust = sin(uWindTime * 1.4 + wp.x * 0.12 + wp.y * 0.09);
        transformed.x += gust * swayH * uWindStrength * 0.75;
        transformed.z += cos(uWindTime * 1.1 + wp.y * 0.14) * swayH * uWindStrength * 0.45;
      `,
      );
  };
  crownMat.customProgramCacheKey = () => 'garden-tree-crown-wind-v1';

  const crownsA = new THREE.InstancedMesh(crownGeo, crownMat, placedTrees.length);
  const crownsB = new THREE.InstancedMesh(crownGeo, crownMat, placedTrees.length);
  crownsA.castShadow = true;
  crownsB.castShadow = true;

  const leafColors = [
    new THREE.Color('#3f8f47'), // lush oak
    new THREE.Color('#f7a8c4'), // blossom pink
    new THREE.Color('#a78bfa'), // secret wisteria lavender
    new THREE.Color('#2f6e49'), // deep pine emerald
  ];

  placedTrees.forEach((t, i) => {
    dummy.position.set(t.x, t.y - 0.12, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(t.scale, t.scale * (t.kind === 3 ? 1.25 : 1.0), t.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    const baseCol = leafColors[t.kind];
    cTmp.copy(baseCol).offsetHSL(0, 0, ((i % 5) - 2) * 0.025);
    crownsA.setMatrixAt(i, dummy.matrix);
    crownsA.setColorAt(i, cTmp);

    // Secondary puffy crown lobe for organic silhouette
    dummy.position.set(t.x + Math.cos(t.rot) * 0.85 * t.scale, t.y + 0.55 * t.scale, t.z + Math.sin(t.rot) * 0.85 * t.scale);
    dummy.scale.set(t.scale * 0.76, t.scale * 0.72, t.scale * 0.76);
    dummy.updateMatrix();
    crownsB.setMatrixAt(i, dummy.matrix);
    cTmp.offsetHSL(0, 0, 0.04);
    crownsB.setColorAt(i, cTmp);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crownsA.instanceMatrix.needsUpdate = true;
  crownsB.instanceMatrix.needsUpdate = true;
  if (crownsA.instanceColor) crownsA.instanceColor.needsUpdate = true;
  if (crownsB.instanceColor) crownsB.instanceColor.needsUpdate = true;
  group.add(trunks, crownsA, crownsB);
  disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);

  // ── 2. Dense Bamboo Forest (Zuno's Favorite Area!) ────────────────────────
  const bambooCount = Math.round(135 * quality.bambooDensity);
  const bambooPlaced: Array<{ x: number; y: number; z: number; h: number; leanX: number; leanZ: number }> = [];
  const bambooRng = rng.fork();

  let bAttempts = 0;
  while (bambooPlaced.length < bambooCount && bAttempts < bambooCount * 10) {
    bAttempts++;
    const a = bambooRng.range(0, Math.PI * 2);
    const r = Math.sqrt(bambooRng.next()) * 17.5;
    const x = 24.5 + Math.cos(a) * r;
    const z = 1.0 + Math.sin(a) * r;
    if (sampleRoadDistance(x, z) < 2.25) continue;
    if (samplePondMask(x, z) > 0.05) continue;

    const y = groundHeightAt(x, z, seed);
    const h = bambooRng.range(5.8, 10.2);
    bambooPlaced.push({
      x,
      y,
      z,
      h,
      leanX: bambooRng.range(-0.07, 0.07),
      leanZ: bambooRng.range(-0.07, 0.07),
    });
    if (bambooPlaced.length % 2 === 0) {
      collision.add(x, z, 0.24, 'bamboo');
    }
  }

  const stalkGeo = new THREE.CylinderGeometry(0.11, 0.145, 1, 6);
  stalkGeo.translate(0, 0.5, 0);
  const stalkMat = new THREE.MeshStandardMaterial({ color: '#5ca946', roughness: 0.62 });
  const bambooStalks = new THREE.InstancedMesh(stalkGeo, stalkMat, bambooPlaced.length);
  bambooStalks.castShadow = true;

  const nodeGeo = new THREE.TorusGeometry(0.145, 0.018, 3, 8);
  nodeGeo.rotateX(Math.PI / 2);
  const nodesPerStalk = 4;
  const nodeMat = new THREE.MeshStandardMaterial({ color: '#a1c86a', roughness: 0.8 });
  const bambooNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, bambooPlaced.length * nodesPerStalk);
  const bambooLeavesGeo = new THREE.ConeGeometry(0.85, 2.2, 5);
  bambooLeavesGeo.translate(0, 0.5, 0);
  const bambooLeavesMat = new THREE.MeshStandardMaterial({ color: '#78c850', roughness: 0.78 });
  const bambooTops = new THREE.InstancedMesh(bambooLeavesGeo, bambooLeavesMat, bambooPlaced.length);

  bambooPlaced.forEach((b, i) => {
    dummy.position.set(b.x, b.y - 0.1, b.z);
    dummy.rotation.set(b.leanX, i * 0.9, b.leanZ);
    dummy.scale.set(1, b.h, 1);
    dummy.updateMatrix();
    bambooStalks.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(i % 3 === 0 ? 0x5ea944 : i % 3 === 1 ? 0x72be4d : 0x4b933b);
    bambooStalks.setColorAt(i, cTmp);
    const stalkMatrix = dummy.matrix.clone();
    for (let n = 0; n < nodesPerStalk; n++) {
      dummy.position.set(0, (n + 1) / (nodesPerStalk + 1), 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1 / b.h, 1);
      dummy.updateMatrix();
      bambooNodes.setMatrixAt(i * nodesPerStalk + n, stalkMatrix.clone().multiply(dummy.matrix));
    }
    dummy.rotation.set(b.leanX, i * 0.9, b.leanZ);

    dummy.position.set(b.x + Math.sin(b.leanZ) * -b.h * 0.85, b.y + b.h * 0.88, b.z + Math.sin(b.leanX) * b.h * 0.85);
    dummy.scale.set(0.95, 1.0, 0.95);
    dummy.updateMatrix();
    bambooTops.setMatrixAt(i, dummy.matrix);
  });
  bambooStalks.instanceMatrix.needsUpdate = true;
  bambooTops.instanceMatrix.needsUpdate = true;
  if (bambooStalks.instanceColor) bambooStalks.instanceColor.needsUpdate = true;
  bambooNodes.instanceMatrix.needsUpdate = true;
  group.add(bambooStalks, bambooTops, bambooNodes);
  disposables.push(bambooNodes, stalkGeo, stalkMat, nodeGeo, nodeMat, bambooLeavesGeo, bambooLeavesMat);

  // ── 3. Mossy Rocks & Boulders ─────────────────────────────────────────────
  const rockCount = 46;
  const rockGeo = new THREE.DodecahedronGeometry(0.85, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: '#7e8489', roughness: 0.92 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  const rockRng = rng.fork();

  let placedRocks = 0;
  let rAttempts = 0;
  while (placedRocks < rockCount && rAttempts < 400) {
    rAttempts++;
    const a = rockRng.range(0, Math.PI * 2);
    const r = Math.sqrt(rockRng.next()) * (WORLD_RADIUS - 16);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (sampleRoadDistance(x, z) < 2.8) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.spawn.x, z - WORLD_LANDMARKS.spawn.z) < 4) continue;
    if (Math.hypot(x - WORLD_LANDMARKS.treehouse.x, z - WORLD_LANDMARKS.treehouse.z) < 5.5) continue;
    if (samplePondMask(x, z) > 0.35 && samplePondMask(x, z) < 0.85) continue;

    const y = groundHeightAt(x, z, seed);
    const sx = rockRng.range(0.55, 1.45);
    const sy = rockRng.range(0.42, 0.95);
    const sz = rockRng.range(0.55, 1.4);
    dummy.position.set(x, y + sy * 0.2, z);
    dummy.rotation.set(rockRng.range(0, 0.4), rockRng.range(0, Math.PI * 2), rockRng.range(0, 0.4));
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(placedRocks, dummy.matrix);
    cTmp.setHex(rockRng.chance(0.3) ? 0x6c7c6f : 0x868c91);
    rocks.setColorAt(placedRocks, cTmp);
    if (sx > 0.85) {
      collision.add(x, z, Math.max(sx, sz) * 0.65, 'rock');
    }
    placedRocks++;
  }
  rocks.count = placedRocks;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  group.add(rocks);
  disposables.push(rockGeo, rockMat);

  // ── 4. Grand Flower Valley Fields (Red, Yellow, Purple, Pink, White!) ────
  const flowerCount = Math.round(1650 * quality.treeDensity);
  // Five sculpted petals per blossom, a separate golden centre, and a slender
  // stem, all batched into three instanced draws (rather than per-flower meshes).
  const flowerPositions: number[] = [];
  const flowerIndices: number[] = [];
  for (let petal = 0; petal < 5; petal++) {
    const angle = petal * Math.PI * 2 / 5;
    const a = Math.cos(angle), b = Math.sin(angle);
    const start = flowerPositions.length / 3;
    flowerPositions.push(
      0, 0.31, 0,
      a * 0.11 - b * 0.09, 0.35, b * 0.11 + a * 0.09,
      a * 0.22, 0.39, b * 0.22,
      a * 0.11 + b * 0.09, 0.35, b * 0.11 - a * 0.09,
      a * 0.12, 0.38, b * 0.12,
    );
    flowerIndices.push(start, start + 1, start + 4, start + 1, start + 2, start + 4,
      start + 2, start + 3, start + 4, start + 3, start, start + 4);
  }
  const flowerGeo = new THREE.BufferGeometry();
  flowerGeo.setAttribute('position', new THREE.Float32BufferAttribute(flowerPositions, 3));
  flowerGeo.setIndex(flowerIndices);
  flowerGeo.computeVertexNormals();
  const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.68, side: THREE.DoubleSide });
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.019, 0.31, 5);
  stemGeo.translate(0, 0.15, 0);
  const stemMat = new THREE.MeshStandardMaterial({ color: '#477d39', roughness: 0.9 });
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, flowerCount);
  const centerGeo = new THREE.IcosahedronGeometry(0.057, 0);
  centerGeo.translate(0, 0.37, 0);
  const centerMat = new THREE.MeshStandardMaterial({ color: '#f7cf62', roughness: 0.65 });
  const centers = new THREE.InstancedMesh(centerGeo, centerMat, flowerCount);
  const fRng = rng.fork();
  const fPalette = [0xf43f5e, 0xfde047, 0xc084fc, 0xf9a8d4, 0xffffff, 0xfb923c, 0x93c5fd];
  let placedFlowers = 0;
  for (let i = 0; i < flowerCount * 3 && placedFlowers < flowerCount; i++) {
    const inValley = fRng.chance(0.55);
    let x: number;
    let z: number;
    if (inValley) {
      const a = fRng.range(0, Math.PI * 2);
      const r = Math.sqrt(fRng.next()) * 38;
      x = -8 + Math.cos(a) * r;
      z = 26 + Math.sin(a) * r;
    } else {
      const a = fRng.range(0, Math.PI * 2);
      const r = Math.sqrt(fRng.next()) * 86;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }
    if (sampleRoadDistance(x, z) < 1.9 || samplePondMask(x, z) > 0.1) continue;
    const y = groundHeightAt(x, z, seed);
    if (y < WATER_LEVEL + 0.18 || y > 9.5) continue;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, fRng.range(0, Math.PI * 2), 0);
    const sc = fRng.range(0.75, 1.55);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    flowers.setMatrixAt(placedFlowers, dummy.matrix);
    stems.setMatrixAt(placedFlowers, dummy.matrix);
    centers.setMatrixAt(placedFlowers, dummy.matrix);
    // Natural color patches based on sine cluster coordinates
    const patchIdx = Math.abs(Math.floor(Math.sin(x * 0.18) * 3 + Math.cos(z * 0.18) * 4)) % fPalette.length;
    cTmp.setHex(fRng.chance(0.72) ? fPalette[patchIdx] : fRng.pick(fPalette));
    flowers.setColorAt(placedFlowers, cTmp);
    placedFlowers++;
  }
  flowers.count = stems.count = centers.count = placedFlowers;
  flowers.instanceMatrix.needsUpdate = stems.instanceMatrix.needsUpdate = centers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  group.add(flowers, stems, centers);
  disposables.push(flowers, stems, centers, flowerGeo, flowerMat, stemGeo, stemMat, centerGeo, centerMat);

  // ── 4b. Wooden Country Fences in Emerald Grasslands ───────────────────────
  const fenceWoodMat = new THREE.MeshStandardMaterial({ color: '#7c5333', roughness: 0.9 });
  const fencePostGeo = new THREE.BoxGeometry(0.18, 1.05, 0.18);
  const fenceRailGeo = new THREE.BoxGeometry(2.6, 0.14, 0.12);
  const fenceCoords: Array<[number, number, number]> = [
    [16, 22, 0.55], [18.2, 23.6, 0.55], [20.4, 25.2, 0.55],
    [32, 33, 0.18], [34.5, 33.4, 0.18], [37, 33.8, 0.18],
    [-10, 34, -0.35], [-12.3, 34.8, -0.35], [-14.6, 35.6, -0.35],
  ];
  for (const [fx, fz, frot] of fenceCoords) {
    const fy = groundHeightAt(fx, fz, seed);
    const seg = new THREE.Group();
    seg.position.set(fx, fy, fz);
    seg.rotation.y = frot;
    const p1 = new THREE.Mesh(fencePostGeo, fenceWoodMat);
    p1.position.set(-1.25, 0.5, 0);
    const p2 = new THREE.Mesh(fencePostGeo, fenceWoodMat);
    p2.position.set(1.25, 0.5, 0);
    const rTop = new THREE.Mesh(fenceRailGeo, fenceWoodMat);
    rTop.position.set(0, 0.78, 0);
    const rBot = new THREE.Mesh(fenceRailGeo, fenceWoodMat);
    rBot.position.set(0, 0.42, 0);
    seg.add(p1, p2, rTop, rBot);
    group.add(seg);
  }
  disposables.push(fenceWoodMat, fencePostGeo, fenceRailGeo);

  // ── 4c. Falling Blossom Petals Drifting in the Wind (1 Points draw call) ──
  const petalCount = 120;
  const petalPos = new Float32Array(petalCount * 3);
  for (let i = 0; i < petalCount; i++) {
    petalPos[i * 3] = rng.range(-48, 48);
    petalPos[i * 3 + 1] = rng.range(1, 16);
    petalPos[i * 3 + 2] = rng.range(-48, 48);
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const petalMat = new THREE.PointsMaterial({
    color: '#fbcfe8',
    size: 0.34,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const petals = new THREE.Points(petalGeo, petalMat);
  petals.frustumCulled = false;
  group.add(petals);
  disposables.push(petalGeo, petalMat);

  // ── 5. Interactive Wind-Swept Grass Blades (trampleField uniform!) ────────
  const grassCount = quality.grassCount;
  const bladeGeo = new THREE.PlaneGeometry(0.16, 0.56, 1, 2);
  bladeGeo.translate(0, 0.28, 0);
  // Taper blade tip
  const bPos = bladeGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const y = bPos.getY(i);
    if (y > 0.45) bPos.setX(i, 0);
    else if (y > 0.2) bPos.setX(i, bPos.getX(i) * 0.65);
  }
  bladeGeo.computeVertexNormals();

  const grassUniforms = {
    uWindTime: windUniforms.uWindTime,
    uWindStrength: windUniforms.uWindStrength,
    uTramplers: { value: [new THREE.Vector4(), new THREE.Vector4()] },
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
      void main() {
        vH = clamp(position.y / 0.56, 0.0, 1.0);
        vec3 base = instanceMatrix[3].xyz;
        // Traveling world-space wind gust
        float gust = sin(uWindTime * 2.1 + base.x * 0.24 + base.z * 0.19) * 0.5 + 0.5;
        float sway = (sin(uWindTime * 2.6 + base.x * 0.6) * 0.14 + gust * 0.16) * uWindStrength * 2.1 * vH * vH;
        vec3 localPos = position;
        vec4 worldPos = instanceMatrix * vec4(localPos, 1.0);
        worldPos.x += sway;
        worldPos.z += sway * 0.45;
        // Interactive trampling away from Player & Zuno
        for (int i = 0; i < 2; i++) {
          vec4 tr = uTramplers[i];
          if (tr.w > 0.5) {
            vec2 diff = base.xz - tr.xz;
            float d = length(diff);
            float rad = 1.45;
            if (d < rad && d > 0.001) {
              float push = (1.0 - d / rad) * vH;
              worldPos.xz += (diff / d) * push * 0.55;
              worldPos.y -= push * 0.28;
            }
          }
        }
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.32, 0.65, 0.28);
        #endif
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vH;
      varying vec3 vColor;
      void main() {
        vec3 root = vColor * 0.58;
        vec3 tip = vColor * 1.28 + vec3(0.05, 0.08, 0.0);
        gl_FragColor = vec4(mix(root, tip, vH), 1.0);
      }
    `,
  });

  const grass = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
  grass.frustumCulled = false;
  const gRng = rng.fork();
  let placedGrass = 0;
  for (let i = 0; i < grassCount * 2 && placedGrass < grassCount; i++) {
    const a = gRng.range(0, Math.PI * 2);
    const r = Math.sqrt(gRng.next()) * 78;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (sampleRoadDistance(x, z) < 1.65) continue;
    if (samplePondMask(x, z) > 0.08) continue;
    const y = groundHeightAt(x, z, seed);
    if (y < WATER_LEVEL + 0.1) continue;

    dummy.position.set(x, y - 0.03, z);
    dummy.rotation.set(0, gRng.range(0, Math.PI * 2), 0);
    const sc = gRng.range(0.75, 1.55);
    dummy.scale.set(sc, sc * gRng.range(0.85, 1.35), sc);
    dummy.updateMatrix();
    grass.setMatrixAt(placedGrass, dummy.matrix);
    cTmp.setHSL(gRng.range(0.24, 0.34), gRng.range(0.45, 0.62), gRng.range(0.32, 0.45));
    grass.setColorAt(placedGrass, cTmp);
    placedGrass++;
  }
  grass.count = placedGrass;
  grass.instanceMatrix.needsUpdate = true;
  if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  group.add(grass);
  disposables.push(bladeGeo, grassMat);

  return {
    group,
    update: (elapsed, windMult, playerX, playerY, playerZ, zunoX, zunoY, zunoZ) => {
      windUniforms.uWindTime.value = elapsed;
      windUniforms.uWindStrength.value = 0.22 * windMult;
      trampleBuffer[0] = playerX;
      trampleBuffer[1] = playerY;
      trampleBuffer[2] = playerZ;
      trampleBuffer[3] = 1;
      trampleBuffer[4] = zunoX;
      trampleBuffer[5] = zunoY;
      trampleBuffer[6] = zunoZ;
      trampleBuffer[7] = 1;
      grassUniforms.uTramplers.value[0].set(playerX, playerY, playerZ, 1);
      grassUniforms.uTramplers.value[1].set(zunoX, zunoY, zunoZ, 1);

      // Gently drift falling blossom petals
      const pAttr = petalGeo.getAttribute('position') as THREE.BufferAttribute;
      const pArr = pAttr.array as Float32Array;
      for (let i = 0; i < petalCount; i++) {
        const o = i * 3;
        pArr[o] += Math.sin(elapsed * 0.7 + i) * 0.012 * windMult;
        pArr[o + 1] -= 0.018 * (0.7 + (i % 3) * 0.2);
        if (pArr[o + 1] < 0.2) pArr[o + 1] = 16;
      }
      pAttr.needsUpdate = true;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
