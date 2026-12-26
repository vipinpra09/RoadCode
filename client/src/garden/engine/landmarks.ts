import * as THREE from 'three';
import { SpatialCircleGrid } from '../core/collision';
import { groundHeightAt } from '../core/terrain';
import { WORLD_LANDMARKS } from '../core/worldLayout';
import { createStoneTexture, createWelcomeSignTexture, createWoodTexture } from './textures';

export interface LandmarksBundle {
  group: THREE.Group;
  setLanternEmissive: (intensity: number) => void;
  setSecretGateOpen: (open: boolean) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

/**
 * Handcrafted hero landmarks for all 5 connected Garden areas:
 * Entrance Arch, Welcome Sign, Animated Fountain, Cozy Cabin, Cedar Bridge,
 * Canopy Treehouse + Ramp, Secret Garden Gate + Crystal Shrine, and warm Path Lanterns.
 */
export function createLandmarks(seed: number, collision: SpatialCircleGrid): LandmarksBundle {
  const group = new THREE.Group();
  group.name = 'GardenLandmarks';
  const disposables: Array<{ dispose: () => void }> = [];

  const woodTex = createWoodTexture();
  const stoneTex = createStoneTexture();
  const signTex = createWelcomeSignTexture();
  disposables.push(woodTex, stoneTex, signTex);

  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#4d321f', roughness: 0.88 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#b4533c', roughness: 0.82 });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff4c2',
    emissive: '#ffbe55',
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#c4b5fd',
    emissive: '#8b5cf6',
    emissiveIntensity: 1.15,
    roughness: 0.15,
    metalness: 0.35,
  });
  disposables.push(woodMat, darkWoodMat, stoneMat, roofMat, lanternGlowMat, crystalMat);

  // ── 1. Entrance Blossom Arch ──────────────────────────────────────────────
  const arch = new THREE.Group();
  const archY = groundHeightAt(WORLD_LANDMARKS.entranceArch.x, WORLD_LANDMARKS.entranceArch.z, seed);
  arch.position.set(WORLD_LANDMARKS.entranceArch.x, archY, WORLD_LANDMARKS.entranceArch.z);
  const pillarGeo = new THREE.CylinderGeometry(0.32, 0.38, 4.6, 8);
  const pL = new THREE.Mesh(pillarGeo, darkWoodMat);
  pL.position.set(-2.9, 2.3, 0);
  pL.castShadow = true;
  const pR = new THREE.Mesh(pillarGeo, darkWoodMat);
  pR.position.set(2.9, 2.3, 0);
  pR.castShadow = true;
  const beamGeo = new THREE.BoxGeometry(7.2, 0.46, 0.56);
  const beamTop = new THREE.Mesh(beamGeo, roofMat);
  beamTop.position.set(0, 4.65, 0);
  beamTop.castShadow = true;
  const beamMid = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.28, 0.34), darkWoodMat);
  beamMid.position.set(0, 3.8, 0);
  const blossomGeo = new THREE.IcosahedronGeometry(0.75, 0);
  const blossomMat = new THREE.MeshStandardMaterial({ color: '#f9a8d4', roughness: 0.78 });
  for (let i = -3; i <= 3; i++) {
    const b = new THREE.Mesh(blossomGeo, blossomMat);
    b.position.set(i * 1.0, 5.05 + Math.cos(i * 0.6) * 0.2, (i % 2) * 0.25);
    b.scale.set(1.2, 0.7, 0.9);
    arch.add(b);
  }
  arch.add(pL, pR, beamTop, beamMid);
  group.add(arch);
  collision.add(WORLD_LANDMARKS.entranceArch.x - 2.9, WORLD_LANDMARKS.entranceArch.z, 0.55, 'building');
  collision.add(WORLD_LANDMARKS.entranceArch.x + 2.9, WORLD_LANDMARKS.entranceArch.z, 0.55, 'building');
  disposables.push(pillarGeo, beamGeo, blossomGeo, blossomMat);

  // ── 2. Welcome Signboard ──────────────────────────────────────────────────
  const signY = groundHeightAt(WORLD_LANDMARKS.welcomeSign.x, WORLD_LANDMARKS.welcomeSign.z, seed);
  const signGroup = new THREE.Group();
  signGroup.position.set(WORLD_LANDMARKS.welcomeSign.x, signY, WORLD_LANDMARKS.welcomeSign.z);
  signGroup.rotation.y = -0.35;
  const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.8, 6), darkWoodMat);
  sPost.position.y = 0.9;
  const sBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 1.15, 0.14),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 }),
  );
  sBoard.position.y = 1.65;
  sBoard.castShadow = true;
  signGroup.add(sPost, sBoard);
  group.add(signGroup);
  collision.add(WORLD_LANDMARKS.welcomeSign.x, WORLD_LANDMARKS.welcomeSign.z, 0.65, 'building');

  // ── 3. Entrance Plaza Fountain ────────────────────────────────────────────
  const fY = groundHeightAt(WORLD_LANDMARKS.fountain.x, WORLD_LANDMARKS.fountain.z, seed);
  const fountain = new THREE.Group();
  fountain.position.set(WORLD_LANDMARKS.fountain.x, fY, WORLD_LANDMARKS.fountain.z);
  const basinGeo = new THREE.CylinderGeometry(2.3, 2.55, 0.68, 16);
  const basin = new THREE.Mesh(basinGeo, stoneMat);
  basin.position.y = 0.34;
  basin.castShadow = true;
  basin.receiveShadow = true;
  const fWaterMat = new THREE.MeshStandardMaterial({
    color: '#5ad6e2',
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.85,
  });
  const fWater = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.12, 16), fWaterMat);
  fWater.position.y = 0.64;
  const fCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 1.55, 10), stoneMat);
  fCore.position.y = 1.05;
  const fTopBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.36, 0.3, 12), stoneMat);
  fTopBowl.position.y = 1.72;
  const fJet = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 1.0, 8),
    new THREE.MeshStandardMaterial({ color: '#e0f7ff', transparent: true, opacity: 0.72 }),
  );
  fJet.position.y = 2.15;
  fJet.rotation.x = Math.PI;
  fountain.add(basin, fWater, fCore, fTopBowl, fJet);
  group.add(fountain);
  collision.add(WORLD_LANDMARKS.fountain.x, WORLD_LANDMARKS.fountain.z, WORLD_LANDMARKS.fountain.radius, 'fountain');
  disposables.push(basinGeo, fWaterMat);

  // ── 4. Cozy Wooden Garden Cabin ───────────────────────────────────────────
  const cPos = WORLD_LANDMARKS.cabin;
  const cY = groundHeightAt(cPos.x, cPos.z, seed);
  const cabin = new THREE.Group();
  cabin.position.set(cPos.x, cY, cPos.z);
  cabin.rotation.y = cPos.yaw;
  const cBody = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.1, 4.4), woodMat);
  cBody.position.y = 1.55;
  cBody.castShadow = true;
  cBody.receiveShadow = true;
  const cRoof = new THREE.Mesh(new THREE.ConeGeometry(4.45, 2.45, 4), roofMat);
  cRoof.position.y = 4.25;
  cRoof.rotation.y = Math.PI / 4;
  cRoof.castShadow = true;
  const cDoor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.9, 0.16), darkWoodMat);
  cDoor.position.set(0, 0.95, 2.22);
  const cWinL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.14), lanternGlowMat);
  cWinL.position.set(-1.55, 1.65, 2.21);
  const cWinR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.14), lanternGlowMat);
  cWinR.position.set(1.55, 1.65, 2.21);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.65, 0.65), stoneMat);
  chimney.position.set(1.4, 4.5, -0.7);
  cabin.add(cBody, cRoof, cDoor, cWinL, cWinR, chimney);
  group.add(cabin);
  collision.add(cPos.x, cPos.z, 3.35, 'building');

  // ── 5. Arched Cedar Footbridge across the Pond ────────────────────────────
  const br = WORLD_LANDMARKS.bridgeCenter;
  const bridge = new THREE.Group();
  bridge.position.set(br.x, 0, br.z);
  bridge.rotation.y = br.yaw;
  const plankCount = 26;
  const plankGeo = new THREE.BoxGeometry(br.width, 0.18, br.length / plankCount * 0.92);
  const postGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.95, 6);
  for (let i = 0; i < plankCount; i++) {
    const t = (i / (plankCount - 1)) * 2 - 1; // -1..1
    const lz = t * br.length * 0.5;
    const archH = 0.35 + Math.max(0, 1 - t * t) * 1.45;
    const plank = new THREE.Mesh(plankGeo, woodMat);
    plank.position.set(0, archH - 0.08, lz);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);
    if (i % 4 === 0 || i === plankCount - 1) {
      const postL = new THREE.Mesh(postGeo, darkWoodMat);
      postL.position.set(-br.width * 0.48, archH + 0.46, lz);
      const postR = new THREE.Mesh(postGeo, darkWoodMat);
      postR.position.set(br.width * 0.48, archH + 0.46, lz);
      bridge.add(postL, postR);
    }
  }
  group.add(bridge);
  disposables.push(plankGeo, postGeo);

  // ── 6. Canopy Treehouse + Elevated Deck + Climbing Ramp ───────────────────
  const th = WORLD_LANDMARKS.treehouse;
  const thGround = groundHeightAt(th.x, th.z, seed);
  const treehouse = new THREE.Group();
  treehouse.position.set(th.x, 0, th.z);

  const giantTrunk = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.45, 9.5, 10), darkWoodMat);
  giantTrunk.position.y = thGround + 4.4;
  giantTrunk.castShadow = true;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(th.radius, th.radius * 0.95, 0.36, 12), woodMat);
  deck.position.y = th.platformY - 0.16;
  deck.receiveShadow = true;
  deck.castShadow = true;

  const hut = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.35, 3.0), woodMat);
  hut.position.set(-0.6, th.platformY + 1.15, -1.2);
  hut.castShadow = true;
  const hutRoof = new THREE.Mesh(new THREE.ConeGeometry(2.85, 1.6, 4), roofMat);
  hutRoof.position.set(-0.6, th.platformY + 3.05, -1.2);
  hutRoof.rotation.y = Math.PI / 4;
  const hutWin = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.75, 0.15), lanternGlowMat);
  hutWin.position.set(-0.6, th.platformY + 1.25, 0.33);

  const giantCanopyMat = new THREE.MeshStandardMaterial({ color: '#398b44', roughness: 0.85 });
  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2, 1), giantCanopyMat);
  c1.position.set(0, 9.4, -0.5);
  c1.scale.set(1.25, 0.75, 1.15);
  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(3.1, 1), giantCanopyMat);
  c2.position.set(-2.9, 8.3, 1.4);
  const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(3.2, 1), giantCanopyMat);
  c3.position.set(2.8, 8.4, 0.6);

  // Guard rail posts around the outer edge (leaving ramp entrance clear)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (Math.sin(a) > 0.75 && Math.abs(Math.cos(a)) < 0.45) continue;
    const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 6), darkWoodMat);
    rp.position.set(Math.cos(a) * (th.radius - 0.18), th.platformY + 0.45, Math.sin(a) * (th.radius - 0.18));
    treehouse.add(rp);
  }
  treehouse.add(giantTrunk, deck, hut, hutRoof, hutWin, c1, c2, c3);
  group.add(treehouse);
  disposables.push(giantCanopyMat);

  // Climbing ramp from ground up to treehouse deck
  const rStart = WORLD_LANDMARKS.treehouseRampStart;
  const rEnd = WORLD_LANDMARKS.treehouseRampEnd;
  const rampLen = Math.hypot(rEnd.x - rStart.x, rEnd.z - rStart.z);
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.24, rampLen + 0.4), woodMat);
  const startY = 0.65;
  const endY = th.platformY;
  rampMesh.position.set((rStart.x + rEnd.x) * 0.5, (startY + endY) * 0.5 - 0.1, (rStart.z + rEnd.z) * 0.5);
  rampMesh.rotation.y = Math.atan2(rEnd.x - rStart.x, rEnd.z - rStart.z);
  rampMesh.rotation.x = Math.atan2(endY - startY, rampLen);
  rampMesh.receiveShadow = true;
  rampMesh.castShadow = true;
  group.add(rampMesh);

  // ── 7. Secret Garden Ancient Gate + Crystal Shrine ────────────────────────
  const sg = WORLD_LANDMARKS.secretGate;
  const sgY = groundHeightAt(sg.x, sg.z, seed);
  const secretGateGroup = new THREE.Group();
  secretGateGroup.position.set(sg.x, sgY, sg.z);
  secretGateGroup.rotation.y = sg.yaw;

  const gPillarL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), stoneMat);
  gPillarL.position.set(-2.3, 2.2, 0);
  gPillarL.castShadow = true;
  const gPillarR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), stoneMat);
  gPillarR.position.set(2.3, 2.2, 0);
  gPillarR.castShadow = true;
  const gLintel = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.95, 1.3), stoneMat);
  gLintel.position.set(0, 4.5, 0);
  const gSealCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), crystalMat);
  gSealCrystal.position.set(0, 5.45, 0);

  // Glowing barrier doors that slide open cleanly when unlocked
  const doorMat = new THREE.MeshStandardMaterial({
    color: '#a78bfa',
    emissive: '#7c3aed',
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.62,
    roughness: 0.2,
  });
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.75, 3.6, 0.24), doorMat);
  doorL.position.set(-0.88, 1.85, 0);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.75, 3.6, 0.24), doorMat);
  doorR.position.set(0.88, 1.85, 0);
  secretGateGroup.add(gPillarL, gPillarR, gLintel, gSealCrystal, doorL, doorR);
  group.add(secretGateGroup);
  disposables.push(doorMat);

  const gateCollider = collision.add(sg.x, sg.z, 2.1, 'gate');
  collision.add(sg.x - 2.3, sg.z, 0.78, 'building');
  collision.add(sg.x + 2.3, sg.z, 0.78, 'building');

  // Crystal Shrine in the heart of the Secret Garden
  const shPos = WORLD_LANDMARKS.secretShrine;
  const shY = groundHeightAt(shPos.x, shPos.z, seed);
  const shrine = new THREE.Group();
  shrine.position.set(shPos.x, shY, shPos.z);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 0.7, 8), stoneMat);
  pedestal.position.y = 0.35;
  const heroCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), crystalMat);
  heroCrystal.position.y = 2.15;
  shrine.add(pedestal, heroCrystal);
  group.add(shrine);

  // ── 8. Warm Glowing Garden Lanterns along Paths ────────────────────────────
  const lanternCoords = [
    [-3.6, 22.8], [3.6, 22.8],
    [-4.8, 13.8], [4.8, 13.8],
    [-12.2, 8.2], [-27.2, -10.8],
    [13.0, 9.6], [22.8, 3.2], [25.0, -7.2],
    [3.8, -1.5], [4.2, -12.8],
    [-21.5, -24.5], [-28.5, -31.8], [-21.5, -33.2],
  ];
  const lPostGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.95, 6);
  const lBulbGeo = new THREE.BoxGeometry(0.32, 0.38, 0.32);
  const lCapGeo = new THREE.ConeGeometry(0.36, 0.25, 4);
  lanternCoords.forEach(([lx, lz]) => {
    const ly = groundHeightAt(lx, lz, seed);
    const l = new THREE.Group();
    l.position.set(lx, ly, lz);
    const post = new THREE.Mesh(lPostGeo, darkWoodMat);
    post.position.y = 0.98;
    const bulb = new THREE.Mesh(lBulbGeo, lanternGlowMat);
    bulb.position.y = 2.02;
    const cap = new THREE.Mesh(lCapGeo, darkWoodMat);
    cap.position.y = 2.32;
    cap.rotation.y = Math.PI / 4;
    l.add(post, bulb, cap);
    group.add(l);
  });
  disposables.push(lPostGeo, lBulbGeo, lCapGeo);

  let gateOpenTarget = 0;
  let gateOpenAmount = 0;

  return {
    group,
    setLanternEmissive: (intensity) => {
      lanternGlowMat.emissiveIntensity = intensity;
    },
    setSecretGateOpen: (open) => {
      gateOpenTarget = open ? 1 : 0;
      gateCollider.enabled = !open;
    },
    update: (dt, elapsed) => {
      // Animate fountain jet shimmer
      fJet.scale.y = 0.92 + Math.sin(elapsed * 7.5) * 0.12;
      fJet.rotation.y = elapsed * 2.2;

      // Animate Secret Garden crystal rotation & hover
      heroCrystal.rotation.y = elapsed * 0.85;
      heroCrystal.position.y = 2.15 + Math.sin(elapsed * 2.0) * 0.22;
      gSealCrystal.rotation.y = -elapsed * 1.1;

      // Smoothly open/close secret gate barrier
      if (Math.abs(gateOpenAmount - gateOpenTarget) > 0.002) {
        gateOpenAmount += (gateOpenTarget - gateOpenAmount) * (1 - Math.exp(-3.5 * dt));
        doorL.position.x = -0.88 - gateOpenAmount * 1.35;
        doorR.position.x = 0.88 + gateOpenAmount * 1.35;
        doorMat.opacity = 0.62 * (1 - gateOpenAmount);
        doorL.visible = gateOpenAmount < 0.98;
        doorR.visible = gateOpenAmount < 0.98;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
