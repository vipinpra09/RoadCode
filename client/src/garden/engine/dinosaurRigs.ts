import * as THREE from 'three';
import type { WildlifeAgent, WildlifeState } from '../core/wildlife';
import { buildTaperedTube, safeMerge } from './geometryBuilders';
import { createContactShadowTexture, createSoftFurTexture } from './textures';

export type PrehistoricSpeciesId =
  | 'brachiosaurus'
  | 'triceratops'
  | 'stegosaurus'
  | 'tyrannosaurus'
  | 'velociraptor'
  | 'pteranodon';

export interface AnimalRigParts {
  group: THREE.Group;
  bodyRoot: THREE.Group;
  headPivot: THREE.Group;
  legs: THREE.Group[];
  tail: THREE.Object3D;
  neckPivot?: THREE.Group;
  jawPivot?: THREE.Group;
  wingL?: THREE.Group;
  wingR?: THREE.Group;
  isFlying?: boolean;
}

export interface AnimalRig extends AnimalRigParts {
  agent: WildlifeAgent;
  phase: number;
}

/** Shared procedural speckled prehistoric hide texture via Canvas2D. */
function makeHideTexture(baseHex: string, stripeHex: string, speckHex?: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle organic mottling bands
  ctx.fillStyle = stripeHex;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    const y = i * 28;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y + Math.sin(i * 1.4) * 14, 192, y - Math.cos(i) * 14, 256, y + 4);
    ctx.lineTo(256, y + 13);
    ctx.bezierCurveTo(192, y + 8, 64, y + 22, 0, y + 12);
    ctx.closePath();
    ctx.fill();
  }
  if (speckHex) {
    ctx.fillStyle = speckHex;
    for (let i = 0; i < 65; i++) {
      const rx = ((i * 73) % 244) + 6;
      const ry = ((i * 137) % 244) + 6;
      const r = 2 + (i % 4) * 1.6;
      ctx.beginPath();
      ctx.ellipse(rx, ry, r * 1.4, r, (i % 5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addContactShadow(
  parent: THREE.Group,
  sizeX: number,
  sizeZ: number,
  shadowTex: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>,
): void {
  const g = new THREE.PlaneGeometry(sizeX, sizeZ);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.y = 0.04;
  parent.add(mesh);
  disposables.push(g, m);
}

/**
 * 1. BRACHIOSAURUS — Iconic towering sauropod herbivore (~10.8m neck height).
 * Sloped back with longer front pillar legs, long S-curved browsing neck & crest head.
 */
function buildBrachiosaurusRig(variant: number, disposables: Array<{ dispose: () => void }>): AnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const hideTex = makeHideTexture(
    variant === 1 ? '#5f7d58' : '#4e6f56',
    'rgba(32, 62, 46, 0.34)',
    'rgba(222, 206, 152, 0.28)',
  );
  const shadowTex = createContactShadowTexture();
  const bodyMat = new THREE.MeshStandardMaterial({ map: hideTex, roughness: 0.86 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#c4ba92', roughness: 0.9 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#171c1b', roughness: 0.16 });
  const clawMat = new THREE.MeshStandardMaterial({ color: '#cfc4a8', roughness: 0.72 });
  disposables.push(hideTex, shadowTex, bodyMat, bellyMat, eyeMat, clawMat);

  addContactShadow(group, 4.4, 6.2, shadowTex, disposables);

  // Sloped sauropod torso (shoulders notably higher than pelvis!)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(1.38, 2.35, 10, 16), bodyMat);
  torso.rotation.x = Math.PI / 2 - 0.34;
  torso.position.set(0, 3.65, 0.05);
  torso.castShadow = true;
  torso.receiveShadow = true;
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1.42, 14, 12), bellyMat);
  chest.scale.set(0.95, 0.9, 1.05);
  chest.position.set(0, 3.72, 1.38);
  const hip = new THREE.Mesh(new THREE.SphereGeometry(1.26, 14, 12), bodyMat);
  hip.position.set(0, 3.05, -1.35);
  bodyRoot.add(torso, chest, hip);

  // Pillar legs — front legs notably taller!
  const makeLeg = (lx: number, lz: number, h: number, rTop: number, rBot: number) => {
    const g = new THREE.Group();
    g.position.set(lx, h, lz);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 10), bodyMat);
    m.position.y = -h * 0.5;
    m.castShadow = true;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 1.12, rBot * 1.24, 0.36, 10), bodyMat);
    foot.position.set(0, -h + 0.16, 0.08);
    g.add(m, foot);
    for (let c = -1; c <= 1; c++) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 6), clawMat);
      toe.scale.set(0.9, 0.7, 1.3);
      toe.position.set(c * rBot * 0.55, -h + 0.1, rBot * 0.95);
      g.add(toe);
    }
    bodyRoot.add(g);
    return g;
  };
  const legs = [
    makeLeg(-1.02, 1.45, 3.65, 0.56, 0.42),
    makeLeg(1.02, 1.45, 3.65, 0.56, 0.42),
    makeLeg(-0.96, -1.35, 2.85, 0.54, 0.4),
    makeLeg(0.96, -1.35, 2.85, 0.54, 0.4),
  ];

  // Long graceful S-curved towering neck
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 4.35, 1.78);
  const neckGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.3, -0.15),
      new THREE.Vector3(0, 2.2, 1.05),
      new THREE.Vector3(0, 4.5, 2.05),
      new THREE.Vector3(0, 6.25, 2.85),
    ]),
    14, 10, 0.78, 0.34,
  );
  const neck = new THREE.Mesh(neckGeo, bodyMat);
  neck.castShadow = true;
  neckPivot.add(neck);
  disposables.push(neckGeo);

  // Iconic crested sauropod head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 6.28, 2.88);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bodyMat);
  cranium.scale.set(0.86, 0.85, 1.18);
  const crest = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), bodyMat);
  crest.scale.set(0.58, 1.25, 0.95);
  crest.position.set(0, 0.34, -0.02);
  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.48, 6, 9), bodyMat);
  snout.rotation.x = Math.PI / 2 + 0.14;
  snout.position.set(0, -0.08, 0.52);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), eyeMat);
  eyeL.position.set(-0.28, 0.08, 0.24);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.28;
  headPivot.add(cranium, crest, snout, eyeL, eyeR);
  neckPivot.add(headPivot);
  bodyRoot.add(neckPivot);

  // Sweeping counterweight tail
  const tail = new THREE.Group();
  tail.position.set(0, 2.95, -2.05);
  const tailGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.25),
      new THREE.Vector3(0, -0.45, -1.8),
      new THREE.Vector3(0, -0.95, -3.9),
      new THREE.Vector3(0, -1.25, -5.6),
    ]),
    10, 8, 0.72, 0.12,
  );
  const tailMesh = new THREE.Mesh(tailGeo, bodyMat);
  tailMesh.castShadow = true;
  tail.add(tailMesh);
  bodyRoot.add(tail);
  disposables.push(tailGeo);

  return { group, bodyRoot, headPivot, neckPivot, legs, tail };
}

