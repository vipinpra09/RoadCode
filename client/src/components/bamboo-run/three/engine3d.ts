import * as THREE from 'three';
import { getBlendedBiomePalette } from '../biomes';
import type { BambooRunEngineCallbacks } from '../engine';
import { playBambooRunSound, setBambooAmbienceActive, stopBambooAmbience } from '../sound';
import {
  readHighScore,
  readUnlockedAchievements,
  writeHighScore,
  writeUnlockedAchievements,
  type AchievementBadge,
  type ActivePowerUp,
  type BiomeId,
  type CollectibleKind,
  type GamePhase,
  type Lane,
  type ObstacleKind,
  type PandaChaseMood,
  type PowerUpKind,
} from '../types';
import { createPandaRig, createRunnerRig, type PandaRig, type RunnerRig } from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';

interface Obstacle3D {
  id: number;
  kind: ObstacleKind;
  lane: Lane;
  z: number;
  phaseOffset: number;
  hit: boolean;
  mesh: THREE.Object3D;
}

interface Collectible3D {
  id: number;
  kind: CollectibleKind;
  lane: Lane;
  z: number;
  bobOffset: number;
  collected: boolean;
  mesh: THREE.Object3D;
}

const LANES: Lane[] = [-1, 0, 1];
const LANE_WIDTH = 2.4;
const INITIAL_SPEED = 18; // world units per second
const MAX_SPEED = 42;
const SPEED_RAMP = 0.34;
const JUMP_DURATION = 0.64;
const SLIDE_DURATION = 0.64;
const SPAWN_Z = -86;
const MILESTONES = [100, 250, 500, 750, 1000, 1500, 2000, 3000];

