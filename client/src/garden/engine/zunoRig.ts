import * as THREE from 'three';
import type { ZunoCustomization } from '../core/customization';
import type { ZunoEmotion, ZunoState } from '../core/types';
import { createContactShadowTexture, createSoftFurTexture } from './textures';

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
    coldWeather?: boolean,
  ) => void;
  dispose: () => void;
}

/** Add subtle velvet Fresnel rim-fuzz so Zuno looks plush & sunlit without expensive hair strands. */
function applyPlushFurRim(mat: THREE.MeshStandardMaterial, rimColorHex: string, strength: number, key: string): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: new THREE.Color(rimColorHex) };
    shader.uniforms.uRimStrength = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength;')
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 nView = normalize(vNormal);
        float rim = pow(1.0 - max(dot(nView, normalize(vViewPosition)), 0.0), 2.6);
        outgoingLight += uRimColor * rim * uRimStrength;
        #include <opaque_fragment>
      `,
      );
  };
  mat.customProgramCacheKey = () => key;
}

/**
 * ZUNO THE PET PANDA — Lovable, plush, expressive stylized 3D mascot.
 * Soft rim-lit fur shader (no expensive hair simulation), teardrop eye patches,
 * glossy catchlight eyes, tiny cute smile, non-clipping draped scarf & golden bell,
 * chubby articulated paws, blinking eyelids & feathered contact shadow.
 */
export function createZunoRig(): ZunoRig {
  const group = new THREE.Group();
  group.name = 'ZunoPetPanda';

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const whiteFurTex = createSoftFurTexture('#fcfaf3', 'rgba(214, 206, 190, 0.52)');
  const blackFurTex = createSoftFurTexture('#21262e', 'rgba(72, 82, 98, 0.45)');
  const shadowTex = createContactShadowTexture();

  const whiteMat = new THREE.MeshStandardMaterial({
    map: whiteFurTex,
    roughness: 0.9,
    metalness: 0.0,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    map: blackFurTex,
    roughness: 0.86,
    metalness: 0.0,
  });
  applyPlushFurRim(whiteMat, '#fff2d8', 0.24, 'zuno-plush-white-v2');
  applyPlushFurRim(blackMat, '#8fa6bd', 0.2, 'zuno-plush-black-v2');

  const noseMat = new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.2 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.06, metalness: 0.22 });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blushMat = new THREE.MeshBasicMaterial({
    color: '#efa8ba',
    transparent: true,
    opacity: 0.58,
  });
  const innerEarMat = new THREE.MeshStandardMaterial({ color: '#5c4b56', roughness: 0.92 });
  const collarMat = new THREE.MeshStandardMaterial({ color: '#183d32', roughness: 0.62 });
  const bellMat = new THREE.MeshStandardMaterial({
    color: '#ffd89c',
    emissive: '#f5b041',
    emissiveIntensity: 0.28,
    metalness: 0.78,
    roughness: 0.2,
  });

  // Soft chubby pear torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.49, 24, 18), whiteMat);
  body.scale.set(1.06, 0.95, 1.18);
  body.position.y = 0.55;
  body.castShadow = true;
  body.receiveShadow = true;
  bodyRoot.add(body);

  // Classic panda dark shoulder saddle
  const shoulderBand = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 14), blackMat);
  shoulderBand.scale.set(1.09, 0.55, 0.7);
  shoulderBand.position.set(0, 0.67, 0.14);
  bodyRoot.add(shoulderBand);

  // Cleanly fitted scarf collar + front bow/bell (zero chest clipping!)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.056, 10, 22), collarMat);
  collar.position.set(0, 0.84, 0.27);
  collar.rotation.x = Math.PI / 2 - 0.26;
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), bellMat);
  bell.position.set(0, 0.72, 0.62);
  bodyRoot.add(collar, bell);

  // Cozy knitted Frostbound winter scarf tails (visible when scarf === 'frost_knit')
  const winterScarfGroup = new THREE.Group();
  const frostScarfMat = new THREE.MeshStandardMaterial({ color: '#7cc4e8', roughness: 0.92 });
  const frostStripeMat = new THREE.MeshStandardMaterial({ color: '#eef5fc', roughness: 0.94 });
  const wTailL = new THREE.Group();
  wTailL.position.set(-0.14, 0.77, 0.56);
  const wStripL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.045), frostScarfMat);
  wStripL.position.y = -0.15;
  const wTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.06, 0.05), frostStripeMat);
  wTrimL.position.y = -0.28;
  wTailL.add(wStripL, wTrimL);
  const wTailR = new THREE.Group();
  wTailR.position.set(0.14, 0.77, 0.54);
  const wStripR = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.27, 0.045), frostScarfMat);
  wStripR.position.y = -0.12;
  const wTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.05), frostStripeMat);
  wTrimR.position.y = -0.22;
  wTailR.add(wStripR, wTrimR);
  winterScarfGroup.add(wTailL, wTailR);
  winterScarfGroup.visible = false;
  bodyRoot.add(winterScarfGroup);

  // Customizable Backpacks
  const packSatchel = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.15, 0.16, 5, 10),
    new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.78 }),
  );
  packSatchel.scale.set(1.3, 1.0, 0.68);
  packSatchel.position.set(0, 0.78, -0.39);
  packSatchel.castShadow = true;

  const packBamboo = new THREE.Group();
  const basket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.17, 0.36, 10),
    new THREE.MeshStandardMaterial({ color: '#6dad53', roughness: 0.76 }),
  );
  const bShoot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 0.56, 7),
    new THREE.MeshStandardMaterial({ color: '#9bd67b', roughness: 0.6 }),
  );
  bShoot.position.set(0.05, 0.18, 0);
  bShoot.rotation.z = 0.2;
  packBamboo.add(basket, bShoot);
  packBamboo.position.set(0, 0.8, -0.42);

  const packDev = new THREE.Group();
  const devBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.38, 0.22),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.5 }),
  );
  const devStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.075, 0.05),
    new THREE.MeshStandardMaterial({ color: '#58bfc2', emissive: '#38bdf8', emissiveIntensity: 1.4 }),
  );
  devStrip.position.set(0, 0.06, -0.11);
  packDev.add(devBody, devStrip);
  packDev.position.set(0, 0.78, -0.42);

  // Dinosaur Island reward backpack: canvas Fossil Field Pack + tiny amber gem
  const packFossil = new THREE.Group();
  const fBag = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.16, 0.2, 6, 10),
    new THREE.MeshStandardMaterial({ color: '#9c9586', roughness: 0.86 }),
  );
  fBag.scale.set(1.32, 1.0, 0.74);
  const fAmber = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 0),
    new THREE.MeshStandardMaterial({ color: '#E4A34D', emissive: '#b46918', emissiveIntensity: 0.35, roughness: 0.25 }),
  );
  fAmber.position.set(0, 0.08, -0.14);
  const fStrap = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.05, 0.22),
    new THREE.MeshStandardMaterial({ color: '#5c402c', roughness: 0.82 }),
  );
  fStrap.position.set(0, 0.02, -0.04);
  packFossil.add(fBag, fAmber, fStrap);
  packFossil.position.set(0, 0.78, -0.42);

  // Frostbound Island reward backpack: Glacier Explorer Pack with glowing ice lantern
  const packIce = new THREE.Group();
  const iBag = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.16, 0.2, 6, 10),
    new THREE.MeshStandardMaterial({ color: '#3b6d8c', roughness: 0.78 }),
  );
  iBag.scale.set(1.3, 1.0, 0.74);
  const iCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.09, 0),
    new THREE.MeshStandardMaterial({ color: '#8ee8ff', emissive: '#38bdf8', emissiveIntensity: 1.05, roughness: 0.16 }),
  );
  iCrystal.position.set(0, 0.1, -0.15);
  const iTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.07, 0.24),
    new THREE.MeshStandardMaterial({ color: '#eef5fc', roughness: 0.9 }),
  );
  iTrim.position.set(0, 0.16, 0);
  packIce.add(iBag, iCrystal, iTrim);
  packIce.position.set(0, 0.78, -0.42);

  // Monkey Paradise reward backpack: Woven Tropical Fruit Basket with golden bananas
  const packTropical = new THREE.Group();
  const tbBasket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.16, 0.28, 12),
    new THREE.MeshStandardMaterial({ color: '#b57b3c', roughness: 0.88 }),
  );
  const tbRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.035, 8, 14),
    new THREE.MeshStandardMaterial({ color: '#8f5d2a', roughness: 0.85 }),
  );
  tbRim.rotation.x = Math.PI / 2;
  tbRim.position.y = 0.14;
  const tbBananaGeo = new THREE.TorusGeometry(0.11, 0.032, 6, 10, Math.PI * 0.85);
  const tbBananaMat = new THREE.MeshStandardMaterial({ color: '#f7c934', roughness: 0.55 });
  const tbB1 = new THREE.Mesh(tbBananaGeo, tbBananaMat);
  tbB1.position.set(-0.06, 0.19, 0.02);
  tbB1.rotation.set(0.3, 0.2, 0.9);
  const tbB2 = new THREE.Mesh(tbBananaGeo, tbBananaMat);
  tbB2.position.set(0.06, 0.2, -0.02);
  tbB2.rotation.set(-0.2, -0.4, 1.1);
  packTropical.add(tbBasket, tbRim, tbB1, tbB2);
  packTropical.position.set(0, 0.78, -0.43);

  packSatchel.visible = packBamboo.visible = packDev.visible = packFossil.visible = packIce.visible = packTropical.visible = false;
  bodyRoot.add(packSatchel, packBamboo, packDev, packFossil, packIce, packTropical);

  // Customizable Seasonal Aura Ring
  const auraGroup = new THREE.Group();
  auraGroup.position.set(0, 0.9, 0);
  const auraMat = new THREE.MeshBasicMaterial({ color: '#efa8ba', transparent: true, opacity: 0.78 });
  const auraOrbs: THREE.Mesh[] = [];
  const orbGeo = new THREE.OctahedronGeometry(0.062, 0);
  for (let i = 0; i < 6; i++) {
    const orb = new THREE.Mesh(orbGeo, auraMat);
    auraGroup.add(orb);
    auraOrbs.push(orb);
  }
  auraGroup.visible = false;
  bodyRoot.add(auraGroup);

  // Fluffy rounded tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.54, -0.55);
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 10), whiteMat);
  tail.position.z = -0.05;
  tailPivot.add(tail);
  bodyRoot.add(tailPivot);

  // Expressive Head Group
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.0, 0.34);
  bodyRoot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.43, 24, 20), whiteMat);
  head.scale.set(1.14, 0.98, 1.02);
  head.castShadow = true;
  headPivot.add(head);

  const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), whiteMat);
  cheekL.position.set(-0.275, -0.08, 0.22);
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.275;
  headPivot.add(cheekL, cheekR);

  // Rounded plush panda ears
  const earL = new THREE.Group();
  earL.position.set(-0.34, 0.35, -0.04);
  const earLOuter = new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 12), blackMat);
  earLOuter.scale.set(1, 0.96, 0.72);
  const earLInner = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), innerEarMat);
  earLInner.position.z = 0.068;
  earL.add(earLOuter, earLInner);

  const earR = new THREE.Group();
  earR.position.set(0.34, 0.35, -0.04);
  earR.add(earLOuter.clone(), earLInner.clone());
  headPivot.add(earL, earR);

  // Customizable Hats on Head Pivot
  const hatStraw = new THREE.Group();
  const sBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.05, 18),
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.8 }),
  );
  const sTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.22, 14),
    new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.8 }),
  );
  sTop.position.y = 0.13;
  hatStraw.add(sBrim, sTop);
  hatStraw.position.set(0, 0.42, 0.02);

  const hatExplorer = new THREE.Group();
  const eDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.MeshStandardMaterial({ color: '#2b5f7a', roughness: 0.7 }),
  );
  const eBrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.04, 0.24),
    new THREE.MeshStandardMaterial({ color: '#183d32', roughness: 0.7 }),
  );
  eBrim.position.set(0, 0.02, 0.22);
  hatExplorer.add(eDome, eBrim);
  hatExplorer.position.set(0, 0.34, 0.02);

  const hatWizard = new THREE.Group();
  const wBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.04, 16),
    new THREE.MeshStandardMaterial({ color: '#6d28d9', roughness: 0.65 }),
  );
  const wCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.58, 14),
    new THREE.MeshStandardMaterial({ color: '#7c3aed', emissive: '#4c1d95', emissiveIntensity: 0.35, roughness: 0.6 }),
  );
  wCone.position.y = 0.3;
  hatWizard.add(wBrim, wCone);
  hatWizard.position.set(0, 0.4, 0.02);

  const hatCrown = new THREE.Group();
  const cBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.22, 0.16, 10),
    new THREE.MeshStandardMaterial({ color: '#ffd89c', metalness: 0.8, roughness: 0.2, emissive: '#d97706', emissiveIntensity: 0.22 }),
  );
  hatCrown.add(cBase);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.16, 4),
      new THREE.MeshStandardMaterial({ color: '#ffe5a8', metalness: 0.85, roughness: 0.15 }),
    );
    tip.position.set(Math.cos(a) * 0.19, 0.14, Math.sin(a) * 0.19);
    hatCrown.add(tip);
  }
  hatCrown.position.set(0, 0.46, 0.02);

  // Frostbound Knit Beanie with cozy fluffy white pom-pom
  const hatBeanie = new THREE.Group();
  const bCuff = new THREE.Mesh(
    new THREE.TorusGeometry(0.285, 0.068, 8, 18),
    new THREE.MeshStandardMaterial({ color: '#eef5fc', roughness: 0.95 }),
  );
  bCuff.rotation.x = Math.PI / 2;
  const bCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.275, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.88 }),
  );
  bCap.position.y = 0.02;
  const bPom = new THREE.Mesh(
    new THREE.SphereGeometry(0.088, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96 }),
  );
  bPom.position.y = 0.31;
  hatBeanie.add(bCuff, bCap, bPom);
  hatBeanie.position.set(0, 0.35, 0.01);

  hatStraw.visible = hatExplorer.visible = hatWizard.visible = hatCrown.visible = hatBeanie.visible = false;
  headPivot.add(hatStraw, hatExplorer, hatWizard, hatCrown, hatBeanie);

  // Iconic dark teardrop eye patches
  const patchL = new THREE.Mesh(new THREE.SphereGeometry(0.152, 14, 12), blackMat);
  patchL.scale.set(0.95, 1.18, 0.44);
  patchL.position.set(-0.17, 0.03, 0.35);
  patchL.rotation.z = -0.26;
  const patchR = patchL.clone();
  patchR.position.x = 0.17;
  patchR.rotation.z = 0.26;
  headPivot.add(patchL, patchR);

  // Glossy expressive eyes with dual catchlights
  const eyeGroupL = new THREE.Group();
  eyeGroupL.position.set(-0.168, 0.04, 0.415);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.064, 14, 12), eyeMat);
  const glintL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), glintMat);
  glintL.position.set(-0.02, 0.022, 0.052);
  const glintL2 = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), glintMat);
  glintL2.position.set(0.02, -0.018, 0.052);
  eyeGroupL.add(eyeL, glintL, glintL2);
  const eyeGroupR = eyeGroupL.clone();
  eyeGroupR.position.x = 0.168;
  headPivot.add(eyeGroupL, eyeGroupR);

  // Rosy blush spots
  const blushL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), blushMat);
  blushL.scale.set(1.28, 0.62, 0.28);
  blushL.position.set(-0.285, -0.075, 0.378);
  const blushR = blushL.clone();
  blushR.position.x = 0.285;
  headPivot.add(blushL, blushR);

  // Sculpted snout, glossy button nose & gentle smile curve
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.158, 16, 12), whiteMat);
  snout.scale.set(1.24, 0.86, 0.84);
  snout.position.set(0, -0.1, 0.365);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), noseMat);
  nose.scale.set(1.28, 0.85, 0.88);
  nose.position.set(0, -0.055, 0.492);
  const smileGeo = new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI);
  const smile = new THREE.Mesh(smileGeo, noseMat);
  smile.position.set(0, -0.12, 0.478);
  smile.rotation.z = Math.PI;
  headPivot.add(snout, nose, smile);

  // Subtle cold-weather warm breath puff sprite (active only in freezing regions)
  const breathMat = new THREE.MeshBasicMaterial({
    color: '#eef6ff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const breathPuff = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), breathMat);
  breathPuff.position.set(0, -0.09, 0.56);
  headPivot.add(breathPuff);

  // Bamboo snack held when eating
  const snackBamboo = new THREE.Group();
  const snackStalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.045, 0.52, 8),
    new THREE.MeshStandardMaterial({ color: '#6dad53', roughness: 0.6 }),
  );
  snackStalk.rotation.z = 0.55;
  const snackLeaf = new THREE.Mesh(
    new THREE.ConeGeometry(0.09, 0.22, 4),
    new THREE.MeshStandardMaterial({ color: '#91b965', roughness: 0.7 }),
  );
  snackLeaf.position.set(0.18, 0.2, 0);
  snackLeaf.rotation.z = -0.8;
  snackBamboo.add(snackStalk, snackLeaf);
  snackBamboo.position.set(0.05, -0.22, 0.56);
  snackBamboo.visible = false;
  headPivot.add(snackBamboo);

  // Chubby plush legs / paws with cute pads
  const pawGeo = new THREE.CapsuleGeometry(0.128, 0.2, 8, 12);
  const pawPadMat = new THREE.MeshStandardMaterial({ color: '#423841', roughness: 0.92 });
  const makePaw = (px: number, py: number, pz: number) => {
    const p = new THREE.Group();
    p.position.set(px, py, pz);
    const mesh = new THREE.Mesh(pawGeo, blackMat);
    mesh.position.y = -0.13;
    mesh.castShadow = true;
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), pawPadMat);
    pad.position.set(0, -0.24, 0.062);
    pad.scale.set(1.2, 0.48, 1);
    p.add(mesh, pad);
    return p;
  };
  const frontL = makePaw(-0.275, 0.42, 0.29);
  const frontR = makePaw(0.275, 0.42, 0.29);
  const backL = makePaw(-0.285, 0.38, -0.26);
  const backR = makePaw(0.285, 0.38, -0.26);
  bodyRoot.add(frontL, frontR, backL, backR);

  // Floating subtle emotion icon
  const emotionGroup = new THREE.Group();
  emotionGroup.position.set(0, 1.72, 0.22);
  const heartMat = new THREE.MeshBasicMaterial({ color: '#efa8ba' });
  const sparkleMat = new THREE.MeshBasicMaterial({ color: '#ffd89c' });
  const emoGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.105, 0), sparkleMat);
  emotionGroup.add(emoGem);
  group.add(emotionGroup);

  // Soft feathered contact shadow decal
  const shadowGeo = new THREE.PlaneGeometry(1.38, 1.38);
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
  let blinkTimer = 2.6;
  let blinkAmount = 0;

  const applyCustomization = (cust: ZunoCustomization) => {
    const scarfColors: Record<string, string> = {
      emerald: '#2b7a5d',
      sakura: '#efa8ba',
      sunburst: '#f5b041',
      galaxy: '#8b5cf6',
      amber_band: '#E4A34D',
      frost_knit: '#7cc4e8',
      banana_band: '#facc15',
      none: '#2b7a5d',
    };
    collar.visible = cust.scarf !== 'none';
    bell.visible = cust.scarf !== 'none';
    winterScarfGroup.visible = cust.scarf === 'frost_knit';
    collarMat.color.set(scarfColors[cust.scarf] ?? '#2b7a5d');

    hatStraw.visible = cust.hat === 'straw';
    hatExplorer.visible = cust.hat === 'explorer';
    hatWizard.visible = cust.hat === 'wizard';
    hatCrown.visible = cust.hat === 'crown';
    hatBeanie.visible = cust.hat === 'winter_beanie';

    packSatchel.visible = cust.backpack === 'satchel';
    packBamboo.visible = cust.backpack === 'bamboo_pack';
    packDev.visible = cust.backpack === 'dev_pack';
    packFossil.visible = cust.backpack === 'fossil_pack';
    packIce.visible = cust.backpack === 'ice_pack';
    packTropical.visible = cust.backpack === 'tropical_basket';

    auraGroup.visible = cust.aura !== 'none';
    auraMat.color.set(cust.aura === 'firefly_halo' ? '#ffd89c' : '#efa8ba');
  };

  return {
    group,
    applyCustomization,
    update: (dt, elapsed, state, emotion, speed, _lookAtTarget, showEmotionBadge, coldWeather = false) => {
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

      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkAmount = 1;
        blinkTimer = 2.8 + (Math.sin(elapsed * 1.7) * 0.5 + 0.5) * 2.5;
      }
      blinkAmount = Math.max(0, blinkAmount - dt * 9);
      const sleepClosed = state === 'SLEEP' ? 0.14 : 1 - blinkAmount * 0.88;
      eyeGroupL.scale.y = sleepClosed;
      eyeGroupR.scale.y = sleepClosed;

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
        targetRootY = Math.abs(Math.sin(elapsed * 7.5)) * 0.12;
        targetRootRoll = Math.sin(elapsed * 10) * 0.14;
        targetHeadRoll = Math.sin(elapsed * 6.5) * 0.2;
      } else if (state === 'REACT') {
        targetRootY = Math.abs(Math.sin(elapsed * 9.5)) * 0.32;
        targetHeadPitch = -0.16;
      } else {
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

      const earWiggle = emotion === 'excited' || state === 'INTERACT'
        ? Math.sin(elapsed * 12) * 0.16
        : state === 'SLEEP'
          ? -0.22
          : Math.sin(elapsed * 2.4) * 0.045;
      earL.rotation.z = earWiggle;
      earR.rotation.z = -earWiggle;
      tailPivot.rotation.y = Math.sin(elapsed * (state === 'INTERACT' || emotion === 'excited' ? 14 : 4.2)) * 0.35;

      snackBamboo.visible = state === 'EAT';
      blushMat.opacity = state === 'INTERACT' || emotion === 'excited' ? 0.85 : coldWeather ? 0.72 : emotion === 'happy' ? 0.56 : 0.26;

      // Subtle cozy cold-weather idle shiver, breath puff & winter scarf flutter
      if (winterScarfGroup.visible) {
        const swayBase = moving ? 0.32 : coldWeather ? 0.22 : 0.08;
        wTailL.rotation.x = Math.sin(elapsed * 3.8) * swayBase + (moving ? 0.28 : 0.08);
        wTailL.rotation.z = Math.cos(elapsed * 2.9) * swayBase * 0.65;
        wTailR.rotation.x = Math.sin(elapsed * 3.8 + 0.9) * swayBase + (moving ? 0.25 : 0.06);
        wTailR.rotation.z = -Math.cos(elapsed * 3.1) * swayBase * 0.65;
      }
      if (coldWeather) {
        if (!moving && state === 'IDLE') {
          const shiverPulse = Math.max(0, Math.sin(elapsed * 1.15) - 0.62) * 2.6;
          bodyRoot.rotation.z += Math.sin(elapsed * 34) * 0.025 * shiverPulse;
        }
        const breathCycle = (elapsed * 0.55) % 1;
        if (breathCycle < 0.45) {
          const bt = breathCycle / 0.45;
          breathMat.opacity = (1 - bt) * 0.44;
          breathPuff.position.set(0, -0.09 + bt * 0.14, 0.56 + bt * 0.32);
          breathPuff.scale.setScalar(0.75 + bt * 1.55);
        } else {
          breathMat.opacity = 0;
        }
      } else {
        breathMat.opacity = 0;
      }

      const showBadge =
        showEmotionBadge &&
        (state === 'INTERACT' || state === 'PLAY' || state === 'EAT' || state === 'REACT' || state === 'SLEEP' || emotion === 'hungry');
      emotionGroup.visible = showBadge;
      if (showBadge) {
        emotionGroup.position.y = 1.68 + Math.sin(elapsed * 4.0) * 0.09;
        emotionGroup.rotation.y = elapsed * 2.4;
        emoGem.material = state === 'INTERACT' || emotion === 'happy' ? heartMat : sparkleMat;
      }
    },
    dispose: () => {
      whiteFurTex.dispose();
      blackFurTex.dispose();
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
