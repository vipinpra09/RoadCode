import * as THREE from 'three';
import {
  DEVELOPER_CABIN_LORE,
  INITIAL_RUNE_STEPS,
  PANDA_HOME_POS,
  RUNE_PILLARS,
  SECRET_CAVES,
  TREASURE_CHESTS,
  isRunePuzzleSolved,
} from '../core/adventures';
import {
  DEFAULT_CUSTOMIZATION,
  type HomeDecorId,
  type ZunoCustomization,
} from '../core/customization';
import {
  PARKOUR_COURSES,
  findSupportingParkourPlatform,
  type ParkourCourseDef,
} from '../core/parkour';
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
import { DEFAULT_WORLD_SEED, clampToWorldBounds, groundHeightAt, walkableHeightAt } from '../core/terrain';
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
import { AREA_BY_ID, WATER_LEVEL, WORLD_LANDMARKS, detectAreaAt } from '../core/worldLayout';
import { GardenAudio } from '../audio/gardenAudio';
import {
  createInitialSaveData,
  readGardenSave,
  saveGardenProgress,
} from '../persistence/gardenSave';
import { gardenStore, type GardenScreenMode } from '../state/gardenStore';
import { SPECIES_CATALOG } from '../core/wildlife';
import {
  DINOSAUR_ISLAND_CENTER,
  EXCAVATION_PEDESTALS,
  INITIAL_EXCAVATION_STEPS,
  ISLAND_DISCOVERIES,
  ISLAND_LANDMARKS,
  detectIslandSubregionAt,
  isExcavationPuzzleSolved,
  isPrehistoricSpecies,
  sampleDinosaurBridgeHeight,
  sampleDinosaurIslandMask,
  sampleDinosaurSeaMask,
} from '../core/dinosaurIsland';
import { createDinosaurIslandWorld, type DinosaurIslandWorldBundle } from './dinosaurIslandWorld';
import {
  FROSTBOUND_ISLAND_CENTER,
  FROST_DISCOVERIES,
  FROST_LANDMARKS,
  FROST_TREASURES,
  detectFrostboundSubregionAt,
  isIceAgeSpecies,
  resolveIglooWallCollision,
  sampleFrostboundBridgeHeight,
  sampleFrostboundIslandMask,
  sampleFrostboundSeaMask,
} from '../core/frostboundIsland';
import type { FrostboundWorldBundle } from './frostboundIslandWorld';
import {
  MONKEY_LANDMARKS,
  MONKEY_PARADISE_CENTER,
  TROPICAL_FRUIT_PICKUPS,
  detectMonkeySubregionAt,
  isMonkeySpecies,
} from '../core/monkeyParadise';
import type { MonkeyParadiseWorldBundle } from './monkeyParadiseWorld';
import { createWildlifeEcosystem, type WildlifeEcosystemBundle } from './wildlifeEcosystem';
import { createAdventureWorld, type AdventureWorldBundle } from './adventureWorld';
import { createLandmarks, type LandmarksBundle } from './landmarks';
import { createPlayerRig, type PlayerRig } from './playerRig';
import { createChunkManager, type ChunkManagerBundle } from './chunkManager';
import { createSkyAndWeather, type SkyAndWeatherRig } from './skyAndWeather';
import { CHUNK_VIEW_RADIUS, nextRenderScale, entranceArchCameraScale } from '../core/renderBudget';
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
  accountId?: string;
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
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly ambientLight: THREE.AmbientLight;
  private readonly audio = new GardenAudio();

  private seed = DEFAULT_WORLD_SEED;
  private settings: GameSettings;
  private collision: SpatialCircleGrid;
  private skyWeather: SkyAndWeatherRig;
  private chunks: ChunkManagerBundle;
  private water: WaterAndWaterfallBundle;
  private vegetation: VegetationBundle;
  private landmarks: LandmarksBundle;
  private playerRig: PlayerRig;
  private zuno: ZunoController;
  private wildlife: WildlifeAndFxBundle;
  private adventure: AdventureWorldBundle;
  private ecosystem: WildlifeEcosystemBundle;
  private islandWorld: DinosaurIslandWorldBundle;
  private frostWorld: FrostboundWorldBundle | null = null;
  private frostLoading = false;
  private frostLoaded = false;
  private frostLoadPromise: Promise<boolean> | null = null;
  private frostLoadForce = false;
  private frostAutoLoadRetryAfter = 0;
  private monkeyWorld: MonkeyParadiseWorldBundle | null = null;
  private monkeyLoading = false;
  private monkeyLoaded = false;
  private monkeyLoadPromise: Promise<boolean> | null = null;
  private monkeyLoadForce = false;
  private monkeyAutoLoadRetryAfter = 0;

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

  // Adventure expansion state
  private openedChestIds = new Set<string>();
  private discoveredCaveIds = new Set<string>();
  private runeSteps: Record<string, number> = { ...INITIAL_RUNE_STEPS };
  private puzzleSolved = false;
  private visitedHome = false;
  private parkourBestTimes: Record<string, number> = {};
  private discoveredSpecies = new Set<string>();
  private photographedSpecies = new Set<string>();
  private lastLionWarning = false;
  private lastWarningSpecies: string | null = null;
  private islandDiscoveryIds = new Set<string>();
  private excavationSteps: Record<string, number> = { ...INITIAL_EXCAVATION_STEPS };
  private islandPuzzleSolved = false;
  private islandCaveFound = false;
  private visitedOverlook = false;
  private frostDiscoveryIds = new Set<string>();
  private frostTreasureIds = new Set<string>();
  private frostCavernFound = false;
  private visitedYetiPeak = false;
  private bananaStock = 0;
  private papayaStock = 0;
  private collectedFruitIds = new Set<string>();
  private monkeyFedCount = 0;
  private monkeySanctuaryFound = false;
  private currentSubregionName: string | null = null;
  private ferryTimeoutId: number | null = null;
  private travelInProgress = false;
  private travelToken = 0;
  private lastSauropodAmbienceAt = 0;
  private customization: ZunoCustomization = { ...DEFAULT_CUSTOMIZATION };
  private homeDecor = new Set<HomeDecorId>(['cozy_rug']);
  private activeParkour: {
    course: ParkourCourseDef;
    elapsed: number;
    checkpointIndex: number;
    checkpointPos: { x: number; y: number; z: number };
  } | null = null;
  private ballState: {
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    timer: number;
  } = { active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, timer: 0 };
  private mapSyncTimer = 0;
  private cabinLoreIdx = 0;
  private nearbyPrompt: InteractablePrompt | null = null;
  private lastSyncedPromptId: string | null = null;
  private lastZunoState = '';
  private lastZunoEmotion = '';
  private timeCycleNormalized = 0.14;
  private autoSaveTimer = 0;
  private debugTimer = 0;
  private fpsFrames = 0;
  private debugMode = false;
  private renderScale = 1;
  private frameBudgetTime = 0;
  private frameBudgetFrames = 0;

  // Input flags
  private readonly keys = new Set<string>();
  private activeLookPointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private ignoreNextPan = false;
  private rafId: number | null = null;
  private lastFrameTime = performance.now();
  private elapsed = 0;
  private disposed = false;
  private started = false;
  private readonly accountId?: string;
  private readonly onContextLost: (event: Event) => void;

  constructor(options: GardenEngineOptions) {
    this.container = options.container;
    this.accountId = options.accountId;
    this.onContextLost = (event) => {
      event.preventDefault();
      this.dispose();
      options.onContextLost?.();
    };
    const params = new URLSearchParams(window.location.search);
    const urlSeed = Number(params.get('seed'));
    this.seed = Number.isFinite(urlSeed) && urlSeed > 0 ? Math.floor(urlSeed) : DEFAULT_WORLD_SEED;
    this.debugMode = params.get('debug') === '1';

    const saved = readGardenSave(this.accountId);
    gardenStore.patch({ saveStatus: saved.status });
    const bootData = saved.data ?? createInitialSaveData(this.seed);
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
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityCfg.dpr[1]));
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);

    // Scene + Fog
    this.scene = new THREE.Scene();
    const initPal = TIME_PALETTES[this.settings.timeOfDay];
    this.fog = new THREE.FogExp2(initPal.fogColor, initPal.fogDensity * qualityCfg.fogScale);
    this.scene.fog = this.fog;

    // Camera (extended far clip for massive open world mountain vistas)
    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(54, aspect, 0.25, 480);

    // Lighting Rig: Hemisphere sky/ground bounce + subtle ambient + Key Sun + Cool Rim Fill
    this.hemiLight = new THREE.HemisphereLight(initPal.hemiSky, initPal.hemiGround, initPal.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight('#dcece8', initPal.ambientIntensity);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(initPal.sunColor, initPal.sunIntensity);
    this.sunLight.castShadow = qualityCfg.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(qualityCfg.shadowMapSize, qualityCfg.shadowMapSize);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 96;
    const frust = 32;
    this.sunLight.shadow.camera.left = -frust;
    this.sunLight.shadow.camera.right = frust;
    this.sunLight.shadow.camera.top = frust;
    this.sunLight.shadow.camera.bottom = -frust;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.125;
    this.sunLight.shadow.radius = 2.6;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(initPal.rimColor, initPal.rimIntensity);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);

    // Build World
    this.collision = new SpatialCircleGrid(4);
    this.skyWeather = createSkyAndWeather(qualityCfg.rainCount);
    this.chunks = createChunkManager(this.seed, CHUNK_VIEW_RADIUS[this.settings.quality]);
    this.water = createWaterAndWaterfall(this.seed);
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
    this.adventure = createAdventureWorld(this.seed);
    this.adventure.syncState(this.openedChestIds, this.runeSteps, this.homeDecor);
    this.islandWorld = createDinosaurIslandWorld(this.seed);
    this.islandWorld.syncState(this.islandDiscoveryIds, this.excavationSteps);
    this.ecosystem = createWildlifeEcosystem(this.seed);
    this.zuno.rig.applyCustomization(this.customization);

    this.scene.add(
      this.skyWeather.group,
      this.chunks.group,
      this.water.group,
      this.vegetation.group,
      this.landmarks.group,
      this.adventure.group,
      this.islandWorld.group,
      this.ecosystem.group,
      this.playerRig.group,
      this.zuno.rig.group,
      this.wildlife.group,
    );

    this.applyPaletteAndWeather();
    this.audio.configure(this.settings.muted, this.settings.volume);
    this.landmarks.setSecretGateOpen(this.secretUnlocked);
    this.syncStoreFull();

    if (this.debugMode) {
      (window as unknown as Record<string, unknown>).__GARDEN_DEBUG__ = {
        getStats: () => ({
          calls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          geometries: this.renderer.info.memory.geometries,
          textures: this.renderer.info.memory.textures,
          programs: this.renderer.info.programs?.length ?? 0,
          chunks: this.chunks.getLoadedChunkCount(),
          renderScale: this.renderScale,
          area: this.currentAreaId,
          frostLoaded: this.frostLoaded,
          monkeyLoaded: this.monkeyLoaded,
          quality: this.settings.quality,
          timeOfDay: this.settings.timeOfDay,
          weather: this.settings.weather,
          player: { x: this.px, y: this.py, z: this.pz, yaw: this.playerYaw },
          zuno: { x: this.zuno.x, y: this.zuno.y, z: this.zuno.z, state: this.zuno.state },
        }),
        setView: (px: number, pz: number, yaw: number, zx?: number, zz?: number, camDist = 9.8, camPitch = 0.42, camYawOffset = Math.PI, pyHint = 0) => {
          this.px = px;
          this.pz = pz;
          this.py = walkableHeightAt(px, pz, pyHint, this.seed);
          this.playerYaw = yaw;
          this.vx = this.vy = this.vz = 0;
          if (zx !== undefined && zz !== undefined) {
            this.zuno.x = zx;
            this.zuno.z = zz;
            this.zuno.y = walkableHeightAt(zx, zz, this.py, this.seed);
          }
          this.camTargetYaw = yaw + camYawOffset;
          this.camYaw = this.camTargetYaw;
          this.camTargetPitch = camPitch;
          this.camPitch = camPitch;
          this.camTargetDist = camDist;
          this.camDist = camDist;
          this.camPivot.set(this.px, this.py + 1.45, this.pz);
          this.chunks.update(this.px, this.pz, this.elapsed);
          this.currentAreaId = detectAreaAt(this.px, this.pz).id;
          this.currentSubregionName =
            this.currentAreaId === 'dinosaur_island'
              ? detectIslandSubregionAt(this.px, this.pz).name
              : this.currentAreaId === 'frostbound_island'
                ? detectFrostboundSubregionAt(this.px, this.pz).name
                : this.currentAreaId === 'monkey_paradise'
                  ? detectMonkeySubregionAt(this.px, this.pz).name
                  : null;
          this.syncStoreFull();
        },
        setQuality: (q: GameSettings['quality']) => this.updateSettings({ quality: q }),
        setTimeOfDay: (t: TimeOfDayPreset) => this.setTimeOfDay(t),
        setWeather: (w: WeatherKind) => this.setWeather(w),
        boardFerry: (toIsland: boolean) => this.crossFerry(toIsland),
        boardFrostFerry: (toFrost: boolean) => this.crossFrostFerry(toFrost),
        ensureFrostLoaded: async () => { await this.ensureFrostWorldLoaded(); return this.frostLoaded; },
        unloadFrost: () => this.unloadFrostWorld(),
        ensureMonkeyLoaded: async () => { await this.ensureMonkeyWorldLoaded(true); return this.monkeyLoaded; },
        unloadMonkey: () => this.unloadMonkeyWorld(),
        snapPhoto: () => this.snapWildlifePhoto(),
        getActiveWarning: () => this.frostWorld?.getActiveWarning() ?? this.ecosystem.getActiveWarning(),
      };
    }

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
    this.openedChestIds = new Set(data.openedChestIds);
    this.discoveredCaveIds = new Set(data.discoveredCaveIds);
    this.runeSteps = { ...INITIAL_RUNE_STEPS, ...data.runeSteps };
    this.puzzleSolved = data.puzzleSolved;
    this.visitedHome = data.visitedHome;
    this.parkourBestTimes = { ...data.parkourBestTimes };
    this.discoveredSpecies = new Set(data.discoveredSpecies);
    this.photographedSpecies = new Set(data.photographedSpecies);
    this.islandDiscoveryIds = new Set(data.islandDiscoveryIds ?? []);
    this.excavationSteps = { ...INITIAL_EXCAVATION_STEPS, ...(data.excavationSteps ?? {}) };
    this.islandPuzzleSolved = Boolean(data.islandPuzzleSolved);
    this.islandCaveFound = Boolean(data.islandCaveFound);
    this.visitedOverlook = Boolean(data.visitedOverlook);
    this.frostDiscoveryIds = new Set(data.frostDiscoveryIds ?? []);
    this.frostTreasureIds = new Set(data.frostTreasureIds ?? []);
    this.frostCavernFound = Boolean(data.frostCavernFound);
    this.visitedYetiPeak = Boolean(data.visitedYetiPeak);
    this.bananaStock = data.bananaStock ?? 0;
    this.papayaStock = data.papayaStock ?? 0;
    this.collectedFruitIds = new Set(data.collectedFruitIds ?? []);
    this.monkeyFedCount = data.monkeyFedCount ?? 0;
    this.monkeySanctuaryFound = Boolean(data.monkeySanctuaryFound);
    this.customization = { ...DEFAULT_CUSTOMIZATION, ...data.customization };
    this.homeDecor = new Set(data.homeDecor);
    this.activeParkour = null;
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
      this.adventure.syncState(this.openedChestIds, this.runeSteps, this.homeDecor);
      this.islandWorld.syncState(this.islandDiscoveryIds, this.excavationSteps);
      this.monkeyWorld?.syncState(this.collectedFruitIds);
      this.zuno.rig.applyCustomization(this.customization);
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
    } else if (code === 'KeyM') {
      const cur = gardenStore.getState().activePanel;
      gardenStore.patch({ activePanel: cur === 'map' ? 'none' : 'map' });
    } else if (code === 'KeyJ') {
      const cur = gardenStore.getState().activePanel;
      gardenStore.patch({ activePanel: cur === 'quests' ? 'none' : 'quests' });
    } else if (code === 'KeyC') {
      const cur = gardenStore.getState().activePanel;
      gardenStore.patch({ activePanel: cur === 'customize' ? 'none' : 'customize' });
    } else if (code === 'KeyT') {
      this.throwPlayBall();
    } else if (code === 'KeyL') {
      const cur = gardenStore.getState().activePanel;
      gardenStore.patch({ activePanel: cur === 'wildlife' ? 'none' : 'wildlife' });
    } else if (code === 'KeyP') {
      this.snapWildlifePhoto();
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
    this.started = true;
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
    const saved = readGardenSave(this.accountId);
    gardenStore.patch({ saveStatus: saved.status });
    if (!saved.data) return;
    this.started = true;
    this.applyBootData(saved.data, true);
    this.setMode('playing');
    this.syncStoreFull();
  }

  updateSettings(partial: Partial<GameSettings>): void {
    const previousQuality = this.settings.quality;
    this.settings = { ...this.settings, ...partial };
    const q = QUALITY_PRESETS[this.settings.quality];
    if (previousQuality !== this.settings.quality) {
      this.renderScale = 1;
      this.frameBudgetTime = this.frameBudgetFrames = 0;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr[1]));
      this.renderer.shadowMap.enabled = q.shadowsEnabled;
      this.sunLight.castShadow = q.shadowsEnabled;
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      this.sunLight.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      this.chunks.setViewRadius(CHUNK_VIEW_RADIUS[this.settings.quality]);
    }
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
      return;
    }

    if (this.nearbyPrompt.kind === 'cabin_log') {
      const note = DEVELOPER_CABIN_LORE.notes[this.cabinLoreIdx % DEVELOPER_CABIN_LORE.notes.length];
      this.cabinLoreIdx++;
      this.audio.playCollect(false);
      gardenStore.pushToast({
        title: DEVELOPER_CABIN_LORE.title,
        subtitle: note,
        tone: 'discovery',
      });
      return;
    }

    if (this.nearbyPrompt.kind === 'panda_home') {
      this.visitedHome = true;
      this.zuno.commandMode = 'sit';
      this.zuno.x = PANDA_HOME_POS.x;
      this.zuno.z = PANDA_HOME_POS.z;
      this.zuno.y = PANDA_HOME_POS.y;
      this.zuno.progress.happiness = Math.min(100, this.zuno.progress.happiness + 18);
      this.zuno.progress.bond = Math.min(100, this.zuno.progress.bond + 6);
      this.audio.playZuno('happy');
      gardenStore.pushToast({
        title: "Zuno's Cozy Home",
        subtitle: 'Zuno settles on the soft bed! Open Customize (C) to decorate.',
        tone: 'zuno',
      });
      this.syncStoreFull();
      this.persistProgress();
      return;
    }

    if (this.nearbyPrompt.kind === 'rune_pillar' && this.nearbyPrompt.targetId) {
      const id = this.nearbyPrompt.targetId;
      const nextStep = ((this.runeSteps[id] ?? 0) + 1) % 4;
      this.runeSteps[id] = nextStep;
      this.adventure.setRuneStep(id, nextStep);
      this.audio.playCollect(nextStep === 0);
      if (nextStep === 0) {
        this.zuno.celebrateCollectible(false);
      }
      if (!this.puzzleSolved && isRunePuzzleSolved(this.runeSteps)) {
        this.puzzleSolved = true;
        this.audio.playDiscovery();
        this.zuno.celebrateCollectible(true);
        this.wildlife.spawnBurst(-25.5, 2.2, -34.2, '#34d399');
        gardenStore.pushToast({
          title: 'Ancient Rune Puzzle Solved!',
          subtitle: 'The Sanctuary Vault chest is now unlocked!',
          tone: 'quest',
        });
      }
      this.syncStoreFull();
      this.persistProgress();
      return;
    }

    if (this.nearbyPrompt.kind === 'chest' && this.nearbyPrompt.targetId) {
      const chest = TREASURE_CHESTS.find((c) => c.id === this.nearbyPrompt!.targetId);
      if (!chest) return;
      if (chest.requiresPuzzle && !this.puzzleSolved) {
        gardenStore.pushToast({
          title: 'Vault Sealed',
          subtitle: 'Rotate all 3 Rune Pillars until they glow emerald!',
          tone: 'quest',
        });
        return;
      }
      if (!this.openedChestIds.has(chest.id)) {
        this.openedChestIds.add(chest.id);
        this.adventure.setChestOpened(chest.id);
        this.bambooStock += chest.rewardBamboo;
        this.zuno.progress.bond = Math.min(100, this.zuno.progress.bond + chest.rewardBond);
        this.zuno.progress.happiness = Math.min(100, this.zuno.progress.happiness + 18);
        this.zuno.celebrateCollectible(true);
        const cy = chest.yOffset ?? walkableHeightAt(chest.x, chest.z, 0, this.seed);
        this.wildlife.spawnBurst(chest.x, cy + 0.9, chest.z, chest.codingThemed ? '#22d3ee' : '#fde047');
        this.audio.playDiscovery();
        gardenStore.pushToast({
          title: `Treasure Opened: ${chest.label}`,
          subtitle: chest.rewardText,
          tone: 'achievement',
        });
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
        this.persistProgress();
      }
      return;
    }

    if (this.nearbyPrompt.kind === 'parkour_start' && this.nearbyPrompt.targetId) {
      const course = PARKOUR_COURSES.find((c) => c.id === this.nearbyPrompt!.targetId);
      if (!course) return;
      this.activeParkour = {
        course,
        elapsed: 0,
        checkpointIndex: 0,
        checkpointPos: { ...course.start },
      };
      this.audio.playCollect(false);
      gardenStore.pushToast({
        title: `Parkour Started: ${course.name}`,
        subtitle: `${course.difficulty} · Reach the golden finish crystal!`,
        tone: 'quest',
      });
      gardenStore.patch({
        activeParkour: {
          courseId: course.id,
          name: course.name,
          elapsed: 0,
          checkpoint: 0,
        },
      });
      return;
    }

    if (this.nearbyPrompt.kind === 'ferry_to_island') {
      this.crossFerry(true);
      return;
    }
    if (this.nearbyPrompt.kind === 'ferry_to_mainland') {
      this.crossFerry(false);
      return;
    }
    if (this.nearbyPrompt.kind === 'ferry_to_frostbound') {
      this.crossFrostFerry(true);
      return;
    }
    if (this.nearbyPrompt.kind === 'ferry_to_mainland_frost') {
      this.crossFrostFerry(false);
      return;
    }
    if (this.nearbyPrompt.kind === 'frost_sign') {
      gardenStore.pushToast({
        title: 'Frostbound Island — The Ice Age',
        subtitle: "Explore cozy igloos, Mammoth Valley, Crystal Caverns & Yeti's Peak!",
        tone: 'discovery',
      });
      return;
    }
    if (this.nearbyPrompt.kind === 'monkey_sign') {
      gardenStore.pushToast({
        title: 'Monkey Paradise',
        subtitle: 'Harvest bananas & papayas, cross the wooden bridges & offer bananas (E) to friendly monkeys!',
        tone: 'discovery',
      });
      return;
    }
    if (this.nearbyPrompt.kind === 'tropical_fruit' && this.nearbyPrompt.targetId) {
      this.collectTropicalFruit(this.nearbyPrompt.targetId);
      return;
    }
    if (this.nearbyPrompt.kind === 'monkey_offer') {
      if (this.bananaStock <= 0) {
        gardenStore.pushToast({
          title: 'Need a Banana',
          subtitle: 'Collect ripe bananas around Banana Grove to share with monkeys!',
          tone: 'quest',
        });
        return;
      }
      const target = this.monkeyWorld?.findNearestMonkeyForOffer(this.px, this.pz, 4.8);
      if (target && this.monkeyWorld?.offerBananaToMonkey(target)) {
        this.bananaStock = Math.max(0, this.bananaStock - 1);
        this.monkeyFedCount++;
        this.zuno.progress.bond = Math.min(100, this.zuno.progress.bond + 6);
        this.zuno.progress.happiness = Math.min(100, this.zuno.progress.happiness + 10);
        this.zuno.celebrateCollectible(true);
        this.audio.playMonkeyChatter('eat');
        gardenStore.pushToast({
          title: target.species === 'golden_langur' ? 'Golden Langur Accepts!' : 'Friendly Monkey Happy!',
          subtitle: 'Watch it peel and eat your banana! (+6 Zuno Bond)',
          tone: 'achievement',
        });
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
        this.persistProgress();
      }
      return;
    }
    if (this.nearbyPrompt.kind === 'frost_discovery' && this.nearbyPrompt.targetId) {
      const item = FROST_DISCOVERIES.find((d) => d.id === this.nearbyPrompt!.targetId);
      if (!item || this.frostDiscoveryIds.has(item.id)) return;
      this.frostDiscoveryIds.add(item.id);
      this.frostWorld?.setDiscoveryFound(item.id);
      this.zuno.progress.bond = Math.min(100, this.zuno.progress.bond + 6);
      this.bambooStock += 1;
      this.zuno.celebrateCollectible(true);
      this.audio.playFrostAmbience('chime');
      gardenStore.pushToast({
        title: `Logged: ${item.label}`,
        subtitle: item.description,
        tone: 'achievement',
      });
      this.evaluateGoalsAndAchievements();
      this.syncStoreFull();
      this.persistProgress();
      return;
    }
    if (this.nearbyPrompt.kind === 'frost_treasure' && this.nearbyPrompt.targetId) {
      const chest = FROST_TREASURES.find((t) => t.id === this.nearbyPrompt!.targetId);
      if (!chest || this.frostTreasureIds.has(chest.id)) return;
      this.frostTreasureIds.add(chest.id);
      this.frostWorld?.setTreasureOpened(chest.id);
      this.bambooStock += chest.rewardBamboo;
      this.zuno.progress.bond = Math.min(100, this.zuno.progress.bond + chest.rewardBond);
      this.zuno.celebrateCollectible(true);
      this.audio.playDiscovery();
      gardenStore.pushToast({
        title: `Ice Age Chest: ${chest.label}`,
        subtitle: chest.rewardText,
        tone: 'achievement',
      });
      this.evaluateGoalsAndAchievements();
      this.syncStoreFull();
      this.persistProgress();
      return;
    }
    if (this.nearbyPrompt.kind === 'island_sign') {
      gardenStore.pushToast({
        title: 'Dinosaur Island Sanctuary',
        subtitle: 'Observe peacefully — dinosaurs never harm you or Zuno!',
        tone: 'discovery',
      });
      return;
    }
    if (this.nearbyPrompt.kind === 'island_discovery' && this.nearbyPrompt.targetId) {
      const item = ISLAND_DISCOVERIES.find((d) => d.id === this.nearbyPrompt!.targetId);
      if (!item || this.islandDiscoveryIds.has(item.id)) return;
      this.islandDiscoveryIds.add(item.id);
      this.islandWorld.setDiscoveryFound(item.id);
      this.zuno.progress.bond = Math.min(100, this.zuno.progress.bond + 6);
      this.bambooStock += 1;
      this.zuno.celebrateCollectible(true);
      this.audio.playCollect(true);
      gardenStore.pushToast({
        title: `Logged: ${item.label}`,
        subtitle: item.description,
        tone: 'achievement',
      });
      this.evaluateGoalsAndAchievements();
      this.syncStoreFull();
      this.persistProgress();
      return;
    }
    if (this.nearbyPrompt.kind === 'excavation_pedestal' && this.nearbyPrompt.targetId) {
      const id = this.nearbyPrompt.targetId;
      const nextStep = ((this.excavationSteps[id] ?? 0) + 1) % 4;
      this.excavationSteps[id] = nextStep;
      this.islandWorld.setExcavationStep(id, nextStep);
      this.audio.playCollect(nextStep === 0);
      if (!this.islandPuzzleSolved && isExcavationPuzzleSolved(this.excavationSteps)) {
        this.islandPuzzleSolved = true;
        this.audio.playDiscovery();
        this.zuno.celebrateCollectible(true);
        gardenStore.pushToast({
          title: 'Fossil Canyon Puzzle Solved!',
          subtitle: 'Amber Fossil Home Display unlocked in Customize (C)!',
          tone: 'quest',
        });
      }
      this.evaluateGoalsAndAchievements();
      this.syncStoreFull();
      this.persistProgress();
    }
  }

  private ensureFrostWorldLoaded(force = false): Promise<boolean> {
    if (this.disposed) return Promise.resolve(false);
    if (this.frostWorld) return Promise.resolve(true);
    if (force) {
      this.frostLoadForce = true;
    }
    if (this.frostLoadPromise) {
      return this.frostLoadPromise;
    }

    this.frostLoading = true;
    const loadPromise = (async () => {
      try {
        const mod = await import('./frostboundIslandWorld');
        if (this.disposed) return false;
        if (this.frostWorld) return true;
        const dist = Math.hypot(
          this.px - FROSTBOUND_ISLAND_CENTER.x,
          this.pz - FROSTBOUND_ISLAND_CENTER.z,
        );
        if (!this.frostLoadForce && dist > 220) return false;
        const bundle = mod.createFrostboundIslandWorld(this.seed, this.settings.quality);
        if (this.disposed) {
          bundle.dispose();
          return false;
        }
        bundle.syncState(this.frostDiscoveryIds, this.frostTreasureIds);
        this.frostWorld = bundle;
        this.frostLoaded = true;
        this.frostAutoLoadRetryAfter = 0;
        this.scene.add(bundle.group);
        this.applyFrostAtmosphere();
        return true;
      } catch (err) {
        console.error('Failed to load Frostbound Island world:', err);
        this.frostAutoLoadRetryAfter = performance.now() + 5000;
        return false;
      } finally {
        this.frostLoading = false;
        this.frostLoadForce = false;
        this.frostLoadPromise = null;
      }
    })();

    this.frostLoadPromise = loadPromise;
    return loadPromise;
  }

  private unloadFrostWorld(): void {
    if (!this.frostWorld) return;
    this.scene.remove(this.frostWorld.group);
    this.frostWorld.dispose();
    this.frostWorld = null;
    this.frostLoaded = false;
  }

  private ensureMonkeyWorldLoaded(force = false): Promise<boolean> {
    if (this.disposed) return Promise.resolve(false);
    if (this.monkeyWorld) return Promise.resolve(true);
    if (force) {
      this.monkeyLoadForce = true;
    }
    if (this.monkeyLoadPromise) {
      return this.monkeyLoadPromise;
    }

    this.monkeyLoading = true;
    const loadPromise = (async () => {
      try {
        const mod = await import('./monkeyParadiseWorld');
        if (this.disposed) return false;
        if (this.monkeyWorld) return true;
        const dist = Math.hypot(
          this.px - MONKEY_PARADISE_CENTER.x,
          this.pz - MONKEY_PARADISE_CENTER.z,
        );
        if (!this.monkeyLoadForce && dist > 220) return false;
        const bundle = mod.createMonkeyParadiseWorld(this.seed, this.settings.quality);
        if (this.disposed) {
          bundle.dispose();
          return false;
        }
        bundle.syncState(this.collectedFruitIds);
        this.monkeyWorld = bundle;
        this.monkeyLoaded = true;
        this.monkeyAutoLoadRetryAfter = 0;
        this.scene.add(bundle.group);
        this.applyMonkeyAtmosphere();
        return true;
      } catch (err) {
        console.error('Failed to load Monkey Paradise world:', err);
        this.monkeyAutoLoadRetryAfter = performance.now() + 5000;
        return false;
      } finally {
        this.monkeyLoading = false;
        this.monkeyLoadForce = false;
        this.monkeyLoadPromise = null;
      }
    })();

    this.monkeyLoadPromise = loadPromise;
    return loadPromise;
  }

  private unloadMonkeyWorld(): void {
    if (!this.monkeyWorld) return;
    this.scene.remove(this.monkeyWorld.group);
    this.monkeyWorld.dispose();
    this.monkeyWorld = null;
    this.monkeyLoaded = false;
  }

  private applyMonkeyAtmosphere(): void {
    if (!this.monkeyWorld) return;
    const pal = TIME_PALETTES[this.settings.timeOfDay];
    const weather = WEATHER_CONFIGS[this.settings.weather];
    const quality = QUALITY_PRESETS[this.settings.quality];
    this.monkeyWorld.setQuality(this.settings.quality);
    this.monkeyWorld.applyAtmosphere(
      pal.fogColor,
      pal.fogDensity * weather.fogMultiplier * quality.fogScale,
      pal.lanternEmissive,
    );
  }

  private collectTropicalFruit(fruitId: string): void {
    if (this.collectedFruitIds.has(fruitId)) return;
    const def = TROPICAL_FRUIT_PICKUPS.find((f) => f.id === fruitId);
    if (!def) return;
    this.collectedFruitIds.add(fruitId);
    this.monkeyWorld?.markFruitCollected(fruitId);
    if (def.kind === 'banana') {
      this.bananaStock++;
    } else {
      this.papayaStock++;
    }
    this.wildlife.spawnBurst(def.x, groundHeightAt(def.x, def.z, this.seed) + 1.0, def.z, def.kind === 'banana' ? '#facc15' : '#fb923c');
    this.audio.playCollect(false);
    this.zuno.celebrateCollectible(false);
    gardenStore.pushToast({
      title: `Collected ${def.label}!`,
      subtitle:
        def.kind === 'banana'
          ? 'Offer it to a friendly monkey with E!'
          : 'Sweet tropical papaya added to your harvest!',
      tone: 'collect',
    });
    this.evaluateGoalsAndAchievements();
    this.syncStoreFull();
    this.persistProgress();
  }

  private applyFrostAtmosphere(): void {
    if (!this.frostWorld) return;
    const pal = TIME_PALETTES[this.settings.timeOfDay];
    const weather = WEATHER_CONFIGS[this.settings.weather];
    const quality = QUALITY_PRESETS[this.settings.quality];
    const auroraStrength =
      this.settings.timeOfDay === 'night'
        ? 1.0
        : this.settings.timeOfDay === 'sunset'
          ? 0.45
          : 0.0;
    const cosEl = Math.cos(pal.sunElevation);
    const sunDir = new THREE.Vector3(
      Math.cos(pal.sunAzimuth) * cosEl,
      Math.sin(pal.sunElevation),
      Math.sin(pal.sunAzimuth) * cosEl,
    ).normalize();
    this.frostWorld.setQuality(this.settings.quality);
    this.frostWorld.applyAtmosphere(
      auroraStrength,
      pal.fogColor,
      pal.fogDensity * weather.fogMultiplier * quality.fogScale,
      sunDir,
    );
  }

  crossFrostFerry(toFrost: boolean): void {
    if (this.travelInProgress || this.ferryTimeoutId !== null || this.disposed) return;
    this.travelInProgress = true;
    const token = ++this.travelToken;
    this.audio.playDinosaurAmbience('ferry');
    gardenStore.patch({
      ferryTransition: {
        active: true,
        label: toFrost ? 'Sailing to Frostbound Island…' : 'Returning to Grand Flower Valley…',
      },
    });
    const loadPromise = toFrost ? this.ensureFrostWorldLoaded(true) : Promise.resolve(true);
    this.ferryTimeoutId = window.setTimeout(async () => {
      this.ferryTimeoutId = null;
      try {
        const loaded = await loadPromise;
        if (this.disposed || token !== this.travelToken) return;
        if (toFrost && (!loaded || !this.frostWorld)) {
          gardenStore.pushToast({
            title: 'Frostbound Island Failed to Load',
            subtitle: 'Please try boarding the ferry again.',
            tone: 'quest',
          });
          return;
        }
        const landing = toFrost ? FROST_LANDMARKS.islandLanding : FROST_LANDMARKS.mainlandLanding;
        this.px = landing.x;
        this.pz = landing.z;
        this.py = walkableHeightAt(this.px, this.pz, 0, this.seed);
        this.vx = this.vy = this.vz = 0;
        this.playerYaw = toFrost ? 0 : Math.PI;
        this.camTargetYaw = this.playerYaw + Math.PI;
        this.camYaw = this.camTargetYaw;
        this.zuno.commandMode = 'follow';
        this.zuno.x = this.px + (toFrost ? -1.8 : 1.8);
        this.zuno.z = this.pz + (toFrost ? 1.4 : -1.4);
        this.zuno.y = walkableHeightAt(this.zuno.x, this.zuno.z, this.py, this.seed);
        this.chunks.update(this.px, this.pz, this.elapsed);
        this.camPivot.set(this.px, this.py + 1.45, this.pz);
        const area = detectAreaAt(this.px, this.pz);
        this.currentAreaId = area.id;
        this.currentSubregionName = toFrost ? detectFrostboundSubregionAt(this.px, this.pz).name : null;

        if (!toFrost) {
          this.unloadFrostWorld();
        }

        if (toFrost && !this.discoveredAreas.has('frostbound_island')) {
          this.discoveredAreas.add('frostbound_island');
          this.audio.playDiscovery();
          this.zuno.celebrateCollectible(true);
          gardenStore.pushToast({
            title: 'Welcome to Frostbound Island!',
            subtitle: "Zuno's Frost Knit Scarf & Fast Travel unlocked!",
            tone: 'discovery',
          });
        } else {
          gardenStore.pushToast({
            title: toFrost ? 'Arrived: Frosthaven Village' : 'Returned: Southern Coast',
            subtitle: 'Zuno steps safely ashore right beside you!',
            tone: 'discovery',
          });
        }
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
        this.persistProgress();
      } catch (err) {
        console.error('Frostbound ferry transition failed:', err);
        if (!this.disposed && token === this.travelToken) {
          gardenStore.pushToast({
            title: 'Ferry Crossing Failed',
            subtitle: 'Please try boarding the ferry again.',
            tone: 'quest',
          });
        }
      } finally {
        if (token === this.travelToken) {
          this.travelInProgress = false;
          if (!this.disposed) {
            gardenStore.patch({ ferryTransition: null });
          }
        }
      }
    }, 650);
  }

  crossFerry(toIsland: boolean): void {
    if (this.travelInProgress || this.ferryTimeoutId !== null || this.disposed) return;
    this.travelInProgress = true;
    const token = ++this.travelToken;
    this.audio.playDinosaurAmbience('ferry');
    gardenStore.patch({
      ferryTransition: {
        active: true,
        label: toIsland ? 'Sailing to Dinosaur Island…' : 'Returning to Ancient Wilderness…',
      },
    });
    this.ferryTimeoutId = window.setTimeout(() => {
      this.ferryTimeoutId = null;
      try {
        if (this.disposed || token !== this.travelToken) return;
        const landing = toIsland ? ISLAND_LANDMARKS.islandLanding : ISLAND_LANDMARKS.mainlandLanding;
        this.px = landing.x;
        this.pz = landing.z;
        this.py = walkableHeightAt(this.px, this.pz, 0, this.seed);
        this.vx = this.vy = this.vz = 0;
        this.playerYaw = toIsland
          ? Math.atan2(-196 - this.px, -138 - this.pz)
          : Math.atan2(-72 - this.px, -84 - this.pz);
        this.camTargetYaw = this.playerYaw + Math.PI;
        this.camYaw = this.camTargetYaw;
        this.zuno.commandMode = 'follow';
        this.zuno.x = this.px + (toIsland ? -1.8 : 1.8);
        this.zuno.z = this.pz + 1.6;
        this.zuno.y = walkableHeightAt(this.zuno.x, this.zuno.z, this.py, this.seed);
        this.chunks.update(this.px, this.pz, this.elapsed);
        this.camPivot.set(this.px, this.py + 1.45, this.pz);
        const area = detectAreaAt(this.px, this.pz);
        this.currentAreaId = area.id;
        this.currentSubregionName = toIsland ? detectIslandSubregionAt(this.px, this.pz).name : null;

        if (toIsland && !this.discoveredAreas.has('dinosaur_island')) {
          this.discoveredAreas.add('dinosaur_island');
          this.audio.playDiscovery();
          this.zuno.celebrateCollectible(true);
          gardenStore.pushToast({
            title: 'Welcome to Dinosaur Island!',
            subtitle: 'Amber Explorer Scarf & Fast Travel unlocked!',
            tone: 'discovery',
          });
        } else {
          gardenStore.pushToast({
            title: toIsland ? 'Arrived: Amber Cove' : 'Returned: Mainland Coast',
            subtitle: 'Zuno steps safely ashore right beside you!',
            tone: 'discovery',
          });
        }
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
        this.persistProgress();
      } catch (err) {
        console.error('Ferry transition failed:', err);
        if (!this.disposed && token === this.travelToken) {
          gardenStore.pushToast({
            title: 'Ferry Crossing Failed',
            subtitle: 'Please try boarding the ferry again.',
            tone: 'quest',
          });
        }
      } finally {
        if (token === this.travelToken) {
          this.travelInProgress = false;
          if (!this.disposed) {
            gardenStore.patch({ ferryTransition: null });
          }
        }
      }
    }, 650);
  }

  throwPlayBall(): void {
    const dirX = Math.sin(this.playerYaw);
    const dirZ = Math.cos(this.playerYaw);
    this.ballState = {
      active: true,
      x: this.px + dirX * 1.1,
      y: this.py + 1.2,
      z: this.pz + dirZ * 1.1,
      vx: dirX * 9.5,
      vy: 5.5,
      vz: dirZ * 9.5,
      timer: 5.5,
    };
    this.adventure.ballMesh.visible = true;
    this.zuno.brain.triggerInteraction('play', this.bambooStock > 0);
    this.zuno.progress.playCount++;
    this.zuno.progress.bond = Math.min(100, this.zuno.progress.bond + 4);
    this.zuno.progress.happiness = Math.min(100, this.zuno.progress.happiness + 8);
    this.audio.playZuno('play');
    gardenStore.pushToast({
      title: 'Ball Thrown!',
      subtitle: 'Zuno bounds happily after the toy!',
      tone: 'zuno',
    });
  }

  setCustomization(partial: Partial<ZunoCustomization>): void {
    this.customization = { ...this.customization, ...partial };
    this.zuno.rig.applyCustomization(this.customization);
    gardenStore.patch({ customization: { ...this.customization } });
    this.persistProgress();
  }

  toggleHomeDecor(id: HomeDecorId): void {
    if (this.homeDecor.has(id)) this.homeDecor.delete(id);
    else this.homeDecor.add(id);
    this.adventure.setHomeDecor(this.homeDecor);
    gardenStore.patch({ homeDecor: Array.from(this.homeDecor) });
    this.persistProgress();
  }

  fastTravelToRegion(areaId: GardenAreaId): void {
    if (this.travelInProgress || this.ferryTimeoutId !== null || this.disposed) return;
    const target = AREA_BY_ID[areaId];
    if (!target) return;
    if (!this.discoveredAreas.has(areaId) && areaId !== 'entrance') {
      gardenStore.pushToast({
        title: 'Unexplored Region',
        subtitle:
          areaId === 'dinosaur_island'
            ? 'Board the ferry on the west coast past Ancient Wilderness first!'
            : areaId === 'frostbound_island'
              ? 'Head south past Grand Flower Valley and take the ferry to Frosthaven Village first!'
              : `Explore toward ${target.name} on foot first to unlock fast travel!`,
        tone: 'quest',
      });
      return;
    }
    if (areaId === 'frostbound_island' && !this.frostWorld) {
      this.travelInProgress = true;
      const token = ++this.travelToken;
      gardenStore.patch({
        activePanel: 'none',
        ferryTransition: { active: true, label: 'Traveling to Frostbound Island…' },
      });
      void this.ensureFrostWorldLoaded(true)
        .then((loaded) => {
          if (this.disposed || token !== this.travelToken) return;
          if (!loaded || !this.frostWorld) {
            gardenStore.pushToast({
              title: 'Frostbound Island Failed to Load',
              subtitle: 'Please try fast traveling again.',
              tone: 'quest',
            });
            return;
          }
          this.completeFastTravel(areaId, target);
        })
        .catch((err) => {
          console.error('Frostbound fast travel failed:', err);
          if (!this.disposed && token === this.travelToken) {
            gardenStore.pushToast({
              title: 'Fast Travel Failed',
              subtitle: 'Please try again.',
              tone: 'quest',
            });
          }
        })
        .finally(() => {
          if (token === this.travelToken) {
            this.travelInProgress = false;
            if (!this.disposed) {
              gardenStore.patch({ ferryTransition: null });
            }
          }
        });
      return;
    }
    if (areaId === 'monkey_paradise' && !this.monkeyWorld) {
      this.travelInProgress = true;
      const token = ++this.travelToken;
      gardenStore.patch({
        activePanel: 'none',
        ferryTransition: { active: true, label: 'Traveling to Monkey Paradise…' },
      });
      void this.ensureMonkeyWorldLoaded(true)
        .then((loaded) => {
          if (this.disposed || token !== this.travelToken) return;
          if (!loaded || !this.monkeyWorld) {
            gardenStore.pushToast({
              title: 'Monkey Paradise Failed to Load',
              subtitle: 'Please try fast traveling again.',
              tone: 'quest',
            });
            return;
          }
          this.completeFastTravel(areaId, target);
        })
        .catch((err) => {
          console.error('Monkey Paradise fast travel failed:', err);
          if (!this.disposed && token === this.travelToken) {
            gardenStore.pushToast({
              title: 'Fast Travel Failed',
              subtitle: 'Please try again.',
              tone: 'quest',
            });
          }
        })
        .finally(() => {
          if (token === this.travelToken) {
            this.travelInProgress = false;
            if (!this.disposed) {
              gardenStore.patch({ ferryTransition: null });
            }
          }
        });
      return;
    }
    this.completeFastTravel(areaId, target);
  }

  private completeFastTravel(areaId: GardenAreaId, target: (typeof AREA_BY_ID)[GardenAreaId]): void {
    // Use explicit safe landing point on islands rather than blind region center
    const safePt =
      areaId === 'dinosaur_island'
        ? ISLAND_LANDMARKS.islandLanding
        : areaId === 'frostbound_island'
          ? FROST_LANDMARKS.islandLanding
          : areaId === 'monkey_paradise'
            ? { x: MONKEY_LANDMARKS.entranceArch.x + 6, z: MONKEY_LANDMARKS.entranceArch.z }
            : target.center;
    this.px = safePt.x;
    this.pz = safePt.z;
    this.py = walkableHeightAt(this.px, this.pz, 0, this.seed);
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.zuno.x = this.px + (areaId === 'dinosaur_island' ? -1.8 : 2.4);
    this.zuno.z = this.pz + 1.8;
    this.zuno.y = walkableHeightAt(this.zuno.x, this.zuno.z, this.py, this.seed);
    this.chunks.update(this.px, this.pz);
    this.camPivot.set(this.px, this.py + 1.45, this.pz);
    this.currentAreaId = areaId;
    this.currentSubregionName =
      areaId === 'dinosaur_island'
        ? detectIslandSubregionAt(this.px, this.pz).name
        : areaId === 'frostbound_island'
          ? detectFrostboundSubregionAt(this.px, this.pz).name
          : areaId === 'monkey_paradise'
            ? detectMonkeySubregionAt(this.px, this.pz).name
            : null;
    if (areaId !== 'frostbound_island' && Math.hypot(this.px - FROSTBOUND_ISLAND_CENTER.x, this.pz - FROSTBOUND_ISLAND_CENTER.z) > 215) {
      this.unloadFrostWorld();
    }
    if (areaId !== 'monkey_paradise' && Math.hypot(this.px - MONKEY_PARADISE_CENTER.x, this.pz - MONKEY_PARADISE_CENTER.z) > 205) {
      this.unloadMonkeyWorld();
    }
    this.audio.playDiscovery();
    gardenStore.patch({ activePanel: 'none' });
    gardenStore.pushToast({
      title: `Arrived: ${target.name}`,
      subtitle: 'Zuno bounds right beside you!',
      tone: 'discovery',
    });
    this.syncStoreFull();
    this.persistProgress();
  }

  snapWildlifePhoto(): void {
    // Check eager ecosystem, lazy Frostbound Island, and lazy Monkey Paradise wildlife
    const candidates = [
      this.ecosystem.findNearestSpecies(this.px, this.pz),
      this.frostWorld?.findNearestSpecies(this.px, this.pz) ?? null,
      this.monkeyWorld?.findNearestSpecies(this.px, this.pz) ?? null,
    ].filter((c): c is NonNullable<typeof c> => c !== null);
    candidates.sort((a, b) => a.dist - b.dist);
    const near = candidates[0] ?? null;
    if (!near) {
      gardenStore.pushToast({
        title: 'No Wildlife Nearby',
        subtitle: 'Explore Flower Valley, Savannah, Dinosaur Island, Frostbound Island, or Monkey Paradise!',
        tone: 'discovery',
      });
      return;
    }
    const info = SPECIES_CATALOG[near.species];
    const isNew = !this.photographedSpecies.has(near.species);
    this.photographedSpecies.add(near.species);
    this.discoveredSpecies.add(near.species);
    if (isNew) {
      this.zuno.progress.bond = Math.min(100, this.zuno.progress.bond + 10);
      this.bambooStock += 1;
      this.zuno.celebrateCollectible(true);
      this.audio.playCollect(true);
    } else {
      this.audio.playCollect(false);
    }
    gardenStore.pushToast({
      title: isNew ? `Photo Challenge: ${info.name}!` : `Captured ${info.name}!`,
      subtitle: isNew ? '+10 Zuno Bond & +1 Bamboo · Saved to Wildlife Journal!' : info.temperament,
      tone: 'achievement',
    });
    this.evaluateGoalsAndAchievements();
    this.syncStoreFull();
    this.persistProgress();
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
    this.water.applyPalette(pal, weather.fogMultiplier, quality.fogScale);
    this.vegetation.applyPalette(pal, weather.fogMultiplier, quality.fogScale);
    this.landmarks.setLanternEmissive(pal.lanternEmissive);
    this.wildlife.setFireflyOpacity(pal.fireflyOpacity);

    this.fog.color.set(pal.fogColor);
    this.fog.density = pal.fogDensity * weather.fogMultiplier * quality.fogScale;
    this.applyFrostAtmosphere();
    this.applyMonkeyAtmosphere();
    this.hemiLight.color.set(pal.hemiSky);
    this.hemiLight.groundColor.set(pal.hemiGround);
    this.hemiLight.intensity = pal.hemiIntensity;
    this.ambientLight.intensity = pal.ambientIntensity;
    this.sunLight.color.set(pal.sunColor);
    this.sunLight.intensity = pal.sunIntensity * weather.sunMultiplier;
    this.rimLight.color.set(pal.rimColor);
    this.rimLight.intensity = pal.rimIntensity * (weather.sunMultiplier * 0.6 + 0.4);
    this.renderer.toneMappingExposure = pal.exposure;
  }

  private evaluateGoalsAndAchievements(): void {
    const quests = evaluateQuests({
      collectedIds: this.collectedIds,
      discoveredAreas: this.discoveredAreas,
      zunoFeedCount: this.zuno.progress.feedCount,
      secretUnlocked: this.secretUnlocked,
      discoveredSpecies: this.discoveredSpecies,
      photographedSpecies: this.photographedSpecies,
      islandDiscoveryIds: this.islandDiscoveryIds,
      islandCaveFound: this.islandCaveFound,
      islandPuzzleSolved: this.islandPuzzleSolved,
      frostDiscoveryIds: this.frostDiscoveryIds,
      frostTreasureIds: this.frostTreasureIds,
      frostCavernFound: this.frostCavernFound,
      collectedFruitCount: this.collectedFruitIds.size,
      monkeyFedCount: this.monkeyFedCount,
      monkeySanctuaryFound: this.monkeySanctuaryFound,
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
      discoveredSpecies: this.discoveredSpecies,
      islandDiscoveryIds: this.islandDiscoveryIds,
      islandCaveFound: this.islandCaveFound,
      islandPuzzleSolved: this.islandPuzzleSolved,
      frostDiscoveryIds: this.frostDiscoveryIds,
      monkeySanctuaryFound: this.monkeySanctuaryFound,
      monkeyFedCount: this.monkeyFedCount,
      collectedFruitCount: this.collectedFruitIds.size,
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
      discoveredSpecies: this.discoveredSpecies,
      photographedSpecies: this.photographedSpecies,
      islandDiscoveryIds: this.islandDiscoveryIds,
      islandCaveFound: this.islandCaveFound,
      islandPuzzleSolved: this.islandPuzzleSolved,
      frostDiscoveryIds: this.frostDiscoveryIds,
      frostTreasureIds: this.frostTreasureIds,
      frostCavernFound: this.frostCavernFound,
      collectedFruitCount: this.collectedFruitIds.size,
      monkeyFedCount: this.monkeyFedCount,
      monkeySanctuaryFound: this.monkeySanctuaryFound,
    });
    gardenStore.patch({
      currentAreaId: this.currentAreaId,
      currentAreaName: area.name,
      currentAreaSubtitle: area.subtitle,
      currentSubregionName: this.currentSubregionName,
      collectedCounts: countCollectedByKind(this.collectedIds),
      bambooStock: this.bambooStock,
      bananaStock: this.bananaStock,
      papayaStock: this.papayaStock,
      collectedFruitIds: Array.from(this.collectedFruitIds),
      monkeyFedCount: this.monkeyFedCount,
      monkeySanctuaryFound: this.monkeySanctuaryFound,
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
      openedChestIds: Array.from(this.openedChestIds),
      discoveredCaveIds: Array.from(this.discoveredCaveIds),
      runeSteps: { ...this.runeSteps },
      puzzleSolved: this.puzzleSolved,
      visitedHome: this.visitedHome,
      parkourBestTimes: { ...this.parkourBestTimes },
      customization: { ...this.customization },
      homeDecor: Array.from(this.homeDecor),
      discoveredSpecies: Array.from(this.discoveredSpecies),
      photographedSpecies: Array.from(this.photographedSpecies),
      islandDiscoveryIds: Array.from(this.islandDiscoveryIds),
      excavationSteps: { ...this.excavationSteps },
      islandPuzzleSolved: this.islandPuzzleSolved,
      islandCaveFound: this.islandCaveFound,
      visitedOverlook: this.visitedOverlook,
      frostDiscoveryIds: Array.from(this.frostDiscoveryIds),
      frostTreasureIds: Array.from(this.frostTreasureIds),
      frostCavernFound: this.frostCavernFound,
      visitedYetiPeak: this.visitedYetiPeak,
      mapCoords: { px: this.px, pz: this.pz, zx: this.zuno.x, zz: this.zuno.z },
    });
  }

  private persistProgress(): void {
    if (!this.started) return;
    const saved = saveGardenProgress({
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
      openedChestIds: Array.from(this.openedChestIds),
      discoveredCaveIds: Array.from(this.discoveredCaveIds),
      runeSteps: { ...this.runeSteps },
      puzzleSolved: this.puzzleSolved,
      visitedHome: this.visitedHome,
      parkourBestTimes: { ...this.parkourBestTimes },
      customization: { ...this.customization },
      homeDecor: Array.from(this.homeDecor),
      discoveredSpecies: Array.from(this.discoveredSpecies),
      photographedSpecies: Array.from(this.photographedSpecies),
      islandDiscoveryIds: Array.from(this.islandDiscoveryIds),
      excavationSteps: { ...this.excavationSteps },
      islandPuzzleSolved: this.islandPuzzleSolved,
      islandCaveFound: this.islandCaveFound,
      visitedOverlook: this.visitedOverlook,
      frostDiscoveryIds: Array.from(this.frostDiscoveryIds),
      frostTreasureIds: Array.from(this.frostTreasureIds),
      frostCavernFound: this.frostCavernFound,
      visitedYetiPeak: this.visitedYetiPeak,
      bananaStock: this.bananaStock,
      papayaStock: this.papayaStock,
      collectedFruitIds: Array.from(this.collectedFruitIds),
      monkeyFedCount: this.monkeyFedCount,
      monkeySanctuaryFound: this.monkeySanctuaryFound,
      settings: { ...this.settings },
      updatedAt: new Date().toISOString(),
    }, this.accountId);
    const { saveFailed, saveStatus } = gardenStore.getState();
    if (saveFailed === saved || (saved && saveStatus !== 'saved')) {
      gardenStore.patch({ saveFailed: !saved, ...(saved ? { saveStatus: 'saved' } : {}) });
    }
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
      this.stepPlayBall(dt);
      this.stepParkour(dt);
      areaJustChanged = this.checkAreaAndCollectibles();
      this.updateNearbyPrompt();
      this.autoSaveTimer += dt;
      if (this.autoSaveTimer > 6.5) {
        this.autoSaveTimer = 0;
        this.persistProgress();
      }
      this.mapSyncTimer += dt;
      if (this.mapSyncTimer > 0.25) {
        this.mapSyncTimer = 0;
        gardenStore.patch({
          mapCoords: { px: this.px, pz: this.pz, zx: this.zuno.x, zz: this.zuno.z },
          ...(this.activeParkour
            ? {
                activeParkour: {
                  courseId: this.activeParkour.course.id,
                  name: this.activeParkour.course.name,
                  elapsed: this.activeParkour.elapsed,
                  checkpoint: this.activeParkour.checkpointIndex,
                },
              }
            : {}),
        });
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

    // Keep shadow frustum texel-snapped around player to eliminate shadow shimmer & acne
    const pal = TIME_PALETTES[this.settings.timeOfDay];
    const cosEl = Math.cos(pal.sunElevation);
    const sunDirX = Math.cos(pal.sunAzimuth) * cosEl;
    const sunDirY = Math.sin(pal.sunElevation);
    const sunDirZ = Math.sin(pal.sunAzimuth) * cosEl;
    const snap = 64 / Math.max(256, this.sunLight.shadow.mapSize.x);
    const tx = Math.round(this.px / snap) * snap;
    const tz = Math.round(this.pz / snap) * snap;
    this.sunLight.target.position.set(tx, this.py, tz);
    this.sunLight.position.set(tx + sunDirX * 42, this.py + sunDirY * 42, tz + sunDirZ * 42);
    this.rimLight.position.set(this.px - sunDirX * 28, this.py + 16, this.pz - sunDirZ * 28);

    const weatherCfg = WEATHER_CONFIGS[this.settings.weather];
    this.chunks.update(this.px, this.pz, this.elapsed);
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
    this.adventure.update(dt, this.elapsed);
    this.islandWorld.update(dt, this.elapsed);
    this.ecosystem.update(dt, this.elapsed, this.px, this.pz);
    this.wildlife.update(dt, this.elapsed);

    // Lazy-load / unload Frostbound Island 3D bundle based on distance with 40m hysteresis
    const distToFrost = Math.hypot(this.px - FROSTBOUND_ISLAND_CENTER.x, this.pz - FROSTBOUND_ISLAND_CENTER.z);
    if (
      distToFrost < 175 &&
      !this.frostWorld &&
      !this.frostLoading &&
      performance.now() >= this.frostAutoLoadRetryAfter
    ) {
      void this.ensureFrostWorldLoaded();
    } else if (distToFrost > 215 && this.frostWorld && !this.travelInProgress) {
      this.unloadFrostWorld();
    }
    if (this.frostWorld) {
      this.frostWorld.update(dt, this.elapsed, this.px, this.pz);
      if (this.mode === 'playing' && Math.hypot(this.vx, this.vz) > 0.8 && this.grounded) {
        this.frostWorld.stampFootprint(this.px, this.py, this.pz, this.playerYaw);
      }
    }

    // Lazy-load / unload Monkey Paradise 3D bundle based on distance with 40m hysteresis
    const distToMonkey = Math.hypot(
      this.px - MONKEY_PARADISE_CENTER.x,
      this.pz - MONKEY_PARADISE_CENTER.z,
    );
    if (
      distToMonkey < 175 &&
      !this.monkeyWorld &&
      !this.monkeyLoading &&
      performance.now() >= this.monkeyAutoLoadRetryAfter
    ) {
      void this.ensureMonkeyWorldLoaded();
    } else if (distToMonkey > 205 && this.monkeyWorld && !this.travelInProgress) {
      this.unloadMonkeyWorld();
    }
    if (this.monkeyWorld) {
      this.monkeyWorld.update(
        dt,
        this.elapsed,
        this.px,
        this.pz,
        Math.hypot(this.vx, this.vz),
        this.isSprinting(),
        this.bananaStock > 0,
        this.zuno.x,
        this.zuno.z,
      );
    }

    // Check species-aware territorial warning (Lion, T. rex & Smilodon) + Zuno reaction
    if (this.mode === 'playing') {
      const activeWarn = this.frostWorld?.getActiveWarning() ?? this.ecosystem.getActiveWarning();
      const warnSpecies = activeWarn?.species ?? null;
      const lionWarn = this.ecosystem.hasLionWarning();
      if (warnSpecies !== this.lastWarningSpecies || lionWarn !== this.lastLionWarning) {
        this.lastWarningSpecies = warnSpecies;
        this.lastLionWarning = lionWarn;
        gardenStore.patch({ lionWarning: lionWarn, wildlifeWarning: activeWarn });
        if (activeWarn) {
          this.zuno.commandMode = 'follow';
          this.zuno.brain.setEmotion('surprised', 3.5);
          if (isPrehistoricSpecies(activeWarn.species)) {
            this.audio.playDinosaurAmbience('warning');
          } else if (isIceAgeSpecies(activeWarn.species)) {
            this.audio.playFrostAmbience('warning');
          } else {
            this.audio.playZuno('sleepy');
          }
          gardenStore.pushToast({
            title: activeWarn.title,
            subtitle: activeWarn.subtitle,
            tone: 'quest',
          });
        }
      }
      // Subtle ambient sauropod hum when peacefully overlooking Sauropod Valley
      if (
        this.currentAreaId === 'dinosaur_island' &&
        Math.hypot(this.px + 196, this.pz + 138) < 28 &&
        this.elapsed - this.lastSauropodAmbienceAt > 24
      ) {
        this.lastSauropodAmbienceAt = this.elapsed;
        this.audio.playDinosaurAmbience('sauropod');
      }
      // Automatic wildlife discovery across BOTH mainland/dino ecosystem and lazy Frostbound wildlife
      const allActiveAgents = this.frostWorld
        ? [...this.ecosystem.agents, ...this.frostWorld.agents]
        : this.ecosystem.agents;
      for (const ag of allActiveAgents) {
        const sp = ag.def.species;
        if (this.discoveredSpecies.has(sp)) continue;
        const info = SPECIES_CATALOG[sp];
        if (Math.hypot(this.px - ag.x, this.pz - ag.z) <= info.discoverDist) {
          this.discoveredSpecies.add(sp);
          this.zuno.celebrateCollectible(sp === 'deer' || sp === 'brachiosaurus' || sp === 'woolly_mammoth' || sp === 'yeti');
          if (sp === 'yeti') {
            this.audio.playFrostAmbience('yeti');
          } else if (isIceAgeSpecies(sp)) {
            this.audio.playFrostAmbience('chime');
          } else {
            this.audio.playDiscovery();
          }
          gardenStore.pushToast({
            title: `Wildlife Discovered: ${info.emoji} ${info.name}`,
            subtitle: 'Press P to snap a photo or L to open the Wildlife Journal!',
            tone: 'discovery',
          });
          this.evaluateGoalsAndAchievements();
          this.syncStoreFull();
          this.persistProgress();
          break;
        }
      }
      // Auto-discover Monkey Paradise primates when exploring near the troop
      if (this.monkeyWorld) {
        for (const ag of this.monkeyWorld.agents) {
          if (this.discoveredSpecies.has(ag.species)) continue;
          const info = SPECIES_CATALOG[ag.species];
          if (Math.hypot(this.px - ag.x, this.pz - ag.z) <= info.discoverDist) {
            this.discoveredSpecies.add(ag.species);
            this.zuno.celebrateCollectible(true);
            this.audio.playMonkeyChatter(isMonkeySpecies(ag.species) ? 'happy' : 'sanctuary');
            gardenStore.pushToast({
              title: `Wildlife Discovered: ${info.emoji} ${info.name}`,
              subtitle: 'Press P to photograph or E with a banana to offer a treat!',
              tone: 'discovery',
            });
            this.evaluateGoalsAndAchievements();
            this.syncStoreFull();
            this.persistProgress();
            break;
          }
        }
      }
    }

    this.renderer.render(this.scene, this.camera);

    // Use real frame time, not the simulation's clamped delta. Ignore hidden tabs
    // and resume spikes so a background tab does not permanently lower quality.
    if (!document.hidden && rawDt > 0 && rawDt < 0.5) {
      this.frameBudgetTime += rawDt;
      this.frameBudgetFrames++;
      if (this.frameBudgetTime >= 3) {
        const fps = this.frameBudgetFrames / this.frameBudgetTime;
        const scale = nextRenderScale(this.renderScale, fps);
        if (scale !== this.renderScale) {
          this.renderScale = scale;
          const cap = QUALITY_PRESETS[this.settings.quality].dpr[1];
          this.renderer.setPixelRatio(Math.max(0.6, Math.min(window.devicePixelRatio || 1, cap) * scale));
        }
        this.frameBudgetTime = this.frameBudgetFrames = 0;
      }
    } else {
      this.frameBudgetTime = this.frameBudgetFrames = 0;
    }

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

    // Horizontal swept collision + igloo doorway walls + world bounds
    const resolved = this.collision.resolveMove(this.px, this.pz, this.vx * dt, this.vz * dt, 0.45);
    const iglooSafe = resolveIglooWallCollision(resolved.x, resolved.z, 0.42);
    const bounded = clampToWorldBounds(iglooSafe.x, iglooSafe.z);
    this.px = bounded.x;
    this.pz = bounded.z;

    // Gentle safe-shore recovery if wading out into deep Frostbound icy strait (keep bridge safe!)
    if (
      Math.hypot(this.px - FROSTBOUND_ISLAND_CENTER.x, this.pz - FROSTBOUND_ISLAND_CENTER.z) < 98 &&
      sampleFrostboundBridgeHeight(this.px, this.pz) === null &&
      sampleFrostboundSeaMask(this.px, this.pz, this.seed) > 0.25 &&
      groundHeightAt(this.px, this.pz, this.seed) < WATER_LEVEL - 1.25
    ) {
      const onFrostSide = sampleFrostboundIslandMask(this.px, this.pz, this.seed) > 0.02 || this.pz > 134;
      const safe = onFrostSide ? FROST_LANDMARKS.islandLanding : FROST_LANDMARKS.mainlandLanding;
      this.px = safe.x;
      this.pz = safe.z;
      this.py = walkableHeightAt(this.px, this.pz, 0, this.seed);
      this.vx = this.vy = this.vz = 0;
      this.zuno.x = this.px + (onFrostSide ? -1.6 : 1.6);
      this.zuno.z = this.pz + (onFrostSide ? 1.2 : -1.2);
      gardenStore.pushToast({
        title: 'Returned Safely Ashore',
        subtitle: 'Use the Frostbound ferry dock to cross the icy strait!',
        tone: 'discovery',
      });
    }

    // Gentle safe-shore recovery if wading out into deep sea strait (keep inland lagoon & bridge safe!)
    if (
      Math.hypot(this.px - DINOSAUR_ISLAND_CENTER.x, this.pz - DINOSAUR_ISLAND_CENTER.z) < 98 &&
      sampleDinosaurBridgeHeight(this.px, this.pz) === null &&
      sampleDinosaurSeaMask(this.px, this.pz, this.seed) > 0.25 &&
      groundHeightAt(this.px, this.pz, this.seed) < WATER_LEVEL - 1.25
    ) {
      const onIslandSide = sampleDinosaurIslandMask(this.px, this.pz, this.seed) > 0.02 || this.px < -136;
      const safe = onIslandSide ? ISLAND_LANDMARKS.islandLanding : ISLAND_LANDMARKS.mainlandLanding;
      this.px = safe.x;
      this.pz = safe.z;
      this.py = walkableHeightAt(this.px, this.pz, 0, this.seed);
      this.vx = this.vy = this.vz = 0;
      this.zuno.x = this.px + (onIslandSide ? -1.6 : 1.6);
      this.zuno.z = this.pz + 1.2;
      gardenStore.pushToast({
        title: 'Returned Safely Ashore',
        subtitle: 'Use the ferry dock to cross the deep turquoise strait!',
        tone: 'discovery',
      });
    }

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

    // Vertical ground / bridge / treehouse / parkour platform resolution
    let groundY = walkableHeightAt(this.px, this.pz, this.py, this.seed);
    const supportPlat = findSupportingParkourPlatform(this.px, this.py, this.pz, this.elapsed);
    if (supportPlat && supportPlat.surfaceY >= groundY - 0.1) {
      groundY = supportPlat.surfaceY;
    }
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

    // Keep the avatar visible when the camera boom crosses the entrance arch.
    if (this.mode === 'playing') {
      const arch = WORLD_LANDMARKS.entranceArch;
      const scale = entranceArchCameraScale(
        this.camPivot.x, this.camPivot.z, this.camDesired.x, this.camDesired.z, arch.x, arch.z,
      );
      if (scale < 1) this.camDesired.lerpVectors(this.camPivot, this.camDesired, scale);
    }

    // Terrain-aware floor clamp so the camera never dips underground
    const floorY = walkableHeightAt(this.camDesired.x, this.camDesired.z, this.py, this.seed) + 0.55;
    if (this.camDesired.y < floorY) {
      this.camDesired.y = floorY;
    }

    this.camera.position.copy(this.camDesired);
    this.camera.lookAt(this.camPivot);

    // Subtle cinematic FOV boost while sprinting across the open world
    const sprinting = this.mode === 'playing' && this.isSprinting() && Math.hypot(this.vx, this.vz) > 4.5;
    const targetFov = sprinting ? 60 : 54;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6.5 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  private stepPlayBall(dt: number): void {
    if (!this.ballState.active) return;
    this.ballState.timer -= dt;
    this.ballState.vy -= 18 * dt;
    this.ballState.x += this.ballState.vx * dt;
    this.ballState.y += this.ballState.vy * dt;
    this.ballState.z += this.ballState.vz * dt;
    const gY = walkableHeightAt(this.ballState.x, this.ballState.z, this.ballState.y, this.seed) + 0.28;
    if (this.ballState.y <= gY) {
      this.ballState.y = gY;
      this.ballState.vy = Math.abs(this.ballState.vy) * 0.45;
      this.ballState.vx *= 0.82;
      this.ballState.vz *= 0.82;
    }
    this.adventure.ballMesh.position.set(this.ballState.x, this.ballState.y, this.ballState.z);
    if (this.ballState.timer <= 0) {
      this.ballState.active = false;
      this.adventure.ballMesh.visible = false;
    }
  }

  private stepParkour(dt: number): void {
    if (!this.activeParkour) return;
    this.activeParkour.elapsed += dt;
    const support = findSupportingParkourPlatform(this.px, this.py, this.pz, this.elapsed);
    if (support && support.course.id === this.activeParkour.course.id) {
      if (support.platform.checkpoint) {
        const idx = support.course.platforms.indexOf(support.platform) + 1;
        if (idx > this.activeParkour.checkpointIndex) {
          this.activeParkour.checkpointIndex = idx;
          this.activeParkour.checkpointPos = {
            x: support.platform.x,
            y: support.platform.y + 0.2,
            z: support.platform.z,
          };
          this.audio.playCollect(false);
          gardenStore.pushToast({
            title: 'Checkpoint Reached!',
            subtitle: `Course: ${support.course.name}`,
            tone: 'quest',
          });
        }
      }
      if (support.platform.finish) {
        const cId = support.course.id;
        const finishTime = Math.round(this.activeParkour.elapsed * 10) / 10;
        const prevBest = this.parkourBestTimes[cId];
        if (!prevBest || finishTime < prevBest) {
          this.parkourBestTimes[cId] = finishTime;
        }
        this.zuno.progress.bond = Math.min(100, this.zuno.progress.bond + 15);
        this.bambooStock += 2;
        this.zuno.celebrateCollectible(true);
        this.audio.playDiscovery();
        this.wildlife.spawnBurst(this.px, this.py + 1.2, this.pz, '#fde047');
        gardenStore.pushToast({
          title: `Course Complete: ${support.course.name}`,
          subtitle: `Time: ${finishTime.toFixed(1)}s · ${support.course.rewardText}`,
          tone: 'achievement',
        });
        this.activeParkour = null;
        gardenStore.patch({ activeParkour: null });
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
        this.persistProgress();
      }
    }
  }

  private checkAreaAndCollectibles(): boolean {
    let areaChanged = false;
    // Detect secret cave discovery
    for (const cave of SECRET_CAVES) {
      if (!this.discoveredCaveIds.has(cave.id)) {
        if (Math.hypot(this.px - cave.entranceX, this.pz - cave.entranceZ) < 4.5) {
          this.discoveredCaveIds.add(cave.id);
          this.audio.playDiscovery();
          this.zuno.celebrateCollectible(true);
          gardenStore.pushToast({
            title: `Secret Cave: ${cave.name}`,
            subtitle: cave.codingThemed ? 'Glowing coding relics shimmer inside!' : 'A hidden grotto awaits!',
            tone: 'discovery',
          });
          this.syncStoreFull();
          this.persistProgress();
        }
      }
    }
    const area = detectAreaAt(this.px, this.pz);
    if (area.id === 'dinosaur_island') {
      const sub = detectIslandSubregionAt(this.px, this.pz);
      if (sub.name !== this.currentSubregionName) {
        this.currentSubregionName = sub.name;
        gardenStore.patch({ currentSubregionName: sub.name });
      }
      if (!this.islandCaveFound && Math.hypot(this.px - ISLAND_LANDMARKS.crystalCave.x, this.pz - ISLAND_LANDMARKS.crystalCave.z) < 5.2) {
        this.islandCaveFound = true;
        this.audio.playDiscovery();
        this.zuno.celebrateCollectible(true);
        gardenStore.pushToast({
          title: 'Secret Crystal Cave Discovered!',
          subtitle: 'Turquoise crystals glow softly behind Waterfall Lagoon!',
          tone: 'discovery',
        });
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
        this.persistProgress();
      }
      if (!this.visitedOverlook && Math.hypot(this.px - ISLAND_LANDMARKS.observationDeck.x, this.pz - ISLAND_LANDMARKS.observationDeck.z) < 4.5 && this.py > 5.8) {
        this.visitedOverlook = true;
        this.audio.playDiscovery();
        gardenStore.pushToast({
          title: 'Sauropod Overlook Reached',
          subtitle: 'Gaze across the sunlit valley where gentle Brachiosaurus roam!',
          tone: 'discovery',
        });
        this.syncStoreFull();
        this.persistProgress();
      }
    } else if (area.id === 'frostbound_island') {
      const fSub = detectFrostboundSubregionAt(this.px, this.pz);
      if (fSub.name !== this.currentSubregionName) {
        this.currentSubregionName = fSub.name;
        gardenStore.patch({ currentSubregionName: fSub.name });
      }
      if (!this.frostCavernFound && Math.hypot(this.px - FROST_LANDMARKS.cavernInterior.x, this.pz - FROST_LANDMARKS.cavernInterior.z) < 6.0) {
        this.frostCavernFound = true;
        this.audio.playFrostAmbience('chime');
        this.zuno.celebrateCollectible(true);
        gardenStore.pushToast({
          title: 'Crystal Caverns Discovered!',
          subtitle: 'Sparkling ice crystals and frozen fossils shimmer around you!',
          tone: 'discovery',
        });
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
        this.persistProgress();
      }
      if (!this.visitedYetiPeak && Math.hypot(this.px - FROST_LANDMARKS.yetiPeak.x, this.pz - FROST_LANDMARKS.yetiPeak.z) < 7.0) {
        this.visitedYetiPeak = true;
        this.audio.playFrostAmbience('yeti');
        gardenStore.pushToast({
          title: "Yeti's Peak Summit Reached!",
          subtitle: 'Watch for the mythical Yeti through the swirling alpine mist!',
          tone: 'discovery',
        });
        this.syncStoreFull();
        this.persistProgress();
      }
    } else if (area.id === 'monkey_paradise') {
      const mSub = detectMonkeySubregionAt(this.px, this.pz);
      if (mSub.name !== this.currentSubregionName) {
        this.currentSubregionName = mSub.name;
        gardenStore.patch({ currentSubregionName: mSub.name });
      }
      if (
        !this.monkeySanctuaryFound &&
        Math.hypot(
          this.px - MONKEY_LANDMARKS.sanctuaryCenter.x,
          this.pz - MONKEY_LANDMARKS.sanctuaryCenter.z,
        ) < 8.5
      ) {
        this.monkeySanctuaryFound = true;
        this.audio.playMonkeyChatter('sanctuary');
        this.zuno.celebrateCollectible(true);
        gardenStore.pushToast({
          title: 'Hidden Monkey Sanctuary Found!',
          subtitle: 'Carved Monkey Totem unlocked in Customize (C)! Watch for the Golden Langur.',
          tone: 'achievement',
        });
        this.evaluateGoalsAndAchievements();
        this.syncStoreFull();
        this.persistProgress();
      }
    } else if (this.currentSubregionName !== null) {
      this.currentSubregionName = null;
      gardenStore.patch({ currentSubregionName: null });
    }
    if (area.id !== this.currentAreaId) {
      this.currentAreaId = area.id;
      areaChanged = true;
      const isNew = !this.discoveredAreas.has(area.id);
      if (isNew) {
        this.discoveredAreas.add(area.id);
        this.audio.playDiscovery();
        this.zuno.celebrateCollectible(true);
        const zunoHint =
          area.id === 'grasslands'
            ? 'Zuno dashes happily through the wide Emerald Grasslands!'
            : area.id === 'mountain'
              ? 'Zuno gazes out in awe over the entire world!'
              : area.id === 'bamboo'
                ? "Zuno's ears perk up — favorite bamboo grove!"
                : area.id === 'waterfall'
                  ? 'Zuno tilts its head at the roaring waterfall!'
                  : area.id === 'monkey_paradise'
                    ? 'Zuno gasps at the playful monkeys & banana trees!'
                    : area.subtitle;
        gardenStore.pushToast({
          title: `Discovered: ${area.name}`,
          subtitle: zunoHint,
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

    // Collect nearby tropical fruits automatically (bananas & papayas)
    if (this.monkeyWorld) {
      for (const f of this.monkeyWorld.fruits) {
        if (f.collected) continue;
        const dx = this.px - f.def.x;
        const dz = this.pz - f.def.z;
        if (dx * dx + dz * dz < 2.1 * 2.1 && Math.abs(this.py + 0.8 - f.baseY) < 2.4) {
          this.collectTropicalFruit(f.def.id);
        }
      }
    }

    return areaChanged;
  }

  private updateNearbyPrompt(): void {
    let prompt: InteractablePrompt | null = null;

    // 1. Zuno companion interaction (highest priority when right beside Zuno)
    if (this.zuno.getDistanceTo(this.px, this.pz) < 3.6) {
      prompt = {
        id: 'zuno',
        kind: 'zuno',
        label: 'Interact with Zuno',
        sublabel: this.bambooStock > 0 ? 'Pet, Play, Feed, or Throw Ball (T)' : 'Pet, Play, Sit, or Follow',
        keyHint: 'E',
      };
    }

    // 2. Treasure chests
    if (!prompt) {
      for (const chest of TREASURE_CHESTS) {
        if (this.openedChestIds.has(chest.id)) continue;
        const cy = chest.yOffset ?? walkableHeightAt(chest.x, chest.z, 0, this.seed);
        if (Math.hypot(this.px - chest.x, this.pz - chest.z) < 2.8 && Math.abs(this.py - cy) < 2.4) {
          prompt = {
            id: chest.id,
            kind: 'chest',
            label: chest.requiresPuzzle && !this.puzzleSolved ? 'Sealed Vault Chest' : `Open ${chest.label}`,
            sublabel: chest.requiresPuzzle && !this.puzzleSolved ? 'Align the 3 Rune Pillars first' : chest.rewardText,
            keyHint: 'E',
            targetId: chest.id,
          };
          break;
        }
      }
    }

    // 3. Rotating Ancient Rune Pillars
    if (!prompt) {
      for (const r of RUNE_PILLARS) {
        if (Math.hypot(this.px - r.x, this.pz - r.z) < 2.7) {
          const aligned = ((this.runeSteps[r.id] ?? 0) % 4) === 0;
          prompt = {
            id: r.id,
            kind: 'rune_pillar',
            label: `Rotate ${r.label}`,
            sublabel: aligned ? 'Aligned (emerald glow)!' : 'Press E to align glyph',
            keyHint: 'E',
            targetId: r.id,
          };
          break;
        }
      }
    }

    // 4. Zuno's Personal Home in Treehouse Village
    if (
      !prompt &&
      Math.hypot(this.px - PANDA_HOME_POS.x, this.pz - PANDA_HOME_POS.z) < 2.8 &&
      Math.abs(this.py - PANDA_HOME_POS.y) < 1.8
    ) {
      prompt = {
        id: 'panda-home',
        kind: 'panda_home',
        label: "Rest at Zuno's Home",
        sublabel: 'Press C to customize outfits & home decor',
        keyHint: 'E',
      };
    }

    // 5. Parkour course start pads
    if (!prompt) {
      for (const course of PARKOUR_COURSES) {
        if (
          this.activeParkour?.course.id !== course.id &&
          Math.hypot(this.px - course.start.x, this.pz - course.start.z) < 2.6
        ) {
          prompt = {
            id: `parkour-${course.id}`,
            kind: 'parkour_start',
            label: `Start Parkour: ${course.name}`,
            sublabel: `${course.difficulty} · ${course.rewardText}`,
            keyHint: 'E',
            targetId: course.id,
          };
          break;
        }
      }
    }

    // 5b. Dinosaur Island Ferry Docks, Discoveries, Excavation Pedestals & Welcome Sign
    if (!prompt && Math.hypot(this.px - ISLAND_LANDMARKS.mainlandDock.x, this.pz - ISLAND_LANDMARKS.mainlandDock.z) < 5.5) {
      prompt = {
        id: 'ferry-to-island',
        kind: 'ferry_to_island',
        label: 'Board Ferry to Dinosaur Island',
        sublabel: 'Sail across Amber Cove strait with Zuno',
        keyHint: 'E',
      };
    } else if (!prompt && Math.hypot(this.px - ISLAND_LANDMARKS.islandDock.x, this.pz - ISLAND_LANDMARKS.islandDock.z) < 5.5) {
      prompt = {
        id: 'ferry-to-mainland',
        kind: 'ferry_to_mainland',
        label: 'Board Ferry to Mainland',
        sublabel: 'Return safely to Ancient Wilderness coast',
        keyHint: 'E',
      };
    }
    if (!prompt) {
      for (const item of ISLAND_DISCOVERIES) {
        if (this.islandDiscoveryIds.has(item.id)) continue;
        if (Math.hypot(this.px - item.x, this.pz - item.z) < 3.0) {
          prompt = {
            id: item.id,
            kind: 'island_discovery',
            label: `Inspect ${item.label}`,
            sublabel: item.kind === 'eggshell' ? 'Empty fossilized shard' : `Island ${item.kind}`,
            keyHint: 'E',
            targetId: item.id,
          };
          break;
        }
      }
    }
    if (!prompt) {
      for (const ped of EXCAVATION_PEDESTALS) {
        if (Math.hypot(this.px - ped.x, this.pz - ped.z) < 2.8) {
          const aligned = ((this.excavationSteps[ped.id] ?? 0) % 4) === 0;
          prompt = {
            id: ped.id,
            kind: 'excavation_pedestal',
            label: `Rotate ${ped.label}`,
            sublabel: aligned ? 'Aligned (emerald glow)!' : 'Press E to align fossil strata',
            keyHint: 'E',
            targetId: ped.id,
          };
          break;
        }
      }
    }
    if (!prompt && Math.hypot(this.px - ISLAND_LANDMARKS.coveSign.x, this.pz - ISLAND_LANDMARKS.coveSign.z) < 3.2) {
      prompt = {
        id: 'island-sign',
        kind: 'island_sign',
        label: 'Read Sanctuary Sign',
        keyHint: 'E',
      };
    }

    // 5c. Frostbound Island Ferry Docks, Discoveries, Treasures & Sign
    if (!prompt && Math.hypot(this.px - FROST_LANDMARKS.mainlandDock.x, this.pz - FROST_LANDMARKS.mainlandDock.z) < 5.5) {
      prompt = {
        id: 'ferry-to-frostbound',
        kind: 'ferry_to_frostbound',
        label: 'Board Ferry to Frostbound Island',
        sublabel: 'Sail south across the icy strait to The Ice Age',
        keyHint: 'E',
      };
    } else if (!prompt && Math.hypot(this.px - FROST_LANDMARKS.islandDock.x, this.pz - FROST_LANDMARKS.islandDock.z) < 5.5) {
      prompt = {
        id: 'ferry-to-mainland-frost',
        kind: 'ferry_to_mainland_frost',
        label: 'Board Ferry to Mainland',
        sublabel: 'Return safely to Grand Flower Valley coast',
        keyHint: 'E',
      };
    }
    if (!prompt) {
      for (const item of FROST_DISCOVERIES) {
        if (this.frostDiscoveryIds.has(item.id)) continue;
        if (Math.hypot(this.px - item.x, this.pz - item.z) < 3.2) {
          prompt = {
            id: item.id,
            kind: 'frost_discovery',
            label: `Inspect ${item.label}`,
            sublabel: `Ice Age ${item.kind}`,
            keyHint: 'E',
            targetId: item.id,
          };
          break;
        }
      }
    }
    if (!prompt) {
      for (const t of FROST_TREASURES) {
        if (this.frostTreasureIds.has(t.id)) continue;
        if (Math.hypot(this.px - t.x, this.pz - t.z) < 3.0) {
          prompt = {
            id: t.id,
            kind: 'frost_treasure',
            label: `Open ${t.label}`,
            sublabel: t.rewardText,
            keyHint: 'E',
            targetId: t.id,
          };
          break;
        }
      }
    }
    if (!prompt && Math.hypot(this.px - FROST_LANDMARKS.villageSign.x, this.pz - FROST_LANDMARKS.villageSign.z) < 3.2) {
      prompt = {
        id: 'frost-sign',
        kind: 'frost_sign',
        label: 'Read Frosthaven Sign',
        keyHint: 'E',
      };
    }

    // 5d. Monkey Paradise: offer banana to friendly monkeys, collect fruits & welcome sign
    if (!prompt && this.monkeyWorld) {
      const offerTarget = this.monkeyWorld.findNearestMonkeyForOffer(this.px, this.pz, 4.6);
      if (offerTarget) {
        prompt = {
          id: `monkey-offer-${offerTarget.id}`,
          kind: 'monkey_offer',
          label:
            this.bananaStock > 0
              ? `Offer Banana to ${offerTarget.species === 'golden_langur' ? 'Golden Langur' : 'Monkey'}`
              : 'Friendly Monkey (Need Banana)',
          sublabel:
            this.bananaStock > 0
              ? `${this.bananaStock} banana${this.bananaStock === 1 ? '' : 's'} left · Press P to photograph`
              : 'Harvest ripe bananas around Banana Grove',
          keyHint: 'E',
          targetId: offerTarget.id,
        };
      }
    }
    if (
      !prompt &&
      Math.hypot(this.px - MONKEY_LANDMARKS.welcomeSign.x, this.pz - MONKEY_LANDMARKS.welcomeSign.z) < 3.4
    ) {
      prompt = {
        id: 'monkey-sign',
        kind: 'monkey_sign',
        label: 'Read Monkey Paradise Sign',
        keyHint: 'E',
      };
    }

    // 6. Secret Garden Gate, Cabin Log, Fountain, Sign
    if (
      !prompt &&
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
    } else if (
      !prompt &&
      Math.hypot(this.px - DEVELOPER_CABIN_LORE.x, this.pz - DEVELOPER_CABIN_LORE.z) < 5.0
    ) {
      prompt = {
        id: 'cabin-log',
        kind: 'cabin_log',
        label: "Read Developer's Cabin Log",
        sublabel: 'Hidden hints & Roadcode lore',
        keyHint: 'E',
      };
    } else if (!prompt && Math.hypot(this.px - WORLD_LANDMARKS.fountain.x, this.pz - WORLD_LANDMARKS.fountain.z) < 3.9) {
      prompt = {
        id: 'fountain',
        kind: 'fountain',
        label: 'Make a Wish',
        keyHint: 'E',
      };
    } else if (!prompt && Math.hypot(this.px - WORLD_LANDMARKS.welcomeSign.x, this.pz - WORLD_LANDMARKS.welcomeSign.z) < 3.0) {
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
    if (this.disposed) return;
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
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.travelToken++;
    this.travelInProgress = false;
    if (this.ferryTimeoutId !== null) {
      window.clearTimeout(this.ferryTimeoutId);
      this.ferryTimeoutId = null;
    }
    gardenStore.patch({ ferryTransition: null });
    if (this.debugMode) {
      delete (window as unknown as Record<string, unknown>).__GARDEN_DEBUG__;
    }
    this.persistProgress();
    this.audio.dispose();
    this.skyWeather.dispose();
    this.chunks.dispose();
    this.water.dispose();
    this.vegetation.dispose();
    this.landmarks.dispose();
    this.adventure.dispose();
    this.islandWorld.dispose();
    this.unloadFrostWorld();
    this.unloadMonkeyWorld();
    this.ecosystem.dispose();
    this.playerRig.dispose();
    this.zuno.dispose();
    this.wildlife.dispose();
    this.renderer.dispose();
  }
}
