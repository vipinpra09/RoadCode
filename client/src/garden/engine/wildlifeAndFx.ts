import * as THREE from 'three';
import { GARDEN_COLLECTIBLES } from '../core/collectibles';
import { SeededRng } from '../core/random';
import { walkableHeightAt } from '../core/terrain';
import type { CollectibleItemDef, CollectibleKind, QualityPresetConfig } from '../core/types';
import { WATER_LEVEL, WORLD_LANDMARKS } from '../core/worldLayout';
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
 * Living sanctuary wildlife & VFX:
 * - Single-draw-call glowing fireflies clustered across Entrance, Bamboo, Secret, Waterfall AND Enchanted Forest!
 * - Sculpted double-lobe butterflies, swept-wing soaring birds & tapered koi fish with tails
 * - Sculpted stylized collectibles (curved golden leaf, layered blossom, beveled coin, double-stalk bamboo, crystal spire)
 * - Reusable cached pickup burst materials (zero per-pickup leak!)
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

  // ── 1. Fireflies & Pollen Motes across key biomes (1 Points draw call!) ───
  const ffCount = quality.fireflyCount;
  const ffPos = new Float32Array(ffCount * 3);
  const ffSeed = new Float32Array(ffCount);
  const ffCenters: Array<[number, number, number]> = [
    [0, 14, 34], // Grand Flower Valley
    [25, 1.5, 18], // Bamboo Kingdom
    [WORLD_LANDMARKS.secretShrine.x, WORLD_LANDMARKS.secretShrine.z, 18], // Ancient Wilderness
    [-25, -2, 16], // Waterfall Valley
    [165, -135, 38], // Enchanted Forest bioluminescent glow!
  ];
  for (let i = 0; i < ffCount; i++) {
    ffSeed[i] = rng.next();
    const [cx, cz, spread] = ffCenters[i % ffCenters.length];
    const r = rng.range(1.5, spread);
    const a = rng.range(0, Math.PI * 2);
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    ffPos[i * 3] = x;
    ffPos[i * 3 + 1] = walkableHeightAt(x, z, 0, seed) + rng.range(0.75, 3.8);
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
      varying float vTint;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.55 + aSeed * 6.2831) * 0.9;
        p.y += sin(uTime * 0.8 + aSeed * 12.13) * 0.45;
        p.z += cos(uTime * 0.48 + aSeed * 9.71) * 0.9;
        vTwinkle = 0.4 + 0.6 * (0.5 + 0.5 * sin(uTime * 2.5 + aSeed * 25.0));
        vTint = fract(aSeed * 7.3);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((38.0 * vTwinkle + 10.0) / max(-mv.z, 1.0), 3.0, 26.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform sampler2D uMap;
      varying float vTwinkle;
      varying float vTint;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 warm = vec3(1.0, 0.88, 0.56);
        vec3 aqua = vec3(0.42, 0.95, 0.9);
        vec3 col = mix(warm, aqua, smoothstep(0.6, 0.95, vTint));
        gl_FragColor = vec4(col, tex.a * vTwinkle * uOpacity);
      }
    `,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.frustumCulled = false;
  group.add(fireflies);
  disposables.push(ffGeo, ffMat, glowTex);

  // ── 2. Fluttering Sculpted Butterflies ────────────────────────────────────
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
  const bfShape = new THREE.Shape();
  bfShape.moveTo(0, 0);
  bfShape.bezierCurveTo(0.08, 0.14, 0.24, 0.14, 0.2, 0.01);
  bfShape.bezierCurveTo(0.18, -0.05, 0.14, -0.14, 0.04, -0.12);
  bfShape.closePath();
  const wingGeo = new THREE.ShapeGeometry(bfShape, 6);
  const bfColors = [0xffea99, 0xefa8ba, 0x93d4e8, 0xffc68f, 0xcab6f2];
  const bfMats = bfColors.map((col) => {
    const m = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    disposables.push(m);
    return m;
  });
  for (let i = 0; i < quality.butterflyCount; i++) {
    const g = new THREE.Group();
    const mat = bfMats[i % bfMats.length];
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
  }
  disposables.push(wingGeo);

  // ── 3. Soaring Swept-Wing Sanctuary Birds ─────────────────────────────────
  const birds: Array<{ group: THREE.Group; wL: THREE.Mesh; wR: THREE.Mesh; radius: number; y: number; speed: number; phase: number }> = [];
  const birdShape = new THREE.Shape();
  birdShape.moveTo(0, 0.14);
  birdShape.quadraticCurveTo(0.32, 0.18, 0.68, -0.06);
  birdShape.quadraticCurveTo(0.35, -0.05, 0, -0.14);
  birdShape.closePath();
  const bWingGeo = new THREE.ShapeGeometry(birdShape, 6);
  bWingGeo.rotateX(Math.PI / 2);
  const bMat = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.72, side: THREE.DoubleSide });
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
      radius: rng.range(22, 42),
      y: rng.range(19, 30),
      speed: rng.range(0.16, 0.3),
      phase: (i / 6) * Math.PI * 2,
    });
  }
  disposables.push(bWingGeo, bMat);

  // ── 4. Graceful Koi Fish Swimming in the Waterfall Pond ───────────────────
  const fishList: Array<{ group: THREE.Group; tail: THREE.Mesh; rx: number; rz: number; speed: number; phase: number }> = [];
  const fishBodyGeo = new THREE.CapsuleGeometry(0.09, 0.28, 5, 8);
  fishBodyGeo.rotateX(Math.PI / 2);
  fishBodyGeo.scale(0.85, 0.72, 1.0);
  const fishTailGeo = new THREE.ConeGeometry(0.1, 0.24, 3);
  fishTailGeo.rotateX(-Math.PI / 2);
  fishTailGeo.scale(0.35, 1.15, 1.0);
  const fishColors = [0xf47b3f, 0xfff0d4, 0xd94f48, 0xf2b84b];
  for (let i = 0; i < 7; i++) {
    const fg = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: fishColors[i % fishColors.length], roughness: 0.32 });
    const body = new THREE.Mesh(fishBodyGeo, mat);
    const tail = new THREE.Mesh(fishTailGeo, mat);
    tail.position.z = -0.24;
    fg.add(body, tail);
    group.add(fg);
    fishList.push({
      group: fg,
      tail,
      rx: rng.range(2.6, 6.2),
      rz: rng.range(1.8, 4.4),
      speed: rng.range(0.34, 0.62) * (i % 2 === 0 ? 1 : -1),
      phase: (i / 7) * Math.PI * 2,
    });
    disposables.push(mat);
  }
  disposables.push(fishBodyGeo, fishTailGeo);

  // ── 5. Sculpted Collectible Meshes (no flat triangle cones!) ──────────────
  const kindColors: Record<CollectibleKind, { color: number; emissive: number }> = {
    golden_leaf: { color: 0xffd89c, emissive: 0xd99b26 },
    flower: { color: 0xefa8ba, emissive: 0xc96886 },
    coin: { color: 0xf7c95c, emissive: 0xb87f1e },
    bamboo: { color: 0x7bc25d, emissive: 0x457d32 },
    crystal: { color: 0xc4b5fd, emissive: 0x7c3aed },
  };
  const collectibles: CollectibleMeshEntry[] = [];
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, -0.34);
  leafShape.bezierCurveTo(0.24, -0.14, 0.24, 0.18, 0, 0.42);
  leafShape.bezierCurveTo(-0.24, 0.18, -0.24, -0.14, 0, -0.34);
  const sculptedLeafGeo = new THREE.ExtrudeGeometry(leafShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 });
  sculptedLeafGeo.center();
  disposables.push(sculptedLeafGeo);

  const haloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: '#ffd89c',
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(haloMat);

  for (const def of GARDEN_COLLECTIBLES) {
    const colCfg = kindColors[def.kind];
    const mat = new THREE.MeshStandardMaterial({
      color: colCfg.color,
      emissive: colCfg.emissive,
      emissiveIntensity: def.kind === 'crystal' ? 1.15 : 0.48,
      roughness: 0.24,
      metalness: def.kind === 'coin' ? 0.85 : 0.18,
    });
    let mesh: THREE.Object3D;
    if (def.kind === 'golden_leaf') {
      const g = new THREE.Group();
      const blade = new THREE.Mesh(sculptedLeafGeo, mat);
      blade.rotation.z = 0.28;
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(1.15, 1.15, 1);
      g.add(blade, halo);
      mesh = g;
    } else if (def.kind === 'coin') {
      const g = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 18), mat);
      disc.rotation.x = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 6, 18), mat);
      g.add(disc, rim);
      mesh = g;
      disposables.push(disc.geometry, rim.geometry);
    } else if (def.kind === 'bamboo') {
      const g = new THREE.Group();
      const sGeo = new THREE.CylinderGeometry(0.095, 0.115, 0.84, 8);
      const stalk = new THREE.Mesh(sGeo, mat);
      stalk.rotation.z = 0.2;
      const stalk2 = new THREE.Mesh(sGeo, mat);
      stalk2.position.set(-0.14, -0.06, 0.06);
      stalk2.scale.setScalar(0.78);
      stalk2.rotation.z = -0.14;
      const lGeo = new THREE.SphereGeometry(0.11, 7, 5);
      lGeo.scale(1.8, 0.3, 0.65);
      const leaf = new THREE.Mesh(lGeo, mat);
      leaf.position.set(0.16, 0.34, 0);
      leaf.rotation.z = -0.45;
      g.add(stalk, stalk2, leaf);
      mesh = g;
      disposables.push(sGeo, lGeo);
    } else if (def.kind === 'crystal') {
      const g = new THREE.Group();
      const geo = new THREE.OctahedronGeometry(0.38, 0);
      geo.scale(0.78, 1.4, 0.78);
      const main = new THREE.Mesh(geo, mat);
      const sub = new THREE.Mesh(geo, mat);
      sub.scale.setScalar(0.55);
      sub.position.set(0.22, -0.12, 0.08);
      sub.rotation.z = -0.42;
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(1.5, 1.5, 1);
      g.add(main, sub, halo);
      mesh = g;
      disposables.push(geo);
    } else {
      const g = new THREE.Group();
      const pGeo = new THREE.SphereGeometry(0.16, 9, 7);
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(pGeo, mat);
        petal.position.set(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2);
        petal.scale.set(1.1, 0.45, 0.85);
        petal.rotation.y = -a;
        g.add(petal);
      }
      const center = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 6),
        new THREE.MeshStandardMaterial({ color: '#ffd89c', emissive: '#e5a93d', emissiveIntensity: 0.3 }),
      );
      g.add(center);
      mesh = g;
      disposables.push(pGeo, center.geometry, center.material);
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

  // ── 6. Pickup Celebration Bursts (cached materials — zero leak!) ──────────
  const bursts: BurstParticle[] = [];
  const burstGeo = new THREE.OctahedronGeometry(0.095, 0);
  const burstMatCache = new Map<string, THREE.MeshBasicMaterial>();
  disposables.push(burstGeo);

  const spawnBurst = (x: number, y: number, z: number, colorHex: string) => {
    let mat = burstMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      burstMatCache.set(colorHex, mat);
      disposables.push(mat);
    }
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
      ffMat.uniforms.uOpacity.value = Math.max(0.32, opacity);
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

      for (const br of birds) {
        const ang = elapsed * br.speed + br.phase;
        br.group.position.set(Math.cos(ang) * br.radius, br.y, Math.sin(ang) * br.radius);
        br.group.rotation.y = -ang;
        const flap = Math.sin(elapsed * 6.5 + br.phase) * 0.32;
        br.wL.rotation.z = flap;
        br.wR.rotation.z = -flap;
      }

      for (const f of fishList) {
        const ang = elapsed * f.speed + f.phase;
        const x = WORLD_LANDMARKS.pondCenter.x + Math.cos(ang) * f.rx;
        const z = WORLD_LANDMARKS.pondCenter.z + Math.sin(ang) * f.rz;
        f.group.position.set(x, WATER_LEVEL - 0.14, z);
        f.group.rotation.y = -ang + (f.speed > 0 ? Math.PI : 0);
        f.tail.rotation.y = Math.sin(elapsed * 7.5 + f.phase) * 0.38;
      }

      for (let i = 0; i < collectibles.length; i++) {
        const c = collectibles[i];
        if (c.collected) continue;
        c.mesh.rotation.y = elapsed * (c.def.kind === 'coin' ? 2.4 : 1.4) + i;
        c.mesh.position.y = c.baseY + Math.sin(elapsed * 2.4 + i * 0.8) * 0.15;
      }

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
        p.mesh.scale.setScalar(Math.max(0.01, 1 - p.life / p.maxLife));
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
