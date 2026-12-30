import * as THREE from 'three';
import type { MonkeySpeciesKind, MonkeyState, MonkeySubAction } from '../core/monkeyAI';
import { createSoftFurTexture } from './textures';

export interface MonkeyRigParts {
  group: THREE.Group;
  bodyRoot: THREE.Group;
  headPivot: THREE.Group;
  jawPivot: THREE.Group;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  tailSegments: THREE.Group[];
  bananaGroup: THREE.Group;
  bananaPulp: THREE.Mesh;
  bananaPeels: THREE.Group[];
  blinkTimer: number;
  isGolden: boolean;
}

export interface SharedMonkeyMaterials {
  coats: Map<number, THREE.MeshStandardMaterial>;
  belly: THREE.MeshStandardMaterial;
  faceSkin: THREE.MeshStandardMaterial;
  goldenFace: THREE.MeshStandardMaterial;
  eyeDark: THREE.MeshStandardMaterial;
  eyeHighlight: THREE.MeshBasicMaterial;
  cheek: THREE.MeshStandardMaterial;
  bananaYellow: THREE.MeshStandardMaterial;
  bananaCream: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  dispose: () => void;
}

/** Shared materials & procedural fur textures reused across all monkeys (zero cloning per monkey). */
export function createSharedMonkeyMaterials(): SharedMonkeyMaterials {
  const coats = new Map<number, THREE.MeshStandardMaterial>();
  const textures: THREE.Texture[] = [];
  const paletteDefs: Array<[number, string, string]> = [
    [0, '#8d5529', 'rgba(196, 140, 86, 0.35)'], // Warm chestnut capuchin
    [1, '#b57b3c', 'rgba(232, 186, 120, 0.32)'], // Golden tawny macaque
    [2, '#5e3b24', 'rgba(150, 108, 72, 0.35)'], // Dark-crowned jungle monkey
    [3, '#f0d89e', 'rgba(255, 246, 214, 0.45)'], // Rare Golden Sanctuary Langur
  ];
  for (const [id, base, spot] of paletteDefs) {
    const tex = createSoftFurTexture(base, spot);
    textures.push(tex);
    coats.set(id, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.84 }));
  }

  const belly = new THREE.MeshStandardMaterial({ color: '#edd4ab', roughness: 0.88 });
  const faceSkin = new THREE.MeshStandardMaterial({ color: '#f0ccb0', roughness: 0.78 });
  const goldenFace = new THREE.MeshStandardMaterial({ color: '#473c36', roughness: 0.76 });
  const eyeDark = new THREE.MeshStandardMaterial({ color: '#181412', roughness: 0.14 });
  const eyeHighlight = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const cheek = new THREE.MeshStandardMaterial({ color: '#e69890', roughness: 0.7 });
  const bananaYellow = new THREE.MeshStandardMaterial({ color: '#f7c934', roughness: 0.52 });
  const bananaCream = new THREE.MeshStandardMaterial({ color: '#fff3c4', roughness: 0.65 });

  return {
    coats,
    belly,
    faceSkin,
    goldenFace,
    eyeDark,
    eyeHighlight,
    cheek,
    bananaYellow,
    bananaCream,
    textures,
    dispose: () => {
      coats.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      belly.dispose();
      faceSkin.dispose();
      goldenFace.dispose();
      eyeDark.dispose();
      eyeHighlight.dispose();
      cheek.dispose();
      bananaYellow.dispose();
      bananaCream.dispose();
    },
  };
}

/**
 * Stylized articulated monkey rig with natural proportions, expressive face,
 * blinking eyes, articulated limbs, 3-segment curling tail, and an interactive
 * peeling banana held right in its hand.
 */