/**
 * 2. TRICERATOPS — Sturdy ceratopsian with scalloped bony frill, 3 horns & curved beak.
 */
function buildTriceratopsRig(variant: number, disposables: Array<{ dispose: () => void }>): AnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const hideTex = makeHideTexture(
    variant === 1 ? '#7e6d4b' : '#61744d',
    'rgba(62, 54, 38, 0.34)',
    'rgba(228, 163, 77, 0.25)',
  );
  const shadowTex = createContactShadowTexture();
  const bodyMat = new THREE.MeshStandardMaterial({ map: hideTex, roughness: 0.88 });
  const frillMat = new THREE.MeshStandardMaterial({
    color: variant === 1 ? '#9e7545' : '#7d804c',
    roughness: 0.84,
  });
  const hornMat = new THREE.MeshStandardMaterial({ color: '#e6dcc5', roughness: 0.56 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.18 });
  disposables.push(hideTex, shadowTex, bodyMat, frillMat, hornMat, eyeMat);

  addContactShadow(group, 3.4, 5.2, shadowTex, disposables);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 1.55, 10, 14), bodyMat);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.04, 1.0, 0.96);
  torso.position.set(0, 1.58, -0.05);
  torso.castShadow = true;
  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.94, 12, 10), bodyMat);
  shoulder.position.set(0, 1.66, 0.72);
  bodyRoot.add(torso, shoulder);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.58, 1.25);

  // Scalloped broad shield frill tilted up slightly
  const frillParts: THREE.BufferGeometry[] = [];
  const shield = new THREE.CylinderGeometry(1.06, 0.92, 0.24, 16);
  shield.scale(1.12, 1.0, 0.96);
  shield.rotateX(Math.PI / 2 - 0.36);
  shield.translate(0, 0.56, 0.12);
  frillParts.push(shield);
  for (let i = 0; i < 7; i++) {
    const a = -1.25 + (i / 6) * 2.5;
    const knob = new THREE.ConeGeometry(0.12, 0.24, 5);
    knob.translate(0, 0.1, 0);
    knob.rotateZ(-a);
    knob.translate(Math.sin(a) * 1.16, 0.56 + Math.cos(a) * 0.92, 0.04);
    frillParts.push(knob);
  }
  const frill = new THREE.Mesh(safeMerge(frillParts), frillMat);
  frill.castShadow = true;
  headPivot.add(frill);

  const skull = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.65, 7, 12), bodyMat);
  skull.rotation.x = Math.PI / 2 + 0.14;
  skull.position.set(0, 0.06, 0.64);
  skull.castShadow = true;
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.48, 6), hornMat);
  beak.rotation.x = Math.PI / 2 + 0.32;
  beak.position.set(0, -0.1, 1.24);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), eyeMat);
  eyeL.position.set(-0.38, 0.22, 0.62);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.38;

  // Two curved forward brow horns + one shorter nasal horn
  const hornParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    hornParts.push(
      buildTaperedTube(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.34, 0.38, 0.48),
          new THREE.Vector3(side * 0.44, 0.58, 1.05),
          new THREE.Vector3(side * 0.4, 0.82, 1.62),
        ]),
        7, 6, 0.11, 0.025,
      ),
    );
  }
  hornParts.push(
    buildTaperedTube(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.18, 1.08),
        new THREE.Vector3(0, 0.42, 1.26),
        new THREE.Vector3(0, 0.54, 1.32),
      ]),
      5, 6, 0.095, 0.022,
    ),
  );
  const horns = new THREE.Mesh(safeMerge(hornParts), hornMat);
  horns.castShadow = true;
  headPivot.add(skull, beak, eyeL, eyeR, horns);
  bodyRoot.add(headPivot);

  const makeLeg = (lx: number, lz: number, h: number) => {
    const g = new THREE.Group();
    g.position.set(lx, h, lz);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, h, 9), bodyMat);
    m.position.y = -h * 0.5;
    m.castShadow = true;
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.2, 9), bodyMat);
    f.position.set(0, -h + 0.1, 0.06);
    g.add(m, f);
    bodyRoot.add(g);
    return g;
  };
  const legs = [
    makeLeg(-0.74, 0.82, 1.18),
    makeLeg(0.74, 0.82, 1.18),
    makeLeg(-0.72, -0.78, 1.24),
    makeLeg(0.72, -0.78, 1.24),
  ];

  const tail = new THREE.Group();
  tail.position.set(0, 1.36, -1.2);
  const tGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.15),
      new THREE.Vector3(0, -0.18, -0.95),
      new THREE.Vector3(0, -0.45, -2.05),
    ]),
    7, 7, 0.44, 0.1,
  );
  const tailMesh = new THREE.Mesh(tGeo, bodyMat);
  tailMesh.castShadow = true;
  tail.add(tailMesh);
  bodyRoot.add(tail);
  disposables.push(tGeo);

  return { group, bodyRoot, headPivot, legs, tail };
}

