import * as THREE from 'three';
import {
  PANDA_HOME_POS,
  RUNE_PILLARS,
  SECRET_CAVES,
  TREASURE_CHESTS,
  type TreasureChestDef,
} from '../core/adventures';
import { PARKOUR_COURSES, samplePlatformPosition } from '../core/parkour';
import { groundHeightAt } from '../core/terrain';
import type { HomeDecorId } from '../core/customization';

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
 * Builds the Complete Adventure & Zuno Life 3D layer:
 * - Secret Caves (Whispering Waterfall Cavern + Ancient Coding Cave)
 * - 5 Animated Treasure Chests (including Developer Relic Cyber Chest)
 * - 3 Rotating Ancient Rune Pillars Puzzle
 * - Zuno's Personal Home inside Treehouse Village (bed, bamboo rack, feeding bowl, toy basket, decor)
 * - 4 Multi-Difficulty Parkour Courses with moving platforms & glowing checkpoints
 * - Interactive Throw Ball toy
 */
export function createAdventureWorld(seed: number): AdventureWorldBundle {
  const group = new THREE.Group();
  group.name = 'AdventureWorld';
  const disposables: Array<{ dispose: () => void }> = [];

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92 });
  const darkRockMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.96 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#92623a', roughness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.8, roughness: 0.25 });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#06b6d4',
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.65 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#c4b5fd',
    emissive: '#7c3aed',
    emissiveIntensity: 1.15,
    roughness: 0.18,
  });
  disposables.push(stoneMat, darkRockMat, woodMat, goldMat, cyanMat, bambooMat, crystalMat);

  // ── 1. Secret Caves ───────────────────────────────────────────────────────
  for (const cave of SECRET_CAVES) {
    const g = new THREE.Group();
    const y = groundHeightAt(cave.entranceX, cave.entranceZ, seed);
    g.position.set(cave.entranceX, y, cave.entranceZ);

    // Rocky arched cavern mouth
    const archMat = cave.codingThemed ? darkRockMat : stoneMat;
    const leftRock = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 0), archMat);
    leftRock.position.set(-2.2, 1.4, -0.4);
    leftRock.scale.set(0.95, 1.35, 1.1);
    const rightRock = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 0), archMat);
    rightRock.position.set(2.2, 1.4, -0.4);
    rightRock.scale.set(0.95, 1.35, 1.1);
    const topRock = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 0), archMat);
    topRock.position.set(0, 3.2, -0.5);
    topRock.scale.set(1.35, 0.72, 1.25);

    const interior = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.8, 3.8, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: cave.codingThemed ? '#082f49' : '#0f172a', side: THREE.BackSide }),
    );
    interior.position.set(0, 1.5, -1.5);
    interior.rotation.x = Math.PI / 2;

    // Glowing crystals hinting at the secret entrance
    const hintMat = cave.codingThemed ? cyanMat : crystalMat;
    const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), hintMat);
    c1.position.set(-1.35, 0.65, 1.1);
    const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), hintMat);
    c2.position.set(1.45, 0.55, 1.0);

    g.add(leftRock, rightRock, topRock, interior, c1, c2);
    if (cave.codingThemed) {
      g.rotation.y = -0.9;
    } else {
      g.rotation.y = 1.45;
    }
    group.add(g);
  }

  // ── 2. Animated Treasure Chests ───────────────────────────────────────────
  const chests: ChestEntry[] = [];
  for (const def of TREASURE_CHESTS) {
    const cg = new THREE.Group();
    const y = def.yOffset ?? groundHeightAt(def.x, def.z, seed);
    cg.position.set(def.x, y, def.z);

    const bodyMat = def.codingThemed ? darkRockMat : woodMat;
    const trimMat = def.codingThemed ? cyanMat : goldMat;

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.78), bodyMat);
    base.position.y = 0.31;
    base.castShadow = true;

    const band = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.82), trimMat);
    band.position.y = 0.55;

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.62, -0.39);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.8), bodyMat);
    lid.position.set(0, 0.14, 0.39);
    lid.castShadow = true;
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.08), trimMat);
    clasp.position.set(0, 0.06, 0.81);
    lidPivot.add(lid, clasp);

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      new THREE.MeshBasicMaterial({
        color: def.codingThemed ? '#22d3ee' : '#fde047',
        transparent: true,
        opacity: 0.75,
      }),
    );
    glow.position.y = 0.92;

    cg.add(base, band, lidPivot, glow);
    group.add(cg);
    chests.push({ def, group: cg, lidPivot, glow, opened: false, openAmt: 0 });
  }

  // ── 3. Ancient Ruins Rotating Rune Pillars Puzzle ─────────────────────────
  const runes: RuneEntry[] = [];
  for (const rDef of RUNE_PILLARS) {
    const baseY = groundHeightAt(rDef.x, rDef.z, seed);
    const pedestal = new THREE.Group();
    pedestal.position.set(rDef.x, baseY, rDef.z);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.45, 6), stoneMat);
    plinth.position.y = 0.22;
    pedestal.add(plinth);

    const pivot = new THREE.Group();
    pivot.position.y = 0.45;
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.35, 0.68), darkRockMat);
    col.position.y = 1.18;
    col.castShadow = true;

    const runeFace = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 0.08), cyanMat.clone());
    runeFace.position.set(0, 1.35, 0.36);

    const cMat = new THREE.MeshStandardMaterial({
      color: '#a78bfa',
      emissive: '#7c3aed',
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), cMat);
    crystal.position.y = 2.75;

    pivot.add(col, runeFace, crystal);
    pedestal.add(pivot);
    group.add(pedestal);
    runes.push({ id: rDef.id, pivot, crystal, currentStep: 0, targetYaw: 0 });
  }

  // ── 4. Zuno's Personal Panda Home (Treehouse Village Deck) ────────────────
  const home = new THREE.Group();
  home.position.set(PANDA_HOME_POS.x, PANDA_HOME_POS.y, PANDA_HOME_POS.z);

  // Cozy sleeping bed
  const bedBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.05, 0.22, 14),
    new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.9 }),
  );
  bedBase.position.set(0, 0.11, 0);
  const pillow = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.16, 0.42),
    new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.92 }),
  );
  pillow.position.set(0, 0.24, -0.45);
  home.add(bedBase, pillow);

  // Bamboo feeding bowl & storage rack
  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.22, 0.2, 12),
    new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.55 }),
  );
  bowl.position.set(1.25, 0.1, 0.55);
  const rack = new THREE.Group();
  rack.position.set(-1.35, 0, 0.15);
  for (let i = 0; i < 3; i++) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.25, 6), bambooMat);
    stalk.position.set((i - 1) * 0.18, 0.62, 0);
    stalk.rotation.z = (i - 1) * 0.14;
    rack.add(stalk);
  }
  home.add(bowl, rack);

  // Unlockable Home Decor items
  const decorRug = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.55, 0.04, 18),
    new THREE.MeshStandardMaterial({ color: '#34d399', roughness: 0.95 }),
  );
  decorRug.position.set(0, 0.02, 0.2);

  const decorLanterns = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const l = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 1.4 }),
    );
    l.position.set((i - 1) * 1.15, 2.1 + Math.sin(i) * 0.12, -0.8);
    decorLanterns.add(l);
  }

  const decorBonsai = new THREE.Group();
  decorBonsai.position.set(1.65, 0, -0.65);
  const bPot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.25, 8), woodMat);
  bPot.position.y = 0.12;
  const bTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.55, 6), woodMat);
  bTrunk.position.y = 0.45;
  const bLeaf = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.8 }),
  );
  bLeaf.position.y = 0.8;
  decorBonsai.add(bPot, bTrunk, bLeaf);

  const decorTrophy = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), goldMat);
  decorTrophy.position.set(-1.55, 0.58, 1.05);

  home.add(decorRug, decorLanterns, decorBonsai, decorTrophy);
  group.add(home);

  // ── 5. Parkour Courses (4 Difficulties!) ──────────────────────────────────
  const movingMeshes: Array<{ mesh: THREE.Object3D; def: (typeof PARKOUR_COURSES)[number]['platforms'][number] }> = [];
  for (const course of PARKOUR_COURSES) {
    // Glowing start marker pad
    const startPad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.16, 12),
      new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: '#059669',
        emissiveIntensity: 0.55,
        roughness: 0.5,
      }),
    );
    startPad.position.set(course.start.x, groundHeightAt(course.start.x, course.start.z, seed) + 0.08, course.start.z);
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
      const box = new THREE.Mesh(new THREE.BoxGeometry(plat.w, 0.34, plat.d), pMat);
      box.position.y = -0.17;
      box.castShadow = true;
      box.receiveShadow = true;
      pGroup.add(box);

      if (plat.checkpoint || plat.finish) {
        const beacon = new THREE.Mesh(
          new THREE.OctahedronGeometry(plat.finish ? 0.38 : 0.24, 0),
          plat.finish ? goldMat : cyanMat,
        );
        beacon.position.y = 0.72;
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
    new THREE.SphereGeometry(0.28, 14, 12),
    new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#e11d48', emissiveIntensity: 0.25, roughness: 0.4 }),
  );
  ballMesh.visible = false;
  ballMesh.castShadow = true;
  group.add(ballMesh);

  const setChestOpened = (id: string) => {
    const entry = chests.find((c) => c.def.id === id);
    if (entry) {
      entry.opened = true;
    }
  };

  const setRuneStep = (id: string, step: number) => {
    const entry = runes.find((r) => r.id === id);
    if (!entry) return;
    entry.currentStep = ((step % 4) + 4) % 4;
    entry.targetYaw = entry.currentStep * (Math.PI / 2);
    const mat = entry.crystal.material as THREE.MeshStandardMaterial;
    if (entry.currentStep === 0) {
      mat.color.set('#34d399');
      mat.emissive.set('#10b981');
      mat.emissiveIntensity = 1.6;
    } else {
      mat.color.set('#a78bfa');
      mat.emissive.set('#7c3aed');
      mat.emissiveIntensity = 0.9;
    }
  };

  const setHomeDecor = (decor: ReadonlySet<HomeDecorId>) => {
    decorRug.visible = decor.has('cozy_rug');
    decorLanterns.visible = decor.has('lantern_string');
    decorBonsai.visible = decor.has('bonsai');
    decorTrophy.visible = decor.has('trophy_shelf');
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

      // Animate chest lids & unopened shimmer
      for (const c of chests) {
        const target = c.opened ? 1 : 0;
        c.openAmt += (target - c.openAmt) * k;
        c.lidPivot.rotation.x = -c.openAmt * 1.45;
        c.glow.visible = !c.opened;
        if (!c.opened) {
          c.glow.position.y = 0.92 + Math.sin(elapsed * 3.0) * 0.14;
        }
      }

      // Smoothly rotate rune pillars
      for (const r of runes) {
        let diff = ((r.targetYaw - r.pivot.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        r.pivot.rotation.y += diff * (1 - Math.exp(-8 * dt));
        r.crystal.rotation.y = elapsed * 1.4;
      }

      // Move animated parkour platforms
      for (const mp of movingMeshes) {
        const pos = samplePlatformPosition(mp.def, elapsed);
        mp.mesh.position.set(pos.x, pos.y, pos.z);
      }

      // Spin trophy gently
      if (decorTrophy.visible) {
        decorTrophy.rotation.y = elapsed * 1.2;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
    },
  };
}
