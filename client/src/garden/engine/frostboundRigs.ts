import * as THREE from 'three';
import type { WildlifeState } from '../core/wildlife';
import type { AnimalRigParts } from './dinosaurRigs';
import { buildTaperedTube, safeMerge } from './geometryBuilders';
import { createContactShadowTexture, createSoftFurTexture } from './textures';

export type IceAgeSpeciesId =
  | 'woolly_mammoth'
  | 'smilodon'
  | 'woolly_rhinoceros'
  | 'arctic_fox'
  | 'snowy_owl'
  | 'yeti';

export interface FrostAnimalRigParts extends AnimalRigParts {
  trunkPivot?: THREE.Group;
  earL?: THREE.Group;
  earR?: THREE.Group;
  armL?: THREE.Group;
  armR?: THREE.Group;
}

function addShadow(
  parent: THREE.Group,
  sx: number,
  sz: number,
  shadowTex: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>,
): void {
  const g = new THREE.PlaneGeometry(sx, sz);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.y = 0.04;
  parent.add(mesh);
  disposables.push(g, m);
}

/**
 * 1. WOOLLY MAMMOTH — Towering shaggy Pleistocene giant with domed crown,
 * sloping back, skirted fur fringe, articulated swaying trunk, flapping ears,
 * and sweeping curved ivory tusks.
 */
function buildWoollyMammothRig(
  variant: number,
  disposables: Array<{ dispose: () => void }>,
): FrostAnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const furTex = createSoftFurTexture(
    variant === 1 ? '#5e402e' : '#4a3123',
    'rgba(34, 20, 14, 0.45)',
    'rgba(148, 108, 76, 0.25)',
  );
  const shadowTex = createContactShadowTexture();
  const furMat = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.94 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: variant === 1 ? '#452c1e' : '#352217', roughness: 0.96 });
  const tuskMat = new THREE.MeshStandardMaterial({ color: '#f3ebd8', roughness: 0.42, metalness: 0.06 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.16 });
  disposables.push(furTex, shadowTex, furMat, skirtMat, tuskMat, eyeMat);

  addShadow(group, 3.8, 5.2, shadowTex, disposables);

  // Shaggy high-shouldered mammoth torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(1.18, 1.95, 10, 16), furMat);
  torso.rotation.x = Math.PI / 2 - 0.18;
  torso.position.set(0, 2.25, -0.1);
  torso.castShadow = true;
  torso.receiveShadow = true;
  const hump = new THREE.Mesh(new THREE.SphereGeometry(1.08, 14, 12), furMat);
  hump.scale.set(1.02, 1.15, 0.96);
  hump.position.set(0, 2.95, 0.72);
  hump.castShadow = true;
  // Shaggy lower fur skirt hiding upper thighs
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.28, 0.95, 14, 1, true), skirtMat);
  skirt.rotation.x = -0.1;
  skirt.position.set(0, 1.52, -0.05);
  skirt.scale.set(1.02, 1.0, 1.45);
  skirt.castShadow = true;
  bodyRoot.add(torso, hump, skirt);

  // Domed head + flapping ears + ivory tusks + articulated curved trunk
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 2.75, 1.42);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.76, 14, 12), furMat);
  skull.scale.set(0.95, 1.18, 0.94);
  skull.castShadow = true;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), furMat);
  crown.scale.set(0.9, 1.25, 0.84);
  crown.position.set(0, 0.56, -0.04);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), eyeMat);
  eyeL.position.set(-0.56, 0.06, 0.44);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.56;
  headPivot.add(skull, crown, eyeL, eyeR);

  // Rounded woolly ears
  const earGeo = new THREE.SphereGeometry(0.32, 10, 8);
  earGeo.scale(0.28, 1.15, 0.86);
  const earL = new THREE.Group();
  earL.position.set(-0.72, 0.14, 0.04);
  const earLM = new THREE.Mesh(earGeo, skirtMat);
  earLM.position.x = -0.1;
  earL.add(earLM);
  const earR = new THREE.Group();
  earR.position.set(0.72, 0.14, 0.04);
  const earRM = new THREE.Mesh(earGeo, skirtMat);
  earRM.position.x = 0.1;
  earR.add(earRM);
  headPivot.add(earL, earR);

  // Iconic massive curved ivory tusks!
  const tuskParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    tuskParts.push(
      buildTaperedTube(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.36, -0.26, 0.46),
          new THREE.Vector3(side * 0.62, -0.82, 1.25),
          new THREE.Vector3(side * 0.78, -0.58, 2.08),
          new THREE.Vector3(side * 0.44, 0.24, 2.55),
        ]),
        14,
        8,
        0.145,
        0.032,
      ),
    );
  }
  const tusks = new THREE.Mesh(safeMerge(tuskParts), tuskMat);
  tusks.castShadow = true;
  headPivot.add(tusks);

  // Articulated swaying trunk
  const trunkPivot = new THREE.Group();
  trunkPivot.position.set(0, -0.24, 0.64);
  const trunkGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.68, 0.22),
      new THREE.Vector3(0, -1.35, 0.12),
      new THREE.Vector3(0, -1.72, 0.36),
    ]),
    12,
    8,
    0.26,
    0.1,
  );
  const trunk = new THREE.Mesh(trunkGeo, furMat);
  trunk.castShadow = true;
  trunkPivot.add(trunk);
  headPivot.add(trunkPivot);
  bodyRoot.add(headPivot);

  // Sturdy shaggy pillar legs
  const legGeo = new THREE.CylinderGeometry(0.32, 0.27, 1.48, 10);
  const footGeo = new THREE.CylinderGeometry(0.3, 0.34, 0.2, 10);
  const makeLeg = (lx: number, lz: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 1.42, lz);
    const m = new THREE.Mesh(legGeo, furMat);
    m.position.y = -0.65;
    m.castShadow = true;
    const f = new THREE.Mesh(footGeo, skirtMat);
    f.position.y = -1.32;
    g.add(m, f);
    bodyRoot.add(g);
    return g;
  };
  const legs = [
    makeLeg(-0.62, 0.78),
    makeLeg(0.62, 0.78),
    makeLeg(-0.58, -0.92),
    makeLeg(0.58, -0.92),
  ];

  // Tufted tail
  const tail = new THREE.Group();
  tail.position.set(0, 2.0, -1.48);
  const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.85, 6), skirtMat);
  tStem.position.set(0, -0.4, -0.08);
  tStem.rotation.x = 0.22;
  const tTuft = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), skirtMat);
  tTuft.position.set(0, -0.82, -0.18);
  tail.add(tStem, tTuft);
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs, tail, trunkPivot, earL, earR };
}

