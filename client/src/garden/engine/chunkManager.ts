import * as THREE from 'three';
import { smoothstep } from '../core/characterMath';
import { SeededRng } from '../core/random';
import { groundHeightAt, groundNormalAt } from '../core/terrain';
import {
  WATER_LEVEL,
  detectAreaAt,
  samplePondMask,
  sampleRoadDistance,
} from '../core/worldLayout';
import {
  DINOSAUR_ISLAND_CENTER,
  ISLAND_LANDMARKS,
  detectIslandSubregionAt,
  sampleDinosaurBridgeHeight,
  sampleDinosaurIslandMask,
  sampleIslandLagoonMask,
  sampleIslandObservationHeight,
} from '../core/dinosaurIsland';
import {
  FROSTBOUND_ISLAND_CENTER,
  FROST_IGLOOS,
  FROST_LANDMARKS,
  detectFrostboundSubregionAt,
  sampleFrostboundBridgeHeight,
  sampleFrostboundIslandMask,
  sampleFrozenLakeMask,
} from '../core/frostboundIsland';
import {
  MONKEY_PARADISE_CENTER,
  sampleMonkeyBridgeHeight,
  sampleMonkeyParadiseMask,
  sampleMonkeyStreamMask,
} from '../core/monkeyParadise';
import {
  buildAcaciaCanopyGeo,
  buildAcaciaTrunkGeo,
  buildBambooSprigClusterGeo,
  buildCurvedBambooCulmGeo,
  buildFernRosetteGeo,
  buildGrassTuftGeo,
  buildLayeredCanopyGeo,
  buildMushroomGeo,
  buildPalmCrownGeo,
  buildPalmTrunkGeo,
  buildPineCanopyGeo,
  buildSculptedRockGeo,
  buildBranchingTreeTrunkGeo,
  buildTaperedTube,
  safeMerge,
  applyVerticalAOColors,
} from './geometryBuilders';
import { createBambooLeafCardTexture, createBarkTexture, createGroundDetailTexture } from './textures';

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
  update: (playerX: number, playerZ: number, elapsed?: number) => void;
  setViewRadius: (radius: number) => void;
  getLoadedChunkCount: () => number;
  dispose: () => void;
}

/**
 * Seamless chunk-based open-world terrain & biome streaming manager.
 * - Uses uniform edge subdivisions so adjacent chunks stitch with zero T-junction cracks
 * - World-space noise & cliff rock strata injected via onBeforeCompile (no tiled blotches)
 * - Distinct region-specific flora & ruins across ALL 10 regions:
 *   Oak/Blossom, Bamboo groves, Umbrella Acacias, Coconut Palms, Alpine Pines,
 *   Ancient Mossy Ruins, and Enchanted Bioluminescent Mushrooms + local grass tufts!
 */