export function buildMonkeyRig(
  species: MonkeySpeciesKind,
  variant: number,
  mats: SharedMonkeyMaterials,
): MonkeyRigParts {
  const isGolden = species === 'golden_langur';
  const coatMat = mats.coats.get(isGolden ? 3 : variant % 3) ?? mats.coats.get(0)!;
  const faceMat = isGolden ? mats.goldenFace : mats.faceSkin;
  const scale = isGolden ? 1.12 : 0.92 + (variant % 3) * 0.06;

  const group = new THREE.Group();
  group.scale.setScalar(scale);

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  // Tapered natural torso + soft belly patch
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 8, 12), coatMat);
  torso.position.set(0, 0.56, 0);
  torso.rotation.x = 0.24;
  torso.castShadow = true;
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), mats.belly);
  belly.scale.set(0.95, 1.32, 0.65);
  belly.position.set(0, 0.56, 0.11);
  belly.rotation.x = 0.24;
  const hip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), coatMat);
  hip.position.set(0, 0.4, -0.05);
  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8), coatMat);
  shoulder.position.set(0, 0.72, 0.05);
  bodyRoot.add(torso, belly, hip, shoulder);

  // Articulated Head with expressive face mask, ears, brow ridge, cheeks, blinking eyes & jaw
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.88, 0.09);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), coatMat);
  cranium.scale.set(1.04, 0.98, 1.02);
  cranium.castShadow = true;
  const crownTuft = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.13, 8), coatMat);
  crownTuft.position.set(0, 0.19, -0.02);
  crownTuft.rotation.x = -0.25;
  const faceMask = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), faceMat);
  faceMask.scale.set(1.06, 0.92, 0.65);
  faceMask.position.set(0, -0.01, 0.13);

  // Cupped ears framed outward
  const earL = new THREE.Group();
  earL.position.set(-0.185, 0.02, 0.01);
  const earOuterL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 9, 7), coatMat);
  earOuterL.scale.set(0.55, 1.0, 0.95);
  const earInnerL = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), faceMat);
  earInnerL.scale.set(0.45, 0.85, 0.85);
  earInnerL.position.set(-0.015, 0, 0.015);
  earL.add(earOuterL, earInnerL);
  const earR = earL.clone();
  earR.position.x = 0.185;
  earR.children[1].position.x = 0.015;

  // Expressive glossy eyes with crisp sclera highlights
  const eyeGeo = new THREE.SphereGeometry(0.032, 8, 7);
  const eyeL = new THREE.Mesh(eyeGeo, mats.eyeDark);
  eyeL.position.set(-0.062, 0.035, 0.198);
  const hiL = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 5), mats.eyeHighlight);
  hiL.position.set(-0.008, 0.01, 0.027);
  eyeL.add(hiL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.062;

  const browL = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.055, 4, 6), coatMat);
  browL.rotation.z = Math.PI / 2 - 0.12;
  browL.position.set(-0.065, 0.088, 0.185);
  const browR = browL.clone();
  browR.rotation.z = Math.PI / 2 + 0.12;
  browR.position.x = 0.065;

  const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 6), mats.cheek);
  cheekL.scale.set(1.25, 0.72, 0.5);
  cheekL.position.set(-0.095, -0.025, 0.182);
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.095;

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 7, 5), mats.eyeDark);
  nose.scale.set(1.2, 0.85, 0.8);
  nose.position.set(0, -0.015, 0.22);

  // Articulated jaw/mouth for eating & friendly chattering
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.065, 0.145);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.062, 9, 7), faceMat);
  muzzle.scale.set(1.18, 0.65, 0.9);
  muzzle.position.set(0, -0.01, 0.045);
  jawPivot.add(muzzle);

  headPivot.add(cranium, crownTuft, faceMask, earL, earR, eyeL, eyeR, browL, browR, cheekL, cheekR, nose, jawPivot);
  bodyRoot.add(headPivot);

  // Articulated Arms (upper + forearm + hand)
  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.175, 0.72, 0.06);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.24, 6, 8), coatMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.22, 6, 8), coatMat);
    fore.position.set(0, -0.36, 0.03);
    fore.rotation.x = -0.2;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), faceMat);
    hand.scale.set(0.95, 0.78, 1.15);
    hand.position.set(0, -0.49, 0.06);
    pivot.add(upper, fore, hand);
    bodyRoot.add(pivot);
    return pivot;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Interactive held Banana prop inside right hand with 3 peeling flaps!
  const bananaGroup = new THREE.Group();
  bananaGroup.position.set(-0.02, -0.5, 0.1);
  bananaGroup.rotation.set(0.4, 0, -0.35);
  bananaGroup.visible = false;

  const bananaPulp = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.034, 0.15, 6, 8),
    mats.bananaCream,
  );
  bananaPulp.position.y = 0.07;
  bananaGroup.add(bananaPulp);

  const bananaPeels: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const peelPivot = new THREE.Group();
    const ang = (i / 3) * Math.PI * 2;
    peelPivot.position.set(Math.cos(ang) * 0.025, 0.0, Math.sin(ang) * 0.025);
    peelPivot.rotation.y = ang;
    const flap = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.018, 0.13, 4, 6),
      mats.bananaYellow,
    );
    flap.position.set(0, 0.07, 0);
    peelPivot.add(flap);
    bananaGroup.add(peelPivot);
    bananaPeels.push(peelPivot);
  }
  armR.add(bananaGroup);

  // Articulated Legs
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.115, 0.4, -0.02);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.22, 6, 8), coatMat);
    thigh.position.y = -0.14;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 6, 8), coatMat);
    shin.position.set(0, -0.32, -0.02);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), faceMat);
    foot.scale.set(0.85, 0.65, 1.45);
    foot.position.set(0, -0.41, 0.04);
    pivot.add(thigh, shin, foot);
    bodyRoot.add(pivot);
    return pivot;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // 3-segment curling articulated tail (moves gracefully in every state!)
  const tailSegments: THREE.Group[] = [];
  let parentObj: THREE.Object3D = bodyRoot;
  for (let s = 0; s < 3; s++) {
    const seg = new THREE.Group();
    seg.position.set(0, s === 0 ? 0.42 : 0.25, s === 0 ? -0.18 : 0);
    const len = 0.26 - s * 0.03;
    const rad = Math.max(0.024, 0.042 - s * 0.008);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(rad, len, 5, 7), coatMat);
    mesh.position.y = len * 0.52;
    seg.add(mesh);
    parentObj.add(seg);
    tailSegments.push(seg);
    parentObj = seg;
  }

  return {
    group,
    bodyRoot,
    headPivot,
    jawPivot,
    eyeL,
    eyeR,
    armL,
    armR,
    legL,
    legR,
    tailSegments,
    bananaGroup,
    bananaPulp,
    bananaPeels,
    blinkTimer: 1.5 + (variant % 3) * 0.8,
    isGolden,
  };
}