/**
 * 3. STEGOSAURUS — Arched back, double alternating amber dorsal plates & spiked thagomizer tail.
 */
function buildStegosaurusRig(variant: number, disposables: Array<{ dispose: () => void }>): AnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const hideTex = makeHideTexture(
    variant === 1 ? '#4e7562' : '#4a6b4f',
    'rgba(32, 54, 42, 0.36)',
    'rgba(145, 185, 101, 0.25)',
  );
  const shadowTex = createContactShadowTexture();
  const bodyMat = new THREE.MeshStandardMaterial({ map: hideTex, roughness: 0.87 });
  const plateMat = new THREE.MeshStandardMaterial({
    color: variant === 1 ? '#d48238' : '#E4A34D',
    roughness: 0.72,
  });
  const spikeMat = new THREE.MeshStandardMaterial({ color: '#ece3cd', roughness: 0.55 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.18 });
  disposables.push(hideTex, shadowTex, bodyMat, plateMat, spikeMat, eyeMat);

  addContactShadow(group, 3.0, 5.4, shadowTex, disposables);

  // Strongly arched torso (classic Stegosaurus curve!)
  const torsoGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.38, 1.45),
      new THREE.Vector3(0, 2.02, 0.45),
      new THREE.Vector3(0, 2.28, -0.35),
      new THREE.Vector3(0, 1.78, -1.45),
    ]),
    10, 12, 0.56, 0.62,
  );
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.scale.set(1.12, 1.15, 1.0);
  torso.castShadow = true;
  bodyRoot.add(torso);
  disposables.push(torsoGeo);

  // Alternating double row of diamond dorsal plates
  const plateParts: THREE.BufferGeometry[] = [];
  const plateSpecs: Array<[number, number, number, number]> = [
    [-0.2, 2.05, 1.1, 0.48],
    [0.2, 2.42, 0.65, 0.72],
    [-0.22, 2.66, 0.1, 0.92],
    [0.22, 2.74, -0.45, 0.98],
    [-0.2, 2.52, -0.95, 0.78],
    [0.18, 2.18, -1.42, 0.58],
  ];
  for (const [px, py, pz, s] of plateSpecs) {
    const p = new THREE.OctahedronGeometry(s * 0.62, 0);
    p.scale(0.18, 1.25, 0.85);
    p.translate(px, py + s * 0.45, pz);
    plateParts.push(p);
  }
  const plates = new THREE.Mesh(safeMerge(plateParts), plateMat);
  plates.castShadow = true;
  bodyRoot.add(plates);

  // Low delicate head on tapered curved neck
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.32, 1.35);
  const neckGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.05, -0.1),
      new THREE.Vector3(0, -0.1, 0.55),
      new THREE.Vector3(0, -0.18, 1.05),
    ]),
    6, 8, 0.34, 0.2,
  );
  const neck = new THREE.Mesh(neckGeo, bodyMat);
  const skull = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.38, 6, 9), bodyMat);
  skull.rotation.x = Math.PI / 2 + 0.1;
  skull.position.set(0, -0.18, 1.26);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 7, 6), eyeMat);
  eyeL.position.set(-0.15, -0.12, 1.28);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.15;
  headPivot.add(neck, skull, eyeL, eyeR);
  bodyRoot.add(headPivot);
  disposables.push(neckGeo);

  // Short front legs, taller hind legs
  const makeLeg = (lx: number, lz: number, h: number) => {
    const g = new THREE.Group();
    g.position.set(lx, h, lz);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, h, 8), bodyMat);
    m.position.y = -h * 0.5;
    m.castShadow = true;
    g.add(m);
    bodyRoot.add(g);
    return g;
  };
  const legs = [
    makeLeg(-0.56, 0.92, 1.1),
    makeLeg(0.56, 0.92, 1.1),
    makeLeg(-0.62, -0.82, 1.56),
    makeLeg(0.62, -0.82, 1.56),
  ];

  // Articulated tail with four thagomizer spikes!
  const tail = new THREE.Group();
  tail.position.set(0, 1.72, -1.4);
  const tGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.12),
      new THREE.Vector3(0, -0.14, -1.1),
      new THREE.Vector3(0, -0.28, -2.35),
    ]),
    8, 7, 0.42, 0.09,
  );
  const tailMesh = new THREE.Mesh(tGeo, bodyMat);
  tailMesh.castShadow = true;
  tail.add(tailMesh);
  const spikeParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (const [sz, len] of [[-1.65, 0.62], [-2.05, 0.52]]) {
      const sp = new THREE.ConeGeometry(0.065, len, 6);
      sp.translate(0, len * 0.5, 0);
      sp.rotateZ(side * -1.05);
      sp.rotateX(-0.32);
      sp.translate(side * 0.1, -0.2, sz);
      spikeParts.push(sp);
    }
  }
  const spikes = new THREE.Mesh(safeMerge(spikeParts), spikeMat);
  tail.add(spikes);
  bodyRoot.add(tail);
  disposables.push(tGeo);

  return { group, bodyRoot, headPivot, legs, tail };
}