/**
 * 2. SMILODON (SABER-TOOTHED CAT) — Muscular feline predator with deep shoulders,
 * pale frosted spotted fur, bobtail, and unmistakable long curved canine sabers.
 */
function buildSmilodonRig(
  variant: number,
  disposables: Array<{ dispose: () => void }>,
): FrostAnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const furTex = createSoftFurTexture(
    variant === 1 ? '#d4c3a7' : '#c69e6d',
    'rgba(82, 56, 34, 0.34)',
    'rgba(62, 42, 26, 0.42)',
  );
  const shadowTex = createContactShadowTexture();
  const furMat = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.84 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#f0e7d6', roughness: 0.9 });
  const fangMat = new THREE.MeshStandardMaterial({ color: '#fff8ea', roughness: 0.28 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#261e1a', roughness: 0.35 });
  disposables.push(furTex, shadowTex, furMat, bellyMat, fangMat, noseMat);

  addShadow(group, 1.8, 3.2, shadowTex, disposables);

  // Muscular stalking torso (higher powerful front shoulders)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.96, 8, 14), furMat);
  torso.rotation.x = Math.PI / 2 - 0.1;
  torso.position.set(0, 0.88, 0);
  torso.castShadow = true;
  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), furMat);
  shoulder.scale.set(0.96, 1.08, 0.94);
  shoulder.position.set(0, 0.94, 0.46);
  shoulder.castShadow = true;
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), bellyMat);
  belly.scale.set(0.9, 0.65, 1.5);
  belly.position.set(0, 0.68, 0.08);
  bodyRoot.add(torso, shoulder, belly);

  // Head + articulated jaw + twin signature saber canines!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.06, 0.72);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), furMat);
  head.scale.set(1.06, 0.94, 1.12);
  head.castShadow = true;
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), bellyMat);
  muzzle.scale.set(1.18, 0.78, 1.05);
  muzzle.position.set(0, -0.02, 0.25);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), noseMat);
  nose.position.set(0, 0.04, 0.37);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), new THREE.MeshStandardMaterial({ color: '#e6b84c', roughness: 0.18 }));
  eyeL.position.set(-0.14, 0.08, 0.26);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.14;
  const earGeo = new THREE.ConeGeometry(0.085, 0.16, 6);
  const earL = new THREE.Mesh(earGeo, furMat);
  earL.position.set(-0.2, 0.24, 0.0);
  earL.rotation.z = 0.35;
  const earR = new THREE.Mesh(earGeo, furMat);
  earR.position.set(0.2, 0.24, 0.0);
  earR.rotation.z = -0.35;

  // Signature curved long saber-tooth canines!
  const saberParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    saberParts.push(
      buildTaperedTube(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.09, -0.05, 0.31),
          new THREE.Vector3(side * 0.095, -0.22, 0.34),
          new THREE.Vector3(side * 0.09, -0.36, 0.28),
        ]),
        8,
        6,
        0.028,
        0.006,
      ),
    );
  }
  const sabers = new THREE.Mesh(safeMerge(saberParts), fangMat);
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.1, 0.12);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.24), bellyMat);
  jaw.position.set(0, -0.03, 0.12);
  jawPivot.add(jaw);

  headPivot.add(head, muzzle, nose, eyeL, eyeR, earL, earR, sabers, jawPivot);
  bodyRoot.add(headPivot);

  const legGeo = new THREE.CapsuleGeometry(0.115, 0.38, 6, 10);
  const pawGeo = new THREE.SphereGeometry(0.118, 8, 6);
  const makeLeg = (lx: number, lz: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0.62, lz);
    const m = new THREE.Mesh(legGeo, furMat);
    m.position.y = -0.26;
    m.castShadow = true;
    const p = new THREE.Mesh(pawGeo, bellyMat);
    p.scale.set(1.1, 0.56, 1.25);
    p.position.set(0, -0.52, 0.04);
    g.add(m, p);
    bodyRoot.add(g);
    return g;
  };
  const legs = [
    makeLeg(-0.26, 0.48),
    makeLeg(0.26, 0.48),
    makeLeg(-0.24, -0.46),
    makeLeg(0.24, -0.46),
  ];

  // Classic short Smilodon bobtail
  const tail = new THREE.Group();
  tail.position.set(0, 0.9, -0.76);
  const tMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.26, 5, 8), furMat);
  tMesh.rotation.x = 0.85;
  tMesh.position.set(0, -0.04, -0.14);
  tail.add(tMesh);
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs, tail, jawPivot };
}

