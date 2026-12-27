import * as THREE from 'three';
import type { ZunoCustomization } from '../core/customization';
import type { ZunoEmotion, ZunoState } from '../core/types';
import { createSoftFurTexture } from './textures';

export interface ZunoRig {
  group: THREE.Group;
  applyCustomization: (cust: ZunoCustomization) => void;
  update: (
    dt: number,
    elapsed: number,
    state: ZunoState,
    emotion: ZunoEmotion,
    speed: number,
    lookAtTarget: THREE.Vector3 | null,
    showEmotionBadge: boolean,
  ) => void;
  dispose: () => void;
}

/**
 * ZUNO THE PET PANDA — Adorable, expressive stylized 3D companion.
 * Soft fur-textured cream & charcoal coat, glossy catchlight eyes, blinking eyelids,
 * rosy blush cheeks, articulated ears/tail/paws, bamboo snack prop, and floating emotion badge.
 */
export function createZunoRig(): ZunoRig {
  const group = new THREE.Group();
  group.name = 'ZunoPetPanda';

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const whiteFurTex = createSoftFurTexture('#fcfaf4', 'rgba(218, 212, 198, 0.55)');
  const blackFurTex = createSoftFurTexture('#22262e', 'rgba(65, 72, 86, 0.45)');

  const whiteMat = new THREE.MeshStandardMaterial({
    map: whiteFurTex,
    roughness: 0.88,
    metalness: 0.0,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    map: blackFurTex,
    roughness: 0.84,
    metalness: 0.0,
  });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.25 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.08, metalness: 0.2 });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blushMat = new THREE.MeshBasicMaterial({
    color: '#fda4af',
    transparent: true,
    opacity: 0.55,
  });
  const innerEarMat = new THREE.MeshStandardMaterial({ color: '#4c3f49', roughness: 0.9 });
  const collarMat = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.55 });
  const bellMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 0.25,
    metalness: 0.72,
    roughness: 0.2,
  });

  // Soft chubby torso (slight pear silhouette)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.49, 20, 16), whiteMat);
  body.scale.set(1.04, 0.94, 1.18);
  body.position.y = 0.56;
  body.castShadow = true;
  body.receiveShadow = true;
  bodyRoot.add(body);

  // Cute dark shoulder harness fur band (classic panda silhouette)
  const shoulderBand = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 12), blackMat);
  shoulderBand.scale.set(1.08, 0.56, 0.72);
  shoulderBand.position.set(0, 0.66, 0.16);
  bodyRoot.add(shoulderBand);

  // Emerald scarf collar + golden bell (customizable!)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 8, 18), collarMat);
  collar.position.set(0, 0.78, 0.3);
  collar.rotation.x = Math.PI / 2 - 0.32;
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), bellMat);
  bell.position.set(0, 0.71, 0.62);
  bodyRoot.add(collar, bell);

  // Customizable Backpacks
  const packSatchel = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.34, 0.22),
    new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.78 }),
  );
  packSatchel.position.set(0, 0.76, -0.38);
  packSatchel.castShadow = true;

  const packBamboo = new THREE.Group();
  const basket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.17, 0.36, 8),
    new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.76 }),
  );
  const bShoot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 0.56, 6),
    new THREE.MeshStandardMaterial({ color: '#a3e635', roughness: 0.6 }),
  );
  bShoot.position.set(0.05, 0.18, 0);
  bShoot.rotation.z = 0.2;
  packBamboo.add(basket, bShoot);
  packBamboo.position.set(0, 0.8, -0.4);

  const packDev = new THREE.Group();
  const devBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.4, 0.24),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.5 }),
  );
  const devStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.08, 0.06),
    new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 1.4 }),
  );
  devStrip.position.set(0, 0.06, -0.12);
  packDev.add(devBody, devStrip);
  packDev.position.set(0, 0.78, -0.4);
  packSatchel.visible = false;
  packBamboo.visible = false;
  packDev.visible = false;
  bodyRoot.add(packSatchel, packBamboo, packDev);

  // Customizable Seasonal Aura Ring
  const auraGroup = new THREE.Group();
  auraGroup.position.set(0, 0.9, 0);
  const auraMat = new THREE.MeshBasicMaterial({ color: '#f9a8d4', transparent: true, opacity: 0.75 });
  const auraOrbs: THREE.Mesh[] = [];
  const orbGeo = new THREE.OctahedronGeometry(0.065, 0);
  for (let i = 0; i < 6; i++) {
    const orb = new THREE.Mesh(orbGeo, auraMat);
    auraGroup.add(orb);
    auraOrbs.push(orb);
  }
  auraGroup.visible = false;
  bodyRoot.add(auraGroup);

  // Fluffy rounded tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.54, -0.54);
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), whiteMat);
  tail.position.z = -0.05;
  tailPivot.add(tail);
  bodyRoot.add(tailPivot);

  // Expressive Head Group
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.98, 0.34);
  bodyRoot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.43, 22, 18), whiteMat);
  head.scale.set(1.12, 0.98, 1.0);
  head.castShadow = true;
  headPivot.add(head);

  // Rounded cheeks for extra cuteness
  const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), whiteMat);
  cheekL.position.set(-0.27, -0.08, 0.22);
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.27;
  headPivot.add(cheekL, cheekR);

  // Rounded panda ears (animated!)
  const earL = new THREE.Group();
  earL.position.set(-0.34, 0.35, -0.04);
  const earLOuter = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), blackMat);
  earLOuter.scale.set(1, 0.95, 0.7);
  const earLInner = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), innerEarMat);
  earLInner.position.z = 0.065;
  earL.add(earLOuter, earLInner);

  const earR = new THREE.Group();
  earR.position.set(0.34, 0.35, -0.04);
  const earROuter = earLOuter.clone();
  const earRInner = earLInner.clone();
  earR.add(earROuter, earRInner);
  headPivot.add(earL, earR);

  // Customizable Hats on Head Pivot
  const hatStraw = new THREE.Group();
  const sBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.8 }),
  );
  const sTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.8 }),
  );
  sTop.position.y = 0.13;
  hatStraw.add(sBrim, sTop);
  hatStraw.position.set(0, 0.42, 0.02);

  const hatExplorer = new THREE.Group();
  const eDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.7 }),
  );
  const eBrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.04, 0.24),
    new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.7 }),
  );
  eBrim.position.set(0, 0.02, 0.22);
  hatExplorer.add(eDome, eBrim);
  hatExplorer.position.set(0, 0.34, 0.02);

  const hatWizard = new THREE.Group();
  const wBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.04, 14),
    new THREE.MeshStandardMaterial({ color: '#6d28d9', roughness: 0.65 }),
  );
  const wCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.58, 12),
    new THREE.MeshStandardMaterial({ color: '#7c3aed', emissive: '#4c1d95', emissiveIntensity: 0.35, roughness: 0.6 }),
  );
  wCone.position.y = 0.3;
  hatWizard.add(wBrim, wCone);
  hatWizard.position.set(0, 0.4, 0.02);

  const hatCrown = new THREE.Group();
  const cBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.22, 0.16, 8),
    new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.8, roughness: 0.2, emissive: '#d97706', emissiveIntensity: 0.25 }),
  );
  hatCrown.add(cBase);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.16, 4),
      new THREE.MeshStandardMaterial({ color: '#fde047', metalness: 0.85, roughness: 0.15 }),
    );
    tip.position.set(Math.cos(a) * 0.19, 0.14, Math.sin(a) * 0.19);
    hatCrown.add(tip);
  }
  hatCrown.position.set(0, 0.46, 0.02);

  hatStraw.visible = false;
  hatExplorer.visible = false;
  hatWizard.visible = false;
  hatCrown.visible = false;
  headPivot.add(hatStraw, hatExplorer, hatWizard, hatCrown);

  // Iconic dark eye patches
  const patchL = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), blackMat);
  patchL.scale.set(0.95, 1.18, 0.45);
  patchL.position.set(-0.17, 0.03, 0.34);
  patchL.rotation.z = -0.25;
  const patchR = patchL.clone();
  patchR.position.x = 0.17;
  patchR.rotation.z = 0.25;
  headPivot.add(patchL, patchR);

  // Glossy expressive eyes with catchlights + blinking scale
  const eyeGroupL = new THREE.Group();
  eyeGroupL.position.set(-0.165, 0.04, 0.405);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), eyeMat);
  const glintL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), glintMat);
  glintL.position.set(-0.02, 0.022, 0.05);
  const glintL2 = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), glintMat);
  glintL2.position.set(0.02, -0.018, 0.05);
  eyeGroupL.add(eyeL, glintL, glintL2);

  const eyeGroupR = eyeGroupL.clone();
  eyeGroupR.position.x = 0.165;
  headPivot.add(eyeGroupL, eyeGroupR);

  // Rosy blush spots
  const blushL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), blushMat);
  blushL.scale.set(1.25, 0.6, 0.3);
  blushL.position.set(-0.28, -0.08, 0.37);
  const blushR = blushL.clone();
  blushR.position.x = 0.28;
  headPivot.add(blushL, blushR);

  // Sculpted snout & glossy button nose
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), whiteMat);
  snout.scale.set(1.22, 0.85, 0.82);
  snout.position.set(0, -0.1, 0.36);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), noseMat);
  nose.scale.set(1.25, 0.85, 0.85);
  nose.position.set(0, -0.06, 0.485);
  headPivot.add(snout, nose);

  // Bamboo snack held in front when Zuno is in EAT state
  const snackBamboo = new THREE.Group();
  const snackStalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.045, 0.52, 8),
    new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.6 }),
  );
  snackStalk.rotation.z = 0.55;
  const snackLeaf = new THREE.Mesh(
    new THREE.ConeGeometry(0.09, 0.22, 4),
    new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.7 }),
  );
  snackLeaf.position.set(0.18, 0.2, 0);
  snackLeaf.rotation.z = -0.8;
  snackBamboo.add(snackStalk, snackLeaf);
  snackBamboo.position.set(0.05, -0.22, 0.56);
  snackBamboo.visible = false;
  headPivot.add(snackBamboo);

  // Cute chubby legs / paws
  const pawGeo = new THREE.CapsuleGeometry(0.125, 0.2, 6, 10);
  const pawPadMat = new THREE.MeshStandardMaterial({ color: '#3b333a', roughness: 0.9 });

  const makePaw = (px: number, py: number, pz: number) => {
    const p = new THREE.Group();
    p.position.set(px, py, pz);
    const mesh = new THREE.Mesh(pawGeo, blackMat);
    mesh.position.y = -0.13;
    mesh.castShadow = true;
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), pawPadMat);
    pad.position.set(0, -0.24, 0.06);
    pad.scale.set(1.2, 0.5, 1);
    p.add(mesh, pad);
    return p;
  };

  const frontL = makePaw(-0.27, 0.42, 0.29);
  const frontR = makePaw(0.27, 0.42, 0.29);
  const backL = makePaw(-0.28, 0.38, -0.26);
  const backR = makePaw(0.28, 0.38, -0.26);
  bodyRoot.add(frontL, frontR, backL, backR);

  // Floating subtle emotion icon (only visible during joyful/curious/sleepy moments)
  const emotionGroup = new THREE.Group();
  emotionGroup.position.set(0, 1.72, 0.22);
  const heartMat = new THREE.MeshBasicMaterial({ color: '#fb7185' });
  const sparkleMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  const emoGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), sparkleMat);
  emotionGroup.add(emoGem);
  group.add(emotionGroup);

  // Soft shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.56, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  const shadowBlob = new THREE.Mesh(shadowGeo, shadowMat);
  shadowBlob.position.y = 0.025;
  group.add(shadowBlob);

  let gaitPhase = 0;
  let blinkTimer = 2.6;
  let blinkAmount = 0;

  const applyCustomization = (cust: ZunoCustomization) => {
    const scarfColors: Record<string, string> = {
      emerald: '#10b981',
      sakura: '#f472b6',
      sunburst: '#f59e0b',
      galaxy: '#8b5cf6',
      none: '#10b981',
    };
    collar.visible = cust.scarf !== 'none';
    bell.visible = cust.scarf !== 'none';
    collarMat.color.set(scarfColors[cust.scarf] ?? '#10b981');

    hatStraw.visible = cust.hat === 'straw';
    hatExplorer.visible = cust.hat === 'explorer';
    hatWizard.visible = cust.hat === 'wizard';
    hatCrown.visible = cust.hat === 'crown';

    packSatchel.visible = cust.backpack === 'satchel';
    packBamboo.visible = cust.backpack === 'bamboo_pack';
    packDev.visible = cust.backpack === 'dev_pack';

    auraGroup.visible = cust.aura !== 'none';
    auraMat.color.set(cust.aura === 'firefly_halo' ? '#fde047' : '#f9a8d4');
  };

  return {
    group,
    applyCustomization,
    update: (dt, elapsed, state, emotion, speed, _lookAtTarget, showEmotionBadge) => {
      if (auraGroup.visible) {
        auraGroup.rotation.y = elapsed * 1.15;
        auraOrbs.forEach((orb, idx) => {
          const a = (idx / auraOrbs.length) * Math.PI * 2;
          orb.position.set(Math.cos(a) * 0.85, Math.sin(elapsed * 2.6 + idx) * 0.16, Math.sin(a) * 0.85);
        });
      }
      const k = 1 - Math.exp(-10 * dt);
      const moving = speed > 0.25 && state !== 'SIT' && state !== 'SLEEP';

      if (moving) {
        gaitPhase += dt * (state === 'SPRINT' ? 14 : state === 'RUN' ? 10.5 : 7.2);
      }

      // Natural blinking
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkAmount = 1;
        blinkTimer = 2.8 + (Math.sin(elapsed * 1.7) * 0.5 + 0.5) * 2.5;
      }
      blinkAmount = Math.max(0, blinkAmount - dt * 9);
      const sleepClosed = state === 'SLEEP' ? 0.14 : 1 - blinkAmount * 0.88;
      eyeGroupL.scale.y = sleepClosed;
      eyeGroupR.scale.y = sleepClosed;

      // Pose targets by state
      let targetRootY: number;
      let targetRootPitch = 0;
      let targetRootRoll = 0;
      let targetHeadPitch = 0;
      let targetHeadRoll = 0;
      let legSwing = 0;

      if (state === 'WALK' || state === 'FOLLOW' || state === 'RUN' || state === 'SPRINT' || state === 'EXPLORE') {
        const amp = state === 'SPRINT' ? 0.72 : state === 'RUN' ? 0.54 : 0.36;
        legSwing = Math.sin(gaitPhase) * amp;
        targetRootY = Math.abs(Math.cos(gaitPhase)) * (state === 'SPRINT' ? 0.14 : 0.075);
        targetRootRoll = Math.sin(gaitPhase) * 0.065;
        targetHeadPitch = state === 'EXPLORE' ? 0.12 : -0.04;
      } else if (state === 'SIT') {
        targetRootY = -0.18;
        targetRootPitch = -0.24;
        targetHeadPitch = 0.08 + Math.sin(elapsed * 1.6) * 0.05;
        targetHeadRoll = Math.sin(elapsed * 0.9) * 0.1;
      } else if (state === 'SLEEP') {
        targetRootY = -0.28;
        targetRootPitch = 0.05;
        targetRootRoll = 0.12;
        targetHeadPitch = 0.34 + Math.sin(elapsed * 1.2) * 0.04;
        targetHeadRoll = 0.22;
      } else if (state === 'PLAY') {
        targetRootY = Math.abs(Math.sin(elapsed * 8.5)) * 0.42;
        targetRootRoll = Math.sin(elapsed * 9.0) * 0.26;
        targetHeadRoll = Math.cos(elapsed * 9.0) * 0.24;
      } else if (state === 'EAT') {
        targetRootY = -0.16;
        targetRootPitch = -0.2;
        targetHeadPitch = 0.12 + Math.sin(elapsed * 9.0) * 0.09;
      } else if (state === 'INTERACT') {
        // Happy wiggle when petted!
        targetRootY = Math.abs(Math.sin(elapsed * 7.5)) * 0.12;
        targetRootRoll = Math.sin(elapsed * 10) * 0.14;
        targetHeadRoll = Math.sin(elapsed * 6.5) * 0.2;
      } else if (state === 'REACT') {
        targetRootY = Math.abs(Math.sin(elapsed * 9.5)) * 0.32;
        targetHeadPitch = -0.16;
      } else {
        // IDLE breathing & gentle look-around
        targetRootY = Math.sin(elapsed * 2.2) * 0.025;
        targetHeadRoll = Math.sin(elapsed * 0.85) * 0.08;
        targetHeadPitch = emotion === 'curious' ? -0.1 : Math.sin(elapsed * 1.2) * 0.04;
      }

      bodyRoot.position.y += (targetRootY - bodyRoot.position.y) * k;
      bodyRoot.rotation.x += (targetRootPitch - bodyRoot.rotation.x) * k;
      bodyRoot.rotation.z += (targetRootRoll - bodyRoot.rotation.z) * k;
      headPivot.rotation.x += (targetHeadPitch - headPivot.rotation.x) * k;
      headPivot.rotation.z += (targetHeadRoll - headPivot.rotation.z) * k;

      frontL.rotation.x += (legSwing - frontL.rotation.x) * k;
      backR.rotation.x += (legSwing - backR.rotation.x) * k;
      frontR.rotation.x += (-legSwing - frontR.rotation.x) * k;
      backL.rotation.x += (-legSwing - backL.rotation.x) * k;

      // Ear twitch & playful wagging tail
      const earWiggle = emotion === 'excited' || state === 'INTERACT'
        ? Math.sin(elapsed * 12) * 0.16
        : Math.sin(elapsed * 2.4) * 0.04;
      earL.rotation.z = earWiggle;
      earR.rotation.z = -earWiggle;
      tailPivot.rotation.y = Math.sin(elapsed * (state === 'INTERACT' || emotion === 'excited' ? 14 : 4.2)) * 0.35;

      // Show bamboo snack while eating
      snackBamboo.visible = state === 'EAT';

      // Rosy blush intensifies when happy / petted / excited
      blushMat.opacity = state === 'INTERACT' || emotion === 'excited' ? 0.85 : emotion === 'happy' ? 0.55 : 0.25;

      // Subtle emotion badge pulse
      const showBadge =
        showEmotionBadge &&
        (state === 'INTERACT' || state === 'PLAY' || state === 'EAT' || state === 'REACT' || state === 'SLEEP' || emotion === 'hungry');
      emotionGroup.visible = showBadge;
      if (showBadge) {
        emotionGroup.position.y = 1.66 + Math.sin(elapsed * 4.0) * 0.1;
        emotionGroup.rotation.y = elapsed * 2.4;
        emoGem.material = state === 'INTERACT' || emotion === 'happy' ? heartMat : sparkleMat;
      }
    },
    dispose: () => {
      whiteFurTex.dispose();
      blackFurTex.dispose();
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    },
  };
}