/**
 * 4. TYRANNOSAURUS REX — Powerful bipedal silhouette, articulated roaring jaw & tiny forelimbs.
 */
function buildTyrannosaurusRig(_variant: number, disposables: Array<{ dispose: () => void }>): AnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const hideTex = makeHideTexture('#4c5244', 'rgba(138, 86, 46, 0.36)', 'rgba(202, 148, 82, 0.22)');
  const shadowTex = createContactShadowTexture();
  const bodyMat = new THREE.MeshStandardMaterial({ map: hideTex, roughness: 0.84 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#9c9273', roughness: 0.9 });
  const toothMat = new THREE.MeshStandardMaterial({ color: '#f5efe2', roughness: 0.35 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#f5b041', emissive: '#a16207', emissiveIntensity: 0.45, roughness: 0.14 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#111417', roughness: 0.1 });
  disposables.push(hideTex, shadowTex, bodyMat, bellyMat, toothMat, eyeMat, pupilMat);

  addContactShadow(group, 3.8, 6.2, shadowTex, disposables);

  // Horizontal balanced muscular body
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 2.0, 10, 14), bodyMat);
  torso.rotation.x = Math.PI / 2 - 0.16;
  torso.position.set(0, 2.86, 0.15);
  torso.castShadow = true;
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.86, 12, 10), bellyMat);
  belly.scale.set(0.88, 0.82, 1.38);
  belly.position.set(0, 2.48, 0.35);
  bodyRoot.add(torso, belly);

  // Iconic small 2-fingered forelimbs
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.62, 2.45, 1.15);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.56, 7), bodyMat);
    upper.position.set(0, -0.22, 0.12);
    upper.rotation.x = 0.55;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.4, 6), bodyMat);
    fore.position.set(0, -0.45, 0.34);
    fore.rotation.x = 1.05;
    arm.add(upper, fore);
    bodyRoot.add(arm);
  }

  // Heavy muscular bipedal hind legs with 3-toed feet
  const makeHindLeg = (lx: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 2.55, -0.35);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.82, 7, 10), bodyMat);
    thigh.position.set(0, -0.48, -0.05);
    thigh.rotation.x = -0.22;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 1.32, 8), bodyMat);
    shin.position.set(0, -1.42, -0.18);
    shin.rotation.x = 0.24;
    shin.castShadow = true;
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.68, 8), bodyMat);
    ankle.position.set(0, -2.18, 0.06);
    ankle.rotation.x = -0.18;
    for (let t = -1; t <= 1; t++) {
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.38, 4, 6), bodyMat);
      toe.rotation.x = Math.PI / 2;
      toe.rotation.z = t * 0.24;
      toe.position.set(t * 0.22, -2.44, 0.42);
      g.add(toe);
    }
    g.add(thigh, shin, ankle);
    bodyRoot.add(g);
    return g;
  };
  const legs = [makeHindLeg(-0.78), makeHindLeg(0.78)];

  // Muscular S-neck + sculpted skull + articulated roaring jaw
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 3.25, 1.25);
  const neckGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.3, -0.18),
      new THREE.Vector3(0, 0.28, 0.35),
      new THREE.Vector3(0, 0.78, 1.02),
    ]),
    8, 9, 0.68, 0.48,
  );
  const neck = new THREE.Mesh(neckGeo, bodyMat);
  neck.castShadow = true;
  disposables.push(neckGeo);
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.4, 9, 8), bellyMat);
  throat.scale.set(0.82, 0.85, 1.18);
  throat.position.set(0, 0.66, 1.05);

  const upperSkull = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.92, 8, 12), bodyMat);
  upperSkull.rotation.x = Math.PI / 2;
  upperSkull.scale.set(0.95, 1.0, 0.88);
  upperSkull.position.set(0, 0.86, 1.48);
  upperSkull.castShadow = true;
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.46), bodyMat);
  browL.position.set(-0.32, 1.12, 1.22);
  const browR = browL.clone();
  browR.position.x = 0.32;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), eyeMat);
  eyeL.position.set(-0.38, 1.0, 1.28);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.38;
  const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), pupilMat);
  pupilL.position.set(-0.42, 1.0, 1.32);
  const pupilR = pupilL.clone();
  pupilR.position.x = 0.42;

  // Stylized ivory upper teeth row
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const th = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.14, 5), toothMat);
      th.rotation.x = Math.PI;
      th.position.set(side * 0.24, 0.56, 1.38 + i * 0.2);
      headPivot.add(th);
    }
  }

  // Articulated lower jaw (opens wide during ROAR / DEFEND_TERRITORY!)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.56, 1.05);
  const lowerJaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.84, 6, 9), bellyMat);
  lowerJaw.rotation.x = Math.PI / 2;
  lowerJaw.scale.set(1.05, 1.0, 0.65);
  lowerJaw.position.set(0, -0.06, 0.46);
  jawPivot.add(lowerJaw);

  headPivot.add(neck, throat, upperSkull, browL, browR, eyeL, eyeR, pupilL, pupilR, jawPivot);
  bodyRoot.add(headPivot);

  // Heavy counterweight tail
  const tail = new THREE.Group();
  tail.position.set(0, 2.75, -1.05);
  const tGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.15),
      new THREE.Vector3(0, -0.1, -1.65),
      new THREE.Vector3(0, -0.12, -3.55),
      new THREE.Vector3(0, -0.06, -4.95),
    ]),
    10, 8, 0.68, 0.12,
  );
  const tailMesh = new THREE.Mesh(tGeo, bodyMat);
  tailMesh.castShadow = true;
  tail.add(tailMesh);
  bodyRoot.add(tail);
  disposables.push(tGeo);

  return { group, bodyRoot, headPivot, jawPivot, legs, tail };
}

