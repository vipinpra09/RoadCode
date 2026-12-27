import * as THREE from 'three';
import { smoothstep } from '../core/characterMath';
import { groundHeightAt, groundNormalAt } from '../core/terrain';
import { WATER_LEVEL, WORLD_LANDMARKS, samplePondMask, sampleRoadDistance } from '../core/worldLayout';

export interface TerrainMeshBundle {
  mesh: THREE.Mesh;
  dispose: () => void;
}

/**
 * High-resolution vertex-colored terrain mesh generated directly from groundHeightAt(x, z).
 * Blends lush meadow greens, golden highland grass, winding dirt/stone paths, sandy pond shores,
 * mossy cliff faces, and mystical purple-tinted turf inside the Secret Garden.
 */
export function createTerrainMesh(seed: number): TerrainMeshBundle {
  const size = 320;
  const segs = 184;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cGrassLow = new THREE.Color('#4f8f45');
  const cGrassHigh = new THREE.Color('#74b34d');
  const cGrassBamboo = new THREE.Color('#4d884b');
  const cSecretTurf = new THREE.Color('#3f7f6c');
  const cPath = new THREE.Color('#c8aa7e');
  const cPathEdge = new THREE.Color('#9c8659');
  const cSand = new THREE.Color('#d9c291');
  const cRock = new THREE.Color('#6f746f');
  const cCliffMoss = new THREE.Color('#526e53');
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z, seed);
    pos.setY(i, y);

    const normal = groundNormalAt(x, z, seed);
    const slope = 1 - normal.y;

    // Base meadow height tint
    const hBlend = smoothstep(0.1, 3.2, y);
    cTmp.copy(cGrassLow).lerp(cGrassHigh, hBlend);

    // Subtle biome tint in Bamboo Forest
    const bambooDist = Math.hypot(x - WORLD_LANDMARKS.pondCenter.x * -1, z - 2);
    const bambooBlend = 1 - smoothstep(8, 22, bambooDist);
    cTmp.lerp(cGrassBamboo, bambooBlend * 0.55);

    // Mystical emerald-teal ground in Secret Garden
    const secretDist = Math.hypot(x - WORLD_LANDMARKS.secretShrine.x, z - WORLD_LANDMARKS.secretShrine.z);
    const secretBlend = 1 - smoothstep(6, 15, secretDist);
    cTmp.lerp(cSecretTurf, secretBlend * 0.65);

    // Winding path SDF color blending
    const roadDist = sampleRoadDistance(x, z);
    const pondMask = samplePondMask(x, z);
    if (roadDist < 2.8 && pondMask < 0.25) {
      const edgeT = 1 - smoothstep(1.2, 2.8, roadDist);
      const coreT = 1 - smoothstep(0.55, 1.55, roadDist);
      cTmp.lerp(cPathEdge, edgeT * 0.65);
      cTmp.lerp(cPath, coreT * 0.9);
    }

    // Sandy pond bed & shoreline
    if (y < WATER_LEVEL + 0.55) {
      const sandT = 1 - smoothstep(WATER_LEVEL - 0.5, WATER_LEVEL + 0.55, y);
      cTmp.lerp(cSand, sandT * 0.88);
    }

    // Rocky slopes, waterfall cliff & snow-dusted alpine peaks
    if (slope > 0.14) {
      const rockT = smoothstep(0.14, 0.36, slope);
      cTmp.lerp(cRock, rockT);
      if (y > 2.0 && slope < 0.32) {
        cTmp.lerp(cCliffMoss, 0.35);
      }
    }
    if (y > 11.5) {
      const snowT = smoothstep(11.5, 19.5, y);
      cTmp.lerp(new THREE.Color('#eef4ff'), snowT * 0.85);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'GardenTerrain';
  mesh.receiveShadow = true;

  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
