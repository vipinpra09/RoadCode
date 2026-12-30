import * as THREE from 'three';
import { SpatialCircleGrid } from '../core/collision';
import { groundHeightAt } from '../core/terrain';
import { WORLD_LANDMARKS } from '../core/worldLayout';
import {
  buildBlossomClusterGeo,
  buildLayeredCanopyGeo,
  buildTaperedTube,
  safeMerge,
} from './geometryBuilders';
import {
  createBarkTexture,
  createGlowSpriteTexture,
  createMistPuffTexture,
  createRoofShingleTexture,
  createStoneTexture,
  createWelcomeSignTexture,
  createWoodTexture,
} from './textures';

export interface LandmarksBundle {
  group: THREE.Group;
  setLanternEmissive: (intensity: number) => void;
  setSecretGateOpen: (open: boolean) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

/**
 * Handcrafted hero landmarks for the Enchanted Bamboo Sanctuary:
 * - Curved Entrance Blossom Arch with sculpted blossom clusters & stone plinths
 * - Clear unobstructed Welcome Sign with shingle cap
 * - Tiered sculpted stone Fountain with animated water shader, falling arcs & mist
 * - Detailed Cozy Cabin with eaves, shingled roof, shutters, porch & rising chimney smoke
 * - Continuous Arched Cedar Bridge with stringer beams, stone abutments & draped ropes
 * - Canopy Treehouse with buttress roots, layered foliage, shingled hut & hanging lanterns
 * - Mossy Ancient Secret Gate with glowing rune seal & soft ethereal barrier shader
 * - All path lanterns batched into InstancedMeshes (4 draw calls total!) with warm halos
 */
export function createLandmarks(seed: number, collision: SpatialCircleGrid): LandmarksBundle {
  const group = new THREE.Group();
  group.name = 'GardenLandmarks';
  const disposables: Array<{ dispose: () => void }> = [];

  const woodTex = createWoodTexture();
  const barkTex = createBarkTexture();
  const shingleTex = createRoofShingleTexture();
  const stoneTex = createStoneTexture();
  const signTex = createWelcomeSignTexture();
  const glowTex = createGlowSpriteTexture();
  const mistTex = createMistPuffTexture();
  disposables.push(woodTex, barkTex, shingleTex, stoneTex, signTex, glowTex, mistTex);

  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.84 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#452e1e', map: barkTex, roughness: 0.9 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#b7976b', roughness: 0.95 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: '#bcc6cf', roughness: 0.86 });
  const roofMat = new THREE.MeshStandardMaterial({ map: shingleTex, roughness: 0.82 });
  const blossomMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff4cf',
    emissive: '#ffbe66',
    emissiveIntensity: 0.65,
    roughness: 0.28,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#c4b5fd',
    emissive: '#8b5cf6',
    emissiveIntensity: 1.2,
    roughness: 0.16,
    metalness: 0.3,
  });
  // Batched soft additive halo points (1 single draw call instead of ~21 Sprites!)
  const haloPositions: number[] = [];
  const pushHalo = (x: number, y: number, z: number) => {
    haloPositions.push(x, y, z);
  };
  const haloPointsMat = new THREE.PointsMaterial({
    map: glowTex,
    color: '#ffd89c',
    size: 2.35,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(haloPointsMat);

  // ── 1. Entrance Blossom Arch (curved sanctuary torii + soft blossom clusters) ──
  const arch = new THREE.Group();
  const archY = groundHeightAt(WORLD_LANDMARKS.entranceArch.x, WORLD_LANDMARKS.entranceArch.z, seed);
  arch.position.set(WORLD_LANDMARKS.entranceArch.x, archY, WORLD_LANDMARKS.entranceArch.z);

  const plinthGeo = new THREE.CylinderGeometry(0.55, 0.68, 0.65, 8);
  const plL = new THREE.Mesh(plinthGeo, stoneMat);
  plL.position.set(-2.9, 0.32, 0);
  const plR = new THREE.Mesh(plinthGeo, stoneMat);
  plR.position.set(2.9, 0.32, 0);
  const pillarGeo = new THREE.CylinderGeometry(0.28, 0.37, 4.7, 10);
  const pL = new THREE.Mesh(pillarGeo, darkWoodMat);
  pL.position.set(-2.9, 2.5, 0);
  pL.castShadow = true;
  const pR = new THREE.Mesh(pillarGeo, darkWoodMat);
  pR.position.set(2.9, 2.5, 0);
  pR.castShadow = true;

  // Gently upturned curved sanctuary crossbeam
  const topCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.15, 5.05, 0),
    new THREE.Vector3(-2.1, 4.72, 0),
    new THREE.Vector3(0, 4.65, 0),
    new THREE.Vector3(2.1, 4.72, 0),
    new THREE.Vector3(4.15, 5.05, 0),
  ]);
  const topBeamGeo = buildTaperedTube(topCurve, 18, 6, 0.28, 0.28);
  const beamTop = new THREE.Mesh(topBeamGeo, roofMat);
  beamTop.scale.set(1, 0.9, 1.35);
  beamTop.castShadow = true;
  const beamMidGeo = new THREE.BoxGeometry(6.5, 0.26, 0.34);
  const beamMid = new THREE.Mesh(beamMidGeo, darkWoodMat);
  beamMid.position.set(0, 3.85, 0);
  beamMid.castShadow = true;

  // Sculpted blossom clusters draped asymmetrically over the arch
  const blossomGeo = buildBlossomClusterGeo();
  const blossomSpecs: Array<[number, number, number, number]> = [
    [-2.8, 5.1, 0.2, 1.15],
    [-1.7, 4.95, -0.25, 0.95],
    [-0.4, 4.88, 0.25, 0.9],
    [1.1, 4.92, -0.2, 1.0],
    [2.5, 5.08, 0.18, 1.18],
    [-3.1, 4.45, 0.32, 0.72],
    [3.15, 4.5, -0.28, 0.75],
  ];
  for (const [bx, by, bz, sc] of blossomSpecs) {
    const b = new THREE.Mesh(blossomGeo, blossomMat);
    b.position.set(bx, by, bz);
    b.scale.setScalar(sc);
    b.rotation.y = bx * 0.8;
    b.castShadow = true;
    arch.add(b);
  }
  // Pair of warm hanging lanterns under the arch eaves
  for (const lx of [-2.15, 2.15]) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), lanternGlowMat);
    bulb.position.set(lx, 3.42, 0);
    bulb.scale.set(1, 1.25, 1);
    pushHalo(WORLD_LANDMARKS.entranceArch.x + lx, archY + 3.42, WORLD_LANDMARKS.entranceArch.z);
    arch.add(bulb);
  }

  arch.add(plL, plR, pL, pR, beamTop, beamMid);
  group.add(arch);
  collision.add(WORLD_LANDMARKS.entranceArch.x - 2.9, WORLD_LANDMARKS.entranceArch.z, 0.55, 'building');
  collision.add(WORLD_LANDMARKS.entranceArch.x + 2.9, WORLD_LANDMARKS.entranceArch.z, 0.55, 'building');
  disposables.push(plinthGeo, pillarGeo, topBeamGeo, beamMidGeo, blossomGeo);

  // ── 2. Welcome Signboard (clear, unobstructed, framed with timber roof) ──
  const signY = groundHeightAt(WORLD_LANDMARKS.welcomeSign.x, WORLD_LANDMARKS.welcomeSign.z, seed);
  const signGroup = new THREE.Group();
  signGroup.position.set(WORLD_LANDMARKS.welcomeSign.x, signY, WORLD_LANDMARKS.welcomeSign.z);
  signGroup.rotation.y = -0.35;
  const sPostGeo = new THREE.CylinderGeometry(0.09, 0.11, 2.05, 8);
  const sPostL = new THREE.Mesh(sPostGeo, darkWoodMat);
  sPostL.position.set(-1.05, 1.0, 0);
  const sPostR = new THREE.Mesh(sPostGeo, darkWoodMat);
  sPostR.position.set(1.05, 1.0, 0);
  const sBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 1.18, 0.14),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 }),
  );
  sBoard.position.y = 1.62;
  sBoard.castShadow = true;
  const sCap = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.16, 0.52), roofMat);
  sCap.position.y = 2.28;
  sCap.castShadow = true;
  const sBase = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.24, 0.42), stoneMat);
  sBase.position.y = 0.12;
  signGroup.add(sBase, sPostL, sPostR, sBoard, sCap);
  group.add(signGroup);
  collision.add(WORLD_LANDMARKS.welcomeSign.x, WORLD_LANDMARKS.welcomeSign.z, 0.65, 'building');
  disposables.push(sPostGeo);

  // ── 3. Sculpted Tiered Sanctuary Fountain + Animated Ripple Water Shader ──
  const fY = groundHeightAt(WORLD_LANDMARKS.fountain.x, WORLD_LANDMARKS.fountain.z, seed);
  const fountain = new THREE.Group();
  fountain.position.set(WORLD_LANDMARKS.fountain.x, fY, WORLD_LANDMARKS.fountain.z);

  const basinOuterGeo = new THREE.CylinderGeometry(2.38, 2.62, 0.64, 24);
  const basin = new THREE.Mesh(basinOuterGeo, stoneMat);
  basin.position.y = 0.32;
  basin.castShadow = true;
  basin.receiveShadow = true;

  const rimGeo = new THREE.TorusGeometry(2.26, 0.17, 10, 28);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, stoneMat);
  rim.position.y = 0.64;
  rim.castShadow = true;

  const fWaterUniforms = { uTime: { value: 0 } };
  const fWaterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: fWaterUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float d = length((vUv - 0.5) * 2.0);
        float ring1 = sin(d * 18.0 - uTime * 3.8) * 0.5 + 0.5;
        float ring2 = sin(d * 28.0 - uTime * 5.1 + 1.2) * 0.5 + 0.5;
        float glint = smoothstep(0.76, 0.99, ring1 * 0.65 + ring2 * 0.55);
        vec3 deep = vec3(0.09, 0.38, 0.48);
        vec3 shallow = vec3(0.34, 0.75, 0.76);
        vec3 col = mix(deep, shallow, smoothstep(0.1, 0.92, d));
        col = mix(col, vec3(0.92, 0.98, 1.0), glint * 0.52 + (1.0 - smoothstep(0.0, 0.35, d)) * 0.25);
        float edgeFoam = smoothstep(0.84, 0.98, d) * 0.38;
        col = mix(col, vec3(0.95, 1.0, 1.0), edgeFoam);
        gl_FragColor = vec4(col, 0.9);
      }
    `,
  });
  const fWater = new THREE.Mesh(new THREE.CircleGeometry(2.14, 28), fWaterMat);
  fWater.rotation.x = -Math.PI / 2;
  fWater.position.y = 0.63;

  const fCore = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 1.48, 14), stoneMat);
  fCore.position.y = 1.04;
  fCore.castShadow = true;
  const fTopBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.32, 0.34, 16), stoneMat);
  fTopBowl.position.y = 1.72;
  fTopBowl.castShadow = true;
  const fTopWater = new THREE.Mesh(new THREE.CircleGeometry(0.82, 16), fWaterMat);
  fTopWater.rotation.x = -Math.PI / 2;
  fTopWater.position.y = 1.9;
  const fFinial = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), stoneMat);
  fFinial.position.y = 2.02;

  // Four graceful falling water arc streams pouring from upper bowl
  const arcMat = new THREE.MeshBasicMaterial({
    color: '#d8f7fa',
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const fArcs = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.85, 1.84, Math.sin(a) * 0.85),
      new THREE.Vector3(Math.cos(a) * 1.15, 1.32, Math.sin(a) * 1.15),
      new THREE.Vector3(Math.cos(a) * 1.3, 0.64, Math.sin(a) * 1.3),
    ]);
    const arc = new THREE.Mesh(new THREE.TubeGeometry(c, 10, 0.045, 5, false), arcMat);
    fArcs.add(arc);
  }
  const fSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.58, 8), arcMat);
  fSpout.position.y = 2.3;

  // Subtle fountain mist puffs
  const fMistGeo = new THREE.BufferGeometry();
  const fMistPos = new Float32Array([0, 2.5, 0, 0.9, 0.8, 0.4, -0.9, 0.8, -0.4, 0.3, 0.8, -0.9, -0.3, 0.8, 0.9]);
  fMistGeo.setAttribute('position', new THREE.BufferAttribute(fMistPos, 3));
  const fMistMat = new THREE.PointsMaterial({
    map: mistTex,
    color: '#f0fcff',
    size: 1.05,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const fMist = new THREE.Points(fMistGeo, fMistMat);
  fountain.add(basin, rim, fWater, fCore, fTopBowl, fTopWater, fFinial, fArcs, fSpout, fMist);
  group.add(fountain);
  collision.add(WORLD_LANDMARKS.fountain.x, WORLD_LANDMARKS.fountain.z, WORLD_LANDMARKS.fountain.radius, 'fountain');
  disposables.push(basinOuterGeo, rimGeo, fWaterMat, arcMat, fMistGeo, fMistMat);

  // ── 4. Cozy Timber Garden Cabin (shingles, eaves, porch, shutters & smoke) ──
  const cPos = WORLD_LANDMARKS.cabin;
  const cY = groundHeightAt(cPos.x, cPos.z, seed);
  const cabin = new THREE.Group();
  cabin.position.set(cPos.x, cY, cPos.z);
  cabin.rotation.y = cPos.yaw;

  const foundation = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.55, 4.95), stoneMat);
  foundation.position.y = 0.25;
  foundation.receiveShadow = true;
  const porch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 1.3), woodMat);
  porch.position.set(0, 0.32, 2.95);
  porch.receiveShadow = true;
  const cBody = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.0, 4.4), woodMat);
  cBody.position.y = 1.85;
  cBody.castShadow = true;
  cBody.receiveShadow = true;
  // Corner timber framing beams
  for (const sx of [-2.72, 2.72]) {
    for (const sz of [-2.22, 2.22]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.1, 0.28), darkWoodMat);
      post.position.set(sx, 1.88, sz);
      cabin.add(post);
    }
  }
  const cRoof = new THREE.Mesh(new THREE.ConeGeometry(4.75, 2.5, 4), roofMat);
  cRoof.position.y = 4.48;
  cRoof.rotation.y = Math.PI / 4;
  cRoof.castShadow = true;
  const cDoor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.05, 0.16), darkWoodMat);
  cDoor.position.set(0, 1.38, 2.24);
  const cDoorknob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color: '#ffd89c', metalness: 0.8, roughness: 0.25 }));
  cDoorknob.position.set(0.38, 1.32, 2.34);

  // Mullioned warm glowing windows with timber frames & flower boxes
  for (const wx of [-1.62, 1.62]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.12, 0.16), darkWoodMat);
    frame.position.set(wx, 1.95, 2.2);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.88, 0.18), lanternGlowMat);
    glass.position.set(wx, 1.95, 2.21);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.92, 0.21), darkWoodMat);
    barV.position.set(wx, 1.95, 2.22);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.21), darkWoodMat);
    barH.position.set(wx, 1.95, 2.22);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.22, 0.34), darkWoodMat);
    box.position.set(wx, 1.32, 2.35);
    const blooms = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.24), new THREE.MeshStandardMaterial({ color: '#efa8ba', roughness: 0.8 }));
    blooms.position.set(wx, 1.48, 2.35);
    cabin.add(frame, glass, barV, barH, box, blooms);
  }
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.74, 2.1, 0.74), stoneMat);
  chimney.position.set(1.45, 4.75, -0.75);
  chimney.castShadow = true;
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 0.94), stoneMat);
  chimneyCap.position.set(1.45, 5.82, -0.75);
  cabin.add(foundation, porch, cBody, cRoof, cDoor, cDoorknob, chimney, chimneyCap);

  // Cozy rising smoke puffs above the cabin chimney
  const smokeCount = 8;
  const smokePos = new Float32Array(smokeCount * 3);
  for (let i = 0; i < smokeCount; i++) {
    smokePos[i * 3] = 1.45;
    smokePos[i * 3 + 1] = 6.0 + i * 0.55;
    smokePos[i * 3 + 2] = -0.75;
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = new THREE.PointsMaterial({
    map: mistTex,
    color: '#ede8df',
    size: 1.45,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const smoke = new THREE.Points(smokeGeo, smokeMat);
  cabin.add(smoke);
  group.add(cabin);
  collision.add(cPos.x, cPos.z, 3.35, 'building');
  disposables.push(smokeGeo, smokeMat);

  // ── 5. Continuous Arched Cedar Footbridge + Side Beams + Rope Handrails ────
  const br = WORLD_LANDMARKS.bridgeCenter;
  const bridge = new THREE.Group();
  bridge.position.set(br.x, 0, br.z);
  bridge.rotation.y = br.yaw;

  const plankParts: THREE.BufferGeometry[] = [];
  const postParts: THREE.BufferGeometry[] = [];
  const plankCount = 26;
  const leftRopePts: THREE.Vector3[] = [];
  const rightRopePts: THREE.Vector3[] = [];

  for (let i = 0; i < plankCount; i++) {
    const t = (i / (plankCount - 1)) * 2 - 1;
    const lz = t * br.length * 0.5;
    const archH = 0.35 + Math.max(0, 1 - t * t) * 1.45;
    const slopeAngle = Math.atan((-2 * t * 1.45) / (br.length * 0.5));
    const p = new THREE.BoxGeometry(br.width, 0.16, (br.length / plankCount) * 0.96);
    p.rotateX(-slopeAngle);
    p.translate(0, archH - 0.08, lz);
    plankParts.push(p);

    if (i % 5 === 0 || i === plankCount - 1) {
      for (const side of [-1, 1]) {
        const px = side * br.width * 0.49;
        const post = new THREE.CylinderGeometry(0.08, 0.095, 1.12, 7);
        post.translate(px, archH + 0.46, lz);
        postParts.push(post);
      }
      leftRopePts.push(new THREE.Vector3(-br.width * 0.49, archH + 0.92, lz));
      rightRopePts.push(new THREE.Vector3(br.width * 0.49, archH + 0.92, lz));
    }
  }
  // Curved structural cedar side stringers beneath deck
  for (const side of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * 2 - 1;
      pts.push(new THREE.Vector3(side * br.width * 0.43, 0.2 + Math.max(0, 1 - t * t) * 1.45, t * br.length * 0.5));
    }
    const stringer = buildTaperedTube(new THREE.CatmullRomCurve3(pts), 16, 6, 0.16, 0.16);
    postParts.push(stringer);
  }
  const mergedPlanks = safeMerge(plankParts);
  const mergedPosts = safeMerge(postParts);
  const bridgePlanks = new THREE.Mesh(mergedPlanks, woodMat);
  bridgePlanks.castShadow = true;
  bridgePlanks.receiveShadow = true;
  const bridgePosts = new THREE.Mesh(mergedPosts, darkWoodMat);
  bridgePosts.castShadow = true;

  // Sagging rope handrails between posts
  const ropeGeoL = buildTaperedTube(new THREE.CatmullRomCurve3(leftRopePts), 24, 6, 0.045, 0.045);
  const ropeGeoR = buildTaperedTube(new THREE.CatmullRomCurve3(rightRopePts), 24, 6, 0.045, 0.045);
  const ropeL = new THREE.Mesh(ropeGeoL, ropeMat);
  const ropeR = new THREE.Mesh(ropeGeoR, ropeMat);

  // Stone bank abutments anchored smoothly into both bridge ends
  for (const endZ of [-br.length * 0.5, br.length * 0.5]) {
    const ab = new THREE.Mesh(new THREE.BoxGeometry(br.width + 0.5, 0.9, 1.3), stoneMat);
    ab.position.set(0, -0.22, endZ);
    ab.receiveShadow = true;
    bridge.add(ab);
  }
  bridge.add(bridgePlanks, bridgePosts, ropeL, ropeR);
  group.add(bridge);
  disposables.push(mergedPlanks, mergedPosts, ropeGeoL, ropeGeoR);

  // ── 6. Canopy Treehouse Village (buttress roots, layered canopy, shingles) ──
  const th = WORLD_LANDMARKS.treehouse;
  const thGround = groundHeightAt(th.x, th.z, seed);
  const treehouse = new THREE.Group();
  treehouse.position.set(th.x, 0, th.z);

  const giantTrunkParts: THREE.BufferGeometry[] = [];
  const gMain = buildTaperedTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, thGround - 0.3, 0),
      new THREE.Vector3(0.2, thGround + 4.0, -0.15),
      new THREE.Vector3(-0.15, thGround + 8.6, 0.05),
    ]),
    12, 10, 1.45, 0.92,
  );
  giantTrunkParts.push(gMain);
  for (let r = 0; r < 6; r++) {
    const a = (r / 6) * Math.PI * 2;
    const rc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.85, thGround + 1.9, Math.sin(a) * 0.85),
      new THREE.Vector3(Math.cos(a) * 1.95, thGround + 0.55, Math.sin(a) * 1.95),
      new THREE.Vector3(Math.cos(a) * 2.95, thGround - 0.25, Math.sin(a) * 2.95),
    ]);
    giantTrunkParts.push(buildTaperedTube(rc, 6, 6, 0.48, 0.14));
  }
  const giantTrunkGeo = safeMerge(giantTrunkParts);
  const giantTrunk = new THREE.Mesh(giantTrunkGeo, darkWoodMat);
  giantTrunk.castShadow = true;
  giantTrunk.receiveShadow = true;

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(th.radius, th.radius * 0.94, 0.36, 18), woodMat);
  deck.position.y = th.platformY - 0.16;
  deck.receiveShadow = true;
  deck.castShadow = true;

  const hut = new THREE.Mesh(new THREE.BoxGeometry(3.25, 2.35, 3.05), woodMat);
  hut.position.set(-0.6, th.platformY + 1.18, -1.2);
  hut.castShadow = true;
  const hutRoof = new THREE.Mesh(new THREE.ConeGeometry(3.05, 1.75, 4), roofMat);
  hutRoof.position.set(-0.6, th.platformY + 3.12, -1.2);
  hutRoof.rotation.y = Math.PI / 4;
  hutRoof.castShadow = true;
  const hutWin = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.78, 0.16), lanternGlowMat);
  hutWin.position.set(-0.6, th.platformY + 1.3, 0.35);

  // Soft layered canopy clusters (smooth normals preserved!)
  const giantCanopyGeo = buildLayeredCanopyGeo(8);
  const giantCanopyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#4f9952',
    roughness: 0.84,
  });
  const canopyA = new THREE.Mesh(giantCanopyGeo, giantCanopyMat);
  canopyA.position.set(0, 4.4, -0.4);
  canopyA.scale.set(2.35, 1.25, 2.15);
  canopyA.castShadow = true;
  const canopyB = new THREE.Mesh(giantCanopyGeo, giantCanopyMat);
  canopyB.position.set(-2.6, 4.2, 1.4);
  canopyB.scale.set(1.5, 1.05, 1.45);

  // Railing posts + sagging rope ring around deck (leaving ramp entrance clear)
  const railPosts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (Math.sin(a) > 0.72 && Math.abs(Math.cos(a)) < 0.45) continue;
    const rp = new THREE.CylinderGeometry(0.08, 0.09, 1.02, 6);
    rp.translate(Math.cos(a) * (th.radius - 0.18), th.platformY + 0.48, Math.sin(a) * (th.radius - 0.18));
    railPosts.push(rp);
  }
  const mergedRailPosts = safeMerge(railPosts);
  const railPostMesh = new THREE.Mesh(mergedRailPosts, darkWoodMat);

  // Warm hanging deck lanterns
  for (const [lx, lz] of [[3.2, 2.0], [-2.8, 2.4], [0.8, 3.6]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), lanternGlowMat);
    l.position.set(lx, th.platformY + 1.05, lz);
    pushHalo(th.x + lx, th.platformY + 1.05, th.z + lz);
    treehouse.add(l);
  }

  treehouse.add(giantTrunk, deck, hut, hutRoof, hutWin, canopyA, canopyB, railPostMesh);
  group.add(treehouse);
  disposables.push(giantTrunkGeo, giantCanopyGeo, giantCanopyMat, mergedRailPosts);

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

  // ── 7. Secret Garden Weathered Mossy Gate + Glowing Rune Shrine ────────────
  const sg = WORLD_LANDMARKS.secretGate;
  const sgY = groundHeightAt(sg.x, sg.z, seed);
  const secretGateGroup = new THREE.Group();
  secretGateGroup.position.set(sg.x, sgY, sg.z);
  secretGateGroup.rotation.y = sg.yaw;

  const gPillarL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.5, 1.15), stoneMat);
  gPillarL.position.set(-2.3, 2.25, 0);
  gPillarL.castShadow = true;
  const gPillarR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.5, 1.15), stoneMat);
  gPillarR.position.set(2.3, 2.25, 0);
  gPillarR.castShadow = true;
  const gCapL = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.35, 1.45), stoneMat);
  gCapL.position.set(-2.3, 4.15, 0);
  const gCapR = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.35, 1.45), stoneMat);
  gCapR.position.set(2.3, 4.15, 0);
  const gLintel = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.92, 1.4), stoneMat);
  gLintel.position.set(0, 4.65, 0);
  gLintel.castShadow = true;
  const gSealCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), crystalMat);
  gSealCrystal.position.set(0, 5.55, 0);
  pushHalo(sg.x, sgY + 5.55, sg.z);

  const doorMat = new THREE.MeshStandardMaterial({
    color: '#95d5d2',
    emissive: '#58bfc2',
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.45,
    roughness: 0.18,
  });
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.75, 3.65, 0.18), doorMat);
  doorL.position.set(-0.88, 1.88, 0);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.75, 3.65, 0.18), doorMat);
  doorR.position.set(0.88, 1.88, 0);
  secretGateGroup.add(gPillarL, gPillarR, gCapL, gCapR, gLintel, gSealCrystal, doorL, doorR);
  group.add(secretGateGroup);
  disposables.push(doorMat);

  const gateCollider = collision.add(sg.x, sg.z, 2.1, 'gate');
  collision.add(sg.x - 2.3, sg.z, 0.78, 'building');
  collision.add(sg.x + 2.3, sg.z, 0.78, 'building');

  const shPos = WORLD_LANDMARKS.secretShrine;
  const shY = groundHeightAt(shPos.x, shPos.z, seed);
  const shrine = new THREE.Group();
  shrine.position.set(shPos.x, shY, shPos.z);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.95, 0.72, 8), stoneMat);
  pedestal.position.y = 0.36;
  const heroCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.92, 0), crystalMat);
  heroCrystal.position.y = 2.2;
  heroCrystal.scale.set(0.85, 1.25, 0.85);
  pushHalo(shPos.x, shY + 2.2, shPos.z);
  shrine.add(pedestal, heroCrystal);
  group.add(shrine);

  // ── 8. Batched Warm Path Lanterns (4 draw calls total, clear of Welcome Sign!) ──
  const lanternCoords: Array<[number, number]> = [
    [-3.6, 22.8], [2.75, 21.8], // Shifted right-side lantern away from welcome sign text
    [-4.8, 13.8], [4.8, 13.8],
    [-12.2, 8.2], [-27.2, -10.8],
    [13.0, 9.6], [22.8, 3.2], [25.0, -7.2],
    [3.8, -1.5], [4.2, -12.8],
    [-21.5, -24.5], [-28.5, -31.8], [-21.5, -33.2],
  ];
  const lPostGeo = new THREE.CylinderGeometry(0.075, 0.11, 1.95, 8);
  const lBulbGeo = new THREE.CylinderGeometry(0.16, 0.13, 0.36, 6);
  const lCapGeo = new THREE.ConeGeometry(0.36, 0.24, 6);
  const lPosts = new THREE.InstancedMesh(lPostGeo, darkWoodMat, lanternCoords.length);
  const lBulbs = new THREE.InstancedMesh(lBulbGeo, lanternGlowMat, lanternCoords.length);
  const lCaps = new THREE.InstancedMesh(lCapGeo, stoneMat, lanternCoords.length);
  lPosts.castShadow = true;

  const dummy = new THREE.Object3D();
  lanternCoords.forEach(([lx, lz], i) => {
    const ly = groundHeightAt(lx, lz, seed);
    dummy.position.set(lx, ly + 0.98, lz);
    dummy.rotation.set(0, i * 0.5, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lPosts.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 2.02, lz);
    dummy.updateMatrix();
    lBulbs.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 2.31, lz);
    dummy.updateMatrix();
    lCaps.setMatrixAt(i, dummy.matrix);

    pushHalo(lx, ly + 2.02, lz);
  });
  lPosts.instanceMatrix.needsUpdate = true;
  lBulbs.instanceMatrix.needsUpdate = true;
  lCaps.instanceMatrix.needsUpdate = true;
  group.add(lPosts, lBulbs, lCaps);

  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPositions, 3));
  const haloPoints = new THREE.Points(haloGeo, haloPointsMat);
  group.add(haloPoints);
  disposables.push(woodMat, darkWoodMat, ropeMat, stoneMat, roofMat, blossomMat, lanternGlowMat, crystalMat, lPostGeo, lBulbGeo, lCapGeo, haloGeo);

  let gateOpenTarget = 0;
  let gateOpenAmount = 0;

  return {
    group,
    setLanternEmissive: (intensity) => {
      lanternGlowMat.emissiveIntensity = intensity;
      haloPointsMat.opacity = Math.min(0.65, 0.16 + intensity * 0.18);
    },
    setSecretGateOpen: (open) => {
      gateOpenTarget = open ? 1 : 0;
      gateCollider.enabled = !open;
    },
    update: (dt, elapsed) => {
      fWaterUniforms.uTime.value = elapsed;
      fSpout.scale.y = 0.92 + Math.sin(elapsed * 7.5) * 0.12;
      fArcs.scale.y = 0.98 + Math.sin(elapsed * 5.2) * 0.025;

      // Gentle chimney smoke drift
      const sAttr = smokeGeo.getAttribute('position') as THREE.BufferAttribute;
      const sArr = sAttr.array as Float32Array;
      for (let i = 0; i < smokeCount; i++) {
        const phase = (elapsed * 0.28 + i / smokeCount) % 1;
        sArr[i * 3] = 1.45 + Math.sin(elapsed * 0.9 + i) * 0.2 + phase * 0.9;
        sArr[i * 3 + 1] = 5.95 + phase * 3.6;
        sArr[i * 3 + 2] = -0.75 + Math.cos(elapsed * 0.7 + i) * 0.18;
      }
      sAttr.needsUpdate = true;

      heroCrystal.rotation.y = elapsed * 0.85;
      heroCrystal.position.y = 2.2 + Math.sin(elapsed * 2.0) * 0.2;
      gSealCrystal.rotation.y = -elapsed * 1.1;

      if (Math.abs(gateOpenAmount - gateOpenTarget) > 0.002) {
        gateOpenAmount += (gateOpenTarget - gateOpenAmount) * (1 - Math.exp(-3.5 * dt));
        doorL.position.x = -0.88 - gateOpenAmount * 1.35;
        doorR.position.x = 0.88 + gateOpenAmount * 1.35;
        doorMat.opacity = 0.45 * (1 - gateOpenAmount);
        doorL.visible = gateOpenAmount < 0.98;
        doorR.visible = gateOpenAmount < 0.98;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
