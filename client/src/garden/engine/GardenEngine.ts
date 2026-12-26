import * as THREE from 'three';
import { GARDEN_ACHIEVEMENTS, evaluateUnlockedAchievements } from '../core/achievements';
import { damp, dampAngle, projectCameraRelativeXZ } from '../core/characterMath';
import { countCollectedByKind } from '../core/collectibles';
import { SpatialCircleGrid } from '../core/collision';
import {
  TIME_PALETTES,
  WEATHER_CONFIGS,
  timeOfDayFromNormalized,
} from '../core/palette';
import { evaluateQuests } from '../core/quests';
import { DEFAULT_WORLD_SEED, clampToWorldBounds, walkableHeightAt } from '../core/terrain';
import {
  QUALITY_PRESETS,
  type GameSettings,
  type GardenAreaId,
  type GardenSaveData,
  type InteractablePrompt,
  type TimeOfDayPreset,
  type WeatherKind,
  type ZunoInteractionAction,
} from '../core/types';
import { AREA_BY_ID, WORLD_LANDMARKS, detectAreaAt } from '../core/worldLayout';
import { GardenAudio } from '../audio/gardenAudio';
import {
  createInitialSaveData,
  loadGardenSave,
  saveGardenProgress,
} from '../persistence/gardenSave';
import { gardenStore, type GardenScreenMode } from '../state/gardenStore';
import { createLandmarks, type LandmarksBundle } from './landmarks';
import { createPlayerRig, type PlayerRig } from './playerRig';
import { createSkyAndWeather, type SkyAndWeatherRig } from './skyAndWeather';
import { createTerrainMesh, type TerrainMeshBundle } from './terrainMesh';
import { createVegetation, type VegetationBundle } from './vegetation';
import { createWaterAndWaterfall, type WaterAndWaterfallBundle } from './waterAndWaterfall';
import { createWildlifeAndFx, type WildlifeAndFxBundle } from './wildlifeAndFx';
import { ZunoController } from './zunoController';

export interface MobileInputState {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  jumpQueued: boolean;
}

export interface GardenEngineOptions {
  container: HTMLElement;
  onContextLost?: () => void;
}

export class GardenEngine {
  readonly mobileInput: MobileInputState = {
    moveX: 0,
    moveZ: 0,
    sprint: false,
    jumpQueued: false,
  };

  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly fog: THREE.FogExp2;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly ambientLight: THREE.AmbientLight;
  private readonly audio = new GardenAudio();

  private seed = DEFAULT_WORLD_SEED;
  private settings: GameSettings;
  private collision: SpatialCircleGrid;
  private terrain: TerrainMeshBundle;
  private skyWeather: SkyAndWeatherRig;
  private water: WaterAndWaterfallBundle;
  private vegetation: VegetationBundle;
  private landmarks: LandmarksBundle;
  private playerRig: PlayerRig;
  private zuno: ZunoController;
  private wildlife: WildlifeAndFxBundle;

  // Player kinematic state (hot loop — zero React re-renders!)
  private px = 0;
  private py = 0;
  private pz = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private playerYaw = Math.PI;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpCooldownTimer = 0;
  private playerIdleSeconds = 0;
  private playerJustJumped = false;
  private totalSteps = 0;
  private lastStepX = 0;
  private lastStepZ = 0;

  // Camera pivot + boom state
  private camYaw = 0;
  private camTargetYaw = 0;
  private camPitch = 0.44;
  private camTargetPitch = 0.44;
  private camDist = 9.8;
  private camTargetDist = 9.8;
  private readonly camPivot = new THREE.Vector3();
  private readonly camDir = new THREE.Vector3();
  private readonly camDesired = new THREE.Vector3();

  // Gameplay progression state
  private mode: GardenScreenMode = 'menu';
  private collectedIds = new Set<string>();
  private discoveredAreas = new Set<GardenAreaId>(['entrance']);
  private completedQuestIds = new Set<string>();
  private unlockedAchievementIds = new Set<string>();
  private bambooStock = 3;
  private secretUnlocked = false;
  private currentAreaId: GardenAreaId = 'entrance';
  private nearbyPrompt: InteractablePrompt | null = null;
  private lastSyncedPromptId: string | null = null;
  private lastZunoState = '';
  private lastZunoEmotion = '';
  private timeCycleNormalized = 0.14;
  private autoSaveTimer = 0;
  private debugTimer = 0;
  private fpsFrames = 0;
  private debugMode = false;