/**
 * 3. WOOLLY RHINOCEROS — Low-slung armored wool coat, prominent shoulder hump,
 * long heavy head, and twin curved anterior/rear horns.
 */
function buildWoollyRhinoRig(
  variant: number,
  disposables: Array<{ dispose: () => void }>,
): FrostAnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const furTex = createSoftFurTexture(
    variant === 1 ? '#5c4b42' : '#6c4d3a',
    'rgba(40, 28, 22, 0.44)',
  );
  const shadowTex = createContactShadowTexture();
  const coatMat = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.95 });
  const hornMat = new THREE.MeshStandardMaterial({ color: '#d8ceb8', roughness: 0.52 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 0.78 });
  disposables.push(furTex, shadowTex, coatMat, hornMat, hoofMat);

  addShadow(group, 2.5, 4.0, shadowTex, disposables);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.72, 1.35, 9, 14), coatMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 1.18, 0);
  torso.castShadow = true;
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), coatMat);
  hump.scale.set(0.92, 1.15, 0.95);
  hump.position.set(0, 1.56, 0.48);
  hump.castShadow = true;
  bodyRoot.add(torso, hump);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.18, 0.98);
  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.56, 8, 12), coatMat);
  head.rotation.x = Math.PI / 2 + 0.38;
  head.position.set(0, -0.05, 0.36);
  head.castShadow = true;
  const frontHorn = new THREE.Mesh(
    buildTaperedTube(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.1, 0.62),
        new THREE.Vector3(0, 0.25, 0.85),
        new THREE.Vector3(0, 0.65, 0.78),
      ]),
      9,
      6,
      0.11,
      0.025,
    ),
    hornMat,
  );
  const rearHorn = new THREE.Mesh(
    buildTaperedTube(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.08, 0.38),
        new THREE.Vector3(0, 0.36, 0.44),
      ]),
      6,
      6,
      0.085,
      0.02,
    ),
    hornMat,
  );
  const earGeo = new THREE.SphereGeometry(0.085, 8, 6);
  earGeo.scale(0.65, 1.45, 0.55);
  const earL = new THREE.Mesh(earGeo, coatMat);
  earL.position.set(-0.24, 0.24, 0.08);
  const earR = earL.clone();
  earR.position.x = 0.24;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), hoofMat);
  eyeL.position.set(-0.25, 0.04, 0.32);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.25;
  headPivot.add(head, frontHorn, rearHorn, earL, earR, eyeL, eyeR);
  bodyRoot.add(headPivot);

  const legGeo = new THREE.CylinderGeometry(0.19, 0.16, 0.78, 8);
  const hoofGeo = new THREE.CylinderGeometry(0.17, 0.19, 0.12, 8);
  const makeLeg = (lx: number, lz: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0.78, lz);
    const m = new THREE.Mesh(legGeo, coatMat);
    m.position.y = -0.35;
    m.castShadow = true;
    const h = new THREE.Mesh(hoofGeo, hoofMat);
    h.position.y = -0.74;
    g.add(m, h);
    bodyRoot.add(g);
    return g;
  };
  const legs = [
    makeLeg(-0.46, 0.56),
    makeLeg(0.46, 0.56),
    makeLeg(-0.44, -0.58),
    makeLeg(0.44, -0.58),
  ];

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.025, 0.42, 6), hoofMat);
  tail.position.set(0, 1.05, -1.04);
  tail.rotation.x = 0.42;
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs, tail };
}