/**
 * 5. VELOCIRAPTOR — Compact, feathered, agile dromaeosaur with tail fan & sickle claws.
 */
function buildVelociraptorRig(variant: number, disposables: Array<{ dispose: () => void }>): AnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const furTex = createSoftFurTexture(
    variant === 1 ? '#365664' : '#2d5c4c',
    variant === 1 ? 'rgba(218, 224, 212, 0.32)' : 'rgba(204, 128, 62, 0.38)',
  );
  const shadowTex = createContactShadowTexture();
  const bodyMat = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.78 });
  const featherMat = new THREE.MeshStandardMaterial({
    color: variant === 1 ? '#c8a66e' : '#c97b3e',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.14 });
  const clawMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.42 });
  disposables.push(furTex, shadowTex, bodyMat, featherMat, eyeMat, clawMat);

  addContactShadow(group, 1.4, 2.5, shadowTex, disposables);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.66, 8, 12), bodyMat);
  torso.rotation.x = Math.PI / 2 - 0.14;
  torso.position.set(0, 0.94, 0.05);
  torso.castShadow = true;
  bodyRoot.add(torso);

  // Sleek swept feathered wing-arms hugging the torso
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.24, 0.9, 0.28);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.036, 0.38, 6), bodyMat);
    limb.rotation.x = 0.82;
    limb.position.set(side * 0.04, -0.1, 0.14);
    const plumesGeo = new THREE.SphereGeometry(0.16, 7, 5);
    plumesGeo.scale(0.32, 0.72, 1.65);
    const plumes = new THREE.Mesh(plumesGeo, featherMat);
    plumes.rotation.x = -0.25;
    plumes.position.set(side * 0.06, -0.16, 0.02);
    wing.add(limb, plumes);
    bodyRoot.add(wing);
    disposables.push(plumesGeo);
  }

  // Agile runner legs with raised sickle claws
  const makeLeg = (lx: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0.88, -0.12);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.26, 6, 8), bodyMat);
    thigh.position.set(0, -0.16, 0);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.048, 0.56, 7), bodyMat);
    shin.position.set(0, -0.5, -0.05);
    shin.rotation.x = 0.18;
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.24, 4, 6), clawMat);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(0, -0.82, 0.12);
    // Iconic raised curved sickle claw
    const sickle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 5, 8, Math.PI * 0.9), clawMat);
    sickle.position.set(0, -0.78, 0.22);
    sickle.rotation.y = Math.PI / 2;
    g.add(thigh, shin, foot, sickle);
    bodyRoot.add(g);
    return g;
  };
  const legs = [makeLeg(-0.22), makeLeg(0.22)];

  // Feathered crest head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.02, 0.42);
  const neckGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.05, -0.05),
      new THREE.Vector3(0, 0.26, 0.24),
      new THREE.Vector3(0, 0.45, 0.38),
    ]),
    6, 7, 0.18, 0.11,
  );
  const neck = new THREE.Mesh(neckGeo, bodyMat);
  const skull = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.38, 6, 9), bodyMat);
  skull.rotation.x = Math.PI / 2;
  skull.position.set(0, 0.48, 0.56);
  skull.castShadow = true;
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 5), featherMat);
  crest.rotation.x = -1.1;
  crest.position.set(0, 0.58, 0.34);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat);
  eyeL.position.set(-0.1, 0.52, 0.52);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  headPivot.add(neck, skull, crest, eyeL, eyeR);
  bodyRoot.add(headPivot);
  disposables.push(neckGeo);

  // Stiff balancing tail + feathered tail fan!
  const tail = new THREE.Group();
  tail.position.set(0, 0.96, -0.35);
  const tGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.08),
      new THREE.Vector3(0, 0.04, -0.78),
      new THREE.Vector3(0, 0.08, -1.65),
    ]),
    6, 6, 0.18, 0.045,
  );
  const tailMesh = new THREE.Mesh(tGeo, bodyMat);
  const fanGeo = new THREE.SphereGeometry(0.28, 8, 6);
  fanGeo.scale(1.15, 0.18, 1.9);
  const fan = new THREE.Mesh(fanGeo, featherMat);
  fan.position.set(0, 0.08, -1.45);
  tail.add(tailMesh, fan);
  bodyRoot.add(tail);
  disposables.push(tGeo, fanGeo);

  return { group, bodyRoot, headPivot, legs, tail };
}

