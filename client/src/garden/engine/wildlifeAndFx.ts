import * as THREE from 'three';
import { GARDEN_COLLECTIBLES } from '../core/collectibles';
import { SeededRng } from '../core/random';
import { walkableHeightAt } from '../core/terrain';
import { WATER_LEVEL, WORLD_LANDMARKS } from '../core/worldLayout';
import type { CollectibleItemDef, CollectibleKind, QualityPresetConfig } from '../core/types';
import { createGlowSpriteTexture } from './textures';

export interface CollectibleMeshEntry {
  def: CollectibleItemDef;
  mesh: THREE.Object3D;
  baseY: number;
  collected: boolean;
}

export interface WildlifeAndFxBundle {
  group: THREE.Group;
  collectibles: CollectibleMeshEntry[];
  setFireflyOpacity: (opacity: number) => void;
  markCollected: (id: string) => void;
  resetCollectibles: (collectedIds: ReadonlySet<string>) => void;
  spawnBurst: (x: number, y: number, z: number, colorHex: string) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

/**
 * Living garden wildlife & visual effects:
 * - Single-draw-call glowing fireflies & sunlit pollen motes
 * - Fluttering colorful butterflies
 * - Soaring meadow birds
 * - Swimming koi fish in the Waterfall Valley pond
 * - Spinning collectibles + celebratory pickup particle bursts
 */
export function createWildlifeAndFx(
  seed: number,
  quality: QualityPresetConfig,
  initiallyCollected: ReadonlySet<string>,
): WildlifeAndFxBundle {
  const group = new THREE.Group();
  group.name = 'WildlifeAndFX';
  const rng = new SeededRng(seed + 3141);
  const disposables: Array<{ dispose: () => void }> = [];

  // ── 1. Fireflies / Sunlit Pollen Motes (1 Points draw call) ───────────────
  const ffCount = quality.fireflyCount;
  const ffPos = new Float32Array(ffCount * 3);
  const ffSeed = new Float32Array(ffCount);
  for (let i = 0; i < ffCount; i++) {
    ffSeed[i] = rng.next();
    // Cluster extra fireflies in Bamboo Forest and Secret Garden!
    const cluster = i % 3;
    const cx = cluster === 0 ? 24 : cluster === 1 ? WORLD_LANDMARKS.secretShrine.x : 0;
    const cz = cluster === 0 ? 1 : cluster === 1 ? WORLD_LANDMARKS.secretShrine.z : 10;
    const r = rng.range(2, cluster === 2 ? 42 : 16);
    const a = rng.range(0, Math.PI * 2);
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    ffPos[i * 3] = x;
    ffPos[i * 3 + 1] = walkableHeightAt(x, z, 0, seed) + rng.range(0.8, 3.6);
    ffPos[i * 3 + 2] = z;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  ffGeo.setAttribute('aSeed', new THREE.BufferAttribute(ffSeed, 1));
  const glowTex = createGlowSpriteTexture();
  const ffMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.45 },
      uMap: { value: glowTex },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      varying float vTwinkle;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.55 + aSeed * 6.2831) * 0.9;
        p.y += sin(uTime * 0.8 + aSeed * 12.13) * 0.45;
        p.z += cos(uTime * 0.48 + aSeed * 9.71) * 0.9;
        vTwinkle = 0.4 + 0.6 * (0.5 + 0.5 * sin(uTime * 2.6 + aSeed * 25.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((36.0 * vTwinkle + 10.0) / max(-mv.z, 1.0), 3.0, 26.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform sampler2D uMap;
      varying float vTwinkle;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(0.95, 0.98, 0.55), vec3(0.65, 1.0, 0.82), vTwinkle);
        gl_FragColor = vec4(col, tex.a * vTwinkle * uOpacity);
      }
    `,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.frustumCulled = false;
  group.add(fireflies);
  disposables.push(ffGeo, ffMat, glowTex);

  // ── 2. Fluttering Butterflies ─────────────────────────────────────────────
  interface Butterfly {
    group: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    cx: number;
    cz: number;
    radius: number;
    speed: number;
    phase: number;
    baseY: number;
  }
  const butterflies: Butterfly[] = [];
  const wingGeo = new THREE.PlaneGeometry(0.22, 0.16);
  wingGeo.translate(0.11, 0, 0);
  const bfColors = [0xfef08a, 0xf9a8d4, 0x93c5fd, 0xfdba74, 0xd8b4fe];
  for (let i = 0; i < quality.butterflyCount; i++) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: rng.pick(bfColors), side: THREE.DoubleSide });
    const wL = new THREE.Mesh(wingGeo, mat);
    const wR = new THREE.Mesh(wingGeo, mat);
    wR.rotation.y = Math.PI;
    g.add(wL, wR);
    const cx = rng.range(-26, 26);
    const cz = rng.range(-24, 24);
    const baseY = walkableHeightAt(cx, cz, 0, seed) + rng.range(1.2, 2.8);
    group.add(g);
    butterflies.push({
      group: g,
      wingL: wL,
      wingR: wR,
      cx,
      cz,
      radius: rng.range(2.2, 5.5),
      speed: rng.range(0.5, 1.05),
      phase: rng.range(0, Math.PI * 2),
      baseY,
    });
    disposables.push(mat);
  }
  disposables.push(wingGeo);

  // ── 3. Soaring Garden Birds ───────────────────────────────────────────────
  const birds: Array<{ group: THREE.Group; wL: THREE.Mesh; wR: THREE.Mesh; radius: number; y: number; speed: number; phase: number }> = [];
  const bWingGeo = new THREE.BoxGeometry(0.65, 0.04, 0.24);
  bWingGeo.translate(0.32, 0, 0);
  const bMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.7 });
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const wL = new THREE.Mesh(bWingGeo, bMat);
    const wR = new THREE.Mesh(bWingGeo, bMat);
    wR.rotation.y = Math.PI;
    g.add(wL, wR);
    group.add(g);
    birds.push({
      group: g,
      wL,
      wR,
      radius: rng.range(18, 36),
      y: rng.range(18, 28),
      speed: rng.range(0.18, 0.34),
      phase: (i / 6) * Math.PI * 2,
    });
  }
  disposables.push(bWingGeo, bMat);

  // ── 4. Koi Fish Swimming in the Waterfall Pond ────────────────────────────
  const fishList: Array<{ mesh: THREE.Mesh; rx: number; rz: number; speed: number; phase: number }> = [];
  const fishGeo = new THREE.ConeGeometry(0.14, 0.56, 6);
  fishGeo.rotateX(Math.PI / 2);
  const fishColors = [0xf97316, 0xfef3c7, 0xef4444, 0xfbbf24];
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.MeshStandardMaterial({ color: fishColors[i % fishColors.length], roughness: 0.35 });
    const mesh = new THREE.Mesh(fishGeo, mat);
    group.add(mesh);
    fishList.push({
      mesh,
      rx: rng.range(2.6, 6.2),
      rz: rng.range(1.8, 4.4),
      speed: rng.range(0.35, 0.65) * (i % 2 === 0 ? 1 : -1),
      phase: (i / 7) * Math.PI * 2,
    });
    disposables.push(mat);
  }
  disposables.push(fishGeo);

  // ── 5. Collectible Meshes ─────────────────────────────────────────────────
  const kindColors: Record<CollectibleKind, { color: number; emissive: number }> = {
    golden_leaf: { color: 0xfde047, emissive: 0xf59e0b },
    flower: { color: 0xf9a8d4, emissive: 0xec4899 },
    coin: { color: 0xfbbf24, emissive: 0xd97706 },
    bamboo: { color: 0x84cc16, emissive: 0x4d7c0f },
    crystal: { color: 0xd8b4fe, emissive: 0x9333ea },
  };
  const collectibles: CollectibleMeshEntry[] = [];

  for (const def of GARDEN_COLLECTIBLES) {
    const colCfg = kindColors[def.kind];
    const mat = new THREE.MeshStandardMaterial({
      color: colCfg.color,
      emissive: colCfg.emissive,
      emissiveIntensity: def.kind === 'crystal' ? 1.25 : 0.65,
      roughness: 0.25,
      metalness: def.kind === 'coin' ? 0.85 : 0.2,
    });
    let mesh: THREE.Object3D;
    if (def.kind === 'golden_leaf') {
      const geo = new THREE.ConeGeometry(0.32, 0.72, 4);
      geo.scale(1.0, 1.0, 0.26);
      mesh = new THREE.Mesh(geo, mat);
      disposables.push(geo);
    } else if (def.kind === 'coin') {
      const geo = new THREE.CylinderGeometry(0.34, 0.34, 0.09, 14);
      geo.rotateX(Math.PI / 2);
      mesh = new THREE.Mesh(geo, mat);
      disposables.push(geo);
    } else if (def.kind === 'bamboo') {
      const g = new THREE.Group();
      const sGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.82, 8);
      const stalk = new THREE.Mesh(sGeo, mat);
      stalk.rotation.z = 0.22;
      const lGeo = new THREE.ConeGeometry(0.14, 0.36, 4);
      const leaf = new THREE.Mesh(lGeo, mat);
      leaf.position.set(0.16, 0.34, 0);
      leaf.rotation.z = -0.8;
      g.add(stalk, leaf);
      mesh = g;
      disposables.push(sGeo, lGeo);
    } else if (def.kind === 'crystal') {
      const geo = new THREE.OctahedronGeometry(0.42, 0);
      geo.scale(0.85, 1.35, 0.85);
      mesh = new THREE.Mesh(geo, mat);
      disposables.push(geo);
    } else {
      const g = new THREE.Group();
      const pGeo = new THREE.SphereGeometry(0.18, 8, 8);
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(pGeo, mat);
        petal.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
        petal.scale.set(1, 0.55, 1);
        g.add(petal);
      }
      mesh = g;
      disposables.push(pGeo);
    }

    const baseGroundY = walkableHeightAt(def.x, def.z, def.yOffset > 2 ? 4 : 0, seed);
    const baseY = def.yOffset > 2 ? def.yOffset : baseGroundY + def.yOffset;
    mesh.position.set(def.x, baseY, def.z);
    const collected = initiallyCollected.has(def.id);
    mesh.visible = !collected;
    group.add(mesh);
    collectibles.push({ def, mesh, baseY, collected });
    disposables.push(mat);
  }

  // ── 6. Pickup Celebration Bursts ──────────────────────────────────────────
  const bursts: BurstParticle[] = [];
  const burstGeo = new THREE.OctahedronGeometry(0.1, 0);
  disposables.push(burstGeo);

  const spawnBurst = (x: number, y: number, z: number, colorHex: string) => {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(burstGeo, mat);
      m.position.set(x, y, z);
      const a = (i / 10) * Math.PI * 2;
      const spd = 2.0 + Math.random() * 2.4;
      group.add(m);
      bursts.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 2.2 + Math.random() * 2.2,
        vz: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.65,
      });
    }
  };

  return {
    group,
    collectibles,
    setFireflyOpacity: (opacity) => {
      ffMat.uniforms.uOpacity.value = Math.max(0.28, opacity);
    },
    markCollected: (id) => {
      const entry = collectibles.find((c) => c.def.id === id);
      if (entry) {
        entry.collected = true;
        entry.mesh.visible = false;
      }
    },
    resetCollectibles: (collectedIds) => {
      for (const entry of collectibles) {
        entry.collected = collectedIds.has(entry.def.id);
        entry.mesh.visible = !entry.collected;
      }
    },
    spawnBurst,
    update: (dt, elapsed) => {
      ffMat.uniforms.uTime.value = elapsed;

      // Butterflies flutter
      for (const b of butterflies) {
        const ang = elapsed * b.speed + b.phase;
        b.group.position.set(
          b.cx + Math.cos(ang) * b.radius,
          b.baseY + Math.sin(ang * 2.5) * 0.45,
          b.cz + Math.sin(ang * 0.9) * b.radius,
        );
        b.group.rotation.y = -ang;
        const flap = Math.sin(elapsed * 18 + b.phase) * 0.85;
        b.wingL.rotation.z = flap;
        b.wingR.rotation.z = -flap;
      }

      // Birds circle high in the sky
      for (const br of birds) {
        const ang = elapsed * br.speed + br.phase;
        br.group.position.set(Math.cos(ang) * br.radius, br.y, Math.sin(ang) * br.radius);
        br.group.rotation.y = -ang;
        const flap = Math.sin(elapsed * 6.5 + br.phase) * 0.35;
        br.wL.rotation.z = flap;
        br.wR.rotation.z = -flap;
      }

      // Koi fish glide through the pond
      for (const f of fishList) {
        const ang = elapsed * f.speed + f.phase;
        const x = WORLD_LANDMARKS.pondCenter.x + Math.cos(ang) * f.rx;
        const z = WORLD_LANDMARKS.pondCenter.z + Math.sin(ang) * f.rz;
        f.mesh.position.set(x, WATER_LEVEL - 0.14, z);
        f.mesh.rotation.y = -ang + (f.speed > 0 ? Math.PI : 0);
      }

      // Spin uncollected treasures
      for (let i = 0; i < collectibles.length; i++) {
        const c = collectibles[i];
        if (c.collected) continue;
        c.mesh.rotation.y = elapsed * (c.def.kind === 'coin' ? 2.6 : 1.5) + i;
        c.mesh.position.y = c.baseY + Math.sin(elapsed * 2.5 + i * 0.8) * 0.16;
      }

      // Update pickup bursts
      for (let i = bursts.length - 1; i >= 0; i--) {
        const p = bursts[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          group.remove(p.mesh);
          bursts.splice(i, 1);
          continue;
        }
        p.vy -= 7.5 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const s = 1 - p.life / p.maxLife;
        p.mesh.scale.setScalar(Math.max(0.01, s));
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