/**
 * 4. ARCTIC FOX — Small playful bright snow-white winter fox with bushy curved tail,
 * bright dark eyes, pointed ears, and quick bounding movements.
 */
function buildArcticFoxRig(
  variant: number,
  disposables: Array<{ dispose: () => void }>,
): FrostAnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const coatMat = new THREE.MeshStandardMaterial({
    color: variant === 1 ? '#dce6f2' : '#f4f8fc',
    roughness: 0.9,
  });
  const tipMat = new THREE.MeshStandardMaterial({ color: '#c4d4e6', roughness: 0.94 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e252e', roughness: 0.3 });
  const shadowTex = createContactShadowTexture();
  disposables.push(coatMat, tipMat, darkMat, shadowTex);

  addShadow(group, 1.0, 1.6, shadowTex, disposables);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.46, 7, 12), coatMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.42, 0);
  torso.castShadow = true;
  bodyRoot.add(torso);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0.32);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), coatMat);
  head.scale.set(1.05, 0.92, 1.12);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 8), coatMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.02, 0.22);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), darkMat);
  nose.position.set(0, -0.01, 0.33);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), darkMat);
  eyeL.position.set(-0.08, 0.05, 0.16);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.08;
  const earGeo = new THREE.ConeGeometry(0.055, 0.14, 6);
  const earL = new THREE.Mesh(earGeo, coatMat);
  earL.position.set(-0.11, 0.18, -0.02);
  earL.rotation.z = 0.2;
  const earR = new THREE.Mesh(earGeo, coatMat);
  earR.position.set(0.11, 0.18, -0.02);
  earR.rotation.z = -0.2;
  headPivot.add(head, snout, nose, eyeL, eyeR, earL, earR);
  bodyRoot.add(headPivot);

  const legGeo = new THREE.CylinderGeometry(0.045, 0.032, 0.34, 7);
  const makeLeg = (lx: number, lz: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0.34, lz);
    const m = new THREE.Mesh(legGeo, coatMat);
    m.position.y = -0.17;
    m.castShadow = true;
    g.add(m);
    bodyRoot.add(g);
    return g;
  };
  const legs = [
    makeLeg(-0.11, 0.22),
    makeLeg(0.11, 0.22),
    makeLeg(-0.11, -0.22),
    makeLeg(0.11, -0.22),
  ];

  // Fluffy oversized winter brush tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.44, -0.34);
  const tBrush = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.36, 6, 10), tipMat);
  tBrush.rotation.x = Math.PI / 2 - 0.35;
  tBrush.position.set(0, 0.04, -0.22);
  tail.add(tBrush);
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs, tail };
}

