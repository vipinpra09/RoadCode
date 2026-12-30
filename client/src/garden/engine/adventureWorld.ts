import * as THREE from 'three';
import {
  PANDA_HOME_POS,
  RUNE_PILLARS,
  SECRET_CAVES,
  TREASURE_CHESTS,
  type TreasureChestDef,
} from '../core/adventures';
import type { HomeDecorId } from '../core/customization';
import { PARKOUR_COURSES, samplePlatformPosition } from '../core/parkour';
import { groundHeightAt } from '../core/terrain';
import { buildSculptedRockGeo } from './geometryBuilders';
import {
  createGlowSpriteTexture,
  createStoneTexture,
  createWoodTexture,
  createWovenRugTexture,
} from './textures';

export interface ChestEntry {
  def: TreasureChestDef;
  group: THREE.Group;
  lidPivot: THREE.Group;
  glow: THREE.Mesh;
  opened: boolean;
  openAmt: number;
}

export interface RuneEntry {
  id: string;
  pivot: THREE.Group;
  crystal: THREE.Mesh;
  currentStep: number;
  targetYaw: number;
}

export interface AdventureWorldBundle {
  group: THREE.Group;
  chests: ChestEntry[];
  runes: RuneEntry[];
  ballMesh: THREE.Mesh;
  setChestOpened: (id: string) => void;
  setRuneStep: (id: string, step: number) => void;
  setHomeDecor: (decor: ReadonlySet<HomeDecorId>) => void;
  syncState: (
    openedChests: ReadonlySet<string>,
    runeSteps: Record<string, number>,
    decor: ReadonlySet<HomeDecorId>,
  ) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

/**
 * Adventure & Zuno Life 3D layer:
 * - Sculpted Secret Caves (Whispering Waterfall Cavern carefully placed BEHIND the cascade!)
 * - Rounded domed barrel Treasure Chests with brass/cyan trim & soft glow halos
 * - Chamfered Ancient Rune Pillars with glowing inset glyphs & moss plinths
 * - Cozy Zuno Personal Home inside Treehouse Village with woven rug & warm lanterns
 * - Beveled Parkour platforms (wood/stone/bamboo/crystal) with checkpoint crystals
 */
export function createAdventureWorld(seed: number): AdventureWorldBundle {
  const group = new THREE.Group();
  group.name = 'AdventureWorld';
  const disposables: Array<{ dispose: () => void }> = [];

  const stoneTex = createStoneTexture();
  const woodTex = createWoodTexture();
  const rugTex = createWovenRugTexture();
  const glowTex = createGlowSpriteTexture();
  disposables.push(stoneTex, woodTex, rugTex, glowTex);

  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: '#99a3ad', roughness: 0.9 });
  const mossyRockGeo = buildSculptedRockGeo(2.3, true);
  const darkRockGeo = buildSculptedRockGeo(3.9, false);
  const mossyRockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const darkRockMat = new THREE.MeshStandardMaterial({ color: '#39434d', roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.84 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#f7c95c', metalness: 0.78, roughness: 0.24 });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: '#58bfc2',
    emissive: '#38bdf8',
    emissiveIntensity: 1.15,
    roughness: 0.22,
  });
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#6dad53', roughness: 0.62 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#c4b5fd',
    emissive: '#7c3aed',
    emissiveIntensity: 1.05,
    roughness: 0.18,
  });
  const glowSpriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: '#ffd89c',
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(
    stoneMat,
    mossyRockGeo,
    darkRockGeo,
    mossyRockMat,
    darkRockMat,
    woodMat,
    goldMat,
    cyanMat,
    bambooMat,
    crystalMat,
    glowSpriteMat,
  );

  // ── 1. Sculpted Secret Caves ──────────────────────────────────────────────
  for (const cave of SECRET_CAVES) {
    const g = new THREE.Group();
    if (!cave.codingThemed) {
      // Whispering Waterfall Cavern: nestled into the upper rocky crest behind the cascade!
      g.position.set(-34.6, 6.2, -4.7);
      g.rotation.y = Math.PI / 2;

      const leftRock = new THREE.Mesh(mossyRockGeo, mossyRockMat);
      leftRock.position.set(-2.6, 1.5, 0.2);
      leftRock.scale.set(1.5, 2.0, 1.6);
      const rightRock = new THREE.Mesh(mossyRockGeo, mossyRockMat);
      rightRock.position.set(2.6, 1.6, 0.2);
      rightRock.scale.set(1.5, 2.1, 1.6);
      const browRock = new THREE.Mesh(mossyRockGeo, mossyRockMat);
      browRock.position.set(0, 3.0, -0.4);
      browRock.scale.set(3.2, 1.2, 1.8);

      const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), cyanMat);
      c1.position.set(-1.6, 0.85, 1.2);
      const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), cyanMat);
      c2.position.set(1.7, 0.72, 1.15);
      g.add(leftRock, rightRock, browRock, c1, c2);
    } else {
      // Ancient Coding Cave in Bamboo Kingdom
      const y = groundHeightAt(cave.entranceX, cave.entranceZ, seed);
      g.position.set(cave.entranceX, y, cave.entranceZ);
      g.rotation.y = -0.9;

      const leftRock = new THREE.Mesh(darkRockGeo, darkRockMat);
      leftRock.position.set(-2.35, 1.5, -0.4);
      leftRock.scale.set(1.35, 2.0, 1.4);
      const rightRock = new THREE.Mesh(darkRockGeo, darkRockMat);
      rightRock.position.set(2.35, 1.5, -0.4);
      rightRock.scale.set(1.35, 2.0, 1.4);
      const topRock = new THREE.Mesh(mossyRockGeo, mossyRockMat);
      topRock.position.set(0, 3.6, -0.4);
      topRock.scale.set(3.1, 1.25, 2.0);
      const interior = new THREE.Mesh(
        new THREE.CylinderGeometry(2.4, 2.6, 3.6, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: '#072436', side: THREE.BackSide }),
      );
      interior.position.set(0, 1.5, -1.5);
      interior.rotation.x = Math.PI / 2;
      const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), cyanMat);
      c1.position.set(-1.35, 0.7, 1.2);
      const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), cyanMat);
      c2.position.set(1.45, 0.6, 1.05);
      const halo = new THREE.Sprite(glowSpriteMat);
      halo.position.set(0, 1.6, 0.4);
      halo.scale.set(3.8, 3.8, 1);
      g.add(leftRock, rightRock, topRock, interior, c1, c2, halo);
    }
    group.add(g);
  }

  // ── 2. Rounded Domed Treasure Chests ──────────────────────────────────────
  const chests: ChestEntry[] = [];
  for (const def of TREASURE_CHESTS) {
    const cg = new THREE.Group();
    const y = def.yOffset ?? groundHeightAt(def.x, def.z, seed);
    cg.position.set(def.x, y, def.z);

    const bodyMat = def.codingThemed ? darkRockMat : woodMat;
    const trimMat = def.codingThemed ? cyanMat : goldMat;

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.56, 0.76), bodyMat);
    base.position.y = 0.28;
    base.castShadow = true;

    const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.6, 0.8), trimMat);
    bandL.position.set(-0.36, 0.3, 0);
    const bandR = bandL.clone();
    bandR.position.x = 0.36;

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.56, -0.38);
    // Rounded barrel vault lid
    const lidGeo = new THREE.CylinderGeometry(0.38, 0.38, 1.16, 12, 1, false, 0, Math.PI);
    lidGeo.rotateZ(Math.PI / 2);
    const lid = new THREE.Mesh(lidGeo, bodyMat);
    lid.position.set(0, 0, 0.38);
    lid.castShadow = true;
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.08), trimMat);
    clasp.position.set(0, -0.02, 0.78);
    lidPivot.add(lid, clasp);

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 10, 10),
      new THREE.MeshBasicMaterial({
        color: def.codingThemed ? '#58bfc2' : '#ffd89c',
        transparent: true,
        opacity: 0.65,
      }),
    );
    glow.position.y = 0.95;

    cg.add(base, bandL, bandR, lidPivot, glow);
    group.add(cg);
    chests.push({ def, group: cg, lidPivot, glow, opened: false, openAmt: 0 });
  }

  // ── 3. Ancient Ruins Rotating Rune Pillars Puzzle ─────────────────────────
  const runes: RuneEntry[] = [];
  for (const rDef of RUNE_PILLARS) {
    const baseY = groundHeightAt(rDef.x, rDef.z, seed);
    const pedestal = new THREE.Group();
    pedestal.position.set(rDef.x, baseY, rDef.z);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, 0.45, 8), stoneMat);
    plinth.position.y = 0.22;
    pedestal.add(plinth);

    const pivot = new THREE.Group();
    pivot.position.y = 0.45;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 2.38, 6), darkRockMat);
    col.position.y = 1.19;
    col.castShadow = true;

    const runeFace = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.96, 0.08), cyanMat.clone());
    runeFace.position.set(0, 1.32, 0.39);

    const cMat = new THREE.MeshStandardMaterial({
      color: '#c4b5fd',
      emissive: '#7c3aed',
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), cMat);
    crystal.position.y = 2.75;
    crystal.scale.set(0.85, 1.3, 0.85);

    pivot.add(col, runeFace, crystal);
    pedestal.add(pivot);
    group.add(pedestal);
    runes.push({ id: rDef.id, pivot, crystal, currentStep: 0, targetYaw: 0 });
  }

  // ── 4. Zuno's Cozy Personal Home (Treehouse Village Deck) ─────────────────
  const home = new THREE.Group();
  home.position.set(PANDA_HOME_POS.x, PANDA_HOME_POS.y, PANDA_HOME_POS.z);

  const bedRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.16, 10, 20),
    new THREE.MeshStandardMaterial({ color: '#183d32', roughness: 0.94 }),
  );
  bedRim.rotation.x = Math.PI / 2;
  bedRim.position.y = 0.15;
  const bedBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.95, 0.2, 18),
    new THREE.MeshStandardMaterial({ color: '#6dad53', roughness: 0.92 }),
  );
  bedBase.position.y = 0.1;
  const pillow = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.14, 0.44, 6, 10),
    new THREE.MeshStandardMaterial({ color: '#fbf3e1', roughness: 0.92 }),
  );
  pillow.rotation.z = Math.PI / 2;
  pillow.position.set(0, 0.25, -0.45);
  home.add(bedBase, bedRim, pillow);

  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.22, 0.22, 14),
    new THREE.MeshStandardMaterial({ color: '#c4834b', roughness: 0.48 }),
  );
  bowl.position.set(1.25, 0.11, 0.55);
  const rack = new THREE.Group();
  rack.position.set(-1.35, 0, 0.15);
  for (let i = 0; i < 3; i++) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.28, 7), bambooMat);
    stalk.position.set((i - 1) * 0.18, 0.62, 0);
    stalk.rotation.z = (i - 1) * 0.14;
    rack.add(stalk);
  }
  home.add(bowl, rack);

  const decorRug = new THREE.Mesh(
    new THREE.CircleGeometry(1.58, 24),
    new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 }),
  );
  decorRug.rotation.x = -Math.PI / 2;
  decorRug.position.set(0, 0.025, 0.2);

  const decorLanterns = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const l = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffbe66', emissiveIntensity: 1.5 }),
    );
    l.position.set((i - 1) * 1.15, 2.1 + Math.sin(i) * 0.12, -0.8);
    decorLanterns.add(l);
  }

  const decorBonsai = new THREE.Group();
  decorBonsai.position.set(1.65, 0, -0.65);
  const bPot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.24, 10), stoneMat);
  bPot.position.y = 0.12;
  const bTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.08, 0.56, 7), woodMat);
  bTrunk.position.y = 0.45;
  const bLeaf = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#6dad53', roughness: 0.8 }),
  );
  bLeaf.scale.set(1.2, 0.72, 1.0);
  bLeaf.position.y = 0.8;
  decorBonsai.add(bPot, bTrunk, bLeaf);

  const decorTrophy = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), goldMat);
  decorTrophy.position.set(-1.55, 0.58, 1.05);

  const decorAmberFossil = new THREE.Group();
  decorAmberFossil.position.set(1.2, 0, -1.4);
  const afPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.42, 8), stoneMat);
  afPedestal.position.y = 0.21;
  const afGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28, 1),
    new THREE.MeshStandardMaterial({
      color: '#E4A34D',
      emissive: '#b46918',
      emissiveIntensity: 0.42,
      roughness: 0.22,
      transparent: true,
      opacity: 0.9,
    }),
  );
  afGem.scale.set(0.95, 1.25, 0.72);
  afGem.position.y = 0.72;
  decorAmberFossil.add(afPedestal, afGem);

  const decorIceCrystalLamp = new THREE.Group();
  decorIceCrystalLamp.position.set(-1.25, 0, -1.3);
  const iclBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.32, 8), stoneMat);
  iclBase.position.y = 0.16;
  const iclCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.26, 0),
    new THREE.MeshStandardMaterial({
      color: '#7ce8ff',
      emissive: '#38bdf8',
      emissiveIntensity: 1.15,
      roughness: 0.14,
      transparent: true,
      opacity: 0.92,
    }),
  );
  iclCrystal.scale.set(0.72, 1.55, 0.72);
  iclCrystal.position.y = 0.68;
  decorIceCrystalLamp.add(iclBase, iclCrystal);
  decorIceCrystalLamp.visible = false;

  const decorMonkeyTotem = new THREE.Group();
  decorMonkeyTotem.position.set(1.55, 0, 0.75);
  const mtPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.34, 8), stoneMat);
  mtPedestal.position.y = 0.17;
  const mtHead = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), goldMat);
  mtHead.scale.set(1.0, 1.08, 0.92);
  mtHead.position.y = 0.56;
  const mtEarL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), goldMat);
  mtEarL.position.set(-0.22, 0.58, 0);
  const mtEarR = mtEarL.clone();
  mtEarR.position.x = 0.22;
  decorMonkeyTotem.add(mtPedestal, mtHead, mtEarL, mtEarR);
  decorMonkeyTotem.visible = false;

  home.add(decorRug, decorLanterns, decorBonsai, decorTrophy, decorAmberFossil, decorIceCrystalLamp, decorMonkeyTotem);
  group.add(home);

  // ── 5. Beveled Parkour Courses (4 Difficulties!) ──────────────────────────
  const movingMeshes: Array<{ mesh: THREE.Object3D; def: (typeof PARKOUR_COURSES)[number]['platforms'][number] }> = [];
  for (const course of PARKOUR_COURSES) {
    const startPad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.28, 0.18, 16),
      new THREE.MeshStandardMaterial({
        color: '#6dad53',
        emissive: '#388e5c',
        emissiveIntensity: 0.55,
        roughness: 0.48,
      }),
    );
    startPad.position.set(course.start.x, groundHeightAt(course.start.x, course.start.z, seed) + 0.06, course.start.z);
    group.add(startPad);

    for (const plat of course.platforms) {
      const pMat =
        plat.style === 'crystal'
          ? crystalMat
          : plat.style === 'bamboo'
            ? bambooMat
            : plat.style === 'stone'
              ? stoneMat
              : woodMat;
      const pGroup = new THREE.Group();
      // Tapered stepped slab with crisp trim lip (no bare grey cube!)
      const top = new THREE.Mesh(new THREE.BoxGeometry(plat.w, 0.18, plat.d), pMat);
      top.position.y = -0.09;
      top.castShadow = true;
      top.receiveShadow = true;
      const under = new THREE.Mesh(new THREE.BoxGeometry(plat.w * 0.84, 0.2, plat.d * 0.84), darkRockMat);
      under.position.y = -0.26;
      pGroup.add(top, under);

      if (plat.checkpoint || plat.finish) {
        const beacon = new THREE.Mesh(
          new THREE.OctahedronGeometry(plat.finish ? 0.36 : 0.22, 0),
          plat.finish ? goldMat : cyanMat,
        );
        beacon.position.y = 0.7;
        beacon.scale.set(0.85, 1.25, 0.85);
        pGroup.add(beacon);
      }

      pGroup.position.set(plat.x, plat.y, plat.z);
      group.add(pGroup);
      if (plat.moveAxis) {
        movingMeshes.push({ mesh: pGroup, def: plat });
      }
    }
  }

  // ── 6. Interactive Play Ball Toy ──────────────────────────────────────────
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 12),
    new THREE.MeshStandardMaterial({ color: '#efa8ba', emissive: '#d66d8a', emissiveIntensity: 0.22, roughness: 0.38 }),
  );
  ballMesh.visible = false;
  ballMesh.castShadow = true;
  group.add(ballMesh);

  const setChestOpened = (id: string) => {
    const entry = chests.find((c) => c.def.id === id);
    if (entry) entry.opened = true;
  };

  const setRuneStep = (id: string, step: number) => {
    const entry = runes.find((r) => r.id === id);
    if (!entry) return;
    entry.currentStep = ((step % 4) + 4) % 4;
    entry.targetYaw = entry.currentStep * (Math.PI / 2);
    const mat = entry.crystal.material as THREE.MeshStandardMaterial;
    if (entry.currentStep === 0) {
      mat.color.set('#7be098');
      mat.emissive.set('#22c55e');
      mat.emissiveIntensity = 1.65;
    } else {
      mat.color.set('#c4b5fd');
      mat.emissive.set('#7c3aed');
      mat.emissiveIntensity = 0.9;
    }
  };

  const setHomeDecor = (decor: ReadonlySet<HomeDecorId>) => {
    decorRug.visible = decor.has('cozy_rug');
    decorLanterns.visible = decor.has('lantern_string');
    decorBonsai.visible = decor.has('bonsai');
    decorTrophy.visible = decor.has('trophy_shelf');
    decorAmberFossil.visible = decor.has('amber_fossil');
    decorIceCrystalLamp.visible = decor.has('ice_crystal_lamp');
    decorMonkeyTotem.visible = decor.has('monkey_totem');
  };

  return {
    group,
    chests,
    runes,
    ballMesh,
    setChestOpened,
    setRuneStep,
    setHomeDecor,
    syncState: (openedChests, runeSteps, decor) => {
      for (const c of chests) {
        c.opened = openedChests.has(c.def.id);
        c.openAmt = c.opened ? 1 : 0;
        c.lidPivot.rotation.x = -c.openAmt * 1.45;
      }
      for (const r of runes) {
        setRuneStep(r.id, runeSteps[r.id] ?? 0);
        r.pivot.rotation.y = r.targetYaw;
      }
      setHomeDecor(decor);
    },
    update: (dt, elapsed) => {
      const k = 1 - Math.exp(-5.5 * dt);
      for (const c of chests) {
        const target = c.opened ? 1 : 0;
        c.openAmt += (target - c.openAmt) * k;
        c.lidPivot.rotation.x = -c.openAmt * 1.45;
        c.glow.visible = !c.opened;
        if (!c.opened) c.glow.position.y = 0.95 + Math.sin(elapsed * 3.0) * 0.14;
      }
      for (const r of runes) {
        let diff = ((r.targetYaw - r.pivot.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        r.pivot.rotation.y += diff * (1 - Math.exp(-8 * dt));
        r.crystal.rotation.y = elapsed * 1.4;
      }
      for (const mp of movingMeshes) {
        const pos = samplePlatformPosition(mp.def, elapsed);
        mp.mesh.position.set(pos.x, pos.y, pos.z);
      }
      if (decorTrophy.visible) decorTrophy.rotation.y = elapsed * 1.2;
      if (decorAmberFossil.visible) afGem.rotation.y = elapsed * 0.7;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
    },
  };
}