const POWERUP_DURATIONS: Record<PowerUpKind, number> = {
  magnet: 9,
  double_score: 10,
  speed_boost: 5,
  invincibility: 6,
  glider: 6.5,
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const testCanvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (testCanvas.getContext('webgl2') || testCanvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

/**
 * True real-time 3D WebGL endless runner powered by Three.js:
 * - Articulated 3D explorer runner + bounding 3D Roadcode panda
 * - Procedural PBR textures (mossy flagstone, bamboo bark, wood bridge, rock, water)
 * - Dynamic hemisphere + directional shadow lighting + exponential biome fog
 * - 5 smoothly blended biomes, 13 obstacle types, 10 collectibles & power-ups
 * - Fireflies, birds, distant misty mountains, waterfalls & clean resource disposal
 */
export class BambooRunEngine3D {
  private canvas: HTMLCanvasElement;
  private callbacks: BambooRunEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;

  // Lighting
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fireflyLight: THREE.PointLight;
  private fog: THREE.FogExp2;

  // Environment groups
  private trackMat: THREE.MeshStandardMaterial;
  private railMat: THREE.MeshStandardMaterial;
  private floorMat: THREE.MeshStandardMaterial;
  private hillMat: THREE.MeshBasicMaterial;
  private bambooMat: THREE.MeshStandardMaterial;
  private leafMat: THREE.MeshStandardMaterial;
  private rockMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;
  private bridgeMat: THREE.MeshStandardMaterial;
  private stalkPairs: THREE.Group[] = [];
  private archGroups: THREE.Group[] = [];
  private birdGroups: THREE.Group[] = [];
  private fireflyPoints: THREE.Points;
  private leafPoints: THREE.Points;
  private waterfallGroup: THREE.Group;
  private rimLight: THREE.DirectionalLight;

  // Character rigs
  private runner: RunnerRig;
  private panda: PandaRig;

  // Entities
  private obstacles: Obstacle3D[] = [];
  private collectibles: Collectible3D[] = [];
  private obstaclePool = new Map<ObstacleKind, THREE.Object3D[]>();
  private collectiblePool = new Map<CollectibleKind, THREE.Object3D[]>();

  // Shared geometries for efficient reuse
  private logGeo = new THREE.CylinderGeometry(0.42, 0.42, 2.1, 12);
  private boulderGeo = new THREE.DodecahedronGeometry(0.76, 1);
  private shootGeo = new THREE.ConeGeometry(0.24, 0.72, 8);
  private scrollGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.76, 10);
  private orbGeo = new THREE.OctahedronGeometry(0.36, 1);
  private gatePoleGeo = new THREE.CylinderGeometry(0.14, 0.16, 3.2, 8);
  private gateBarGeo = new THREE.BoxGeometry(2.35, 0.55, 0.36);

  // Game state
  private rafId: number | null = null;
  private lastTime = 0;
  private phase: GamePhase = 'READY';
  private score = 0;
  private highScore = 0;
  private distance = 0;
  private shootsCollected = 0;
  private collectStreak = 0;
  private multiplier = 1;
  private multiplierTimer = 0;
  private hasShield = false;
  private revivesLeft = 1;
  private isNewBest = false;
  private currentBiomeId: BiomeId = 'bamboo_forest';
  private currentBiomeName = 'Bamboo Forest';
  private nextMilestoneIdx = 0;
  private milestoneText: string | null = null;
  private milestoneTimer = 0;
  private achievementToast: AchievementBadge | null = null;
  private achievementTimer = 0;
  private unlockedAchievements = new Set<string>();

  private powerUps: Record<PowerUpKind, number> = {
    magnet: 0,
    double_score: 0,
    speed_boost: 0,
    invincibility: 0,
    glider: 0,
  };

  // Physics & timing
  private speed = INITIAL_SPEED;
  private runTime = 0;
  private spawnTimer = 0.9;
  private collectibleTimer = 0.45;
  private nextId = 1;
  private shakeTimer = 0;
  private targetLane: Lane = 0;
  private visualLane = 0;
  private jumpTimer = 0;
  private wasJumping = false;
  private slideTimer = 0;
  private invulnTimer = 0;
  private chaseLead = 0.68;
  private pandaLane = 0;
  private recoveryTimer = 0;
  private pounceProgress = 0;
  private lastHudEmit = 0;
  private handleVisibilityBound: () => void;
  private handleContextLostBound: (e: Event) => void;

  constructor(canvas: HTMLCanvasElement, callbacks: BambooRunEngineCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.highScore = readHighScore(callbacks.accountId);
    this.unlockedAchievements = new Set<string>(readUnlockedAchievements(callbacks.accountId));

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: callbacks.getQuality() === 'high',
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2('#dcfce7', 0.0155);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color('#86efac');

    this.camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.2, 160);
    this.camera.position.set(0, 4.5, 7.2);
    this.camera.lookAt(0, 1.4, -14);

    this.textures = createProceduralTextures();

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xdcfce7, 0x166534, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    this.sunLight.position.set(14, 24, 12);
    this.sunLight.castShadow = true;
    const shadowSize = callbacks.getQuality() === 'high' ? 1024 : 512;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    this.sunLight.shadow.camera.left = -18;
    this.sunLight.shadow.camera.right = 18;
    this.sunLight.shadow.camera.top = 20;
    this.sunLight.shadow.camera.bottom = -18;
    this.scene.add(this.sunLight);

    this.fireflyLight = new THREE.PointLight(0x86efac, 0, 22);
    this.fireflyLight.position.set(0, 3.2, -6);
    this.scene.add(this.fireflyLight);

    // Subtle warm rim backlight so runner & panda silhouette pop against the misty forest
    this.rimLight = new THREE.DirectionalLight(0xbef264, 0.85);
    this.rimLight.position.set(-10, 12, -26);
    this.scene.add(this.rimLight);

    // Shared materials
    this.trackMat = new THREE.MeshStandardMaterial({
      map: this.textures.stonePath,
      bumpMap: this.textures.stonePath,
      bumpScale: 0.08,
      roughness: 0.84,
      metalness: 0.04,
    });
    this.bridgeMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodBridge,
      bumpMap: this.textures.woodBridge,
      bumpScale: 0.06,
      roughness: 0.88,
    });
    this.railMat = new THREE.MeshStandardMaterial({
      map: this.textures.bambooBark,
      bumpMap: this.textures.bambooBark,
      bumpScale: 0.05,
      roughness: 0.56,
    });
    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0x1e8a45,
      roughness: 0.95,
    });
    this.hillMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, fog: true });
    this.bambooMat = new THREE.MeshStandardMaterial({
      map: this.textures.bambooBark,
      bumpMap: this.textures.bambooBark,
      bumpScale: 0.04,
      roughness: 0.5,
    });
    this.leafMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    this.rockMat = new THREE.MeshStandardMaterial({
      map: this.textures.mossRock,
      roughness: 0.9,
    });
    this.waterMat = new THREE.MeshStandardMaterial({
      map: this.textures.water,
      roughness: 0.18,
      metalness: 0.2,
    });

    // Ground plane
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), this.floorMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.08, -60);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 3-lane main temple pathway
    const track = new THREE.Mesh(new THREE.BoxGeometry(LANE_WIDTH * 3.4, 0.22, 130), this.trackMat);
    track.position.set(0, -0.1, -48);
    track.receiveShadow = true;
    this.scene.add(track);

    // Bamboo side rails
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 130, 8), this.railMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * (LANE_WIDTH * 1.72), 0.28, -48);
      rail.castShadow = true;
      this.scene.add(rail);
    }

    // Distant misty mountains
    const hillPositions = [
      { x: -34, z: -102, r: 22, h: 36 },
      { x: -12, z: -108, r: 24, h: 42 },
      { x: 18, z: -106, r: 26, h: 40 },
      { x: 40, z: -100, r: 20, h: 32 },
    ];
    for (const hp of hillPositions) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(hp.r, hp.h, 7), this.hillMat);
      cone.position.set(hp.x, hp.h * 0.42 - 2, hp.z);
      this.scene.add(cone);
    }

    // Waterfall landmarks (visible in Waterfall Valley)
    this.waterfallGroup = new THREE.Group();
    const wfMat = new THREE.MeshBasicMaterial({
      color: 0xccfbf1,
      transparent: true,
      opacity: 0.65,
    });
    for (const side of [-1, 1]) {
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 28), wfMat);
      fall.position.set(side * 22, 12, -88);
      this.waterfallGroup.add(fall);
    }
    this.waterfallGroup.visible = false;
    this.scene.add(this.waterfallGroup);

    // Flanking lush scrolling bamboo grove pairs (with ferns, rocks & stone lanterns)
    for (let i = 0; i < 20; i++) {
      const pair = this.createBambooPair(i);
      pair.position.z = -i * 6.0;
      this.scene.add(pair);
      this.stalkPairs.push(pair);
    }

    // Overhanging living bamboo canopy arches spanning the trail
    for (let i = 0; i < 5; i++) {
      const arch = this.createCanopyArch(i);
      arch.position.z = -18 - i * 24;
      this.scene.add(arch);
      this.archGroups.push(arch);
    }

    // Distant soaring jungle birds
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const bird = new THREE.Group();
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.25), birdMat);
      wingL.position.x = -0.45;
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.25), birdMat);
      wingR.position.x = 0.45;
      bird.add(wingL, wingR);
      bird.position.set(-22 + i * 14, 15 + (i % 2) * 3.5, -52 - i * 10);
      this.scene.add(bird);
      this.birdGroups.push(bird);
    }

    // Floating 3D fireflies (dark mode / Dark Jungle)
    const ffCount = 44;
    const ffPositions = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      ffPositions[i * 3] = (Math.random() - 0.5) * 26;
      ffPositions[i * 3 + 1] = 1.2 + Math.random() * 6.8;
      ffPositions[i * 3 + 2] = -Math.random() * 68;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPositions, 3));
    const ffMat = new THREE.PointsMaterial({
      color: 0xbef264,
      size: 0.3,
      transparent: true,
      opacity: 0.88,
    });
    this.fireflyPoints = new THREE.Points(ffGeo, ffMat);
    this.scene.add(this.fireflyPoints);

    // Floating sunlit drifting bamboo leaves / pollen motes
    const lfCount = 56;
    const lfPositions = new Float32Array(lfCount * 3);
    for (let i = 0; i < lfCount; i++) {
      lfPositions[i * 3] = (Math.random() - 0.5) * 24;
      lfPositions[i * 3 + 1] = 0.8 + Math.random() * 9.0;
      lfPositions[i * 3 + 2] = -Math.random() * 68;
    }
    const lfGeo = new THREE.BufferGeometry();
    lfGeo.setAttribute('position', new THREE.BufferAttribute(lfPositions, 3));
    const lfMat = new THREE.PointsMaterial({
      color: 0x86efac,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
    });
    this.leafPoints = new THREE.Points(lfGeo, lfMat);
    this.scene.add(this.leafPoints);

    // Character rigs
    this.runner = createRunnerRig();
    this.runner.root.position.set(0, 0, 0);
    // Keep the legacy rig for its effects, but Zuno is the playable character.
    this.runner.root.visible = false;
    this.scene.add(this.runner.root);

    this.panda = createPandaRig();
    this.panda.root.position.set(0, 0, 3.8);
    this.panda.bodyGroup.add(this.runner.gliderGroup, this.runner.shieldMesh);
    this.scene.add(this.panda.root);

    this.handleVisibilityBound = () => {
      if (document.visibilityState === 'hidden' && this.phase === 'PLAYING') {
        this.togglePause();
      }
    };
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      if (this.rafId !== null) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    };
    document.addEventListener('visibilitychange', this.handleVisibilityBound);
    canvas.addEventListener('webglcontextlost', this.handleContextLostBound);

    this.resize();
    this.emitHud(true);
    this.renderer.render(this.scene, this.camera);
  }

  private createBambooPair(seed: number): THREE.Group {
    const group = new THREE.Group();
    const stalkGeo = new THREE.CylinderGeometry(0.24, 0.34, 16, 8);
    const nodeGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.14, 8);
    const bladeGeo = new THREE.BoxGeometry(0.14, 0.04, 1.55);
    const shrubGeo = new THREE.DodecahedronGeometry(0.68, 0);
    const lanternPostGeo = new THREE.CylinderGeometry(0.12, 0.16, 1.8, 6);
    const lanternHeadGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.15,
    });
    const nodeMat = new THREE.MeshStandardMaterial({ color: 0x0b381b, roughness: 0.72 });
    const fernMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.82 });

    for (const side of [-1, 1]) {
      const offset = side * (4.95 + (seed % 3) * 1.15);
      const zOff = (seed % 2) * 1.1;

      // Primary tall curved bamboo culm with node rings
      const stalk = new THREE.Mesh(stalkGeo, this.bambooMat);
      stalk.position.set(offset, 7.6, zOff);
      stalk.rotation.z = side * (0.04 + (seed % 3) * 0.025);
      stalk.castShadow = true;
      group.add(stalk);

      for (let n = 0; n < 4; n++) {
        const ring = new THREE.Mesh(nodeGeo, nodeMat);
        ring.position.set(offset, 2.2 + n * 3.1, zOff);
        group.add(ring);
      }

      // Natural multi-blade lanceolate bamboo leaf fans
      for (let cluster = 0; cluster < 3; cluster++) {
        const fan = new THREE.Group();
        fan.position.set(offset - side * 0.35, 4.4 + cluster * 2.5, zOff);
        for (let b = 0; b < 5; b++) {
          const blade = new THREE.Mesh(bladeGeo, this.leafMat);
          blade.rotation.y = (b - 2) * 0.42 + side * 0.9;
          blade.rotation.x = 0.25 + (b % 2) * 0.18;
          blade.position.set(-side * 0.5, 0, (b - 2) * 0.14);
          fan.add(blade);
        }
        group.add(fan);
      }

      // Secondary deeper bamboo grove stalk (denser forest wall!)
      const backStalk = new THREE.Mesh(stalkGeo, this.bambooMat);
      backStalk.scale.set(0.82, 1.18, 0.82);
      backStalk.position.set(side * (8.4 + (seed % 2) * 1.8), 8.6, -1.6);
      group.add(backStalk);

      // Ground-level lush ferns & mossy shrubs so forest floor feels alive
      const shrub = new THREE.Mesh(shrubGeo, fernMat);
      shrub.position.set(side * (4.45 + (seed % 2) * 0.55), 0.36, -0.5);
      shrub.scale.set(1.1, 0.72, 1.25);
      group.add(shrub);

      // Occasional warm stone temple lantern lining the pathway
      if (seed % 4 === 0) {
        const post = new THREE.Mesh(lanternPostGeo, this.rockMat);
        post.position.set(side * 4.55, 0.9, 1.1);
        post.castShadow = true;
        const cap = new THREE.Mesh(lanternHeadGeo, lanternGlowMat);
        cap.position.set(side * 4.55, 1.98, 1.1);
        group.add(post, cap);
      }
    }
    return group;
  }

  private createCanopyArch(seed: number): THREE.Group {
    const arch = new THREE.Group();
    const poleGeo = new THREE.CylinderGeometry(0.24, 0.3, 12, 8);
    const bladeGeo = new THREE.BoxGeometry(0.2, 0.05, 1.9);

    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(poleGeo, this.bambooMat);
      pole.position.set(side * 4.8, 5.2, 0);
      pole.rotation.z = side * 0.52;
      pole.castShadow = true;
      arch.add(pole);

      for (let i = 0; i < 4; i++) {
        const leaf = new THREE.Mesh(bladeGeo, this.leafMat);
        leaf.position.set(side * (1.8 + i * 0.8), 7.8 - i * 0.32, (seed % 2) * 0.4);
        leaf.rotation.y = (i - 1.5) * 0.45;
        leaf.rotation.z = side * 0.35;
        arch.add(leaf);
      }
    }
    return arch;
  }

  private createObstacleMesh(kind: ObstacleKind): THREE.Object3D {
    if (kind === 'log') {
      const mesh = new THREE.Mesh(this.logGeo, this.bambooMat);
      mesh.rotation.z = Math.PI / 2;
      mesh.position.y = 0.44;
      mesh.castShadow = true;
      return mesh;
    }
    if (kind === 'bridge_gap' || kind === 'water_gap') {
      const mat =
        kind === 'water_gap'
          ? this.waterMat
          : new THREE.MeshStandardMaterial({ color: 0x0b1218, roughness: 0.95 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.26, 2.2), mat);
      mesh.position.y = 0.04;
      return mesh;
    }
    if (kind === 'fire_trap') {
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.22, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x78350f }),
      );
      base.position.y = 0.11;
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.62, 1.6, 8),
        new THREE.MeshStandardMaterial({
          color: 0xf97316,
          emissive: 0xea580c,
          emissiveIntensity: 0.9,
        }),
      );
      flame.position.y = 0.95;
      g.add(base, flame);
      return g;
    }
    if (kind === 'spinner') {
      const g = new THREE.Group();
      g.position.y = 0.9;
      const mat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45 });
      const bar1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 0.24), mat);
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 0.24), mat);
      g.add(bar1, bar2);
      return g;
    }
    if (kind === 'falling_bamboo' || kind === 'swinging_log') {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.0, 10), this.bambooMat);
      mesh.position.y = 2.0;
      mesh.castShadow = true;
      return mesh;
    }
    if (kind === 'gate' || kind === 'temple_gate' || kind === 'low_branch') {
      const g = new THREE.Group();
      const barMat = new THREE.MeshStandardMaterial({
        color:
          kind === 'low_branch'
            ? 0x16a34a
            : kind === 'temple_gate'
              ? 0x78716c
              : 0xf59e0b,
        roughness: 0.55,
      });
      const poleL = new THREE.Mesh(this.gatePoleGeo, this.bambooMat);
      poleL.position.set(-1.12, 1.6, 0);
      const poleR = new THREE.Mesh(this.gatePoleGeo, this.bambooMat);
      poleR.position.set(1.12, 1.6, 0);
      const bar = new THREE.Mesh(this.gateBarGeo, barMat);
      bar.position.set(0, 1.95, 0);
      bar.castShadow = true;
      g.add(poleL, poleR, bar);
      return g;
    }
    if (kind === 'moving_platform') {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 1.2), this.rockMat);
      mesh.position.y = 0.45;
      mesh.castShadow = true;
      return mesh;
    }
    // boulder & rolling_boulder
    const mesh = new THREE.Mesh(this.boulderGeo, this.rockMat);
    mesh.position.y = 0.78;
    mesh.castShadow = true;
    return mesh;
  }

  private createCollectibleMesh(kind: CollectibleKind): THREE.Object3D {
    if (kind === 'shoot' || kind === 'golden_bamboo') {
      const color = kind === 'golden_bamboo' ? 0xfacc15 : 0x22c55e;
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.35,
        roughness: 0.35,
      });
      const mesh = new THREE.Mesh(this.shootGeo, mat);
      mesh.position.y = 1.0;
      return mesh;
    }
    if (kind === 'scroll') {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xd97706,
        emissiveIntensity: 0.4,
        roughness: 0.3,
      });
      const mesh = new THREE.Mesh(this.scrollGeo, mat);
      mesh.rotation.z = Math.PI / 2;
      mesh.position.y = 1.1;
      return mesh;
    }
    const colorMap: Record<string, number> = {
      shield: 0x10b981,
      magnet: 0x3b82f6,
      double_score: 0xf59e0b,
      speed_boost: 0xec4899,
      invincibility: 0xfacc15,
      glider: 0x14b8a6,
      revive: 0xeab308,
    };
    const c = colorMap[kind] ?? 0x10b981;
    const mat = new THREE.MeshStandardMaterial({
      color: c,
      emissive: c,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.25,
    });
    const mesh = new THREE.Mesh(this.orbGeo, mat);
    mesh.position.y = 1.15;
    return mesh;
  }

  public startLoop() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy() {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibilityBound);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLostBound);
    stopBambooAmbience();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const collect = (object: THREE.Object3D) => object.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Points) {
        geometries.add(child.geometry);
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((material) => materials.add(material));
      }
    });
    collect(this.scene);
    for (const pool of [...this.obstaclePool.values(), ...this.collectiblePool.values()]) {
      pool.forEach(collect);
    }
    [this.logGeo, this.boulderGeo, this.shootGeo, this.scrollGeo, this.orbGeo, this.gatePoleGeo, this.gateBarGeo].forEach((geometry) => geometries.add(geometry));
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    this.textures.dispose();
    this.renderer.dispose();
  }

  public syncAmbience() {
    const active =
      this.phase === 'PLAYING' &&
      !this.callbacks.getIsMuted() &&
      !this.callbacks.getAmbienceMuted();
    setBambooAmbienceActive(active);
  }

  public resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect?.width || 800));
    const h = Math.max(300, Math.round(rect?.height || 460));
    const quality = this.callbacks.getQuality();
    this.renderer.setPixelRatio(Math.min(quality === 'high' ? 2 : quality === 'medium' ? 1.25 : 1, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private recycle<K>(pool: Map<K, THREE.Object3D[]>, kind: K, mesh: THREE.Object3D) {
    this.scene.remove(mesh);
    const items = pool.get(kind) ?? [];
    items.push(mesh);
    pool.set(kind, items);
  }

  private clearEntities() {
    for (const o of this.obstacles) this.recycle(this.obstaclePool, o.kind, o.mesh);
    for (const c of this.collectibles) this.recycle(this.collectiblePool, c.kind, c.mesh);
    this.obstacles = [];
    this.collectibles = [];
  }

  public startGame() {
    this.clearEntities();
    this.phase = 'PLAYING';
    this.score = 0;
    this.distance = 0;
    this.shootsCollected = 0;
    this.collectStreak = 0;
    this.multiplier = 1;
    this.multiplierTimer = 0;
    this.hasShield = false;
    this.revivesLeft = 1;
    this.isNewBest = false;
    this.nextMilestoneIdx = 0;
    this.milestoneText = null;
    this.milestoneTimer = 0;
    this.achievementToast = null;
    this.achievementTimer = 0;
    this.powerUps = {
      magnet: 0,
      double_score: 0,
      speed_boost: 0,
      invincibility: 0,
      glider: 0,
    };
    this.speed = INITIAL_SPEED;
    this.spawnTimer = 0.85;
    this.collectibleTimer = 0.4;
    this.targetLane = 0;
    this.visualLane = 0;
    this.jumpTimer = 0;
    this.wasJumping = false;
    this.slideTimer = 0;
    this.invulnTimer = 0;
    this.chaseLead = 0.68;
    this.pandaLane = 0;
    this.recoveryTimer = 0;
    this.pounceProgress = 0;
    this.panda.bodyGroup.rotation.x = 0;
    this.shakeTimer = 0;
    this.syncAmbience();
    this.emitHud(true);
  }

  public useRevive() {
    if (this.phase !== 'GAME_OVER' || this.revivesLeft <= 0) return;
    this.revivesLeft -= 1;
    this.phase = 'PLAYING';
    this.chaseLead = 0.62;
    this.invulnTimer = 2.0;
    this.powerUps.invincibility = Math.max(this.powerUps.invincibility, 2.5);
    this.obstacles = this.obstacles.filter((o) => {
      if (o.z > -16) {
        this.recycle(this.obstaclePool, o.kind, o.mesh);
        return false;
      }
      return true;
    });
    playBambooRunSound('revive', this.callbacks.getIsMuted());
    this.lastTime = performance.now();
    this.syncAmbience();
    this.emitHud(true);
  }

  public exitToReady() {
    this.clearEntities();
    this.phase = 'READY';
    this.syncAmbience();
    this.emitHud(true);
  }

  public togglePause() {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.syncAmbience();
      this.emitHud(true);
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTime = performance.now();
      this.syncAmbience();
      this.emitHud(true);
    }
  }

  public moveLeft() {
    if (this.phase !== 'PLAYING') return;
    if (this.targetLane > -1) {
      this.targetLane = (this.targetLane - 1) as Lane;
      playBambooRunSound('lane', this.callbacks.getIsMuted());
    }
  }

  public moveRight() {
    if (this.phase !== 'PLAYING') return;
    if (this.targetLane < 1) {
      this.targetLane = (this.targetLane + 1) as Lane;
      playBambooRunSound('lane', this.callbacks.getIsMuted());
    }
  }

  public jump() {
    if (this.phase === 'READY' || this.phase === 'GAME_OVER') {
      this.startGame();
      return;
    }
    if (this.phase !== 'PLAYING') return;
    if (this.jumpTimer <= 0) {
      this.jumpTimer = JUMP_DURATION;
      this.slideTimer = 0;
      playBambooRunSound('jump', this.callbacks.getIsMuted());
    }
  }

  public slide() {
    if (this.phase !== 'PLAYING') return;
    if (this.slideTimer <= 0) {
      this.slideTimer = SLIDE_DURATION;
      this.jumpTimer = 0;
      playBambooRunSound('slide', this.callbacks.getIsMuted());
    }
  }

  private unlockAchievement(id: string, label: string) {
    if (this.unlockedAchievements.has(id)) return;
    this.unlockedAchievements.add(id);
    writeUnlockedAchievements(Array.from(this.unlockedAchievements), this.callbacks.accountId);
    this.achievementToast = { id, label };
    this.achievementTimer = 3.2;
    playBambooRunSound('achievement', this.callbacks.getIsMuted());
  }

  private getPandaMood(): PandaChaseMood {
    if (this.phase === 'GAME_OVER') return 'pounce';
    if (this.chaseLead < 0.35) return 'aggressive';
    if (this.chaseLead < 0.58) return 'excited';
    if (this.phase === 'PLAYING') return 'focused';
    return 'calm';
  }

  private pickObstacleKind(): ObstacleKind {
    const r = Math.random();
    if (this.currentBiomeId === 'ancient_temple') {
      if (r < 0.28) return 'temple_gate';
      if (r < 0.52) return 'fire_trap';
      if (r < 0.72) return 'rolling_boulder';
      if (r < 0.86) return 'moving_platform';
      return 'boulder';
    }
    if (this.currentBiomeId === 'mountain_bridge') {
      if (r < 0.34) return 'bridge_gap';
      if (r < 0.6) return 'swinging_log';
      if (r < 0.8) return 'spinner';
      return 'log';
    }
    if (this.currentBiomeId === 'waterfall_valley') {
      if (r < 0.34) return 'water_gap';
      if (r < 0.6) return 'falling_bamboo';
      if (r < 0.8) return 'low_branch';
      return 'boulder';
    }
    if (r < 0.24) return 'log';
    if (r < 0.44) return 'gate';
    if (r < 0.62) return 'boulder';
    if (r < 0.76) return 'low_branch';
    if (r < 0.88) return 'swinging_log';
    return 'falling_bamboo';
  }

  private spawnObstacles() {
    const pool = [...LANES];
    const lane = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    const kind = this.pickObstacleKind();
    const mesh = this.obstaclePool.get(kind)?.pop() ?? this.createObstacleMesh(kind);
    if (kind === 'rolling_boulder' || kind === 'spinner' || kind === 'swinging_log') mesh.rotation.set(0, 0, 0);
    mesh.position.set(lane * LANE_WIDTH, mesh.position.y, SPAWN_Z);
    this.scene.add(mesh);
    this.obstacles.push({
      id: this.nextId++,
      kind,
      lane,
      z: SPAWN_Z,
      phaseOffset: Math.random() * Math.PI * 2,
      hit: false,
      mesh,
    });

    if (this.speed > 24 && Math.random() < 0.36) {
      const lane2 = pool[Math.floor(Math.random() * pool.length)];
      const kind2 = this.pickObstacleKind();
      const mesh2 = this.obstaclePool.get(kind2)?.pop() ?? this.createObstacleMesh(kind2);
      if (kind2 === 'rolling_boulder' || kind2 === 'spinner' || kind2 === 'swinging_log') mesh2.rotation.set(0, 0, 0);
      mesh2.position.set(lane2 * LANE_WIDTH, mesh2.position.y, SPAWN_Z);
      this.scene.add(mesh2);
      this.obstacles.push({
        id: this.nextId++,
        kind: kind2,
        lane: lane2,
        z: SPAWN_Z,
        phaseOffset: Math.random() * Math.PI * 2,
        hit: false,
        mesh: mesh2,
      });
    }
  }

  private spawnCollectibles() {
    const lane = LANES[Math.floor(Math.random() * LANES.length)];
    const r = Math.random();
    const pick = (): CollectibleKind => {
      if (r < 0.06 && !this.hasShield) return 'shield';
      if (r < 0.11) return 'magnet';
      if (r < 0.15) return 'double_score';
      if (r < 0.19) return 'glider';
      if (r < 0.22) return 'speed_boost';
      if (r < 0.25) return 'invincibility';
      if (r < 0.27 && this.revivesLeft === 0) return 'revive';
      if (r < 0.37) return 'scroll';
      if (r < 0.48) return 'golden_bamboo';
      return 'shoot';
    };

    const kind = pick();
    const count = kind === 'shoot' ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const mesh = this.collectiblePool.get(kind)?.pop() ?? this.createCollectibleMesh(kind);
      const z = SPAWN_Z - i * 3.8;
      mesh.position.set(lane * LANE_WIDTH, mesh.position.y, z);
      this.scene.add(mesh);
      this.collectibles.push({
        id: this.nextId++,
        kind,
        lane,
        z,
        bobOffset: i * 0.7,
        collected: false,
        mesh,
      });
    }
  }

  private triggerHit() {
    if (
      this.invulnTimer > 0 ||
      this.powerUps.invincibility > 0 ||
      this.powerUps.speed_boost > 0
    ) {
      return;
    }
    if (this.hasShield) {
      this.hasShield = false;
      this.invulnTimer = 0.9;
      this.shakeTimer = 0.25;
      playBambooRunSound('shield', this.callbacks.getIsMuted());
      this.emitHud(true);
      return;
    }

    this.invulnTimer = 0.95;
    this.shakeTimer = 0.34;
    this.chaseLead -= 0.48;
    this.recoveryTimer = 0;
    this.collectStreak = 0;
    this.multiplier = 1;
    this.multiplierTimer = 0;

    if (this.chaseLead <= 0.05) {
      this.chaseLead = 0;
      this.phase = 'GAME_OVER';
      this.pounceProgress = 0;
      if (this.score > this.highScore) {
        this.highScore = Math.floor(this.score);
        this.isNewBest = true;
        writeHighScore(this.highScore, this.callbacks.accountId);
      }
      this.syncAmbience();
      playBambooRunSound('caught', this.callbacks.getIsMuted());
    } else {
      playBambooRunSound('stumble', this.callbacks.getIsMuted());
    }
    this.emitHud(true);
  }

  private handleCollect(kind: CollectibleKind) {
    const doubleFactor = this.powerUps.double_score > 0 ? 2 : 1;
    if (kind === 'shoot') {
      this.shootsCollected += 1;
      this.collectStreak += 1;
      this.score += 10 * this.multiplier * doubleFactor;
      playBambooRunSound('shoot', this.callbacks.getIsMuted());
      if (this.shootsCollected >= 20) this.unlockAchievement('shoot_collector', 'Bamboo Collector');
      if (this.collectStreak >= 10) this.unlockAchievement('streak_master', '10x Streak!');
    } else if (kind === 'golden_bamboo') {
      this.shootsCollected += 3;
      this.collectStreak += 1;
      this.score += 35 * this.multiplier * doubleFactor;
      playBambooRunSound('golden_bamboo', this.callbacks.getIsMuted());
    } else if (kind === 'scroll') {
      this.score += 50 * this.multiplier * doubleFactor;
      this.multiplier = Math.min(5, this.multiplier + 1);
      this.multiplierTimer = 8;
      playBambooRunSound('scroll', this.callbacks.getIsMuted());
    } else if (kind === 'shield') {
      this.hasShield = true;
      playBambooRunSound('shield', this.callbacks.getIsMuted());
    } else if (kind === 'revive') {
      this.revivesLeft += 1;
      playBambooRunSound('revive', this.callbacks.getIsMuted());
    } else {
      this.powerUps[kind] = POWERUP_DURATIONS[kind];
      playBambooRunSound('powerup', this.callbacks.getIsMuted());
      if (kind === 'glider') this.unlockAchievement('sky_glider', 'Sky Glider');
    }
    this.emitHud(true);
  }

  private update(dt: number) {
    this.runTime += dt;
    const isDark = this.callbacks.getIsDark();
    const palette = getBlendedBiomePalette(this.distance, isDark);

    // Smoothly apply biome lighting & fog
    this.scene.background = new THREE.Color(palette.skyMid);
    this.fog.color.set(palette.fog);
    this.floorMat.color.set(palette.floorNear);
    this.hillMat.color.set(palette.hill);
    this.leafMat.color.set(palette.leaf);
    this.waterfallGroup.visible = palette.id === 'waterfall_valley';
    this.fireflyPoints.visible = isDark || palette.id === 'dark_jungle';
    this.fireflyLight.intensity = isDark || palette.id === 'dark_jungle' ? 1.8 : 0;
    this.hemiLight.intensity = isDark ? 0.65 : 1.05;
    this.sunLight.intensity = isDark ? 0.85 : 1.55;

    // Gentle firefly, leaf & bird motion
    this.fireflyPoints.position.y = Math.sin(this.runTime * 1.4) * 0.45;
    this.leafPoints.position.x = Math.sin(this.runTime * 0.9) * 1.1;
    this.leafPoints.position.y = -((this.runTime * 0.7) % 2.4);
    this.leafPoints.visible = this.callbacks.getQuality() === 'high';
    this.rimLight.intensity = isDark ? 0.55 : 0.95;

    if (this.milestoneTimer > 0) {
      this.milestoneTimer = Math.max(0, this.milestoneTimer - dt);
      if (this.milestoneTimer === 0) this.milestoneText = null;
    }
    if (this.achievementTimer > 0) {
      this.achievementTimer = Math.max(0, this.achievementTimer - dt);
      if (this.achievementTimer === 0) this.achievementToast = null;
    }
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    for (let i = 0; i < this.birdGroups.length; i++) {
      const bird = this.birdGroups[i];
      bird.position.x += dt * (2.6 + (i % 2) * 1.1);
      if (bird.position.x > 34) bird.position.x = -34;
      const flap = Math.sin(this.runTime * 6.5 + i * 1.7) * 0.45;
      bird.children[0].rotation.z = flap;
      bird.children[1].rotation.z = -flap;
    }

    // Ready & preview idle animation
    if (this.phase === 'READY') {
      const idleScroll = dt * 9;
      this.textures.stonePath.offset.y -= idleScroll * 0.04;
      for (const pair of this.stalkPairs) {
        pair.position.z += idleScroll;
        if (pair.position.z > 12) pair.position.z -= this.stalkPairs.length * 6.0;
      }
      for (const arch of this.archGroups) {
        arch.position.z += idleScroll;
        if (arch.position.z > 14) arch.position.z -= this.archGroups.length * 24;
      }
      this.animateCharacters(dt, 0.55);
      return;
    }

    if (this.phase === 'GAME_OVER') {
      this.pounceProgress = Math.min(1, this.pounceProgress + dt * 2.5);
      this.panda.bodyGroup.rotation.x = this.pounceProgress * 0.5;
      this.panda.jaw.visible = false;
      this.camera.position.set(
        Math.sin(this.pounceProgress * 1.2) * 3.8,
        3.4 + this.pounceProgress * 0.6,
        5.8 + this.pounceProgress * 1.4,
      );
      this.camera.lookAt(this.visualLane * LANE_WIDTH, 1.1, 0.2);
      return;
    }

    if (this.phase === 'PAUSED') return;

    // Power-up timers
    (Object.keys(this.powerUps) as PowerUpKind[]).forEach((k) => {
      if (this.powerUps[k] > 0) this.powerUps[k] = Math.max(0, this.powerUps[k] - dt);
    });

    const boostFactor = this.powerUps.speed_boost > 0 ? 1.48 : 1;
    const scoreDouble = this.powerUps.double_score > 0 ? 2 : 1;
    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP * dt);
    const effectiveSpeed = this.speed * boostFactor;

    // Scroll world & textures with subtle living wind sway
    this.textures.stonePath.offset.y -= dt * effectiveSpeed * 0.068;
    this.textures.water.offset.y -= dt * 0.4;
    for (let i = 0; i < this.stalkPairs.length; i++) {
      const pair = this.stalkPairs[i];
      pair.position.z += dt * effectiveSpeed;
      pair.rotation.z = Math.sin(this.runTime * 1.6 + i * 0.7) * 0.018;
      if (pair.position.z > 12) pair.position.z -= this.stalkPairs.length * 6.0;
    }
    for (let i = 0; i < this.archGroups.length; i++) {
      const arch = this.archGroups[i];
      arch.position.z += dt * effectiveSpeed;
      arch.rotation.z = Math.sin(this.runTime * 1.3 + i) * 0.022;
      if (arch.position.z > 14) arch.position.z -= this.archGroups.length * 24;
    }

    this.distance += dt * effectiveSpeed * 0.62;
    this.score += dt * effectiveSpeed * 0.9 * this.multiplier * scoreDouble;

    if (palette.id !== this.currentBiomeId) {
      this.currentBiomeId = palette.id;
      this.currentBiomeName = palette.name;
      this.milestoneText = `Entering ${palette.name}`;
      this.milestoneTimer = 2.6;
      if (palette.id !== 'bamboo_forest') {
        this.unlockAchievement('biome_explorer', 'Biome Explorer');
      }
    }

    const nextMs = MILESTONES[this.nextMilestoneIdx];
    if (nextMs && this.distance >= nextMs) {
      this.nextMilestoneIdx += 1;
      this.milestoneText = `${nextMs}m Milestone!`;
      this.milestoneTimer = 2.4;
      playBambooRunSound('milestone', this.callbacks.getIsMuted());
      if (nextMs >= 100) this.unlockAchievement('first_steps', 'First 100m!');
    }

    if (this.multiplierTimer > 0) {
      this.multiplierTimer -= dt;
      if (this.multiplierTimer <= 0) {
        this.multiplier = Math.max(1, this.multiplier - 1);
        if (this.multiplier > 1) this.multiplierTimer = 6;
      }
    }

    this.recoveryTimer += dt;
    if (this.recoveryTimer > 4.0 && this.chaseLead < 0.74) {
      this.chaseLead = Math.min(0.74, this.chaseLead + dt * 0.065);
    }

    this.visualLane += (this.targetLane - this.visualLane) * Math.min(1, dt * 15);
    this.pandaLane += (this.visualLane - this.pandaLane) * Math.min(1, dt * 6.5);

    if (this.jumpTimer > 0) {
      this.jumpTimer = Math.max(0, this.jumpTimer - dt);
      this.wasJumping = true;
    } else if (this.wasJumping) {
      this.wasJumping = false;
      playBambooRunSound('land', this.callbacks.getIsMuted());
    }
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    // Spawners
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnObstacles();
      this.spawnTimer = clamp(1.3 - (this.speed - INITIAL_SPEED) * 0.022, 0.68, 1.3);
    }
    this.collectibleTimer -= dt;
    if (this.collectibleTimer <= 0) {
      this.spawnCollectibles();
      this.collectibleTimer = 0.95 + Math.random() * 0.7;
    }

    const isJumping = this.jumpTimer > 0;
    const isSliding = this.slideTimer > 0;
    const isGliding = this.powerUps.glider > 0;

    // Move obstacles & check collisions
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      const obsSpeed = obs.kind === 'rolling_boulder' ? effectiveSpeed * 1.24 : effectiveSpeed;
      const previousZ = obs.z;
      obs.z += dt * obsSpeed;
      obs.mesh.position.z = obs.z;

      const effLane =
        obs.kind === 'moving_platform'
          ? Math.sin(this.runTime * 2.2 + obs.phaseOffset) * 0.9
          : obs.lane;
      obs.mesh.position.x = effLane * LANE_WIDTH;

      if (obs.kind === 'spinner') obs.mesh.rotation.z += dt * 4.8;
      if (obs.kind === 'rolling_boulder') obs.mesh.rotation.x += dt * 6;
      if (obs.kind === 'swinging_log') {
        obs.mesh.rotation.z = Math.sin(this.runTime * 3.2 + obs.phaseOffset) * 0.45;
      }

      if (!obs.hit && previousZ < 1.05 && obs.z > -1.05 && Math.abs(effLane - this.visualLane) < 0.48) {
        const isLowJumpable =
          obs.kind === 'log' ||
          obs.kind === 'bridge_gap' ||
          obs.kind === 'water_gap' ||
          obs.kind === 'fire_trap' ||
          obs.kind === 'spinner';
        const isSlideable =
          obs.kind === 'gate' || obs.kind === 'temple_gate' || obs.kind === 'low_branch';

        const cleared = isGliding || (isLowJumpable && isJumping) || (isSlideable && isSliding);
        if (!cleared) {
          obs.hit = true;
          this.triggerHit();
        }
      }

      if (obs.z > 10) {
        this.recycle(this.obstaclePool, obs.kind, obs.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    // Move collectibles
    const magnetActive = this.powerUps.magnet > 0;
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      const previousZ = col.z;
      col.z += dt * effectiveSpeed;
      col.mesh.position.z = col.z;
      col.mesh.rotation.y += dt * 2.8;
      col.mesh.position.y = 1.05 + Math.sin(this.runTime * 5 + col.bobOffset) * 0.22;

      if (
        magnetActive &&
        (col.kind === 'shoot' || col.kind === 'golden_bamboo') &&
        col.z > -16 &&
        col.z < 2
      ) {
        col.lane = this.targetLane;
        col.mesh.position.x += (this.visualLane * LANE_WIDTH - col.mesh.position.x) * Math.min(1, dt * 12);
      }

      if (!col.collected && previousZ < 1.35 && col.z > -1.35 && Math.abs(col.lane - this.visualLane) < 0.58) {
        col.collected = true;
        this.recycle(this.collectiblePool, col.kind, col.mesh);
        this.handleCollect(col.kind);
        this.collectibles.splice(i, 1);
        continue;
      }

      if (col.z > 10) {
        this.recycle(this.collectiblePool, col.kind, col.mesh);
        this.collectibles.splice(i, 1);
      }
    }

    this.animateCharacters(dt, clamp(effectiveSpeed / INITIAL_SPEED, 0.8, 1.9));
    this.updateCamera();

    if (this.runTime - this.lastHudEmit > 0.08) {
      this.emitHud(false);
    }
  }

  private animateCharacters(_dt: number, speedScale: number) {
    const stride = Math.sin(this.runTime * 12 * speedScale);
    const isJumping = this.jumpTimer > 0;
    const isSliding = this.slideTimer > 0;
    const isGliding = this.powerUps.glider > 0;

    // Runner placement & animation
    const jumpY = isGliding
      ? 2.1 + Math.sin(this.runTime * 5) * 0.25
      : isJumping
        ? Math.sin((1 - this.jumpTimer / JUMP_DURATION) * Math.PI) * 2.4
        : 0;

    this.runner.root.position.set(this.visualLane * LANE_WIDTH, jumpY, 0);
    this.runner.bodyGroup.rotation.z = -(this.targetLane - this.visualLane) * 0.22;
    this.runner.bodyGroup.scale.set(1, isSliding ? 0.55 : 1, 1);
    this.runner.leftLeg.rotation.x = stride * 0.72;
    this.runner.rightLeg.rotation.x = -stride * 0.72;
    this.runner.leftArm.rotation.x = -stride * 0.65;
    this.runner.rightArm.rotation.x = stride * 0.65;
    this.runner.gliderGroup.visible = isGliding;
    this.runner.shieldMesh.visible = this.hasShield || this.powerUps.invincibility > 0;
    if (this.runner.shieldMesh.visible) {
      const mat = this.runner.shieldMesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(this.powerUps.invincibility > 0 ? 0xfacc15 : 0x34d399);
      mat.emissive.setHex(this.powerUps.invincibility > 0 ? 0xd97706 : 0x10b981);
    }
    this.runner.scarfSegments.forEach((seg, idx) => {
      seg.position.x = -0.08 + Math.sin(this.runTime * 14 + idx * 0.8) * (0.08 + idx * 0.04);
      seg.position.y = 1.44 - idx * 0.03 + Math.cos(this.runTime * 12 + idx) * 0.04;
    });

    // Blink on stumble invulnerability
    this.runner.root.visible = false;

    // Chasing Panda placement & animation
    const bound = Math.abs(Math.sin(this.runTime * 10 * speedScale)) * 0.34;
    this.panda.root.position.set(this.visualLane * LANE_WIDTH, jumpY + (isJumping || isSliding ? 0 : bound * 0.35), 0);
    this.panda.bodyGroup.scale.y += ((isSliding ? 0.55 : 1) - this.panda.bodyGroup.scale.y) * Math.min(1, _dt * 12);
    this.panda.bodyGroup.rotation.x += ((isSliding ? -0.5 : 0) - this.panda.bodyGroup.rotation.x) * Math.min(1, _dt * 12);
    this.panda.root.visible = this.phase !== 'PLAYING' || !(this.invulnTimer > 0 && Math.floor(this.runTime * 16) % 2 === 0);
    this.panda.leftArm.rotation.x = Math.sin(this.runTime * 10 * speedScale) * 0.68;
    this.panda.rightArm.rotation.x = -Math.sin(this.runTime * 10 * speedScale) * 0.68;
    this.panda.leftLeg.rotation.x = -Math.sin(this.runTime * 10 * speedScale) * 0.55;
    this.panda.rightLeg.rotation.x = Math.sin(this.runTime * 10 * speedScale) * 0.55;
    this.panda.leftEar.rotation.z = Math.sin(this.runTime * 12) * 0.12;
    this.panda.rightEar.rotation.z = -Math.sin(this.runTime * 12) * 0.12;
    this.panda.jaw.visible = false;
  }

  private updateCamera() {
    const isJumping = this.jumpTimer > 0;
    const isGliding = this.powerUps.glider > 0;
    const bob =
      this.phase === 'PLAYING' && !isJumping && !isGliding
        ? Math.sin(this.runTime * 15) * 0.08
        : 0;
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.38 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.28 : 0;
    const targetX = this.visualLane * LANE_WIDTH * 0.55 + shakeX;
    const targetY = 4.4 + (isGliding ? 1.5 : isJumping ? 0.65 : 0) + bob + shakeY;

    this.camera.position.x += (targetX - this.camera.position.x) * 0.12;
    this.camera.position.y += (targetY - this.camera.position.y) * 0.12;
    this.camera.position.z = 7.6 + (this.powerUps.speed_boost > 0 ? 0.6 : 0);
    this.camera.lookAt(this.visualLane * LANE_WIDTH * 0.35, 1.45, -15);
  }

  private emitHud(force: boolean) {
    if (!force && this.runTime - this.lastHudEmit < 0.075) return;
    this.lastHudEmit = this.runTime;

    const activePowerUps: ActivePowerUp[] = [];
    (Object.keys(this.powerUps) as PowerUpKind[]).forEach((kind) => {
      const remaining = this.powerUps[kind];
      if (remaining > 0) {
        activePowerUps.push({ kind, remaining, duration: POWERUP_DURATIONS[kind] });
      }
    });

    this.callbacks.onHudUpdate({
      phase: this.phase,
      score: Math.floor(this.score),
      highScore: Math.max(this.highScore, Math.floor(this.score)),
      distanceMeters: Math.floor(this.distance),
      multiplier: this.multiplier,
      shootsCollected: this.shootsCollected,
      collectStreak: this.collectStreak,
      hasShield: this.hasShield,
      revivesLeft: this.revivesLeft,
      chaseLead: this.chaseLead,
      pandaMood: this.getPandaMood(),
      biomeId: this.currentBiomeId,
      biomeName: this.currentBiomeName,
      activePowerUps,
      milestoneText: this.milestoneText,
      achievementToast: this.achievementToast,
      unlockedAchievements: Array.from(this.unlockedAchievements),
      isNewBest: this.isNewBest,
    });
  }
}
