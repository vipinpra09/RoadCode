import * as THREE from 'three';

export interface RunnerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  scarfSegments: THREE.Mesh[];
  gliderGroup: THREE.Group;
  shieldMesh: THREE.Mesh;
}

export interface PandaRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  leftEar: THREE.Mesh;
  rightEar: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  jaw: THREE.Mesh;
}

function setShadow(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

/**
 * Builds an articulated 3D explorer runner (viewed from behind in 3rd-person).
 */
export function createRunnerRig(): RunnerRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf6d5b0, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.5 });

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.42, 6, 12), jacketMat);
  torso.position.y = 1.15;
  torso.scale.set(1.12, 1, 0.78);
  bodyGroup.add(torso);

  // Backpack & bedroll
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.24), packMat);
  backpack.position.set(0, 1.16, 0.26);
  bodyGroup.add(backpack);

  const bedroll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.5, 10),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.75 }),
  );
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 1.44, 0.26);
  bodyGroup.add(bedroll);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.04), strapMat);
  buckle.position.set(0, 1.18, 0.39);
  bodyGroup.add(buckle);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skinMat);
  head.add(skull);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hair.position.set(0, 0.02, 0.02);
  head.add(hair);
  bodyGroup.add(head);

  // Flowing multi-segment emerald scarf
  const scarfSegments: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(0.16 - i * 0.02, 0.06, 0.22),
      scarfMat,
    );
    seg.position.set(-0.08, 1.44 - i * 0.04, 0.22 + i * 0.18);
    bodyGroup.add(seg);
    scarfSegments.push(seg);
  }

  // Arms
  const createArm = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.36, 1.38, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.36, 4, 8), jacketMat);
    upper.position.y = -0.22;
    g.add(upper);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), skinMat);
    hand.position.y = -0.44;
    g.add(hand);
    return g;
  };
  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Legs
  const createLeg = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.16, 0.78, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.48, 4, 8), pantsMat);
    thigh.position.y = -0.32;
    g.add(thigh);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.34), shoeMat);
    shoe.position.set(0, -0.66, -0.06);
    g.add(shoe);
    return g;
  };
  const leftLeg = createLeg(-1);
  const rightLeg = createLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Flying Bamboo Glider wings
  const gliderGroup = new THREE.Group();
  gliderGroup.position.set(0, 2.08, 0.04);
  gliderGroup.visible = false;
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    roughness: 0.4,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const wingSpan = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.62), wingMat);
  gliderGroup.add(wingSpan);
  const spar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 2.65, 8),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 }),
  );
  spar.rotation.z = Math.PI / 2;
  spar.position.y = -0.04;
  gliderGroup.add(spar);
  bodyGroup.add(gliderGroup);

  // Shield / Invincibility Aura Sphere
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 20, 16),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.24,
      emissive: 0x10b981,
      emissiveIntensity: 0.5,
      roughness: 0.15,
      depthWrite: false,
    }),
  );
  shieldMesh.position.y = 1.05;
  shieldMesh.visible = false;
  bodyGroup.add(shieldMesh);

  setShadow(root, true, true);
  shieldMesh.castShadow = false;
  return {
    root,
    bodyGroup,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    scarfSegments,
    gliderGroup,
    shieldMesh,
  };
}

/**
 * Builds Roadcode's adorable articulated 3D chasing panda.
 */
export function createPandaRig(): PandaRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const whiteFur = new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.78 });
  const darkFur = new THREE.MeshStandardMaterial({ color: 0x181c1a, roughness: 0.82 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0xd6b49c, roughness: 0.75 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.12 });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xf59bb0,
    transparent: true,
    opacity: 0.72,
    roughness: 0.85,
  });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0xe16e80, roughness: 0.5 });

  // Fluffy rounded torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 14), whiteFur);
  torso.position.y = 0.86;
  torso.scale.set(1.06, 0.92, 1.15);
  bodyGroup.add(torso);

  // Dark shoulder saddle
  const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), darkFur);
  saddle.position.set(0, 1.06, -0.18);
  saddle.scale.set(1.12, 0.62, 0.75);
  bodyGroup.add(saddle);

  // Cute tail
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), whiteFur);
  tail.position.set(0, 0.78, 0.72);
  bodyGroup.add(tail);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.56, -0.24);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), whiteFur);
  skull.scale.set(1.08, 0.96, 1.0);
  head.add(skull);

  // Ears
  const leftEar = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), darkFur);
  leftEar.position.set(-0.46, 0.44, 0.04);
  const rightEar = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), darkFur);
  rightEar.position.set(0.46, 0.44, 0.04);
  head.add(leftEar, rightEar);

  // Eye patches + glossy eyes facing forward (-Z toward runner)
  for (const side of [-1, 1]) {
    const patch = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), darkFur);
    patch.position.set(side * 0.22, 0.06, -0.46);
    patch.scale.set(1.0, 1.2, 0.42);
    head.add(patch);

    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeWhiteMat);
    eyeWhite.position.set(side * 0.22, 0.07, -0.51);
    head.add(eyeWhite);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), pupilMat);
    pupil.position.set(side * 0.22, 0.07, -0.56);
    head.add(pupil);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), cheekMat);
    cheek.position.set(side * 0.36, -0.1, -0.42);
    cheek.scale.set(1.1, 0.6, 0.35);
    head.add(cheek);
  }

  // Shiny nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), pupilMat);
  nose.position.set(0, -0.06, -0.56);
  nose.scale.set(1.2, 0.8, 0.7);
  head.add(nose);

  // Playful panting/roaring jaw
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mouthMat);
  jaw.position.set(0, -0.22, -0.48);
  jaw.scale.set(1.1, 0.65, 0.5);
  jaw.visible = false;
  head.add(jaw);

  bodyGroup.add(head);

  // Bounding paws
  const createPaw = (side: -1 | 1, isFront: boolean) => {
    const g = new THREE.Group();
    g.position.set(side * 0.46, isFront ? 1.02 : 0.56, isFront ? -0.32 : 0.38);
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.36, 6, 10), darkFur);
    limb.position.y = -0.24;
    g.add(limb);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), padMat);
    pad.position.set(0, -0.42, -0.14);
    pad.scale.set(1, 0.8, 0.45);
    g.add(pad);
    return g;
  };

  const leftArm = createPaw(-1, true);
  const rightArm = createPaw(1, true);
  const leftLeg = createPaw(-1, false);
  const rightLeg = createPaw(1, false);
  bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg);

  setShadow(root, true, true);
  return {
    root,
    bodyGroup,
    head,
    leftEar,
    rightEar,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    jaw,
  };
}
