import * as THREE from 'three';
import { buildTaperedTube } from './geometryBuilders';
import { createContactShadowTexture } from './textures';

export interface PlayerRig {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    speed: number,
    sprinting: boolean,
    grounded: boolean,
    vy: number,
  ) => void;
  dispose: () => void;
}

/**
 * Stylized cozy sanctuary explorer rig with sculpted silhouette:
 * - Layered tunic with belt & brass buckle
 * - Rounded backpack with top flap, leather straps & rolled camp blanket
 * - Curved flowing scarf draping cleanly behind the backpack (zero clipping!)
 * - Expressive head with soft hair bangs, ears, catchlight eyes & adventurer hat
 * - Rounded cuffed boots & soft feathered contact shadow
 */
export function createPlayerRig(): PlayerRig {
  const group = new THREE.Group();
  group.name = 'PlayerExplorer';

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const shadowTex = createContactShadowTexture();
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f4cfb0', roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#3b2820', roughness: 0.85 });
  const tunicMat = new THREE.MeshStandardMaterial({ color: '#2b5f7a', roughness: 0.68 });
  const tunicTrimMat = new THREE.MeshStandardMaterial({ color: '#e5dfd1', roughness: 0.76 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: '#6dad53', roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#29393c', roughness: 0.86 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#63412a', roughness: 0.82 });
  const packMat = new THREE.MeshStandardMaterial({ color: '#b8763e', roughness: 0.78 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#5e3c24', roughness: 0.72 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: '#efa8ba', roughness: 0.9 });
  const hatMat = new THREE.MeshStandardMaterial({ color: '#183d32', roughness: 0.74 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#ffd89c', metalness: 0.72, roughness: 0.28 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#15202b', roughness: 0.14 });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  // Torso (slightly tapered tunic + hem + leather belt with brass buckle)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.42, 8, 16), tunicMat);
  torso.scale.set(1.06, 1.0, 0.9);
  torso.position.y = 0.98;
  torso.castShadow = true;
  bodyRoot.add(torso);

  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.35, 0.18, 14), tunicTrimMat);
  hem.position.y = 0.72;
  hem.castShadow = true;
  bodyRoot.add(hem);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 7, 18), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.86;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.05), goldMat);
  buckle.position.set(0, 0.86, 0.29);
  bodyRoot.add(belt, buckle);

  // Soft wrapped scarf + curved flowing tail draped cleanly OVER the backpack top
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.085, 8, 18), scarfMat);
  scarfRing.position.set(0, 1.33, 0.02);
  scarfRing.rotation.x = Math.PI / 2 + 0.08;
  scarfRing.castShadow = true;
  bodyRoot.add(scarfRing);

  const scarfPivot = new THREE.Group();
  scarfPivot.position.set(0.08, 1.32, -0.18);
  const scarfTailGeo = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.06, -0.05, -0.26),
      new THREE.Vector3(0.11, -0.18, -0.52),
      new THREE.Vector3(0.08, -0.34, -0.68),
    ]),
    12,
    6,
    0.078,
    0.048,
  );
  const scarfTail = new THREE.Mesh(scarfTailGeo, scarfMat);
  scarfTail.scale.set(1.25, 0.55, 1.0);
  scarfTail.castShadow = true;
  scarfPivot.add(scarfTail);
  bodyRoot.add(scarfPivot);

  // Sculpted rounded explorer backpack (flap + pocket + rolled blanket + straps)
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 0.96, -0.29);
  const packCore = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.22, 6, 12), packMat);
  packCore.scale.set(1.18, 1.0, 0.65);
  packCore.castShadow = true;
  const packFlap = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    leatherMat,
  );
  packFlap.scale.set(1.06, 0.68, 0.68);
  packFlap.position.set(0, 0.14, -0.02);
  const pocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.12, 4, 8), leatherMat);
  pocket.scale.set(1.1, 0.9, 0.55);
  pocket.position.set(0, -0.06, -0.12);
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.44, 10), blanketMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, -0.2, -0.08);
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.05), goldMat);
  clasp.position.set(0, 0.08, -0.15);
  packGroup.add(packCore, packFlap, pocket, bedroll, clasp);
  bodyRoot.add(packGroup);

  // Head + Hair + Ears + Adventurer Hat + Catchlight Eyes
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.62;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), skinMat);
  head.scale.set(1.02, 0.98, 0.98);
  head.castShadow = true;

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.295, 14, 10, 0, Math.PI * 2, Math.PI * 0.25, Math.PI * 0.48), hairMat);
  hairBack.position.set(0, -0.02, -0.03);
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
  earL.position.set(-0.275, -0.01, 0.0);
  const earR = earL.clone();
  earR.position.x = 0.275;

  // Slightly angled wide-brimmed sanctuary explorer hat + gold band
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.14, 0);
  hatGroup.rotation.x = -0.08;
  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 7, 18), hatMat);
  hatBrim.rotation.x = Math.PI / 2;
  hatBrim.scale.set(1.08, 1.02, 0.42);
  hatBrim.castShadow = true;
  const hatCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hatMat,
  );
  hatCrown.scale.set(1.02, 0.92, 1.05);
  hatCrown.position.y = 0.02;
  const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.025, 6, 16), goldMat);
  hatBand.rotation.x = Math.PI / 2;
  hatBand.position.y = 0.035;
  hatGroup.add(hatBrim, hatCrown, hatBand);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), eyeMat);
  eyeL.position.set(-0.1, 0.01, 0.248);
  const gL = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), glintMat);
  gL.position.set(-0.012, 0.015, 0.032);
  eyeL.add(gL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  headGroup.add(head, hairBack, earL, earR, hatGroup, eyeL, eyeR);
  bodyRoot.add(headGroup);

  // Sculpted Arms with tiny hands
  const armGeo = new THREE.CapsuleGeometry(0.085, 0.34, 6, 10);
  const handGeo = new THREE.SphereGeometry(0.072, 10, 8);
  const makeArm = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.38, 1.22, 0);
    const sleeve = new THREE.Mesh(armGeo, tunicMat);
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.42;
    g.add(sleeve, hand);
    return g;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  bodyRoot.add(armL, armR);

  // Sculpted Legs & Rounded Explorer Boots
  const legGeo = new THREE.CapsuleGeometry(0.102, 0.3, 6, 10);
  const bootGeo = new THREE.CapsuleGeometry(0.095, 0.12, 6, 10);
  bootGeo.rotateX(Math.PI / 2);
  const makeLeg = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.16, 0.62, 0);
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.y = -0.23;
    leg.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.102, 0.08, 10), leatherMat);
    cuff.position.y = -0.44;
    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(0, -0.52, 0.045);
    boot.castShadow = true;
    g.add(leg, cuff, boot);
    return g;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  bodyRoot.add(legL, legR);

  // Very subtle feathered contact shadow (avoids harsh double-shadow artifact!)
  const shadowGeo = new THREE.PlaneGeometry(1.05, 1.05);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const shadowBlob = new THREE.Mesh(shadowGeo, shadowMat);
  shadowBlob.position.y = 0.025;
  group.add(shadowBlob);

  let gaitPhase = 0;

  return {
    group,
    update: (dt, elapsed, speed, sprinting, grounded, vy) => {
      const moving = speed > 0.25;
      const freq = sprinting ? 11.4 : 7.8;
      if (moving && grounded) {
        gaitPhase += dt * freq * Math.min(1.4, 0.65 + speed / 6.5);
      }

      const k = 1 - Math.exp(-12 * dt);
      const swingTarget = moving && grounded ? Math.sin(gaitPhase) * (sprinting ? 0.72 : 0.48) : 0;
      const legSwing = moving && grounded ? swingTarget : !grounded ? 0.35 : 0;

      legL.rotation.x += (legSwing - legL.rotation.x) * k;
      legR.rotation.x += (-legSwing - legR.rotation.x) * k;
      armL.rotation.x += (-legSwing * 0.88 - armL.rotation.x) * k;
      armR.rotation.x += (legSwing * 0.88 - armR.rotation.x) * k;

      const bob = moving && grounded
        ? Math.abs(Math.cos(gaitPhase)) * (sprinting ? 0.09 : 0.05)
        : Math.sin(elapsed * 2.2) * 0.018;
      bodyRoot.position.y += (bob - bodyRoot.position.y) * k;

      const lean = !grounded
        ? THREE.MathUtils.clamp(-vy * 0.022, -0.2, 0.2)
        : moving
          ? (sprinting ? 0.13 : 0.065)
          : 0;
      bodyRoot.rotation.x += (lean - bodyRoot.rotation.x) * k;

      // Flowing scarf wave clear behind the backpack
      scarfPivot.rotation.x = 0.1 + Math.min(speed * 0.09, 0.55) + Math.sin(elapsed * (moving ? 10.5 : 2.8)) * 0.12;
      scarfPivot.rotation.y = Math.sin(elapsed * (moving ? 7.2 : 1.9)) * 0.14;
      headGroup.rotation.z = moving ? Math.sin(gaitPhase * 0.5) * 0.038 : 0;
      shadowBlob.visible = grounded;
    },
    dispose: () => {
      shadowTex.dispose();
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    },
  };
}
