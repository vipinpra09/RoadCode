import * as THREE from 'three';
import type { WorldPalette } from '../core/palette';
import { WATER_LEVEL, WORLD_LANDMARKS } from '../core/worldLayout';
import { DINOSAUR_ISLAND_CENTER, ISLAND_LANDMARKS } from '../core/dinosaurIsland';
import { DEFAULT_WORLD_SEED, groundHeightAt } from '../core/terrain';
import { buildSculptedRockGeo } from './geometryBuilders';
import { createMistPuffTexture } from './textures';

export interface WaterAndWaterfallBundle {
  group: THREE.Group;
  applyPalette: (palette: WorldPalette, fogMultiplier?: number, fogScale?: number) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
}

/**
 * Enchanted Bamboo Sanctuary water & waterfall system (ZERO extra render targets!):
 * - Organic shoreline-aware turquoise pond shader with dual scrolling ripples,
 *   concentric waterfall impact rings, Fresnel sky reflection, sun glint & distance fog
 * - Hidden Islands coastal lagoon water plane sharing the same lightweight shader
 * - Dramatic sculpted mossy stone waterfall gorge & completely unobstructed curved cascade
 * - Soft billowing mist clouds, plunge-pool foam collar, and lily pads with lotus blossoms
 */
export function createWaterAndWaterfall(seed = DEFAULT_WORLD_SEED): WaterAndWaterfallBundle {
  const group = new THREE.Group();
  group.name = 'WaterAndWaterfall';
  const disposables: Array<{ dispose: () => void }> = [];

  const waterUniforms = {
    uTime: { value: 0 },
    uShallow: { value: new THREE.Color('#58bfc2') },
    uDeep: { value: new THREE.Color('#185f73') },
    uFoam: { value: new THREE.Color('#ecfbff') },
    uSky: { value: new THREE.Color('#f2e7d3') },
    uSunDir: { value: new THREE.Vector3(0.6, 0.5, 0.5).normalize() },
    uSunColor: { value: new THREE.Color('#ffe1ad') },
    uFogColor: { value: new THREE.Color('#dce8e0') },
    uFogDensity: { value: 0.0044 },
    uImpactPos: { value: new THREE.Vector2(-24.2, -4.5) },
  };

  const makeWaterMat = (isLagoon: boolean) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...waterUniforms,
        uIsLagoon: { value: isLagoon ? 1.0 : 0.0 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uIsLagoon;
        varying vec2 vUv;
        varying float vWave;
        varying vec3 vWorld;
        varying float vFogDepth;
        void main() {
          vUv = uv;
          vec3 p = position;
          float amp = uIsLagoon > 0.5 ? 0.075 : 0.032;
          float w1 = sin(p.x * 0.72 + uTime * 1.4) * amp;
          float w2 = cos(p.z * 0.94 - uTime * 1.15) * amp * 0.85;
          p.y += w1 + w2;
          vWave = (w1 + w2) * 12.0;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorld = wp.xyz;
          vec4 mv = viewMatrix * wp;
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uShallow;
        uniform vec3 uDeep;
        uniform vec3 uFoam;
        uniform vec3 uSky;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform vec2 uImpactPos;
        uniform float uIsLagoon;
        varying vec2 vUv;
        varying float vWave;
        varying vec3 vWorld;
        varying float vFogDepth;
        void main() {
          vec2 c = (vUv - 0.5) * 2.0;
          // Organic bean wobble matching samplePondMask() shoreline
          float ang = atan(c.y, c.x);
          float wobble = uIsLagoon > 0.5 ? 0.05 * sin(ang * 4.0) : 0.08 * sin(ang * 3.0 + 0.7);
          float radial = length(c) + wobble;

          vec3 col = mix(uDeep, uShallow, smoothstep(0.28, 0.92, radial));

          // Animated dual-layer normal-like wave caustics (organic warped streaks on sea straits!)
          float n1 = sin(vWorld.x * 1.4 + uTime * 1.8 + sin(vWorld.z * 0.9) * 1.1) * 0.5 + 0.5;
          float n2 = cos(vWorld.z * 1.6 - uTime * 1.45 + cos(vWorld.x * 0.8) * 1.1) * 0.5 + 0.5;
          if (uIsLagoon > 0.5) {
            float warp = sin(vWorld.x * 0.18 + vWorld.z * 0.14 + uTime * 0.55) * 1.8;
            float streak1 = sin((vWorld.x * 0.42 - vWorld.z * 0.36) + warp + uTime * 0.95) * 0.5 + 0.5;
            float streak2 = sin((vWorld.x * 0.25 + vWorld.z * 0.52) - warp * 0.65 - uTime * 0.7) * 0.5 + 0.5;
            float ripple = smoothstep(0.74, 0.97, streak1 * 0.62 + streak2 * 0.38);
            col = mix(col, uFoam, ripple * 0.16);
          } else {
            float caustic = smoothstep(0.76, 0.98, n1 * n2);
            col = mix(col, uFoam, caustic * 0.28);
          }

          // Expanding concentric ripple rings from waterfall plunge pool
          if (uIsLagoon < 0.5) {
            float impDist = length(vWorld.xz - uImpactPos);
            float rings = sin(impDist * 4.2 - uTime * 4.0) * 0.5 + 0.5;
            float ringMask = (1.0 - smoothstep(0.5, 6.2, impDist)) * smoothstep(0.62, 0.95, rings);
            float plungeFoam = 1.0 - smoothstep(0.2, 2.25, impDist);
            col = mix(col, uFoam, ringMask * 0.42 + plungeFoam * (0.55 + 0.2 * sin(uTime * 5.0 + impDist * 3.0)));
          }

          // Fresnel sky reflection + warm sun specular sparkle (keep turquoise rich!)
          vec3 viewDir = normalize(cameraPosition - vWorld);
          vec3 surfN = normalize(vec3(
            0.09 * cos(vWorld.x * 1.6 + uTime * 1.2),
            1.0,
            0.09 * sin(vWorld.z * 1.9 - uTime * 1.05)
          ));
          float fresnel = pow(1.0 - max(dot(viewDir, surfN), 0.0), 3.4);
          col = mix(col, uSky, 0.04 + fresnel * 0.28);
          vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
          float spec = pow(max(dot(surfN, halfVec), 0.0), 72.0);
          col += uSunColor * spec * 0.85;

          // Animated shoreline foam ribbon hugging edge
          float shoreWave = 0.03 * sin(uTime * 2.1 + ang * 7.0);
          float shoreMask = smoothstep(0.79 + shoreWave, 0.92 + shoreWave, radial) * (1.0 - smoothstep(0.95, 1.06, radial));
          col = mix(col, uFoam, shoreMask * (0.48 + 0.3 * n1));

          col += vec3(0.04, 0.08, 0.09) * max(vWave, 0.0);

          float alpha = (uIsLagoon > 0.5 ? 0.84 : 0.88) * (1.0 - smoothstep(0.93, 1.08, radial));
          float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

  // 1. Waterfall Valley Pond Surface
  const pondGeo = new THREE.PlaneGeometry(25, 19, 36, 28);
  pondGeo.rotateX(-Math.PI / 2);
  const pondMat = makeWaterMat(false);
  const pond = new THREE.Mesh(pondGeo, pondMat);
  pond.position.set(WORLD_LANDMARKS.pondCenter.x, WATER_LEVEL, WORLD_LANDMARKS.pondCenter.z);
  group.add(pond);
  disposables.push(pondGeo, pondMat);

  // 2. Hidden Islands Coastal Turquoise Lagoon Surface (zero extra render target!)
  const lagoonGeo = new THREE.PlaneGeometry(132, 132, 24, 24);
  lagoonGeo.rotateX(-Math.PI / 2);
  const lagoonMat = makeWaterMat(true);
  const lagoon = new THREE.Mesh(lagoonGeo, lagoonMat);
  lagoon.position.set(-168, WATER_LEVEL, 118);
  group.add(lagoon);
  disposables.push(lagoonGeo, lagoonMat);

  // 2b. Dinosaur Island Surrounding Sea Strait & Amber Cove Waters
  const dinoSeaGeo = new THREE.PlaneGeometry(196, 196, 32, 32);
  dinoSeaGeo.rotateX(-Math.PI / 2);
  const dinoSeaMat = makeWaterMat(true);
  const dinoSea = new THREE.Mesh(dinoSeaGeo, dinoSeaMat);
  dinoSea.position.set(DINOSAUR_ISLAND_CENTER.x + 8, WATER_LEVEL, DINOSAUR_ISLAND_CENTER.z + 5);
  group.add(dinoSea);
  disposables.push(dinoSeaGeo, dinoSeaMat);

  // 2c. Dinosaur Island Waterfall Lagoon Pond Surface (reuses low-cost pond shader!)
  const dLag = ISLAND_LANDMARKS.lagoonCenter;
  const dinoPondGeo = new THREE.PlaneGeometry(dLag.radiusX * 2.1, dLag.radiusZ * 2.1, 24, 20);
  dinoPondGeo.rotateX(-Math.PI / 2);
  const dinoPondMat = makeWaterMat(false);
  dinoPondMat.uniforms.uImpactPos = {
    value: new THREE.Vector2(ISLAND_LANDMARKS.waterfallBottom.x, ISLAND_LANDMARKS.waterfallBottom.z),
  };
  const dinoPond = new THREE.Mesh(dinoPondGeo, dinoPondMat);
  dinoPond.position.set(dLag.x, WATER_LEVEL + 0.02, dLag.z);
  group.add(dinoPond);
  disposables.push(dinoPondGeo, dinoPondMat);

  // 3. Sculpted Mossy Waterfall Gorge wrapping the ACTUAL hillside slope (-33.. -24)
  const cliffRockGeo = buildSculptedRockGeo(5.1, true);
  const cliffRockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const wetSlateMat = new THREE.MeshStandardMaterial({ color: '#3b4a4e', roughness: 0.65 });
  const cliffGroup = new THREE.Group();
  const cliffBoulders: Array<[number, number, number, number, number, number, number]> = [
    // Upper crest rim ledge framing the spill lip
    [-33.2, 7.6, -4.7, 3.2, 1.5, 4.2, 0.4],
    // North (right) mossy stepped cliff wall
    [-31.2, 6.2, -1.6, 2.5, 2.1, 2.1, 1.1],
    [-28.6, 4.4, -1.7, 2.3, 2.0, 1.9, 2.2],
    [-26.2, 2.2, -1.9, 2.1, 1.8, 1.8, 0.5],
    [-24.2, 0.1, -2.0, 1.6, 1.1, 1.5, 1.8],
    // South (left) mossy stepped cliff wall
    [-31.2, 6.2, -7.8, 2.6, 2.2, 2.1, 0.7],
    [-28.5, 4.4, -7.6, 2.4, 2.0, 1.9, 1.9],
    [-26.0, 2.3, -7.3, 2.1, 1.8, 1.8, 2.8],
    [-24.2, 0.1, -7.1, 1.7, 1.2, 1.5, 0.9],
    // Subtle submerged shoreline stepping stones along pond edge
    [-22.2, -0.25, 4.1, 1.25, 0.6, 1.05, 0.3],
    [-27.8, -0.25, 3.2, 1.35, 0.65, 1.1, 1.5],
    [-19.8, -0.25, -7.6, 1.2, 0.58, 1.05, 2.4],
  ];
  for (const [bx, by, bz, sx, sy, sz, rot] of cliffBoulders) {
    const m = new THREE.Mesh(cliffRockGeo, cliffRockMat);
    m.position.set(bx, by, bz);
    m.scale.set(sx, sy, sz);
    m.rotation.set(0.08, rot, -0.06);
    m.castShadow = true;
    m.receiveShadow = true;
    cliffGroup.add(m);
  }
  // Dark wet rock ramp backing right beneath the rushing cascade
  const wetBedCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-32.2, 6.9, -4.7),
    new THREE.Vector3(-29.6, 5.5, -4.65),
    new THREE.Vector3(-27.0, 3.15, -4.55),
    new THREE.Vector3(-24.8, 0.85, -4.5),
    new THREE.Vector3(-23.8, -0.7, -4.45),
  ]);
  const wetBedGeo = new THREE.PlaneGeometry(4.9, 1, 10, 20);
  const wbPos = wetBedGeo.getAttribute('position') as THREE.BufferAttribute;
  const tmpPt = new THREE.Vector3();
  for (let i = 0; i < wbPos.count; i++) {
    const u = (wbPos.getX(i) + 2.45) / 4.9;
    const v = wbPos.getY(i) + 0.5;
    wetBedCurve.getPointAt(1 - v, tmpPt);
    wbPos.setXYZ(i, tmpPt.x - 0.35, tmpPt.y - 0.25, tmpPt.z + (u - 0.5) * 4.9);
  }
  wetBedGeo.computeVertexNormals();
  const wetBed = new THREE.Mesh(wetBedGeo, wetSlateMat);
  wetBed.receiveShadow = true;
  cliffGroup.add(wetBed);
  group.add(cliffGroup);
  disposables.push(cliffRockGeo, cliffRockMat, wetSlateMat, wetBedGeo);

  // 4. Hillside-Hugging Dual-Layer Cascading Waterfall (100% unobstructed view!)
  const makeSlopeCascadeGeo = (width: number, heightOffset: number, forwardOffset: number) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-32.2, 7.65 + heightOffset, -4.7),
      new THREE.Vector3(-29.4, 6.15 + heightOffset, -4.62),
      new THREE.Vector3(-26.8, 3.85 + heightOffset, -4.55),
      new THREE.Vector3(-24.75, 1.65 + heightOffset, -4.48),
      new THREE.Vector3(-23.85 + forwardOffset, -0.32, -4.42),
    ]);
    const segsX = 12;
    const segsY = 26;
    const g = new THREE.PlaneGeometry(width, 1, segsX, segsY);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const pt = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const side = pos.getX(i); // -width/2 .. +width/2
      const v = pos.getY(i) + 0.5; // 0 bottom .. 1 top
      curve.getPointAt(1 - v, pt);
      // Natural widening near plunge pool
      const widen = 0.88 + (1 - v) * 0.28;
      const arch = Math.sin((side / (width * 0.5)) * Math.PI * 0.5) * 0.08;
      pos.setXYZ(i, pt.x + forwardOffset + arch, pt.y, pt.z + side * widen);
    }
    g.computeVertexNormals();
    return g;
  };
  const wfUniforms = { uTime: { value: 0 } };
  const wfMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: wfUniforms,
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
        float flow = vUv.y * 5.6 + uTime * 3.6;
        float s1 = sin(vUv.x * 24.0 + sin(flow * 0.85) * 0.65) * 0.5 + 0.5;
        float s2 = sin(vUv.x * 42.0 - flow * 1.45) * 0.5 + 0.5;
        float s3 = sin(vUv.x * 14.0 + flow * 0.7) * 0.5 + 0.5;
        float foam = smoothstep(0.38, 0.9, s1 * 0.45 + s2 * 0.35 + s3 * 0.35);
        vec3 base = mix(vec3(0.22, 0.72, 0.78), vec3(0.95, 0.99, 1.0), foam);
        float bottomFoam = 1.0 - smoothstep(0.0, 0.26, vUv.y);
        float topCrest = smoothstep(0.84, 1.0, vUv.y);
        float edgeFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        base = mix(base, vec3(0.97, 1.0, 1.0), max(bottomFoam * 0.9, topCrest * 0.68));
        gl_FragColor = vec4(base, (0.78 + foam * 0.18) * edgeFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const wfGeo = makeSlopeCascadeGeo(4.4, 0.08, 0.2);
  const waterfall = new THREE.Mesh(wfGeo, wfMat);
  group.add(waterfall);
  disposables.push(wfGeo, wfMat);

  // Outer translucent misty spray sheet
  const sprayGeo = makeSlopeCascadeGeo(5.1, 0.28, 0.52);
  const sprayMat = new THREE.MeshBasicMaterial({
    color: '#d9f8ff',
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const sprayVeil = new THREE.Mesh(sprayGeo, sprayMat);
  group.add(sprayVeil);
  disposables.push(sprayGeo, sprayMat);

  // 5. Rising Billowing Mist Clouds directly at the Plunge Pool (-24.0, -4.4)
  const mistCount = 34;
  const mistPos = new Float32Array(mistCount * 3);
  const mistSeed = new Float32Array(mistCount);
  for (let i = 0; i < mistCount; i++) {
    mistSeed[i] = i / mistCount;
    mistPos[i * 3] = -24.0 + Math.sin(i * 3.7) * 2.2;
    mistPos[i * 3 + 1] = WATER_LEVEL + 0.35;
    mistPos[i * 3 + 2] = -4.5 + Math.cos(i * 2.9) * 2.4;
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mistTex = createMistPuffTexture();
  const mistMat = new THREE.PointsMaterial({
    map: mistTex,
    color: '#ebfbff',
    size: 4.3,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
  });
  const mist = new THREE.Points(mistGeo, mistMat);
  group.add(mist);
  disposables.push(mistGeo, mistMat, mistTex);

  // 5b. Dinosaur Island Waterfall Lagoon Cascade (terrain-sampled & widened gorge!)
  const wfStartX = ISLAND_LANDMARKS.waterfallTop.x - 1.2;
  const wfStartZ = ISLAND_LANDMARKS.waterfallTop.z - 0.8;
  const wfEndX = ISLAND_LANDMARKS.waterfallBottom.x + 1.2;
  const wfEndZ = ISLAND_LANDMARKS.waterfallBottom.z + 0.8;
  const dinoWfPts: THREE.Vector3[] = [];
  for (let s = 0; s <= 5; s++) {
    const t = s / 5;
    const wx = wfStartX + (wfEndX - wfStartX) * t;
    const wz = wfStartZ + (wfEndZ - wfStartZ) * t;
    const gH = groundHeightAt(wx, wz, seed);
    const wy = t === 0 ? Math.max(gH + 0.15, 7.2) : t === 1 ? WATER_LEVEL - 0.3 : gH + 0.62;
    dinoWfPts.push(new THREE.Vector3(wx, wy, wz));
  }
  const dinoWfCurve = new THREE.CatmullRomCurve3(dinoWfPts);
  const makeDinoWfGeo = (width: number, lift: number) => {
    const g = new THREE.PlaneGeometry(width, 1, 10, 22);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const side = p.getX(i);
      const v = p.getY(i) + 0.5;
      dinoWfCurve.getPointAt(1 - v, pt);
      dinoWfCurve.getTangentAt(1 - v, tan);
      // Perpendicular horizontal direction across the cascade width
      const perpX = -tan.z;
      const perpZ = tan.x;
      const plen = Math.hypot(perpX, perpZ) || 1;
      const widen = 0.85 + (1 - v) * 0.35;
      p.setXYZ(
        i,
        pt.x + (perpX / plen) * side * widen,
        pt.y + lift,
        pt.z + (perpZ / plen) * side * widen,
      );
    }
    g.computeVertexNormals();
    return g;
  };
  const dinoWfGeo = makeDinoWfGeo(3.8, 0.08);
  const dinoWfMesh = new THREE.Mesh(dinoWfGeo, wfMat);
  const dinoSprayGeo = makeDinoWfGeo(4.5, 0.32);
  const dinoSprayMesh = new THREE.Mesh(dinoSprayGeo, sprayMat);
  group.add(dinoWfMesh, dinoSprayMesh);
  disposables.push(dinoWfGeo, dinoSprayGeo);

  // Framing mossy basalt boulders well clear of the cascade ribbon + stepping stones across lagoon
  const dinoCliffMat = new THREE.MeshStandardMaterial({ color: '#3b4346', roughness: 0.92 });
  for (const [bx, bz, sc] of [
    [-217.8, -106.8, 2.3],
    [-211.0, -106.2, 2.0],
    [-218.2, -98.2, 2.1],
    [-211.4, -97.6, 1.85],
  ]) {
    const m = new THREE.Mesh(cliffRockGeo, dinoCliffMat);
    m.position.set(bx, groundHeightAt(bx, bz, seed) - 0.35, bz);
    m.scale.set(sc * 0.82, sc * 0.95, sc * 0.82);
    m.rotation.set(0.08, bx, 0.05);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  const stepStoneGeo = new THREE.CylinderGeometry(0.85, 0.98, 0.42, 7);
  const stepStoneMat = new THREE.MeshStandardMaterial({ color: '#777b70', roughness: 0.9 });
  const steppingPts: Array<[number, number]> = [
    [-200.5, -96.5],
    [-202.8, -96.0],
    [-205.2, -95.4],
    [-207.7, -94.9],
    [-210.1, -94.4],
    [-212.4, -94.0],
  ];
  const stepInst = new THREE.InstancedMesh(stepStoneGeo, stepStoneMat, steppingPts.length);
  const stepDummy = new THREE.Object3D();
  steppingPts.forEach(([sx, sz], i) => {
    stepDummy.position.set(sx, WATER_LEVEL - 0.04, sz);
    stepDummy.rotation.set(0, i * 1.1, 0);
    stepDummy.scale.set(1 + (i % 2) * 0.14, 1, 0.92);
    stepDummy.updateMatrix();
    stepInst.setMatrixAt(i, stepDummy.matrix);
  });
  stepInst.instanceMatrix.needsUpdate = true;
  stepInst.receiveShadow = true;
  group.add(stepInst);
  disposables.push(dinoCliffMat, stepStoneGeo, stepStoneMat);

  // Island Waterfall Mist
  const dMistCount = 24;
  const dMistPos = new Float32Array(dMistCount * 3);
  const dMistSeed = new Float32Array(dMistCount);
  for (let i = 0; i < dMistCount; i++) {
    dMistSeed[i] = i / dMistCount;
    dMistPos[i * 3] = ISLAND_LANDMARKS.waterfallBottom.x + Math.sin(i * 3.1) * 1.8;
    dMistPos[i * 3 + 1] = WATER_LEVEL + 0.35;
    dMistPos[i * 3 + 2] = ISLAND_LANDMARKS.waterfallBottom.z + Math.cos(i * 2.7) * 1.8;
  }
  const dMistGeo = new THREE.BufferGeometry();
  dMistGeo.setAttribute('position', new THREE.BufferAttribute(dMistPos, 3));
  const dMist = new THREE.Points(dMistGeo, mistMat);
  group.add(dMist);
  disposables.push(dMistGeo);

  // 6. Notched Lily Pads + Pink Lotus Blossoms (cleanly above pond surface!)
  const lilyGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.035, 14, 1, false, 0.3, Math.PI * 1.82);
  const lilyMat = new THREE.MeshStandardMaterial({ color: '#42854b', roughness: 0.68 });
  const lotusGeo = new THREE.ConeGeometry(0.18, 0.14, 6);
  lotusGeo.rotateX(Math.PI);
  const lotusMat = new THREE.MeshStandardMaterial({ color: '#efa8ba', emissive: '#e08ca4', emissiveIntensity: 0.1, roughness: 0.58 });
  const lilyPositions: Array<[number, number, boolean]> = [
    [-20.5, 2.2, true],
    [-18.8, -1.6, false],
    [-26.8, 2.4, true],
    [-25.8, -5.6, false],
    [-19.6, -4.4, false],
    [-23.8, 3.2, true],
  ];
  const lilies = new THREE.InstancedMesh(lilyGeo, lilyMat, lilyPositions.length);
  const lotusCount = lilyPositions.filter((l) => l[2]).length;
  const lotuses = new THREE.InstancedMesh(lotusGeo, lotusMat, lotusCount);
  const dummy = new THREE.Object3D();
  let lIdx = 0;
  lilyPositions.forEach(([lx, lz, hasLotus], i) => {
    const sc = 0.78 + (i % 3) * 0.22;
    dummy.position.set(lx, WATER_LEVEL + 0.06, lz);
    dummy.rotation.set(0, i * 1.4, 0);
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    lilies.setMatrixAt(i, dummy.matrix);
    if (hasLotus) {
      dummy.position.set(lx, WATER_LEVEL + 0.14, lz);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      lotuses.setMatrixAt(lIdx++, dummy.matrix);
    }
  });
  lilies.instanceMatrix.needsUpdate = true;
  lotuses.instanceMatrix.needsUpdate = true;
  group.add(lilies, lotuses);
  disposables.push(lilyGeo, lilyMat, lotusGeo, lotusMat);

  return {
    group,
    applyPalette: (palette, fogMultiplier = 1, fogScale = 1) => {
      waterUniforms.uShallow.value.set(palette.waterShallow);
      waterUniforms.uDeep.value.set(palette.waterDeep);
      waterUniforms.uSky.value.set(palette.skyHorizon);
      waterUniforms.uSunColor.value.set(palette.sunColor);
      waterUniforms.uFogColor.value.set(palette.fogColor);
      waterUniforms.uFogDensity.value = palette.fogDensity * fogMultiplier * fogScale;
      const cosEl = Math.cos(palette.sunElevation);
      waterUniforms.uSunDir.value
        .set(
          Math.cos(palette.sunAzimuth) * cosEl,
          Math.sin(palette.sunElevation),
          Math.sin(palette.sunAzimuth) * cosEl,
        )
        .normalize();
      mistMat.color.set(palette.id === 'night' ? '#8ab2cc' : palette.id === 'sunset' ? '#ffe0c4' : '#e8faff');
      sprayMat.color.set(palette.id === 'night' ? '#709cb8' : palette.id === 'sunset' ? '#ffe4cc' : '#d9f8ff');
    },
    update: (elapsed) => {
      waterUniforms.uTime.value = elapsed;
      wfUniforms.uTime.value = elapsed;
      const attr = mistGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < mistCount; i++) {
        const phase = (elapsed * 0.42 + mistSeed[i] * 3.1) % 1;
        arr[i * 3] = -23.8 + Math.sin(i * 3.7 + elapsed * 0.3) * (1.6 + phase * 1.3);
        arr[i * 3 + 1] = WATER_LEVEL + 0.1 + phase * 2.9;
      }
      attr.needsUpdate = true;

      const dAttr = dMistGeo.getAttribute('position') as THREE.BufferAttribute;
      const dArr = dAttr.array as Float32Array;
      for (let i = 0; i < dMistCount; i++) {
        const phase = (elapsed * 0.38 + dMistSeed[i] * 2.8) % 1;
        dArr[i * 3] = ISLAND_LANDMARKS.waterfallBottom.x + Math.sin(i * 3.1 + elapsed * 0.28) * (1.4 + phase * 1.2);
        dArr[i * 3 + 1] = WATER_LEVEL + 0.12 + phase * 2.6;
      }
      dAttr.needsUpdate = true;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