/** Smooth pose & facial animation driver across all 8 monkey states + sub-actions. */
export function animateMonkeyRig(
  rig: MonkeyRigParts,
  state: MonkeyState,
  subAction: MonkeySubAction,
  phase: number,
  elapsed: number,
  dt: number,
  bananaVisible: boolean,
  peelProgress: number,
  eatProgress: number,
  idx: number,
): void {
  const k = 1 - Math.exp(-10 * Math.min(dt, 0.05));

  // Natural blinking
  rig.blinkTimer -= dt;
  let eyeScaleY = subAction === 'startled_flee' ? 1.28 : 1.0;
  if (rig.blinkTimer <= 0) {
    if (rig.blinkTimer < -0.14) {
      rig.blinkTimer = 2.4 + ((idx * 17) % 13) * 0.25;
    } else {
      eyeScaleY = 0.14;
    }
  }
  rig.eyeL.scale.y += (eyeScaleY - rig.eyeL.scale.y) * 0.4;
  rig.eyeR.scale.y = rig.eyeL.scale.y;

  // Held banana visibility + peel flap curl + chew shrinking
  rig.bananaGroup.visible = bananaVisible;
  if (bananaVisible) {
    const flapAngle = peelProgress * 1.48;
    for (let i = 0; i < rig.bananaPeels.length; i++) {
      rig.bananaPeels[i].rotation.z = flapAngle;
    }
    const pulpScale = Math.max(0.16, 1 - eatProgress * 0.84);
    rig.bananaPulp.scale.set(1, pulpScale, 1);
    rig.bananaPulp.position.y = 0.07 * pulpScale;
  }

  let bodyY = 0;
  let bodyPitch = 0;
  let headPitch = 0;
  let jawPitch = 0;
  let armLX: number;
  let armRX: number;
  let armLZ = -0.12;
  let armRZ = 0.12;
  let legLX = 0;
  let legRX = 0;
  let tailCurl: number;
  let tailWag = Math.sin(elapsed * 2.8 + idx) * 0.26;

  if (state === 'WALK') {
    const s = Math.sin(phase);
    bodyY = Math.abs(Math.cos(phase)) * 0.06;
    bodyPitch = subAction === 'startled_flee' ? 0.55 : 0.36;
    armLX = s * 0.85;
    armRX = -s * 0.85;
    legLX = -s * 0.8;
    legRX = s * 0.8;
    headPitch = -0.25;
    tailCurl = -0.75;
    tailWag = Math.sin(phase * 0.8) * 0.45;
  } else if (state === 'CLIMB') {
    const s = Math.sin(phase);
    bodyPitch = 0.18;
    armLX = -1.65 + s * 0.65;
    armRX = -1.65 - s * 0.65;
    armLZ = -0.22;
    armRZ = 0.22;
    legLX = -0.75 - s * 0.5;
    legRX = -0.75 + s * 0.5;
    headPitch = -0.42;
    tailCurl = -0.35;
    tailWag = Math.sin(elapsed * 5 + idx) * 0.35;
  } else if (state === 'JUMP') {
    bodyPitch = 0.42;
    armLX = -1.8;
    armRX = -1.8;
    legLX = 0.65;
    legRX = 0.65;
    headPitch = -0.22;
    tailCurl = 0.5;
    tailWag = Math.sin(phase) * 0.3;
  } else if (state === 'SWING') {
    const swing = Math.sin(phase * 1.3);
    bodyPitch = 0.25 + swing * 0.2;
    armLX = -2.45 + swing * 0.4;
    armRX = -2.45 - swing * 0.4;
    armLZ = -0.18;
    armRZ = 0.18;
    legLX = 0.55 + swing * 0.3;
    legRX = 0.35 - swing * 0.3;
    tailCurl = -0.9;
    tailWag = swing * 0.5;
  } else if (state === 'EAT') {
    bodyY = -0.18;
    bodyPitch = 0.12;
    legLX = -1.2;
    legRX = -1.2;
    if (subAction === 'peel_banana') {
      armRX = -1.3;
      armLX = -1.35 + Math.sin(phase * 2.2) * 0.28;
      armRZ = -0.25;
      armLZ = 0.25;
      headPitch = 0.25;
      jawPitch = 0.08;
    } else if (subAction === 'chew_banana') {
      const chew = Math.max(0, Math.sin(phase * 3.0));
      armRX = -1.6 + chew * 0.35;
      armLX = -0.5;
      armRZ = -0.22;
      headPitch = 0.12 + chew * 0.1;
      jawPitch = chew * 0.28;
    } else {
      armRX = -1.2;
      armLX = -0.4;
      headPitch = 0.18;
    }
    tailCurl = -0.95;
    tailWag = Math.sin(elapsed * 4.5 + idx) * 0.35;
  } else if (state === 'PLAY') {
    if (subAction === 'groom') {
      // Gentle rhythmic grooming posture toward troop mate
      bodyY = -0.18;
      legLX = -1.25;
      legRX = -1.25;
      armLX = -1.05 + Math.sin(phase * 2.0) * 0.25;
      armRX = -0.95 - Math.sin(phase * 2.0) * 0.25;
      headPitch = 0.24 + Math.sin(phase) * 0.08;
      jawPitch = Math.max(0, Math.sin(phase * 1.6)) * 0.1;
      tailCurl = -0.8;
    } else {
      // Playful bouncing hop!
      const hop = Math.abs(Math.sin(phase * 1.3));
      bodyY = hop * 0.32;
      bodyPitch = 0.15;
      armLX = -1.2 - hop * 0.6;
      armRX = -1.2 - hop * 0.6;
      legLX = hop * 0.4;
      legRX = -hop * 0.3;
      headPitch = -0.12;
      jawPitch = hop * 0.18;
      tailCurl = -1.1;
      tailWag = Math.sin(phase * 2.0) * 0.6;
    }
  } else if (state === 'REST') {
    bodyY = -0.2;
    bodyPitch = 0.08 + Math.sin(elapsed * 1.5 + idx) * 0.03;
    legLX = -1.28;
    legRX = -1.28;
    armLX = -0.55;
    armRX = -0.55;
    headPitch = 0.14 + Math.sin(elapsed * 1.1 + idx) * 0.05;
    tailCurl = -0.65;
  } else {
    // IDLE: alert looking around & gentle breathing
    bodyY = Math.sin(elapsed * 2.0 + idx) * 0.018;
    headPitch = Math.sin(elapsed * 1.3 + idx) * 0.09;
    armLX = -0.18;
    armRX = -0.18;
    tailCurl = -0.7;
  }

  rig.bodyRoot.position.y += (bodyY - rig.bodyRoot.position.y) * k;
  rig.bodyRoot.rotation.x += (bodyPitch - rig.bodyRoot.rotation.x) * k;
  rig.headPivot.rotation.x += (headPitch - rig.headPivot.rotation.x) * k;
  rig.jawPivot.rotation.x += (jawPitch - rig.jawPivot.rotation.x) * k;
  rig.armL.rotation.x += (armLX - rig.armL.rotation.x) * k;
  rig.armR.rotation.x += (armRX - rig.armR.rotation.x) * k;
  rig.armL.rotation.z += (armLZ - rig.armL.rotation.z) * k;
  rig.armR.rotation.z += (armRZ - rig.armR.rotation.z) * k;
  rig.legL.rotation.x += (legLX - rig.legL.rotation.x) * k;
  rig.legR.rotation.x += (legRX - rig.legR.rotation.x) * k;

  // Expressive S-curl across all 3 tail segments
  rig.tailSegments[0].rotation.x += (tailCurl - rig.tailSegments[0].rotation.x) * k;
  rig.tailSegments[0].rotation.z += (tailWag - rig.tailSegments[0].rotation.z) * k;
  rig.tailSegments[1].rotation.x += (tailCurl * 0.55 - rig.tailSegments[1].rotation.x) * k;
  rig.tailSegments[2].rotation.x += (tailCurl * 0.35 - rig.tailSegments[2].rotation.x) * k;
  rig.tailSegments[2].rotation.z += (tailWag * 0.65 - rig.tailSegments[2].rotation.z) * k;
}