/**
 * 6. PTERANODON — Soaring flying prehistoric reptile (pterosaur — NOT a dinosaur!).
 * Wide arched wing membranes, backward cranial crest & toothless beak.
 */
function buildPteranodonRig(variant: number, disposables: Array<{ dispose: () => void }>): AnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: variant === 1 ? '#5f6f79' : '#4a606c',
    roughness: 0.78,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: variant === 1 ? '#cfa878' : '#b98f5c',
    roughness: 0.74,
    side: THREE.DoubleSide,
  });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#d9a452', roughness: 0.62 });
  disposables.push(bodyMat, wingMat, beakMat);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.65, 7, 10), bodyMat);
  body.rotation.x = Math.PI / 2;
  bodyRoot.add(body);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.08, 0.48);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 9, 8), bodyMat);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.18, 5), wingMat);
  crest.rotation.x = -Math.PI * 0.56;
  crest.scale.set(0.35, 1.0, 1.0);
  crest.position.set(0, 0.24, -0.52);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.28, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.scale.set(0.65, 1.0, 0.78);
  beak.position.set(0, -0.02, 0.68);
  headPivot.add(skull, crest, beak);
  bodyRoot.add(headPivot);

  const makeWing = (side: number) => {
    const wg = new THREE.Group();
    wg.position.set(side * 0.18, 0.06, 0.08);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.28);
    shape.quadraticCurveTo(side * 1.4, 0.46, side * 3.1, 0.1);
    shape.quadraticCurveTo(side * 2.0, -0.35, side * 0.8, -0.45);
    shape.quadraticCurveTo(side * 0.3, -0.32, 0, -0.28);
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape, 8);
    g.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, wingMat);
    mesh.castShadow = true;
    // Leading bone spar
    const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.022, 3.0, 6), bodyMat);
    spar.rotation.z = side * -Math.PI * 0.5;
    spar.position.set(side * 1.5, 0.03, 0.18);
    wg.add(mesh, spar);
    bodyRoot.add(wg);
    disposables.push(g);
    return wg;
  };
  const wingL = makeWing(-1);
  const wingR = makeWing(1);

  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.45);
  const stub = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 5), bodyMat);
  stub.rotation.x = -Math.PI / 2;
  tail.add(stub);
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs: [], tail, wingL, wingR, isFlying: true };
}