/**
 * 5. SNOWY OWL — Plump snow-white raptor with subtle dark plumage flecks,
 * golden eyes, folded/sweeping feathered wings for both perching and gliding.
 */
function buildSnowyOwlRig(
  variant: number,
  disposables: Array<{ dispose: () => void }>,
): FrostAnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const plumTex = createSoftFurTexture(
    '#f6f9fc',
    variant === 1 ? 'rgba(84, 98, 114, 0.28)' : 'rgba(116, 128, 142, 0.16)',
  );
  const plumMat = new THREE.MeshStandardMaterial({ map: plumTex, roughness: 0.88 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#f5b83d', emissive: '#a66b0a', emissiveIntensity: 0.35, roughness: 0.18 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#262d36', roughness: 0.4 });
  disposables.push(plumTex, plumMat, eyeMat, beakMat);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.34, 8, 12), plumMat);
  body.position.set(0, 0.34, 0);
  body.castShadow = true;
  bodyRoot.add(body);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.62, 0.04);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), plumMat);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), eyeMat);
  eyeL.position.set(-0.085, 0.02, 0.18);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.085;
  const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), beakMat);
  pupilL.position.set(-0.085, 0.02, 0.218);
  const pupilR = pupilL.clone();
  pupilR.position.x = 0.085;
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.1, 5), beakMat);
  beak.rotation.x = Math.PI / 2 + 0.3;
  beak.position.set(0, -0.02, 0.22);
  headPivot.add(head, eyeL, eyeR, pupilL, pupilR, beak);
  bodyRoot.add(headPivot);

  const wingGeo = new THREE.BoxGeometry(0.95, 0.06, 0.42);
  wingGeo.translate(0.45, 0, 0);
  const wingL = new THREE.Group();
  wingL.position.set(-0.18, 0.4, 0);
  const wLM = new THREE.Mesh(wingGeo, plumMat);
  wLM.rotation.y = Math.PI;
  wLM.castShadow = true;
  wingL.add(wLM);

  const wingR = new THREE.Group();
  wingR.position.set(0.18, 0.4, 0);
  const wRM = new THREE.Mesh(wingGeo, plumMat);
  wRM.castShadow = true;
  wingR.add(wRM);
  bodyRoot.add(wingL, wingR);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 6), plumMat);
  tail.rotation.x = -Math.PI / 2 - 0.15;
  tail.position.set(0, 0.22, -0.32);
  bodyRoot.add(tail);

  return { group, bodyRoot, headPivot, legs: [], tail, wingL, wingR, isFlying: true };
}

/**
 * 6. FROSTBOUND YETI — Large white-furred mythical folklore creature dwelling
 * peacefully on Yeti's Peak. Clearly classified as mythical in the Wildlife Journal.
 */