  // Input flags
  private readonly keys = new Set<string>();
  private activeLookPointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private ignoreNextPan = false;
  private rafId: number | null = null;
  private lastFrameTime = performance.now();
  private elapsed = 0;
  private disposed = false;

  constructor(options: GardenEngineOptions) {
    this.container = options.container;
    const params = new URLSearchParams(window.location.search);
    const urlSeed = Number(params.get('seed'));
    this.seed = Number.isFinite(urlSeed) && urlSeed > 0 ? Math.floor(urlSeed) : DEFAULT_WORLD_SEED;
    this.debugMode = params.get('debug') === '1';

    const saved = loadGardenSave();
    const bootData = saved ?? createInitialSaveData(this.seed);
    this.settings = { ...bootData.settings };
    const urlTime = params.get('t');
    if (urlTime !== null && Number.isFinite(Number(urlTime))) {
      this.timeCycleNormalized = Number(urlTime);
      this.settings.timeOfDay = timeOfDayFromNormalized(this.timeCycleNormalized);
      this.settings.autoCycleTime = false;
    }

    const qualityCfg = QUALITY_PRESETS[this.settings.quality];

    // Renderer (Three.js 0.188 ACESFilmic + SRGBColorSpace)
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.settings.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = TIME_PALETTES[this.settings.timeOfDay].exposure;
    this.renderer.shadowMap.enabled = qualityCfg.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityCfg.dpr[1]));
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      options.onContextLost?.();
    });

    // Scene + Fog
    this.scene = new THREE.Scene();
    const initPal = TIME_PALETTES[this.settings.timeOfDay];
    this.fog = new THREE.FogExp2(initPal.fogColor, initPal.fogDensity * qualityCfg.fogScale);
    this.scene.fog = this.fog;

    // Camera
    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.2, 260);

    // Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(initPal.hemiSky, initPal.hemiGround, initPal.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight('#ffffff', initPal.ambientIntensity);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(initPal.sunColor, initPal.sunIntensity);
    this.sunLight.castShadow = qualityCfg.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(qualityCfg.shadowMapSize, qualityCfg.shadowMapSize);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 90;
    const frust = 34;
    this.sunLight.shadow.camera.left = -frust;
    this.sunLight.shadow.camera.right = frust;
    this.sunLight.shadow.camera.top = frust;
    this.sunLight.shadow.camera.bottom = -frust;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Build World
    this.collision = new SpatialCircleGrid(4);
    this.skyWeather = createSkyAndWeather(qualityCfg.rainCount);
    this.terrain = createTerrainMesh(this.seed);
    this.water = createWaterAndWaterfall();
    this.vegetation = createVegetation(this.seed, this.collision, qualityCfg);
    this.landmarks = createLandmarks(this.seed, this.collision);
    this.playerRig = createPlayerRig();

    // Hydrate from saved or initial state
    this.applyBootData(bootData, false);

    this.zuno = new ZunoController(
      this.seed,
      this.collision,
      bootData.zuno.x,
      bootData.zuno.z,
      {
        bond: bootData.zuno.bond,
        happiness: bootData.zuno.happiness,
        hunger: bootData.zuno.hunger,
        petCount: bootData.zuno.petCount,
        feedCount: bootData.zuno.feedCount,
        playCount: bootData.zuno.playCount,
        callCount: bootData.zuno.callCount,
      },
      bootData.zuno.commandMode,
    );

    this.wildlife = createWildlifeAndFx(this.seed, qualityCfg, this.collectedIds);

    this.scene.add(
      this.skyWeather.group,
      this.terrain.mesh,
      this.water.group,
      this.vegetation.group,
      this.landmarks.group,
      this.playerRig.group,
      this.zuno.rig.group,
      this.wildlife.group,
    );

    this.applyPaletteAndWeather();
    this.audio.configure(this.settings.muted, this.settings.volume);
    this.landmarks.setSecretGateOpen(this.secretUnlocked);
    this.syncStoreFull();

    // Attach Listeners
    this.bindEvents();

    // Start loop
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private applyBootData(data: GardenSaveData, resetEntities: boolean): void {
    this.px = data.player.x;
    this.pz = data.player.z;
    this.py = Math.max(data.player.y, walkableHeightAt(this.px, this.pz, data.player.y, this.seed));
    this.playerYaw = data.player.yaw;
    this.lastStepX = this.px;
    this.lastStepZ = this.pz;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.collectedIds = new Set(data.collectedIds);
    this.discoveredAreas = new Set(data.discoveredAreas);
    this.completedQuestIds = new Set(data.completedQuestIds);
    this.unlockedAchievementIds = new Set(data.unlockedAchievementIds);
    this.bambooStock = data.bambooStock;
    this.secretUnlocked = data.secretUnlocked;
    this.totalSteps = data.totalSteps;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.camPivot.set(this.px, this.py + 1.4, this.pz);
    this.camYaw = this.playerYaw + Math.PI;
    this.camTargetYaw = this.camYaw;

    if (resetEntities) {
      this.zuno.x = data.zuno.x;
      this.zuno.z = data.zuno.z;
      this.zuno.y = walkableHeightAt(data.zuno.x, data.zuno.z, 0, this.seed);
      this.zuno.commandMode = data.zuno.commandMode;
      this.zuno.progress = {
        bond: data.zuno.bond,
        happiness: data.zuno.happiness,
        hunger: data.zuno.hunger,
        petCount: data.zuno.petCount,
        feedCount: data.zuno.feedCount,
        playCount: data.zuno.playCount,
        callCount: data.zuno.callCount,
      };
      this.wildlife.resetCollectibles(this.collectedIds);
      this.landmarks.setSecretGateOpen(this.secretUnlocked);
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  private readonly onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private readonly onWindowBlur = () => {
    this.keys.clear();
    this.mobileInput.moveX = 0;
    this.mobileInput.moveZ = 0;
    this.mobileInput.sprint = false;
    this.activeLookPointers.clear();
  };

  private readonly onContextMenu = (e: MouseEvent) => e.preventDefault();

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (code === 'Escape') {
      if (gardenStore.getState().zunoMenuOpen) {
        gardenStore.patch({ zunoMenuOpen: false });
      } else if (gardenStore.getState().activePanel !== 'none') {
        gardenStore.patch({ activePanel: 'none' });
      } else if (this.mode === 'playing') {
        this.setMode('paused');
      } else if (this.mode === 'paused') {
        this.setMode('playing');
      }
      return;
    }

    if (this.mode !== 'playing') return;

    if (code === 'Space') {
      this.jumpBufferTimer = 0.16;
    } else if (code === 'KeyE') {
      this.triggerPrimaryInteraction();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readonly onPointerDown = (e: PointerEvent) => {
    if (this.mode !== 'playing') return;
    if (e.button === 0 || e.button === 2 || e.pointerType === 'touch') {
      this.activeLookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic events ignore capture
      }
    }
  };

  private readonly onPointerMove = (e: PointerEvent) => {
    if (this.mode !== 'playing') return;
    const prev = this.activeLookPointers.get(e.pointerId);
    if (!prev) return;

    if (this.activeLookPointers.size === 2) {
      const pts = Array.from(this.activeLookPointers.values());
      const curDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.lastPinchDist > 0) {
        const delta = this.lastPinchDist - curDist;
        this.camTargetDist = THREE.MathUtils.clamp(this.camTargetDist + delta * 0.04, 4.5, 22);
      }
      this.lastPinchDist = curDist;
      prev.x = e.clientX;
      prev.y = e.clientY;
      this.ignoreNextPan = true;
      return;
    }

    this.lastPinchDist = 0;
    if (this.ignoreNextPan) {
      prev.x = e.clientX;
      prev.y = e.clientY;
      return;
    }

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    const sens = 0.0052 * this.settings.cameraSensitivity;
    this.camTargetYaw -= dx * sens;
    const ySign = this.settings.invertY ? -1 : 1;
    this.camTargetPitch = THREE.MathUtils.clamp(this.camTargetPitch + dy * sens * ySign, 0.14, 1.28);
    prev.x = e.clientX;
    prev.y = e.clientY;
  };

  private readonly onPointerUp = (e: PointerEvent) => {
    this.activeLookPointers.delete(e.pointerId);
    if (this.activeLookPointers.size < 2) {
      this.lastPinchDist = 0;
    }
    if (this.activeLookPointers.size === 0) {
      this.ignoreNextPan = false;
    }
  };

  private readonly onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.camTargetDist = THREE.MathUtils.clamp(this.camTargetDist + e.deltaY * 0.012, 4.5, 22);
  };

  // ── Public Control API (called by React UI) ───────────────────────────────
  setMode(mode: GardenScreenMode): void {
    this.mode = mode;
    gardenStore.patch({ mode, activePanel: 'none', zunoMenuOpen: false });
    this.audio.setAmbience(this.settings.weather, mode === 'playing');
    if (mode === 'paused') {
      this.persistProgress();
    }
  }

  startNewGame(): void {
    const fresh = createInitialSaveData(this.seed);
    fresh.settings = { ...this.settings };
    this.applyBootData(fresh, true);
    this.currentAreaId = 'entrance';
    this.setMode('playing');
    this.syncStoreFull();
    gardenStore.pushToast({
      title: 'Welcome to Roadcode Garden',
      subtitle: 'Zuno is right beside you — explore freely!',
      tone: 'discovery',
    });
    this.persistProgress();
  }

  continueGame(): void {
    const saved = loadGardenSave();
    if (saved) {
      this.applyBootData(saved, true);
    }
    this.setMode('playing');
    this.syncStoreFull();
  }

  updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    const q = QUALITY_PRESETS[this.settings.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr[1]));
    this.sunLight.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
    this.audio.configure(this.settings.muted, this.settings.volume);
    this.audio.setAmbience(this.settings.weather, this.mode === 'playing');
    this.applyPaletteAndWeather();
    gardenStore.patch({ settings: { ...this.settings } });
    this.persistProgress();
  }

  setTimeOfDay(preset: TimeOfDayPreset): void {
    this.updateSettings({ timeOfDay: preset, autoCycleTime: false });
  }

  setWeather(weather: WeatherKind): void {
    this.updateSettings({ weather });
  }

  triggerPrimaryInteraction(): void {
    if (!this.nearbyPrompt) {
      // Quick-call Zuno if far away and user taps Interact
      if (this.zuno.getDistanceTo(this.px, this.pz) > 5) {
        this.performZunoAction('call');
      }
      return;
    }

    if (this.nearbyPrompt.kind === 'zuno') {
      const open = !gardenStore.getState().zunoMenuOpen;
      gardenStore.patch({ zunoMenuOpen: open });
      if (open) {
        this.performZunoAction('pet', true);
      }
      return;
    }

    if (this.nearbyPrompt.kind === 'secret_gate') {
      const counts = countCollectedByKind(this.collectedIds);
      if (counts.golden_leaf >= 5) {
        this.secretUnlocked = true;
        this.landmarks.setSecretGateOpen(true);
        this.audio.playDiscovery();
        this.zuno.celebrateCollectible(true);
        this.wildlife.spawnBurst(WORLD_LANDMARKS.secretGate.x, 3.2, WORLD_LANDMARKS.secretGate.z, '#c084fc');
        gardenStore.pushToast({
          title: 'Secret Garden Unlocked!',
          subtitle: 'Step through the ancient gate to discover rare crystals.',
          tone: 'discovery',
        });
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
        this.persistProgress();
      } else {
        gardenStore.pushToast({
          title: 'Ancient Seal Locked',
          subtitle: `Find ${5 - counts.golden_leaf} more Golden Leaves to unlock.`,
          tone: 'quest',
        });
      }
      return;
    }

    if (this.nearbyPrompt.kind === 'fountain') {
      this.audio.playCollect(false);
      this.zuno.celebrateCollectible(false);
      gardenStore.pushToast({
        title: 'Tranquil Wish Made',
        subtitle: 'Zuno smiles beside the sparkling fountain!',
        tone: 'zuno',
      });
      return;
    }

    if (this.nearbyPrompt.kind === 'sign') {
      gardenStore.pushToast({
        title: 'Garden Signpost',
        subtitle: 'West: Waterfall · East: Bamboo Forest · North: Treehouse',
        tone: 'discovery',
      });
    }
  }

  performZunoAction(action: ZunoInteractionAction, silentIfRejected = false): void {
    const res = this.zuno.interact(action, this.bambooStock > 0);
    if (!res.accepted) {
      if (!silentIfRejected && res.feedback) {
        gardenStore.pushToast({ title: 'Zuno', subtitle: res.feedback, tone: 'zuno' });
      }
      return;
    }

    if (res.consumedBamboo) {
      this.bambooStock = Math.max(0, this.bambooStock - 1);
      this.audio.playZuno('eat');
    } else if (action === 'pet') {
      this.audio.playZuno('happy');
    } else if (action === 'play') {
      this.audio.playZuno('play');
    } else if (action === 'call' || action === 'follow') {
      this.audio.playZuno('excited');
    } else if (action === 'sit') {
      this.audio.playZuno('sleepy');
    }

    gardenStore.pushToast({
      title: 'Zuno',
      subtitle: res.feedback,
      tone: 'zuno',
    });

    this.evaluateGoalsAndAchievements();
    this.syncStoreFull();
    this.persistProgress();
  }

  queueMobileJump(): void {
    this.jumpBufferTimer = 0.22;
  }

  private applyPaletteAndWeather(): void {
    const pal = TIME_PALETTES[this.settings.timeOfDay];
    const weather = WEATHER_CONFIGS[this.settings.weather];
    const quality = QUALITY_PRESETS[this.settings.quality];

    this.skyWeather.applyPalette(pal, weather.fogMultiplier, weather.rainOpacity);
    this.water.applyPalette(pal);
    this.landmarks.setLanternEmissive(pal.lanternEmissive);
    this.wildlife.setFireflyOpacity(pal.fireflyOpacity);

    this.fog.color.set(pal.fogColor);
    this.fog.density = pal.fogDensity * weather.fogMultiplier * quality.fogScale;
    this.hemiLight.color.set(pal.hemiSky);
    this.hemiLight.groundColor.set(pal.hemiGround);
    this.hemiLight.intensity = pal.hemiIntensity;
    this.ambientLight.intensity = pal.ambientIntensity;
    this.sunLight.color.set(pal.sunColor);
    this.sunLight.intensity = pal.sunIntensity * weather.sunMultiplier;
    this.renderer.toneMappingExposure = pal.exposure;
  }

  private evaluateGoalsAndAchievements(): void {
    const quests = evaluateQuests({
      collectedIds: this.collectedIds,
      discoveredAreas: this.discoveredAreas,
      zunoFeedCount: this.zuno.progress.feedCount,
      secretUnlocked: this.secretUnlocked,
    });
    for (const q of quests) {
      if (q.completed && !this.completedQuestIds.has(q.def.id)) {
        this.completedQuestIds.add(q.def.id);
        this.audio.playDiscovery();
        gardenStore.pushToast({
          title: `Quest Complete: ${q.def.title}`,
          subtitle: q.def.rewardText,
          tone: 'quest',
        });
      }
    }

    const newlyUnlocked = evaluateUnlockedAchievements({
      totalSteps: this.totalSteps,
      collectedIds: this.collectedIds,
      discoveredAreas: this.discoveredAreas,
      zunoBond: this.zuno.progress.bond,
      zunoFeedCount: this.zuno.progress.feedCount,
      zunoPetCount: this.zuno.progress.petCount,
      secretUnlocked: this.secretUnlocked,
    });
    for (const id of newlyUnlocked) {
      if (!this.unlockedAchievementIds.has(id)) {
        this.unlockedAchievementIds.add(id);
        const def = GARDEN_ACHIEVEMENTS.find((a) => a.id === id);
        if (def) {
          this.audio.playCollect(true);
          gardenStore.pushToast({
            title: `Achievement: ${def.title}`,
            subtitle: def.description,
            tone: 'achievement',
          });
        }
      }
    }
  }

  private syncStoreFull(): void {
    const area = AREA_BY_ID[this.currentAreaId];
    const quests = evaluateQuests({
      collectedIds: this.collectedIds,
      discoveredAreas: this.discoveredAreas,
      zunoFeedCount: this.zuno.progress.feedCount,
      secretUnlocked: this.secretUnlocked,
    });
    gardenStore.patch({
      hasSave: true,
      currentAreaId: this.currentAreaId,
      currentAreaName: area.name,
      currentAreaSubtitle: area.subtitle,
      collectedCounts: countCollectedByKind(this.collectedIds),
      bambooStock: this.bambooStock,
      discoveredAreas: Array.from(this.discoveredAreas),
      quests,
      unlockedAchievements: Array.from(this.unlockedAchievementIds),
      secretUnlocked: this.secretUnlocked,
      nearbyPrompt: this.nearbyPrompt,
      zunoState: this.zuno.state,
      zunoEmotion: this.zuno.emotion,
      zunoCommandMode: this.zuno.commandMode,
      zunoDistance: this.zuno.getDistanceTo(this.px, this.pz),
      zunoProgress: { ...this.zuno.progress },
      settings: { ...this.settings },
    });
  }

  private persistProgress(): void {
    saveGardenProgress({
      version: 1,
      seed: this.seed,
      player: { x: this.px, y: this.py, z: this.pz, yaw: this.playerYaw },
      zuno: {
        x: this.zuno.x,
        z: this.zuno.z,
        commandMode: this.zuno.commandMode,
        ...this.zuno.progress,
      },
      collectedIds: Array.from(this.collectedIds),
      bambooStock: this.bambooStock,
      discoveredAreas: Array.from(this.discoveredAreas),
      completedQuestIds: Array.from(this.completedQuestIds),
      unlockedAchievementIds: Array.from(this.unlockedAchievementIds),
      secretUnlocked: this.secretUnlocked,
      totalSteps: this.totalSteps,
      settings: { ...this.settings },
      updatedAt: new Date().toISOString(),
    });
  }

  private readonly loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    // Auto day-night cycle (gentle ~4 minute full cycle)
    if (this.settings.autoCycleTime && this.mode === 'playing') {
      this.timeCycleNormalized = (this.timeCycleNormalized + dt / 240) % 1;
      const nextPreset = timeOfDayFromNormalized(this.timeCycleNormalized);
      if (nextPreset !== this.settings.timeOfDay) {
        this.settings.timeOfDay = nextPreset;
        this.applyPaletteAndWeather();
        gardenStore.patch({ settings: { ...this.settings } });
      }
    }

    let areaJustChanged = false;
    this.playerJustJumped = false;

    if (this.mode === 'playing') {
      this.stepPlayer(dt);
      areaJustChanged = this.checkAreaAndCollectibles();
      this.updateNearbyPrompt();
      this.autoSaveTimer += dt;
      if (this.autoSaveTimer > 6.5) {
        this.autoSaveTimer = 0;
        this.persistProgress();
      }
    } else if (this.mode === 'menu') {
      // Gentle scenic showcase orbit around the Entrance Garden & Zuno
      this.camTargetYaw = Math.PI + Math.sin(this.elapsed * 0.14) * 0.55;
      this.camTargetPitch = 0.36;
      this.camTargetDist = 11.2;
      this.playerRig.update(dt, this.elapsed, 0, false, true, 0);
    }

    const horizSpeed = Math.hypot(this.vx, this.vz);
    this.zuno.update({
      dt,
      elapsed: this.elapsed,
      playerX: this.px,
      playerY: this.py,
      playerZ: this.pz,
      playerYaw: this.playerYaw,
      playerSpeed: horizSpeed,
      playerSprinting: this.isSprinting(),
      playerIdleSeconds: this.playerIdleSeconds,
      playerJustJumped: this.playerJustJumped,
      currentArea: this.currentAreaId,
      areaJustChanged,
      timeOfDay: this.settings.timeOfDay,
      weather: this.settings.weather,
      showEmotionBadge: this.settings.showZunoEmotion,
    });

    // Only emit to React when Zuno's discrete state/emotion changes
    if (this.zuno.state !== this.lastZunoState || this.zuno.emotion !== this.lastZunoEmotion) {
      this.lastZunoState = this.zuno.state;
      this.lastZunoEmotion = this.zuno.emotion;
      gardenStore.patch({
        zunoState: this.zuno.state,
        zunoEmotion: this.zuno.emotion,
        zunoCommandMode: this.zuno.commandMode,
        zunoDistance: this.zuno.getDistanceTo(this.px, this.pz),
        zunoProgress: { ...this.zuno.progress },
      });
    }

    this.stepCamera(dt);

    // Keep shadow frustum centered around player for razor-sharp nearby shadows
    const pal = TIME_PALETTES[this.settings.timeOfDay];
    const cosEl = Math.cos(pal.sunElevation);
    this.sunLight.position.set(
      this.px + Math.cos(pal.sunAzimuth) * cosEl * 38,
      this.py + Math.sin(pal.sunElevation) * 38,
      this.pz + Math.sin(pal.sunAzimuth) * cosEl * 38,
    );
    this.sunLight.target.position.set(this.px, this.py, this.pz);

    const weatherCfg = WEATHER_CONFIGS[this.settings.weather];
    this.skyWeather.update(dt, this.elapsed, this.px, this.pz);
    this.water.update(this.elapsed);
    this.vegetation.update(
      this.elapsed,
      weatherCfg.windMultiplier,
      this.px,
      this.py,
      this.pz,
      this.zuno.x,
      this.zuno.y,
      this.zuno.z,
    );
    this.landmarks.update(dt, this.elapsed);
    this.wildlife.update(dt, this.elapsed);

    this.renderer.render(this.scene, this.camera);

    // Optional debug overlay stats (?debug=1)
    if (this.debugMode) {
      this.fpsFrames++;
      this.debugTimer += dt;
      if (this.debugTimer >= 0.5) {
        gardenStore.patch({
          debugStats: {
            calls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles,
            fps: Math.round(this.fpsFrames / this.debugTimer),
          },
        });
        this.fpsFrames = 0;
        this.debugTimer = 0;
      }
    }
  };

  private isSprinting(): boolean {
    return (
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.mobileInput.sprint
    );
  }

  private stepPlayer(dt: number): void {
    // Combine keyboard + mobile joystick into a single unified intent
    let ix = this.mobileInput.moveX;
    let iz = this.mobileInput.moveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz -= 1;

    this.camera.getWorldDirection(this.camDir);
    const projected = projectCameraRelativeXZ(ix, iz, this.camDir.x, this.camDir.z);
    const sprinting = this.isSprinting();
    const maxSpeed = sprinting ? 9.6 : 5.8;

    const targetVx = projected.x * maxSpeed;
    const targetVz = projected.z * maxSpeed;
    const accel = projected.magnitude > 0.05 ? 11.5 : 13.5;
    this.vx = damp(this.vx, targetVx, accel, dt);
    this.vz = damp(this.vz, targetVz, accel, dt);

    const speed = Math.hypot(this.vx, this.vz);
    if (speed > 0.3) {
      this.playerIdleSeconds = 0;
      const targetYaw = Math.atan2(this.vx, this.vz);
      this.playerYaw = dampAngle(this.playerYaw, targetYaw, 11, dt);
      if (this.grounded) {
        this.audio.playFootstep(sprinting);
      }
    } else {
      this.playerIdleSeconds += dt;
    }

    // Jump timers (coyote time + buffer + cooldown)
    this.coyoteTimer = this.grounded ? 0.18 : Math.max(0, this.coyoteTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    this.jumpCooldownTimer = Math.max(0, this.jumpCooldownTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && this.jumpCooldownTimer <= 0) {
      this.vy = 8.4;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.jumpCooldownTimer = 0.24;
      this.playerJustJumped = true;
      this.audio.playJump();
    }

    // Gravity
    this.vy -= 21.5 * dt;

    // Horizontal swept collision + world bounds
    const resolved = this.collision.resolveMove(this.px, this.pz, this.vx * dt, this.vz * dt, 0.45);
    const bounded = clampToWorldBounds(resolved.x, resolved.z);
    this.px = bounded.x;
    this.pz = bounded.z;

    // Track real steps for First Steps achievement
    const stepDelta = Math.hypot(this.px - this.lastStepX, this.pz - this.lastStepZ);
    if (stepDelta >= 0.75) {
      this.totalSteps += stepDelta;
      this.lastStepX = this.px;
      this.lastStepZ = this.pz;
      if (this.totalSteps >= 12 && !this.unlockedAchievementIds.has('first-steps')) {
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
      }
    }

    // Vertical ground / bridge / treehouse resolution
    const groundY = walkableHeightAt(this.px, this.pz, this.py, this.seed);
    this.py += this.vy * dt;
    if (this.py <= groundY + 0.04) {
      this.py = groundY;
      this.vy = 0;
      this.grounded = true;
    } else if (this.vy <= 0 && this.py - groundY < 0.26 && this.grounded) {
      // Snap gently down slopes & ramps
      this.py = groundY;
      this.vy = 0;
    } else {
      this.grounded = false;
    }

    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.playerRig.update(dt, this.elapsed, speed, sprinting, this.grounded, this.vy);
  }

  private stepCamera(dt: number): void {
    const k = 1 - Math.exp(-9.5 * dt);
    const targetPivotY = this.mode === 'menu' ? this.py + 1.8 : this.py + 1.45;
    this.camPivot.x = damp(this.camPivot.x, this.px, 10, dt);
    this.camPivot.y = damp(this.camPivot.y, targetPivotY, 10, dt);
    this.camPivot.z = damp(this.camPivot.z, this.pz, 10, dt);

    this.camYaw = dampAngle(this.camYaw, this.camTargetYaw, 10, dt);
    this.camPitch += (this.camTargetPitch - this.camPitch) * k;
    this.camDist += (this.camTargetDist - this.camDist) * k;

    const planar = Math.cos(this.camPitch) * this.camDist;
    this.camDesired.set(
      this.camPivot.x + Math.sin(this.camYaw) * planar,
      this.camPivot.y + Math.sin(this.camPitch) * this.camDist,
      this.camPivot.z + Math.cos(this.camYaw) * planar,
    );

    // Terrain-aware floor clamp so the camera never dips underground
    const floorY = walkableHeightAt(this.camDesired.x, this.camDesired.z, this.py, this.seed) + 0.55;
    if (this.camDesired.y < floorY) {
      this.camDesired.y = floorY;
    }

    this.camera.position.copy(this.camDesired);
    this.camera.lookAt(this.camPivot);
  }

  private checkAreaAndCollectibles(): boolean {
    let areaChanged = false;
    const area = detectAreaAt(this.px, this.pz);
    if (area.id !== this.currentAreaId) {
      this.currentAreaId = area.id;
      areaChanged = true;
      const isNew = !this.discoveredAreas.has(area.id);
      if (isNew) {
        this.discoveredAreas.add(area.id);
        this.audio.playDiscovery();
        this.zuno.celebrateCollectible(true);
        gardenStore.pushToast({
          title: `Discovered: ${area.name}`,
          subtitle: area.subtitle,
          tone: 'discovery',
        });
        this.evaluateGoalsAndAchievements();
        this.persistProgress();
      }
      this.syncStoreFull();
    }

    // Collect nearby treasures automatically with joyful burst & sound
    for (let i = 0; i < this.wildlife.collectibles.length; i++) {
      const c = this.wildlife.collectibles[i];
      if (c.collected) continue;
      const dx = this.px - c.def.x;
      const dz = this.pz - c.def.z;
      const dy = Math.abs(this.py + 0.8 - c.baseY);
      if (dx * dx + dz * dz < 1.85 * 1.85 && dy < 2.1) {
        this.wildlife.markCollected(c.def.id);
        this.collectedIds.add(c.def.id);
        const rare = c.def.kind === 'crystal' || c.def.kind === 'golden_leaf';
        if (c.def.kind === 'bamboo') {
          this.bambooStock++;
        }
        const burstColor =
          c.def.kind === 'golden_leaf'
            ? '#fde047'
            : c.def.kind === 'crystal'
              ? '#c084fc'
              : c.def.kind === 'bamboo'
                ? '#84cc16'
                : c.def.kind === 'flower'
                  ? '#f9a8d4'
                  : '#fbbf24';
        this.wildlife.spawnBurst(c.def.x, c.baseY, c.def.z, burstColor);
        this.audio.playCollect(rare);
        this.zuno.celebrateCollectible(rare);
        gardenStore.pushToast({
          title: `Collected ${c.def.label}!`,
          subtitle:
            c.def.kind === 'bamboo'
              ? 'Press E near Zuno to share this bamboo!'
              : c.def.kind === 'golden_leaf'
                ? 'Brings you closer to unlocking the Secret Garden.'
                : undefined,
          tone: 'collect',
        });
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
        this.persistProgress();
      }
    }

    return areaChanged;
  }

  private updateNearbyPrompt(): void {
    let prompt: InteractablePrompt | null = null;

    // 1. Zuno companion interaction
    if (this.zuno.getDistanceTo(this.px, this.pz) < 3.6) {
      prompt = {
        id: 'zuno',
        kind: 'zuno',
        label: 'Interact with Zuno',
        sublabel: this.bambooStock > 0 ? 'Pet, Play, or Feed Bamboo' : 'Pet, Play, Sit, or Follow',
        keyHint: 'E',
      };
    } else if (
      !this.secretUnlocked &&
      Math.hypot(this.px - WORLD_LANDMARKS.secretGate.x, this.pz - WORLD_LANDMARKS.secretGate.z) < 4.5
    ) {
      const leaves = countCollectedByKind(this.collectedIds).golden_leaf;
      prompt = {
        id: 'secret-gate',
        kind: 'secret_gate',
        label: leaves >= 5 ? 'Unlock Secret Garden' : `Ancient Gate (${leaves}/5 Leaves)`,
        sublabel: leaves >= 5 ? 'Break the seal and enter!' : 'Collect Golden Leaves to unlock',
        keyHint: 'E',
      };
    } else if (Math.hypot(this.px - WORLD_LANDMARKS.fountain.x, this.pz - WORLD_LANDMARKS.fountain.z) < 3.9) {
      prompt = {
        id: 'fountain',
        kind: 'fountain',
        label: 'Make a Wish',
        keyHint: 'E',
      };
    } else if (Math.hypot(this.px - WORLD_LANDMARKS.welcomeSign.x, this.pz - WORLD_LANDMARKS.welcomeSign.z) < 3.0) {
      prompt = {
        id: 'sign',
        kind: 'sign',
        label: 'Read Signpost',
        keyHint: 'E',
      };
    }

    this.nearbyPrompt = prompt;
    const nextId = prompt?.id ?? null;
    if (nextId !== this.lastSyncedPromptId) {
      this.lastSyncedPromptId = nextId;
      gardenStore.patch({
        nearbyPrompt: prompt,
        ...(nextId !== 'zuno' ? { zunoMenuOpen: false } : {}),
      });
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);

    this.persistProgress();
    this.audio.dispose();
    this.skyWeather.dispose();
    this.terrain.dispose();
    this.water.dispose();
    this.vegetation.dispose();
    this.landmarks.dispose();
    this.playerRig.dispose();
    this.zuno.dispose();
    this.wildlife.dispose();
    this.renderer.dispose();
  }
}
