import * as THREE from 'three';
import { smoothstep } from '../core/characterMath';
import { SeededRng } from '../core/random';
import { createGroundDetailTexture } from './textures';
import { groundHeightAt, groundNormalAt } from '../core/terrain';
import {
  WATER_LEVEL,
  detectAreaAt,
  samplePondMask,
  sampleRoadDistance,
} from '../core/worldLayout';

export const CHUNK_SIZE = 64;

interface LoadedChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

export interface ChunkManagerBundle {
  group: THREE.Group;
  update: (playerX: number, playerZ: number) => void;
  setViewRadius: (radius: number) => void;
  getLoadedChunkCount: () => number;
  dispose: () => void;
}

/**
 * Seamless chunk-based open-world terrain & biome streaming manager.
 * - Streams 64m × 64m chunks dynamically around the player (inner chunks high-res)
 * - Uses analytic groundHeightAt(x, z) so neighbor boundaries match with zero cracks
 * - Populates regional trees, savannah acacias, enchanted glowing mushrooms & palms
 * - Strictly disposes geometries of unloaded chunks for stable mobile memory
 */
export function createChunkManager(seed: number, initialRadius = 2): ChunkManagerBundle {
  const group = new THREE.Group();
  group.name = 'TerrainChunkManager';

  const groundDetail = createGroundDetailTexture(seed);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: groundDetail,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });

  // Shared prototype geometries/materials for chunk props (zero duplication!)
  const treeTrunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 3.2, 6);
  treeTrunkGeo.translate(0, 1.6, 0);
  const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#6b4931', roughness: 0.92 });
  const treeCrownGeo = new THREE.SphereGeometry(1.75, 9, 6);
  treeCrownGeo.translate(0, 4.0, 0);
  const treeCrownMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });

  const chunks = new Map<string, LoadedChunk>();
  let viewRadius = Math.max(1, Math.min(3, Math.round(initialRadius)));
  let lastCx = Number.NaN;
  let lastCz = Number.NaN;

  const cGrassLow = new THREE.Color('#4f8f45');
  const cGrassHigh = new THREE.Color('#74b34d');
  const cSavannah = new THREE.Color('#b69e4f');
  const cEnchanted = new THREE.Color('#3e5a6b');
  const cIslandSand = new THREE.Color('#e2c991');
  const cPath = new THREE.Color('#c8aa7e');
  const cRock = new THREE.Color('#6f746f');
  const cSnow = new THREE.Color('#eef4ff');
  const cTmp = new THREE.Color();
  const dummy = new THREE.Object3D();

  const buildChunk = (cx: number, cz: number): LoadedChunk => {
    const key = `${cx},${cz}`;
    const cGroup = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];

    const centerX = cx * CHUNK_SIZE;
    const centerZ = cz * CHUNK_SIZE;
    const segs = Math.abs(cx) <= 1 && Math.abs(cz) <= 1 ? 24 : 14;
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;

    for (let i = 0; i < pos.count; i++) {
      const wx = centerX + pos.getX(i);
      const wz = centerZ + pos.getZ(i);
      const wy = groundHeightAt(wx, wz, seed);
      pos.setY(i, wy);
      uv.setXY(i, wx / 5, wz / 5);

      const normal = groundNormalAt(wx, wz, seed);
      const slope = 1 - normal.y;
      const area = detectAreaAt(wx, wz);

      // Base meadow tint
      cTmp.copy(cGrassLow).lerp(cGrassHigh, smoothstep(0.1, 3.6, wy));

      // Regional biome tinting
      if (area.id === 'savannah') {
        cTmp.lerp(cSavannah, 0.72);
      } else if (area.id === 'enchanted') {
        cTmp.lerp(cEnchanted, 0.65);
      } else if (area.id === 'islands' && wy < 2.2) {
        cTmp.lerp(cIslandSand, 0.75);
      }

      // Winding road SDF blend
      const roadDist = sampleRoadDistance(wx, wz);
      const pondMask = samplePondMask(wx, wz);
      if (roadDist < 2.8 && pondMask < 0.2) {
        cTmp.lerp(cPath, (1 - smoothstep(0.8, 2.8, roadDist)) * 0.82);
      }

      // Sandy shorelines
      if (wy < WATER_LEVEL + 0.55) {
        cTmp.lerp(cIslandSand, (1 - smoothstep(WATER_LEVEL - 0.5, WATER_LEVEL + 0.55, wy)) * 0.9);
      }

      // Rocky cliffs & snow-dusted alpine peaks
      if (slope > 0.16) {
        cTmp.lerp(cRock, smoothstep(0.16, 0.38, slope));
      }
      if (wy > 13.5) {
        cTmp.lerp(cSnow, smoothstep(13.5, 24.0, wy) * 0.88);
      }

      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.position.set(centerX, 0, centerZ);
    mesh.receiveShadow = true;
    cGroup.add(mesh);
    disposables.push(geo);

    // Outer chunks get deterministic regional trees so far horizons feel lush!
    const isCoreHub = Math.abs(cx) === 0 && Math.abs(cz) === 0;
    if (!isCoreHub) {
      const cRng = new SeededRng(seed + cx * 73856093 + cz * 19349663);
      const propCount = 12;
      const trunks = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, propCount);
      const crowns = new THREE.InstancedMesh(treeCrownGeo, treeCrownMat, propCount);
      const crownLobes = new THREE.InstancedMesh(treeCrownGeo, treeCrownMat, propCount);
      let placed = 0;

      for (let i = 0; i < propCount * 3 && placed < propCount; i++) {
        const wx = centerX + cRng.range(-CHUNK_SIZE * 0.45, CHUNK_SIZE * 0.45);
        const wz = centerZ + cRng.range(-CHUNK_SIZE * 0.45, CHUNK_SIZE * 0.45);
        if (sampleRoadDistance(wx, wz) < 3.4 || samplePondMask(wx, wz) > 0.08) continue;
        const wy = groundHeightAt(wx, wz, seed);
        if (wy < WATER_LEVEL + 0.3 || wy > 16) continue;

        const area = detectAreaAt(wx, wz);
        const sc = cRng.range(0.9, 1.55);
        dummy.position.set(wx, wy - 0.1, wz);
        dummy.rotation.set(0, cRng.range(0, Math.PI * 2), 0);
        dummy.scale.set(sc, sc * (area.id === 'mountain' ? 1.35 : 1.0), sc);
        dummy.updateMatrix();
        trunks.setMatrixAt(placed, dummy.matrix);
        crowns.setMatrixAt(placed, dummy.matrix);

        if (area.id === 'savannah') cTmp.setHex(0xb49f3a);
        else if (area.id === 'enchanted') cTmp.setHex(cRng.chance(0.5) ? 0xc084fc : 0x2dd4bf);
        else if (area.id === 'bamboo') cTmp.setHex(0x65a30d);
        else if (area.id === 'mountain') cTmp.setHex(0x2f6e49);
        else if (area.id === 'entrance') cTmp.setHex(cRng.chance(0.4) ? 0xf9a8d4 : 0x3f8f47);
        else cTmp.setHex(0x3f8f47);

        crowns.setColorAt(placed, cTmp);
        dummy.position.set(wx + Math.cos(dummy.rotation.y) * sc * 0.65, wy + sc * 0.72, wz + Math.sin(dummy.rotation.y) * sc * 0.65);
        dummy.scale.set(sc * 0.72, sc * 0.68, sc * 0.72);
        dummy.updateMatrix();
        crownLobes.setMatrixAt(placed, dummy.matrix);
        crownLobes.setColorAt(placed, cTmp.clone().offsetHSL(0, 0, 0.035));
        placed++;
      }
      trunks.count = placed;
      crowns.count = crownLobes.count = placed;
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = crownLobes.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      if (crownLobes.instanceColor) crownLobes.instanceColor.needsUpdate = true;
      cGroup.add(trunks, crowns, crownLobes);
      disposables.push(trunks, crowns, crownLobes);
    }

    group.add(cGroup);
    return { key, cx, cz, group: cGroup, disposables };
  };

  const update = (playerX: number, playerZ: number) => {
    const curCx = Math.round(playerX / CHUNK_SIZE);
    const curCz = Math.round(playerZ / CHUNK_SIZE);
    if (curCx === lastCx && curCz === lastCz) return;
    lastCx = curCx;
    lastCz = curCz;

    const needed = new Set<string>();

    for (let dz = -viewRadius; dz <= viewRadius; dz++) {
      for (let dx = -viewRadius; dx <= viewRadius; dx++) {
        const cx = curCx + dx;
        const cz = curCz + dz;
        const key = `${cx},${cz}`;
        needed.add(key);
        if (!chunks.has(key)) {
          chunks.set(key, buildChunk(cx, cz));
        }
      }
    }

    // Dispose chunks that left the streaming window
    for (const [key, ch] of chunks.entries()) {
      if (!needed.has(key)) {
        group.remove(ch.group);
        ch.disposables.forEach((d) => d.dispose());
        chunks.delete(key);
      }
    }
  };

  return {
    group,
    update,
    setViewRadius: (radius) => {
      const next = Math.max(1, Math.min(3, Math.round(radius)));
      if (next !== viewRadius) {
        viewRadius = next;
        lastCx = lastCz = Number.NaN;
      }
    },
    getLoadedChunkCount: () => chunks.size,
    dispose: () => {
      for (const ch of chunks.values()) {
        group.remove(ch.group);
        ch.disposables.forEach((d) => d.dispose());
      }
      chunks.clear();
      terrainMat.dispose();
      groundDetail.dispose();
      treeTrunkGeo.dispose();
      treeTrunkMat.dispose();
      treeCrownGeo.dispose();
      treeCrownMat.dispose();
    },
  };
}