function buildYetiRig(
  _variant: number,
  disposables: Array<{ dispose: () => void }>,
): FrostAnimalRigParts {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const furTex = createSoftFurTexture('#eef5fc', 'rgba(155, 188, 224, 0.42)');
  const shadowTex = createContactShadowTexture();
  const furMat = new THREE.MeshStandardMaterial({ map: furTex, roughness: 0.94 });
  const faceMat = new THREE.MeshStandardMaterial({ color: '#7b9ab8', roughness: 0.72 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#bdefff',
    emissive: '#38bdf8',
    emissiveIntensity: 0.65,
    roughness: 0.18,
  });
  const clawMat = new THREE.MeshStandardMaterial({ color: '#d9e6f2', roughness: 0.6 });
  disposables.push(furTex, shadowTex, furMat, faceMat, eyeMat, clawMat);

  addShadow(group, 2.8, 2.8, shadowTex, disposables);

  // Broad fluffy mythical torso + shaggy shoulder ruff
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.86, 1.15, 10, 16), furMat);
  torso.position.set(0, 2.15, 0);
  torso.scale.set(1.08, 1.0, 0.88);
  torso.castShadow = true;
  const chestRuff = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 12), furMat);
  chestRuff.scale.set(1.16, 0.76, 0.9);
  chestRuff.position.set(0, 2.68, 0.08);
  chestRuff.castShadow = true;
  bodyRoot.add(torso, chestRuff);

  // Expressive head + soft icy-blue face + friendly glowing eyes
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 3.18, 0.18);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), furMat);
  head.scale.set(1.04, 1.08, 0.96);
  head.castShadow = true;
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), faceMat);
  face.scale.set(1.0, 0.88, 0.62);
  face.position.set(0, -0.02, 0.36);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.28), furMat);
  brow.position.set(0, 0.22, 0.44);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), eyeMat);
  eyeL.position.set(-0.14, 0.08, 0.56);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.14;
  // Subtle rounded horns / tufted crest for unmistakable mythical silhouette
  const crestParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    crestParts.push(
      buildTaperedTube(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.34, 0.36, 0.04),
          new THREE.Vector3(side * 0.48, 0.56, 0.02),
          new THREE.Vector3(side * 0.42, 0.72, 0.12),
        ]),
        6,
        5,
        0.075,
        0.02,
      ),
    );
  }
  const crest = new THREE.Mesh(safeMerge(crestParts), clawMat);
  headPivot.add(head, face, brow, eyeL, eyeR, crest);
  bodyRoot.add(headPivot);

  // Long expressive arms that wave calmly when approached!
  const armGeo = new THREE.CapsuleGeometry(0.27, 1.25, 8, 12);
  const handGeo = new THREE.SphereGeometry(0.3, 10, 8);
  const makeArm = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 1.05, 2.75, 0.06);
    const m = new THREE.Mesh(armGeo, furMat);
    m.position.y = -0.78;
    m.rotation.z = side * 0.14;
    m.castShadow = true;
    const h = new THREE.Mesh(handGeo, faceMat);
    h.position.set(side * 0.1, -1.52, 0.08);
    g.add(m, h);
    bodyRoot.add(g);
    return g;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Heavy bipedal legs + huge snow-track feet!
  const legGeo = new THREE.CapsuleGeometry(0.31, 0.85, 8, 10);
  const footGeo = new THREE.BoxGeometry(0.56, 0.24, 0.88);
  const makeLeg = (lx: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 1.28, 0);
    const m = new THREE.Mesh(legGeo, furMat);
    m.position.y = -0.58;
    m.castShadow = true;
    const f = new THREE.Mesh(footGeo, faceMat);
    f.position.set(0, -1.16, 0.18);
    g.add(m, f);
    bodyRoot.add(g);
    return g;
  };
  const legs = [makeLeg(-0.46), makeLeg(0.46)];

  const tail = new THREE.Group();
  return { group, bodyRoot, headPivot, legs, tail, armL, armR };
}

export const ICE_AGE_RIG_BUILDERS: Record<
  IceAgeSpeciesId,
  (variant: number, disposables: Array<{ dispose: () => void }>) => FrostAnimalRigParts
> = {
  woolly_mammoth: buildWoollyMammothRig,
  smilodon: buildSmilodonRig,
  woolly_rhinoceros: buildWoollyRhinoRig,
  arctic_fox: buildArcticFoxRig,
  snowy_owl: buildSnowyOwlRig,
  yeti: buildYetiRig,
};