export function createChunkManager(seed: number, initialRadius = 2): ChunkManagerBundle {
  const group = new THREE.Group();
  group.name = 'TerrainChunkManager';

  const groundDetail = createGroundDetailTexture(seed);
  const barkTex = createBarkTexture();
  const bambooLeafTex = createBambooLeafCardTexture();

  const terrainUniforms = {
    uWaterLevel: { value: WATER_LEVEL },
  };
  const terrainMat = new THREE.MeshStandardMaterial({
    map: groundDetail,
    vertexColors: true,
    roughness: 0.93,
    metalness: 0.0,
  });
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterLevel = terrainUniforms.uWaterLevel;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;
      `,
      )
      .replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vec4 tWp = modelMatrix * vec4(transformed, 1.0);
        vTerrainWorldPos = tWp.xyz;
        vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
      `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uWaterLevel;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;

        float tHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float tNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = tHash(i);
          float b = tHash(i + vec2(1.0, 0.0));
          float c = tHash(i + vec2(0.0, 1.0));
          float d = tHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
      `,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        // Multi-scale deterministic world-space breakup kills tiling repetition
        float nMacro = tNoise(vTerrainWorldPos.xz * 0.055);
        float nMed = tNoise(vTerrainWorldPos.xz * 0.22);
        float nMicro = tNoise(vTerrainWorldPos.xz * 0.95);
        float patchVar = (nMacro - 0.5) * 0.16 + (nMed - 0.5) * 0.1 + (nMicro - 0.5) * 0.06;
        diffuseColor.rgb *= (1.0 + patchVar);

        // Stratified rock bands on steep cliffs & alpine peaks (keep volcanic basalt dark & moody!)
        float tSlope = 1.0 - clamp(vTerrainWorldNormal.y, 0.0, 1.0);
        if (tSlope > 0.15) {
          float strata = sin(vTerrainWorldPos.y * 2.6 + nMed * 2.4) * 0.5 + 0.5;
          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          vec3 lightBand = mix(vec3(0.42, 0.45, 0.49), vec3(0.58, 0.61, 0.65), strata);
          vec3 darkBand = mix(vec3(0.18, 0.21, 0.23), vec3(0.30, 0.34, 0.36), strata);
          vec3 bandCol = mix(darkBand, lightBand, smoothstep(0.08, 0.28, lum));
          float rockMask = smoothstep(0.15, 0.34, tSlope);
          diffuseColor.rgb = mix(diffuseColor.rgb, bandCol, rockMask * 0.52);
        }

        // Damp darkened shoreline soil/sand right next to water level
        float dampBand = 1.0 - smoothstep(uWaterLevel - 0.2, uWaterLevel + 0.72, vTerrainWorldPos.y);
        diffuseColor.rgb *= mix(1.0, 0.78, dampBand * 0.65);

        // Subtle warm-cool valley shadow modulation (fake macro ambient occlusion)
        float valleyAO = smoothstep(-0.6, 2.5, vTerrainWorldPos.y);
        diffuseColor.rgb *= mix(0.86, 1.04, valleyAO);
      `,
      );
  };
  terrainMat.customProgramCacheKey = () => 'sanctuary-terrain-blend-v2';

  // Shared prototype geometries & materials across ALL loaded chunks
  const oakTrunkGeo = buildBranchingTreeTrunkGeo(3.4);
  const oakCanopyGeo = buildLayeredCanopyGeo(6);
  const pineCanopyGeo = buildPineCanopyGeo();
  const acaciaTrunkGeo = buildAcaciaTrunkGeo();
  const acaciaCanopyGeo = buildAcaciaCanopyGeo();
  const palmTrunkGeo = buildPalmTrunkGeo();
  const palmCrownGeo = buildPalmCrownGeo();
  const bambooCulmGeo = buildCurvedBambooCulmGeo();
  const bambooLeafGeo = buildBambooSprigClusterGeo();
  const rockGeo = buildSculptedRockGeo(1.7, true);
  const mushroomGeo = buildMushroomGeo();
  const tuftGeo = buildGrassTuftGeo();
  const fernGeo = buildFernRosetteGeo();
  const ruinPillarGeo = new THREE.BoxGeometry(0.95, 3.6, 0.95);
  ruinPillarGeo.translate(0, 1.75, 0);

  // Island-only prehistoric flora prototypes (instanced only on Dinosaur Island chunks)
  const giantFernGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    const trunk = buildTaperedTube(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.1, 0),
        new THREE.Vector3(0.14, 1.4, 0.08),
        new THREE.Vector3(-0.08, 2.8, 0.02),
      ]),
      6, 6, 0.24, 0.14,
    );
    parts.push(trunk);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + (i % 2) * 0.18;
      const len = 2.1 + (i % 2) * 0.55;
      const f = new THREE.PlaneGeometry(0.62, len, 1, 5);
      f.rotateX(-Math.PI / 2);
      f.translate(0, 0, len * 0.5);
      const fp = f.getAttribute('position') as THREE.BufferAttribute;
      for (let k = 0; k < fp.count; k++) {
        const z = fp.getZ(k);
        const t = z / len;
        const arch = Math.sin(t * Math.PI * 0.78) * 0.85 - t * t * 0.68;
        const wid = Math.sin(Math.min(1, t * 1.1) * Math.PI) * 1.25;
        fp.setXYZ(k, fp.getX(k) * wid, arch, z);
      }
      f.rotateY(ang);
      f.translate(-0.08, 2.72, 0.02);
      parts.push(f);
    }
    return applyVerticalAOColors(safeMerge(parts), 0x204a3b, 0x99cc66, 0.0, 3.6);
  })();
  const cycadGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    const bulb = new THREE.SphereGeometry(0.45, 9, 7);
    bulb.scale(1.0, 1.45, 1.0);
    bulb.translate(0, 0.52, 0);
    parts.push(bulb);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const len = 1.45 + (i % 2) * 0.3;
      const f = new THREE.PlaneGeometry(0.32, len, 1, 4);
      f.rotateX(-Math.PI / 2);
      f.translate(0, 0, len * 0.5);
      const fp = f.getAttribute('position') as THREE.BufferAttribute;
      for (let k = 0; k < fp.count; k++) {
        const z = fp.getZ(k);
        const t = z / len;
        fp.setXYZ(k, fp.getX(k) * (1 - t * 0.65), Math.sin(t * Math.PI * 0.82) * 0.58 - t * 0.12, z);
      }
      f.rotateX(-0.28);
      f.rotateY(ang);
      f.translate(0, 0.92, 0);
      parts.push(f);
    }
    return applyVerticalAOColors(safeMerge(parts), 0x3b4d38, 0x78a653, 0.0, 1.8);
  })();
  const fallenLogGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.1, 0.25, 0.12),
      new THREE.Vector3(0, 0.3, -0.08),
      new THREE.Vector3(2.2, 0.24, 0.06),
    ]),
    7, 7, 0.34, 0.22,
  );
  const basaltColGeo = new THREE.CylinderGeometry(0.45, 0.52, 3.2, 6);
  basaltColGeo.translate(0, 1.5, 0);
  const basaltMat = new THREE.MeshStandardMaterial({ color: '#444d52', roughness: 0.92 });
  const prehistMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });

  const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, color: '#8f6e52', roughness: 0.94 });
  const canopyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.0 });
  const palmLeafMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#558e4a',
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const bambooCulmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const bambooLeafMat = new THREE.MeshStandardMaterial({
    map: bambooLeafTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.72,
    color: '#8fd16f',
  });
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const ruinMat = new THREE.MeshStandardMaterial({ color: '#788480', roughness: 0.93 });
  const mushroomGlowMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#c8f8ff',
    emissive: '#38bdf8',
    emissiveIntensity: 1.25,
    roughness: 0.35,
  });
  const tuftMat = new THREE.MeshStandardMaterial({
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const fernMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });

  // Gentle traveling wind on distant canopy clusters
  const chunkWindUniforms = { uWindTime: { value: 0 } };
  canopyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = chunkWindUniforms.uWindTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 cwp = instanceMatrix[3].xz;
        #else
          vec2 cwp = vec2(0.0);
        #endif
        float cSway = clamp((position.y - 2.2) / 3.2, 0.0, 1.0);
        transformed.x += sin(uWindTime * 1.15 + cwp.x * 0.08 + cwp.y * 0.06) * cSway * 0.14;
      `,
      );
  };
  canopyMat.customProgramCacheKey = () => 'sanctuary-chunk-canopy-wind-v2';

  const chunks = new Map<string, LoadedChunk>();
  let viewRadius = Math.max(1, Math.min(3, Math.round(initialRadius)));
  let lastCx = Number.NaN;
  let lastCz = Number.NaN;

  // Sanctuary biome palette colors
  const cGrassLow = new THREE.Color('#477843');
  const cGrassHigh = new THREE.Color('#91b965');
  const cValleyLush = new THREE.Color('#6dad53');
  const cBambooFloor = new THREE.Color('#35613d');
  const cSavannah = new THREE.Color('#c8a758');
  const cSavannahEarth = new THREE.Color('#9d7145');
  const cEnchanted = new THREE.Color('#1c3c3c');
  const cEnchantedMoss = new THREE.Color('#2d5a58');
  const cRuinsFloor = new THREE.Color('#365749');
  const cIslandSand = new THREE.Color('#dfc690');
  const cPath = new THREE.Color('#c7ab82');
  const cPathEdge = new THREE.Color('#8c7f62');
  const cRock = new THREE.Color('#7c858f');
  const cCliffMoss = new THREE.Color('#3f6449');
  const cSnow = new THREE.Color('#e8eff7');
  // Dinosaur Island prehistoric palette
  const cPrehistJungle = new THREE.Color('#204a3b');
  const cPrehistFern = new THREE.Color('#78a653');
  const cFossilStone = new THREE.Color('#777b70');
  const cAmberOchre = new THREE.Color('#c89248');
  const cBasalt = new THREE.Color('#30383e');
  // Frostbound Island — The Ice Age winter palette
  const cFrostSnow = new THREE.Color('#edf4fc');
  const cFrostDrift = new THREE.Color('#c3d8ec');
  const cFrostIce = new THREE.Color('#7fc2e6');
  const cFrostSlate = new THREE.Color('#6a7e94');
  const cFrostPath = new THREE.Color('#a6bbd0');
  // Monkey Paradise tropical rainforest palette
  const cJungleFloor = new THREE.Color('#2d6033');
  const cJungleMoss = new THREE.Color('#4f9440');
  const cJungleSoil = new THREE.Color('#5a4630');
  const cTmp = new THREE.Color();
  const dummy = new THREE.Object3D();

  const buildInstanced = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    matrices: THREE.Matrix4[],
    colors: THREE.Color[] | null,
    castShadow = false,
  ): THREE.InstancedMesh | null => {
    if (matrices.length === 0) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    for (let i = 0; i < matrices.length; i++) {
      mesh.setMatrixAt(i, matrices[i]);
      if (colors && colors[i]) mesh.setColorAt(i, colors[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  };

  const buildChunk = (cx: number, cz: number): LoadedChunk => {
    const key = `${cx},${cz}`;
    const cGroup = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];

    const centerX = cx * CHUNK_SIZE;
    const centerZ = cz * CHUNK_SIZE;
    // Uniform edge subdivision guarantees zero T-junction cracks between neighbor chunks
    const segs = 18;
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
      uv.setXY(i, wx / 12, wz / 12);

      const normal = groundNormalAt(wx, wz, seed);
      const slope = 1 - normal.y;
      const area = detectAreaAt(wx, wz);
      const dinoMask = sampleDinosaurIslandMask(wx, wz, seed);
      const islLagoon = sampleIslandLagoonMask(wx, wz);
      const frostMask = sampleFrostboundIslandMask(wx, wz, seed);
      const frostLake = sampleFrozenLakeMask(wx, wz);
      const monkeyMask = sampleMonkeyParadiseMask(wx, wz, seed);
      const monkeyStream = sampleMonkeyStreamMask(wx, wz);

      // Base rolling meadow color
      cTmp.copy(cGrassLow).lerp(cGrassHigh, smoothstep(0.0, 3.8, wy));

      // Regional Sanctuary art direction tinting
      if (frostMask > 0.08) {
        const fSub = detectFrostboundSubregionAt(wx, wz);
        const driftMix = 0.5 + 0.5 * Math.sin(wx * 0.09 + wz * 0.07);
        cTmp.copy(cFrostSnow).lerp(cFrostDrift, driftMix * 0.42);
        if (frostLake > 0.25) {
          cTmp.lerp(cFrostIce, frostLake * 0.85);
        } else if (fSub.id === 'glacier_mountains' || fSub.id === 'crystal_caverns') {
          cTmp.lerp(cFrostIce, smoothstep(4, 15, wy) * 0.62);
        } else if (fSub.id === 'sabertooth_forest') {
          cTmp.lerp(cFrostSlate, 0.22 + smoothstep(0.1, 0.38, slope) * 0.38);
        } else if (fSub.id === 'yetis_peak') {
          cTmp.lerp(cSnow, 0.65).lerp(cFrostIce, smoothstep(10, 21, wy) * 0.22);
        }
        if (slope > 0.16) {
          cTmp.lerp(cFrostSlate, smoothstep(0.16, 0.38, slope) * 0.72);
        }
      } else if (dinoMask > 0.08) {
        const sub = detectIslandSubregionAt(wx, wz);
        const volcDist = Math.hypot(wx - ISLAND_LANDMARKS.volcanoPeak.x, wz - ISLAND_LANDMARKS.volcanoPeak.z);
        if (volcDist < 31) {
          const vBlend = 1 - smoothstep(14, 31, volcDist);
          const ash = smoothstep(4, 15, wy);
          cTmp.copy(cPrehistJungle).lerp(cBasalt, Math.max(vBlend * 0.94, ash * 0.85));
        } else if (sub.id === 'amber_cove') {
          cTmp.copy(cIslandSand).lerp(cAmberOchre, smoothstep(0.9, 2.8, wy) * 0.55);
        } else if (sub.id === 'prehistoric_jungle') {
          cTmp.copy(cPrehistJungle).lerp(cPrehistFern, 0.35 + 0.25 * Math.sin(wx * 0.14 + wz * 0.1));
        } else if (sub.id === 'sauropod_valley') {
          cTmp.copy(cPrehistFern).lerp(cGrassHigh, 0.42).lerp(cPrehistJungle, smoothstep(0.0, 0.5, slope) * 0.4);
        } else if (sub.id === 'fossil_canyon') {
          const strata = Math.sin(wy * 2.1 + wx * 0.08) * 0.5 + 0.5;
          cTmp.copy(cFossilStone).lerp(cAmberOchre, 0.38 + strata * 0.32);
        } else if (sub.id === 'volcanic_ridge') {
          cTmp.copy(cBasalt).lerp(cFossilStone, 0.16 * (1 - smoothstep(4, 14, wy)));
        } else if (sub.id === 'raptor_forest') {
          cTmp.copy(cPrehistJungle).lerp(cCliffMoss, 0.3);
        } else {
          cTmp.copy(cCliffMoss).lerp(cPrehistFern, 0.32);
        }
        if (wy < WATER_LEVEL + 0.9 && volcDist >= 26) {
          cTmp.lerp(cIslandSand, (1 - smoothstep(WATER_LEVEL - 0.5, WATER_LEVEL + 0.9, wy)) * 0.88);
        }
      } else if (monkeyMask > 0.08) {
        const jVar = 0.5 + 0.5 * Math.sin(wx * 0.1 + wz * 0.08);
        cTmp.copy(cJungleFloor).lerp(cJungleMoss, jVar * 0.65);
        if (monkeyStream > 0.15) {
          cTmp.lerp(cJungleSoil, monkeyStream * 0.72);
        }
        if (slope > 0.18) {
          cTmp.lerp(cCliffMoss, smoothstep(0.18, 0.36, slope) * 0.65);
        }
      } else if (area.id === 'entrance') {
        cTmp.lerp(cValleyLush, 0.35);
      } else if (area.id === 'bamboo') {
        cTmp.lerp(cBambooFloor, 0.62);
      } else if (area.id === 'savannah') {
        const dryMix = smoothstep(-0.2, 1.2, Math.sin(wx * 0.05) + Math.cos(wz * 0.04));
        cTmp.lerp(cSavannah, 0.78).lerp(cSavannahEarth, dryMix * 0.28);
      } else if (area.id === 'enchanted') {
        const glade = Math.sin(wx * 0.09) * Math.cos(wz * 0.08) * 0.5 + 0.5;
        cTmp.lerp(cEnchanted, 0.76).lerp(cEnchantedMoss, glade * 0.35);
      } else if (area.id === 'secret') {
        cTmp.lerp(cRuinsFloor, 0.58);
      } else if (area.id === 'islands' && wy < 2.6) {
        cTmp.lerp(cIslandSand, 0.85 * (1 - smoothstep(1.2, 2.6, wy)));
      } else if (area.id === 'waterfall') {
        cTmp.lerp(cCliffMoss, 0.35);
      }

      // Winding dirt/stone path blending with crisp compacted edge
      const roadDist = sampleRoadDistance(wx, wz);
      const pondMask = Math.max(samplePondMask(wx, wz), islLagoon, frostLake);
      if (roadDist < 2.95 && pondMask < 0.22) {
        const edge = (1 - smoothstep(1.15, 2.95, roadDist)) * 0.62;
        const core = (1 - smoothstep(0.45, 1.65, roadDist)) * 0.88;
        cTmp.lerp(frostMask > 0.2 ? cFrostSlate : dinoMask > 0.2 ? cFossilStone : cPathEdge, edge * (frostMask > 0.2 ? 0.35 : 1.0));
        cTmp.lerp(frostMask > 0.2 ? cFrostPath : dinoMask > 0.2 ? cAmberOchre : cPath, core * (dinoMask > 0.2 || frostMask > 0.2 ? 0.62 : 1.0));
      }

      // Sandy shorelines near water level (icy blue shelves on Frostbound Island)
      if (wy < WATER_LEVEL + 0.62) {
        cTmp.lerp(frostMask > 0.12 ? cFrostIce : cIslandSand, (1 - smoothstep(WATER_LEVEL - 0.5, WATER_LEVEL + 0.62, wy)) * 0.92);
      }

      // Mossy rock cliffs & sunlit snow-capped Misty Mountains (keep Volcano dark basalt!)
      if (slope > 0.14) {
        cTmp.lerp(dinoMask > 0.25 ? cBasalt : cRock, smoothstep(0.14, 0.35, slope));
        if (wy > 1.2 && wy < 10 && slope < 0.28 && area.id !== 'savannah') {
          cTmp.lerp(cCliffMoss, 0.38);
        }
      }
      if (wy > 13.5 && dinoMask < 0.15) {
        cTmp.lerp(cSnow, smoothstep(13.5, 24.5, wy) * 0.86);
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

    // Populate region-specific flora & storytelling landmarks on outer chunks
    const isCoreHub = cx === 0 && cz === 0;
    if (!isCoreHub) {
      const cRng = new SeededRng(seed + cx * 73856093 + cz * 19349663);
      const oakMats: THREE.Matrix4[] = [];
      const oakColors: THREE.Color[] = [];
      const pineMats: THREE.Matrix4[] = [];
      const pineColors: THREE.Color[] = [];
      const acaciaMats: THREE.Matrix4[] = [];
      const acaciaColors: THREE.Color[] = [];
      const palmMats: THREE.Matrix4[] = [];
      const bambooMats: THREE.Matrix4[] = [];
      const bambooLeafMats: THREE.Matrix4[] = [];
      const bambooColors: THREE.Color[] = [];
      const rockMats: THREE.Matrix4[] = [];
      const mushMats: THREE.Matrix4[] = [];
      const mushColors: THREE.Color[] = [];
      const ruinMats: THREE.Matrix4[] = [];
      const fernMats: THREE.Matrix4[] = [];
      const tuftMats: THREE.Matrix4[] = [];
      const tuftColors: THREE.Color[] = [];
      const giantFernMats: THREE.Matrix4[] = [];
      const cycadMats: THREE.Matrix4[] = [];
      const logMats: THREE.Matrix4[] = [];
      const basaltMats: THREE.Matrix4[] = [];

      const nearDinoIsland =
        Math.hypot(centerX - DINOSAUR_ISLAND_CENTER.x, centerZ - DINOSAUR_ISLAND_CENTER.z) < 110;
      const nearFrostIsland =
        Math.hypot(centerX - FROSTBOUND_ISLAND_CENTER.x, centerZ - FROSTBOUND_ISLAND_CENTER.z) < 105;
      const nearMonkeyParadise =
        Math.hypot(centerX - MONKEY_PARADISE_CENTER.x, centerZ - MONKEY_PARADISE_CENTER.z) < 92;
      const isClearOfFrostStructures = (wx: number, wz: number): boolean => {
        // Keep clear arrival corridor from ferry dock into Frosthaven Village
        if (Math.abs(wx - -4) < 10.5 && wz > 143 && wz < 170) return false;
        if (Math.hypot(wx - FROST_LANDMARKS.islandLanding.x, wz - FROST_LANDMARKS.islandLanding.z) < 9.0) return false;
        if (Math.hypot(wx - FROST_LANDMARKS.villageCampfire.x, wz - FROST_LANDMARKS.villageCampfire.z) < 6.5) return false;
        if (Math.hypot(wx - FROST_LANDMARKS.cavernEntrance.x, wz - FROST_LANDMARKS.cavernEntrance.z) < 9.5) return false;
        if (Math.hypot(wx - FROST_LANDMARKS.cavernInterior.x, wz - FROST_LANDMARKS.cavernInterior.z) < 9.5) return false;
        if (Math.hypot(wx - FROST_LANDMARKS.yetiPeak.x, wz - FROST_LANDMARKS.yetiPeak.z) < 9.0) return false;
        if (Math.hypot(wx - FROST_LANDMARKS.mammothOverlook.x, wz - FROST_LANDMARKS.mammothOverlook.z) < 9.5) return false;
        if (sampleFrostboundBridgeHeight(wx, wz) !== null) return false;
        if (Math.hypot(wx - FROST_LANDMARKS.bridgeStart.x, wz - FROST_LANDMARKS.bridgeStart.z) < 5.5) return false;
        if (Math.hypot(wx - FROST_LANDMARKS.bridgeEnd.x, wz - FROST_LANDMARKS.bridgeEnd.z) < 5.5) return false;
        // Keep north vista to Frozen Crystal Lake & frozen waterfall crisp and open
        if (wx > 8 && wx < 28 && wz > 200 && wz < 224) return false;
        if (sampleFrozenLakeMask(wx, wz) > 0.08) return false;
        for (const ig of FROST_IGLOOS) {
          if (Math.hypot(wx - ig.x, wz - ig.z) < ig.radius + 3.6) return false;
        }
        return true;
      };
      const isClearOfIslandStructures = (wx: number, wz: number): boolean => {
        if (Math.hypot(wx - ISLAND_LANDMARKS.islandLanding.x, wz - ISLAND_LANDMARKS.islandLanding.z) < 6.5) return false;
        if (Math.hypot(wx - ISLAND_LANDMARKS.observationDeck.x, wz - ISLAND_LANDMARKS.observationDeck.z) < 7.0) return false;
        if (Math.hypot(wx - ISLAND_LANDMARKS.fossilSkeleton.x, wz - ISLAND_LANDMARKS.fossilSkeleton.z) < 9.0) return false;
        if (Math.hypot(wx - ISLAND_LANDMARKS.volcanoPeak.x, wz - ISLAND_LANDMARKS.volcanoPeak.z) < 9.0) return false;
        if (Math.hypot(wx - ISLAND_LANDMARKS.raptorLookout.x, wz - ISLAND_LANDMARKS.raptorLookout.z) < 5.5) return false;
        if (Math.hypot(wx - ISLAND_LANDMARKS.crystalCave.x, wz - ISLAND_LANDMARKS.crystalCave.z) < 5.5) return false;
        if (sampleIslandObservationHeight(wx, wz) !== null) return false;
        if (sampleDinosaurBridgeHeight(wx, wz) !== null) return false;
        if (Math.hypot(wx - ISLAND_LANDMARKS.bridgeStart.x, wz - ISLAND_LANDMARKS.bridgeStart.z) < 5.5) return false;
        if (Math.hypot(wx - ISLAND_LANDMARKS.bridgeEnd.x, wz - ISLAND_LANDMARKS.bridgeEnd.z) < 5.5) return false;
        return true;
      };

      const treeTargets = 12;
      for (let i = 0; i < treeTargets * 4 && (oakMats.length + pineMats.length + acaciaMats.length + palmMats.length + bambooMats.length) < 28; i++) {
        const wx = centerX + cRng.range(-CHUNK_SIZE * 0.46, CHUNK_SIZE * 0.46);
        const wz = centerZ + cRng.range(-CHUNK_SIZE * 0.46, CHUNK_SIZE * 0.46);
        if (sampleRoadDistance(wx, wz) < 3.6 || samplePondMask(wx, wz) > 0.08 || sampleIslandLagoonMask(wx, wz) > 0.08) continue;
        const wy = groundHeightAt(wx, wz, seed);
        if (wy < WATER_LEVEL + 0.25 || wy > 20) continue;

        const dinoMaskHere = nearDinoIsland ? sampleDinosaurIslandMask(wx, wz, seed) : 0;
        const frostMaskHere = nearFrostIsland ? sampleFrostboundIslandMask(wx, wz, seed) : 0;
        const monkeyMaskHere = nearMonkeyParadise ? sampleMonkeyParadiseMask(wx, wz, seed) : 0;
        if (monkeyMaskHere > 0.18) {
          // Leave Monkey Paradise interior clear for lazy-loaded banana & papaya trees
          continue;
        }
        if (frostMaskHere > 0.14) {
          if (!isClearOfFrostStructures(wx, wz)) continue;
          const fSub = detectFrostboundSubregionAt(wx, wz);
          const sc = cRng.range(0.9, 1.48);
          const rotY = cRng.range(0, Math.PI * 2);
          if ((fSub.id === 'sabertooth_forest' || fSub.id === 'frosthaven_village' || fSub.id === 'frozen_crystal_lake') && pineMats.length < 18) {
            dummy.position.set(wx, wy - 0.14, wz);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(sc * 0.95, sc * cRng.range(1.1, 1.55), sc * 0.95);
            dummy.updateMatrix();
            pineMats.push(dummy.matrix.clone());
            pineColors.push(new THREE.Color(cRng.chance(0.48) ? '#e8f4fc' : cRng.chance(0.5) ? '#98c4d8' : '#6ea2b5'));
          } else if (fSub.id === 'mammoth_valley' && Math.hypot(wx + 28, wz - 196) > 16 && pineMats.length < 10) {
            dummy.position.set(wx, wy - 0.14, wz);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(sc * 0.9, sc * 1.15, sc * 0.9);
            dummy.updateMatrix();
            pineMats.push(dummy.matrix.clone());
            pineColors.push(new THREE.Color('#9bc2d4'));
          }
          continue;
        }
        if (dinoMaskHere > 0.14) {
          if (!isClearOfIslandStructures(wx, wz)) continue;
          const sub = detectIslandSubregionAt(wx, wz);
          const sc = cRng.range(0.95, 1.55);
          const rotY = cRng.range(0, Math.PI * 2);
          if (sub.id === 'amber_cove' && palmMats.length < 6) {
            dummy.position.set(wx, wy - 0.1, wz);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.setScalar(sc * 0.92);
            dummy.updateMatrix();
            palmMats.push(dummy.matrix.clone());
          } else if ((sub.id === 'prehistoric_jungle' || sub.id === 'raptor_forest') && pineMats.length < 13) {
            // Towering ancient conifers framing jungle & raptor canopy
            dummy.position.set(wx, wy - 0.16, wz);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(sc * 1.15, sc * cRng.range(1.25, 1.75), sc * 1.15);
            dummy.updateMatrix();
            pineMats.push(dummy.matrix.clone());
            pineColors.push(new THREE.Color(sub.id === 'raptor_forest' ? '#1e4638' : '#2d6346'));
          } else if (sub.id === 'sauropod_valley' && oakMats.length < 5 && Math.hypot(wx + 196, wz + 138) > 13.5) {
            // Edge trees only — keep central sauropod bowl open & cinematic!
            dummy.position.set(wx, wy - 0.12, wz);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(sc * 1.35, sc * 1.45, sc * 1.35);
            dummy.updateMatrix();
            oakMats.push(dummy.matrix.clone());
            oakColors.push(new THREE.Color(cRng.chance(0.5) ? '#3f7644' : '#58904a'));
          } else if (sub.id === 'waterfall_lagoon' && oakMats.length < 7) {
            dummy.position.set(wx, wy - 0.12, wz);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.setScalar(sc * 1.05);
            dummy.updateMatrix();
            oakMats.push(dummy.matrix.clone());
            oakColors.push(new THREE.Color('#2d6b4e'));
          }
          continue;
        }

        const area = detectAreaAt(wx, wz);
        const sc = cRng.range(0.88, 1.52);
        const rotY = cRng.range(0, Math.PI * 2);

        if (area.id === 'savannah' && acaciaMats.length < 7) {
          dummy.position.set(wx, wy - 0.1, wz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.setScalar(sc * 1.1);
          dummy.updateMatrix();
          acaciaMats.push(dummy.matrix.clone());
          acaciaColors.push(new THREE.Color(cRng.chance(0.5) ? '#8a9a4a' : '#a89643'));
        } else if (area.id === 'islands' && palmMats.length < 10) {
          dummy.position.set(wx, wy - 0.08, wz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.setScalar(sc * 0.95);
          dummy.updateMatrix();
          palmMats.push(dummy.matrix.clone());
        } else if (area.id === 'bamboo' && bambooMats.length < 22) {
          const h = cRng.range(6.4, 10.8);
          dummy.position.set(wx, wy - 0.1, wz);
          dummy.rotation.set(cRng.range(-0.08, 0.08), rotY, cRng.range(-0.08, 0.08));
          dummy.scale.set(1.0, h, 1.0);
          dummy.updateMatrix();
          bambooMats.push(dummy.matrix.clone());
          bambooColors.push(new THREE.Color(cRng.chance(0.4) ? '#6dad53' : cRng.chance(0.5) ? '#559643' : '#7bbd5c'));
          // Feathery sprig clusters on top half
          dummy.position.set(wx + Math.cos(rotY) * 0.35, wy + h * 0.86, wz - Math.sin(rotY) * 0.35);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.setScalar(cRng.range(1.15, 1.65));
          dummy.updateMatrix();
          bambooLeafMats.push(dummy.matrix.clone());
        } else if (area.id === 'mountain' && pineMats.length < 12) {
          dummy.position.set(wx, wy - 0.14, wz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(sc * 0.95, sc * cRng.range(1.05, 1.4), sc * 0.95);
          dummy.updateMatrix();
          pineMats.push(dummy.matrix.clone());
          pineColors.push(new THREE.Color(cRng.chance(0.5) ? '#234f42' : '#2e6350'));
        } else if (oakMats.length < 11) {
          // Keep steep outer rim mountains clean of floating cherry blossoms!
          const distFromOrigin = Math.hypot(wx, wz);
          const slopeHere = 1 - groundNormalAt(wx, wz, seed).y;
          if (distFromOrigin > 235 && slopeHere > 0.16) continue;
          if (distFromOrigin > 235) {
            if (pineMats.length < 8) {
              dummy.position.set(wx, wy - 0.28, wz);
              dummy.rotation.set(0, rotY, 0);
              dummy.scale.set(sc * 1.0, sc * cRng.range(1.1, 1.45), sc * 1.0);
              dummy.updateMatrix();
              pineMats.push(dummy.matrix.clone());
              pineColors.push(new THREE.Color(cRng.chance(0.5) ? '#274f42' : '#355f4e'));
            }
            continue;
          }
          dummy.position.set(wx, wy - 0.12, wz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          oakMats.push(dummy.matrix.clone());
          if (area.id === 'enchanted') {
            oakColors.push(new THREE.Color(cRng.chance(0.46) ? '#2f726e' : cRng.chance(0.55) ? '#635aa6' : '#3a847e'));
          } else if (area.id === 'entrance' && distFromOrigin < 44 && cRng.chance(0.45)) {
            oakColors.push(new THREE.Color('#efa8ba'));
          } else if (area.id === 'secret') {
            oakColors.push(new THREE.Color(cRng.chance(0.45) ? '#2a5a4d' : '#7b74ad'));
          } else {
            oakColors.push(new THREE.Color(cRng.chance(0.45) ? '#4f8c4a' : '#65a352'));
          }
        }
      }

      // Outer boulders, enchanted glowing mushrooms, ancient mossy ruin pillars & regional grass tufts
      const chunkArea = detectAreaAt(centerX, centerZ);
      const rockCount = chunkArea.id === 'mountain' || chunkArea.id === 'waterfall' ? 9 : 4;
      for (let i = 0; i < rockCount * 2 && rockMats.length < rockCount; i++) {
        const wx = centerX + cRng.range(-CHUNK_SIZE * 0.44, CHUNK_SIZE * 0.44);
        const wz = centerZ + cRng.range(-CHUNK_SIZE * 0.44, CHUNK_SIZE * 0.44);
        if (sampleRoadDistance(wx, wz) < 3.4) continue;
        if (nearFrostIsland && sampleFrostboundIslandMask(wx, wz, seed) > 0.14 && !isClearOfFrostStructures(wx, wz)) continue;
        const wy = groundHeightAt(wx, wz, seed);
        if (wy < WATER_LEVEL + 0.1) continue;
        dummy.position.set(wx, wy - 0.06, wz);
        dummy.rotation.set(cRng.range(-0.1, 0.1), cRng.range(0, Math.PI * 2), cRng.range(-0.1, 0.1));
        dummy.scale.set(cRng.range(0.7, 1.9), cRng.range(0.45, 1.25), cRng.range(0.7, 1.8));
        dummy.updateMatrix();
        rockMats.push(dummy.matrix.clone());
      }

      if (chunkArea.id === 'enchanted' || chunkArea.id === 'secret') {
        for (let i = 0; i < 18; i++) {
          const wx = centerX + cRng.range(-CHUNK_SIZE * 0.42, CHUNK_SIZE * 0.42);
          const wz = centerZ + cRng.range(-CHUNK_SIZE * 0.42, CHUNK_SIZE * 0.42);
          const rd = sampleRoadDistance(wx, wz);
          if (rd < 1.8) continue;
          const wy = groundHeightAt(wx, wz, seed);
          if (wy < WATER_LEVEL + 0.15) continue;
          dummy.position.set(wx, wy - 0.02, wz);
          dummy.rotation.set(cRng.range(-0.08, 0.08), cRng.range(0, Math.PI * 2), cRng.range(-0.08, 0.08));
          dummy.scale.setScalar(cRng.range(0.85, 2.1));
          dummy.updateMatrix();
          mushMats.push(dummy.matrix.clone());
          mushColors.push(new THREE.Color(cRng.chance(0.55) ? '#58bfc2' : '#c4a8f0'));
        }
      }

      if (chunkArea.id === 'secret') {
        for (let i = 0; i < 4; i++) {
          const wx = centerX + cRng.range(-CHUNK_SIZE * 0.36, CHUNK_SIZE * 0.36);
          const wz = centerZ + cRng.range(-CHUNK_SIZE * 0.36, CHUNK_SIZE * 0.36);
          if (sampleRoadDistance(wx, wz) < 4.5) continue;
          const wy = groundHeightAt(wx, wz, seed);
          if (wy < WATER_LEVEL + 0.3) continue;
          dummy.position.set(wx, wy - 0.15, wz);
          dummy.rotation.set(cRng.range(-0.14, 0.14), cRng.range(0, Math.PI * 2), cRng.range(-0.12, 0.12));
          dummy.scale.set(cRng.range(0.9, 1.3), cRng.range(0.65, 1.35), cRng.range(0.9, 1.3));
          dummy.updateMatrix();
          ruinMats.push(dummy.matrix.clone());
        }
      }

      // Outer grass & fern clusters so outer regions (Enchanted Forest, Savannah, Islands) feel lush!
      if (nearDinoIsland) {
        // Prehistoric giant ferns, cycads, mossy fallen logs & volcanic basalt columns ONLY on island chunks
        for (let i = 0; i < 24; i++) {
          const wx = centerX + cRng.range(-CHUNK_SIZE * 0.46, CHUNK_SIZE * 0.46);
          const wz = centerZ + cRng.range(-CHUNK_SIZE * 0.46, CHUNK_SIZE * 0.46);
          if (sampleDinosaurIslandMask(wx, wz, seed) < 0.22) continue;
          if (sampleRoadDistance(wx, wz) < 3.2 || sampleIslandLagoonMask(wx, wz) > 0.08) continue;
          if (!isClearOfIslandStructures(wx, wz)) continue;
          const wy = groundHeightAt(wx, wz, seed);
          if (wy < WATER_LEVEL + 0.25 || wy > 16) continue;
          const sub = detectIslandSubregionAt(wx, wz);
          if (sub.id === 'volcanic_ridge') {
            dummy.position.set(wx, wy - 0.15, wz);
            dummy.rotation.set(cRng.range(-0.1, 0.1), cRng.range(0, Math.PI * 2), cRng.range(-0.1, 0.1));
            dummy.scale.set(cRng.range(0.75, 1.4), cRng.range(0.85, 2.2), cRng.range(0.75, 1.4));
            dummy.updateMatrix();
            basaltMats.push(dummy.matrix.clone());
          } else if (sub.id === 'prehistoric_jungle' || sub.id === 'raptor_forest' || sub.id === 'waterfall_lagoon') {
            dummy.position.set(wx, wy - 0.08, wz);
            dummy.rotation.set(0, cRng.range(0, Math.PI * 2), 0);
            if (cRng.chance(0.56)) {
              dummy.scale.setScalar(cRng.range(0.85, 1.45));
              dummy.updateMatrix();
              giantFernMats.push(dummy.matrix.clone());
            } else {
              dummy.scale.setScalar(cRng.range(0.85, 1.35));
              dummy.updateMatrix();
              cycadMats.push(dummy.matrix.clone());
            }
          } else if (sub.id === 'sauropod_valley' && Math.hypot(wx + 196, wz + 138) > 10) {
            dummy.position.set(wx, wy - 0.06, wz);
            dummy.rotation.set(0, cRng.range(0, Math.PI * 2), 0);
            dummy.scale.setScalar(cRng.range(0.75, 1.2));
            dummy.updateMatrix();
            cycadMats.push(dummy.matrix.clone());
          }
        }
        // Fallen mossy logs inside jungle/raptor forest
        for (let i = 0; i < 4; i++) {
          const wx = centerX + cRng.range(-CHUNK_SIZE * 0.4, CHUNK_SIZE * 0.4);
          const wz = centerZ + cRng.range(-CHUNK_SIZE * 0.4, CHUNK_SIZE * 0.4);
          if (sampleDinosaurIslandMask(wx, wz, seed) < 0.35 || sampleRoadDistance(wx, wz) < 4.0) continue;
          if (!isClearOfIslandStructures(wx, wz)) continue;
          const sub = detectIslandSubregionAt(wx, wz);
          if (sub.id !== 'prehistoric_jungle' && sub.id !== 'raptor_forest') continue;
          const wy = groundHeightAt(wx, wz, seed);
          dummy.position.set(wx, wy - 0.05, wz);
          dummy.rotation.set(0, cRng.range(0, Math.PI * 2), 0);
          dummy.scale.setScalar(cRng.range(0.85, 1.25));
          dummy.updateMatrix();
          logMats.push(dummy.matrix.clone());
        }
      }

      const farFromOrigin = Math.hypot(centerX, centerZ) > 64;
      if (farFromOrigin) {
        const tuftCount = chunkArea.id === 'enchanted' ? 62 : nearDinoIsland ? 52 : nearFrostIsland ? 24 : 36;
        for (let i = 0; i < tuftCount; i++) {
          const wx = centerX + cRng.range(-CHUNK_SIZE * 0.45, CHUNK_SIZE * 0.45);
          const wz = centerZ + cRng.range(-CHUNK_SIZE * 0.45, CHUNK_SIZE * 0.45);
          if (sampleRoadDistance(wx, wz) < 2.0 || samplePondMask(wx, wz) > 0.08 || sampleIslandLagoonMask(wx, wz) > 0.08 || sampleFrozenLakeMask(wx, wz) > 0.08 || sampleMonkeyStreamMask(wx, wz) > 0.08) continue;
          const wy = groundHeightAt(wx, wz, seed);
          if (wy < WATER_LEVEL + 0.12 || wy > 13.5) continue;
          const isFrost = nearFrostIsland && sampleFrostboundIslandMask(wx, wz, seed) > 0.18;
          if (isFrost && (!isClearOfFrostStructures(wx, wz) || 1 - groundNormalAt(wx, wz, seed).y > 0.18)) continue;
          const isDino = nearDinoIsland && sampleDinosaurIslandMask(wx, wz, seed) > 0.18;
          if (isDino && sampleIslandObservationHeight(wx, wz) !== null) continue;
          if (sampleDinosaurBridgeHeight(wx, wz) !== null) continue;
          if (sampleFrostboundBridgeHeight(wx, wz) !== null) continue;
          if (sampleMonkeyBridgeHeight(wx, wz) !== null) continue;
          dummy.position.set(wx, wy - 0.03, wz);
          dummy.rotation.set(0, cRng.range(0, Math.PI * 2), 0);
          dummy.scale.setScalar(cRng.range(1.15, isDino ? 2.25 : 2.05));
          dummy.updateMatrix();
          tuftMats.push(dummy.matrix.clone());
          if (isFrost) tuftColors.push(new THREE.Color(cRng.chance(0.5) ? '#dceaf6' : '#8fb0cc'));
          else if (isDino) tuftColors.push(new THREE.Color(cRng.chance(0.5) ? '#78a653' : '#3d7448'));
          else if (chunkArea.id === 'savannah') tuftColors.push(new THREE.Color(cRng.chance(0.5) ? '#d1b35f' : '#b89444'));
          else if (chunkArea.id === 'enchanted') tuftColors.push(new THREE.Color(cRng.chance(0.5) ? '#3f8a85' : '#316a61'));
          else if (chunkArea.id === 'islands') tuftColors.push(new THREE.Color('#69a354'));
          else tuftColors.push(new THREE.Color(cRng.chance(0.5) ? '#5b9449' : '#7ba655'));
        }
        if (chunkArea.id === 'enchanted' || chunkArea.id === 'bamboo' || chunkArea.id === 'secret' || nearDinoIsland) {
          const fCount = nearDinoIsland ? 24 : chunkArea.id === 'enchanted' ? 22 : 12;
          for (let i = 0; i < fCount; i++) {
            const wx = centerX + cRng.range(-CHUNK_SIZE * 0.42, CHUNK_SIZE * 0.42);
            const wz = centerZ + cRng.range(-CHUNK_SIZE * 0.42, CHUNK_SIZE * 0.42);
            if (sampleRoadDistance(wx, wz) < 2.4 || sampleIslandLagoonMask(wx, wz) > 0.08) continue;
            const wy = groundHeightAt(wx, wz, seed);
            if (wy < WATER_LEVEL + 0.15) continue;
            dummy.position.set(wx, wy - 0.02, wz);
            dummy.rotation.set(0, cRng.range(0, Math.PI * 2), 0);
            dummy.scale.setScalar(cRng.range(1.0, nearDinoIsland ? 2.1 : 1.8));
            dummy.updateMatrix();
            fernMats.push(dummy.matrix.clone());
          }
        }
      }

      const addInst = (m: THREE.InstancedMesh | null) => {
        if (!m) return;
        cGroup.add(m);
        disposables.push(m);
      };
      addInst(buildInstanced(oakTrunkGeo, barkMat, oakMats, null));
      addInst(buildInstanced(oakCanopyGeo, canopyMat, oakMats, oakColors));
      addInst(buildInstanced(oakTrunkGeo, barkMat, pineMats, null));
      addInst(buildInstanced(pineCanopyGeo, canopyMat, pineMats, pineColors));
      addInst(buildInstanced(acaciaTrunkGeo, barkMat, acaciaMats, null));
      addInst(buildInstanced(acaciaCanopyGeo, canopyMat, acaciaMats, acaciaColors));
      addInst(buildInstanced(palmTrunkGeo, barkMat, palmMats, null));
      addInst(buildInstanced(palmCrownGeo, palmLeafMat, palmMats, null));
      addInst(buildInstanced(bambooCulmGeo, bambooCulmMat, bambooMats, bambooColors));
      addInst(buildInstanced(bambooLeafGeo, bambooLeafMat, bambooLeafMats, null));
      addInst(buildInstanced(rockGeo, rockMat, rockMats, null));
      addInst(buildInstanced(mushroomGeo, mushroomGlowMat, mushMats, mushColors));
      addInst(buildInstanced(ruinPillarGeo, ruinMat, ruinMats, null));
      addInst(buildInstanced(tuftGeo, tuftMat, tuftMats, tuftColors));
      addInst(buildInstanced(fernGeo, fernMat, fernMats, null));
      addInst(buildInstanced(giantFernGeo, prehistMat, giantFernMats, null));
      addInst(buildInstanced(cycadGeo, prehistMat, cycadMats, null));
      addInst(buildInstanced(fallenLogGeo, barkMat, logMats, null));
      addInst(buildInstanced(basaltColGeo, basaltMat, basaltMats, null));
    }

    group.add(cGroup);
    return { key, cx, cz, group: cGroup, disposables };
  };

  const update = (playerX: number, playerZ: number, elapsed = 0) => {
    chunkWindUniforms.uWindTime.value = elapsed;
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
      barkTex.dispose();
      bambooLeafTex.dispose();
      barkMat.dispose();
      canopyMat.dispose();
      palmLeafMat.dispose();
      bambooCulmMat.dispose();
      bambooLeafMat.dispose();
      rockMat.dispose();
      ruinMat.dispose();
      mushroomGlowMat.dispose();
      tuftMat.dispose();
      fernMat.dispose();
      oakTrunkGeo.dispose();
      oakCanopyGeo.dispose();
      pineCanopyGeo.dispose();
      acaciaTrunkGeo.dispose();
      acaciaCanopyGeo.dispose();
      palmTrunkGeo.dispose();
      palmCrownGeo.dispose();
      bambooCulmGeo.dispose();
      bambooLeafGeo.dispose();
      rockGeo.dispose();
      mushroomGeo.dispose();
      tuftGeo.dispose();
      fernGeo.dispose();
      ruinPillarGeo.dispose();
      giantFernGeo.dispose();
      cycadGeo.dispose();
      fallenLogGeo.dispose();
      basaltColGeo.dispose();
      basaltMat.dispose();
      prehistMat.dispose();
    },
  };
}