/** Exhaustive builder registry for all 6 Dinosaur Island prehistoric species. */
export const PREHISTORIC_RIG_BUILDERS: Record<
  PrehistoricSpeciesId,
  (variant: number, disposables: Array<{ dispose: () => void }>) => AnimalRigParts
> = {
  brachiosaurus: buildBrachiosaurusRig,
  triceratops: buildTriceratopsRig,
  stegosaurus: buildStegosaurusRig,
  tyrannosaurus: buildTyrannosaurusRig,
  velociraptor: buildVelociraptorRig,
  pteranodon: buildPteranodonRig,
};

/** Procedural species-appropriate animation updater for prehistoric rigs. */
export function animatePrehistoricRig(
  r: AnimalRig,
  st: WildlifeState,
  dt: number,
  elapsed: number,
  idx: number,
): void {
  const k = 1 - Math.exp(-7 * dt);
  const sp = r.agent.def.species;

  if (sp === 'pteranodon' && r.wingL && r.wingR) {
    const flapCycle = Math.sin(elapsed * 2.2 + idx * 1.7);
    const soaring = Math.sin(elapsed * 0.45 + idx) > -0.25;
    const flap = soaring ? flapCycle * 0.14 : flapCycle * 0.48;
    r.wingL.rotation.z = -flap;
    r.wingR.rotation.z = flap;
    r.bodyRoot.rotation.z = Math.sin(elapsed * 0.7 + idx) * 0.12;
    r.headPivot.rotation.x = Math.sin(elapsed * 1.2 + idx) * 0.06;
    return;
  }

  const moving = r.agent.speed > 0.18;
  const gaitSpeed =
    sp === 'brachiosaurus'
      ? 2.8
      : sp === 'triceratops' || sp === 'stegosaurus'
        ? 4.0
        : sp === 'tyrannosaurus'
          ? 4.4
          : st === 'FLEE'
            ? 14.5
            : 8.6;
  if (moving) r.phase += dt * gaitSpeed;

  const legAmp =
    sp === 'brachiosaurus'
      ? moving ? 0.24 : 0
      : sp === 'velociraptor'
        ? st === 'FLEE' ? 0.76 : moving ? 0.48 : 0
        : sp === 'tyrannosaurus'
          ? moving ? 0.44 : 0
          : moving ? 0.3 : 0;

  const swing = Math.sin(r.phase) * legAmp;
  if (r.legs.length === 4) {
    r.legs[0].rotation.x = swing;
    r.legs[3].rotation.x = swing;
    r.legs[1].rotation.x = -swing;
    r.legs[2].rotation.x = -swing;
  } else if (r.legs.length === 2) {
    r.legs[0].rotation.x = swing;
    r.legs[1].rotation.x = -swing;
  }

  let bodyY = moving ? Math.abs(Math.cos(r.phase)) * (sp === 'brachiosaurus' ? 0.1 : 0.06) : Math.sin(elapsed * 1.4 + idx) * 0.02;
  let headPitch = 0;
  let neckPitch = 0;
  let jawOpen = 0;

  if (st === 'BROWSE' && sp === 'brachiosaurus') {
    neckPitch = -0.14 + Math.sin(elapsed * 1.1 + idx) * 0.08;
    headPitch = 0.25 + Math.sin(elapsed * 2.8) * 0.07;
  } else if (st === 'GRAZE') {
    headPitch = sp === 'triceratops' ? 0.46 : 0.42 + Math.sin(elapsed * 2.5 + idx) * 0.06;
  } else if (st === 'REST') {
    bodyY = sp === 'brachiosaurus' ? -0.45 : -0.32;
    headPitch = 0.14;
  } else if (st === 'ROAR' || st === 'DEFEND_TERRITORY') {
    headPitch = -0.24 + Math.sin(elapsed * 8.0) * 0.08;
    jawOpen = 0.56 + Math.sin(elapsed * 10.5) * 0.12;
  } else if (st === 'REACT') {
    headPitch = -0.12;
  } else if (st === 'LOOK_AROUND') {
    headPitch = -0.05;
    if (r.neckPivot) r.neckPivot.rotation.y = Math.sin(elapsed * 0.65 + idx) * 0.22;
  }

  r.bodyRoot.position.y += (bodyY - r.bodyRoot.position.y) * k;
  r.headPivot.rotation.x += (headPitch - r.headPivot.rotation.x) * k;
  if (r.neckPivot) {
    r.neckPivot.rotation.x += (neckPitch - r.neckPivot.rotation.x) * k;
  }
  if (r.jawPivot) {
    r.jawPivot.rotation.x += (jawOpen - r.jawPivot.rotation.x) * k;
  }
  r.tail.rotation.y = Math.sin(elapsed * (st === 'ROAR' ? 6.5 : sp === 'brachiosaurus' ? 1.2 : 2.6) + idx) * 0.18;
}