export function animateIceAgeRig(
  rig: FrostAnimalRigParts & { phase: number; agent: { def: { species: string }; speed: number } },
  state: WildlifeState,
  dt: number,
  elapsed: number,
  idx: number,
): void {
  const sp = rig.agent.def.species as IceAgeSpeciesId;
  const k = 1 - Math.exp(-7 * dt);

  if (sp === 'snowy_owl') {
    if (state === 'GLIDE') {
      rig.bodyRoot.rotation.x = 0.24;
      const flap = Math.sin(elapsed * 5.8 + idx) * 0.42;
      if (rig.wingL) rig.wingL.rotation.z = flap;
      if (rig.wingR) rig.wingR.rotation.z = -flap;
    } else {
      rig.bodyRoot.rotation.x = 0;
      if (rig.wingL) rig.wingL.rotation.z = 1.25;
      if (rig.wingR) rig.wingR.rotation.z = -1.25;
      rig.headPivot.rotation.y = Math.sin(elapsed * 1.1 + idx) * 0.52;
    }
    return;
  }

  if (sp === 'yeti') {
    const moving = rig.agent.speed > 0.2;
    if (moving) rig.phase += dt * 4.5;
    const swing = moving ? Math.sin(rig.phase) * 0.34 : 0;
    if (rig.legs.length >= 2) {
      rig.legs[0].rotation.x = swing;
      rig.legs[1].rotation.x = -swing;
    }
    let bodyY = moving ? Math.abs(Math.cos(rig.phase)) * 0.1 : Math.sin(elapsed * 1.6) * 0.04;
    let armRX = -swing * 0.65;
    let armRZ = 0;
    if (state === 'REACT') {
      // Friendly mysterious Yeti greeting wave from the snowy summit!
      armRX = -2.4 + Math.sin(elapsed * 5.0) * 0.28;
      armRZ = 0.35 + Math.cos(elapsed * 5.0) * 0.18;
    } else if (state === 'REST') {
      bodyY = -0.6;
    }
    rig.bodyRoot.position.y += (bodyY - rig.bodyRoot.position.y) * k;
    if (rig.armL) rig.armL.rotation.x += (swing * 0.65 - rig.armL.rotation.x) * k;
    if (rig.armR) {
      rig.armR.rotation.x += (armRX - rig.armR.rotation.x) * k;
      rig.armR.rotation.z += (armRZ - rig.armR.rotation.z) * k;
    }
    rig.headPivot.rotation.y = state === 'LOOK_AROUND' ? Math.sin(elapsed * 0.9) * 0.45 : 0;
    return;
  }

  const moving = rig.agent.speed > 0.2;
  if (moving) {
    rig.phase += dt * (sp === 'arctic_fox' ? (state === 'FLEE' ? 16 : 10.5) : sp === 'woolly_mammoth' ? 4.2 : 6.2);
  }
  const amp = sp === 'arctic_fox' && state === 'FLEE' ? 0.72 : sp === 'woolly_mammoth' ? 0.26 : moving ? 0.4 : 0;
  const swing = Math.sin(rig.phase) * amp;
  if (rig.legs.length >= 4) {
    rig.legs[0].rotation.x = swing;
    rig.legs[3].rotation.x = swing;
    rig.legs[1].rotation.x = -swing;
    rig.legs[2].rotation.x = -swing;
  }

  let bodyY = moving
    ? Math.abs(Math.cos(rig.phase)) * (sp === 'arctic_fox' ? 0.08 : 0.05)
    : Math.sin(elapsed * 1.5 + idx) * 0.02;
  let headPitch = 0;
  if (state === 'GRAZE') {
    headPitch = sp === 'woolly_mammoth' ? 0.25 : 0.56;
  } else if (state === 'REST') {
    bodyY = sp === 'woolly_mammoth' ? -0.52 : -0.3;
    headPitch = 0.14;
  } else if (state === 'ROAR' || state === 'DEFEND_TERRITORY') {
    headPitch = -0.18 + Math.sin(elapsed * 8.5) * 0.06;
  }
  rig.bodyRoot.position.y += (bodyY - rig.bodyRoot.position.y) * k;
  rig.headPivot.rotation.x += (headPitch - rig.headPivot.rotation.x) * k;

  if (rig.trunkPivot) {
    const trunkTarget =
      state === 'GRAZE'
        ? 0.48 + Math.sin(elapsed * 2.1 + idx) * 0.16
        : state === 'LOOK_AROUND'
          ? -0.25 + Math.sin(elapsed * 1.8 + idx) * 0.2
          : Math.sin(elapsed * 1.4 + idx) * 0.14;
    rig.trunkPivot.rotation.x += (trunkTarget - rig.trunkPivot.rotation.x) * k;
    rig.trunkPivot.rotation.z = Math.sin(elapsed * 1.15 + idx) * 0.12;
  }
  if (rig.earL && rig.earR) {
    const flap = Math.sin(elapsed * 2.2 + idx) * 0.1;
    rig.earL.rotation.y = flap;
    rig.earR.rotation.y = -flap;
  }
  if (rig.jawPivot) {
    const open = state === 'ROAR' || state === 'DEFEND_TERRITORY' ? 0.48 : 0;
    rig.jawPivot.rotation.x += (open - rig.jawPivot.rotation.x) * k;
  }
  if (rig.tail) {
    rig.tail.rotation.y = Math.sin(elapsed * (sp === 'arctic_fox' ? 5.2 : 2.8) + idx) * 0.3;
  }
}
