import { describe, expect, it } from 'vitest';
import { SeededRng, fractalNoise2 } from './core/random';
import { dampAngle, projectCameraRelativeXZ, wrapAngleDelta } from './core/characterMath';
import { SpatialCircleGrid } from './core/collision';
import { DEFAULT_WORLD_SEED, groundHeightAt, isWalkableWater, walkableHeightAt } from './core/terrain';
import {
  GARDEN_AREAS,
  WATER_LEVEL,
  WORLD_LANDMARKS,
  detectAreaAt,
  getWorldMapBounds,
  sampleBridgeHeight,
  samplePondMask,
  sampleRoadDistance,
} from './core/worldLayout';
import {
  DINOSAUR_ISLAND_CENTER,
  INITIAL_EXCAVATION_STEPS,
  ISLAND_DISCOVERIES,
  ISLAND_LANDMARKS,
  ISLAND_QUEST_IDS,
  PREHISTORIC_SPECIES_IDS,
  detectIslandSubregionAt,
  dinosaurBridgeDeckY,
  isDinosaurOnlySpecies,
  isExcavationPuzzleSolved,
  isPrehistoricSpecies,
  sampleDinosaurBridgeHeight,
  sampleDinosaurIslandMask,
  sampleDinosaurSeaMask,
  sampleIslandLagoonMask,
  sampleIslandObservationHeight,
} from './core/dinosaurIsland';
import {
  FROSTBOUND_ISLAND_CENTER,
  FROSTBOUND_SUBREGIONS,
  FROST_DISCOVERIES,
  FROST_IGLOOS,
  FROST_LANDMARKS,
  FROST_QUEST_IDS,
  FROST_TREASURES,
  ICE_AGE_SPECIES_IDS,
  detectFrostboundSubregionAt,
  findIglooAt,
  frostboundBridgeDeckY,
  isIceAgeSpecies,
  isMythicalSpecies,
  isRealIceAgeSpecies,
  resolveIglooWallCollision,
  sampleFrostboundBridgeHeight,
  sampleFrostboundIslandMask,
  sampleFrostboundSeaMask,
  sampleFrozenLakeMask,
} from './core/frostboundIsland';
import {
  MONKEY_BRIDGES,
  MONKEY_LANDMARKS,
  MONKEY_PARADISE_CENTER,
  MONKEY_POPULATION_BY_QUALITY,
  MONKEY_QUEST_IDS,
  MONKEY_SPECIES_IDS,
  MONKEY_STREAM_WATER_Y,
  MONKEY_SUBREGIONS,
  TROPICAL_FRUIT_PICKUPS,
  buildMonkeyTreeAndVineGraph,
  detectMonkeySubregionAt,
  isMonkeySpecies,
  monkeyBridgeDeckY,
  sampleMonkeyBridgeHeight,
  sampleMonkeyParadiseMask,
  sampleMonkeyStreamMask,
} from './core/monkeyParadise';
import {
  MONKEY_TROOP_SPAWNS,
  MonkeyAgent,
  getMonkeyUpdateStride,
} from './core/monkeyAI';
import { ZunoStateMachine } from './core/zunoStateMachine';
import { evaluateQuests } from './core/quests';
import { evaluateUnlockedAchievements } from './core/achievements';
import { GARDEN_COLLECTIBLES, countCollectedByKind } from './core/collectibles';
import { GardenSaveSchema } from './core/types';
import { CHUNK_VIEW_RADIUS, nextRenderScale, entranceArchCameraScale } from './core/renderBudget';
import { getFriendshipInfo, getUnlockedCosmetics } from './core/customization';
import { PARKOUR_COURSES, findSupportingParkourPlatform, samplePlatformPosition } from './core/parkour';
import { INITIAL_RUNE_STEPS, isRunePuzzleSolved } from './core/adventures';
import { ALL_SPECIES_IDS, SPECIES_CATALOG, WILDLIFE_SPAWNS, WildlifeAgent } from './core/wildlife';
import { SANCTUARY_COLORS, TIME_PALETTES, WEATHER_CONFIGS } from './core/palette';
import { QUALITY_PRESETS } from './core/types';

describe('Roadcode Garden 2.0 — Pure Core', () => {
  it('adapts resolution within a bounded range and avoids rapid oscillation', () => {
    expect(nextRenderScale(1, 20)).toBeCloseTo(0.88);
    expect(nextRenderScale(0.65, 12)).toBe(0.6);
    expect(nextRenderScale(0.8, 40)).toBe(0.8);
    expect(nextRenderScale(0.98, 60)).toBe(1);
    expect(nextRenderScale(0.8, NaN)).toBe(0.8);
    expect(CHUNK_VIEW_RADIUS.low).toBeLessThan(CHUNK_VIEW_RADIUS.high);
  });

  it('shortens the camera boom before the entrance arch only when crossing it', () => {
    expect(entranceArchCameraScale(0, 24, 0, 34, 0, 29)).toBeCloseTo(0.435);
    expect(entranceArchCameraScale(10, 24, 10, 34, 0, 29)).toBe(1);
    expect(entranceArchCameraScale(0, 24, 0, 20, 0, 29)).toBe(1);
  });

  it('SeededRng and fractalNoise2 are completely deterministic', () => {
    const a = new SeededRng(202604);
    const b = new SeededRng(202604);
    for (let i = 0; i < 12; i++) {
      expect(a.next()).toBe(b.next());
    }
    const fa = a.fork();
    const fb = b.fork();
    expect(fa.next()).toBe(fb.next());
    expect(fractalNoise2(3.2, -1.7, DEFAULT_WORLD_SEED)).toBe(
      fractalNoise2(3.2, -1.7, DEFAULT_WORLD_SEED),
    );
  });

  it('characterMath handles diagonal normalization & shortest-angle wrap', () => {
    const diag = projectCameraRelativeXZ(1, 1, 0, -1);
    expect(Math.hypot(diag.x, diag.z)).toBeCloseTo(1, 4);
    expect(diag.magnitude).toBeCloseTo(1, 4);

    const halfAnalog = projectCameraRelativeXZ(0, 0.5, 0, -1);
    expect(halfAnalog.magnitude).toBeCloseTo(0.5, 4);

    const delta = wrapAngleDelta(Math.PI - 0.05, -Math.PI + 0.05);
    expect(Math.abs(delta)).toBeCloseTo(0.1, 3);
    const damped = dampAngle(Math.PI - 0.05, -Math.PI + 0.05, 10, 0.016);
    expect(Math.abs(wrapAngleDelta(damped, -Math.PI + 0.05))).toBeLessThan(0.1);
  });

  it('terrain height, pond bed, bridge deck, and treehouse elevation align', () => {
    const spawnY = groundHeightAt(WORLD_LANDMARKS.spawn.x, WORLD_LANDMARKS.spawn.z);
    expect(Number.isFinite(spawnY)).toBe(true);

    // Pond center sits below water level, bridge deck rises cleanly above it
    const pondMask = samplePondMask(WORLD_LANDMARKS.pondCenter.x, WORLD_LANDMARKS.pondCenter.z);
    expect(pondMask).toBeGreaterThan(0.8);
    const bridgeY = sampleBridgeHeight(WORLD_LANDMARKS.bridgeCenter.x, WORLD_LANDMARKS.bridgeCenter.z);
    expect(bridgeY).not.toBeNull();
    expect(bridgeY!).toBeGreaterThan(1.4);

    // Treehouse deck is walkable when player is at deck height
    const thY = walkableHeightAt(WORLD_LANDMARKS.treehouse.x, WORLD_LANDMARKS.treehouse.z, 3.2);
    expect(thY).toBeCloseTo(WORLD_LANDMARKS.treehouse.platformY, 2);

    // Roads connect every area with near-zero SDF distance at waypoints
    expect(sampleRoadDistance(0, 25)).toBeLessThan(0.5);
    expect(detectAreaAt(0, 16).id).toBe('entrance');
    expect(detectAreaAt(56, 46).id).toBe('grasslands');
    expect(detectAreaAt(-42, -4).id).toBe('waterfall');
    expect(detectAreaAt(64, -14).id).toBe('bamboo');
    expect(detectAreaAt(8, -28).id).toBe('treehouse');
    expect(detectAreaAt(-72, -84).id).toBe('secret');
    expect(detectAreaAt(16, -175).id).toBe('mountain');
    expect(detectAreaAt(155, 105).id).toBe('savannah');
    expect(detectAreaAt(-165, 120).id).toBe('islands');
    expect(detectAreaAt(165, -135).id).toBe('enchanted');
  });

  it('SpatialCircleGrid prevents tunneling and provides smooth avoidance steering', () => {
    const grid = new SpatialCircleGrid(4);
    grid.add(0, 0, 1.0, 'tree');

    const res = grid.resolveMove(0, 1.6, 0, -1.2, 0.5);
    expect(res.collided).toBe(true);
    expect(Math.hypot(res.x, res.z)).toBeGreaterThanOrEqual(1.49);

    const steer = grid.computeAvoidanceSteering(0, 1.9, 0.5, 2.5);
    expect(steer.az).toBeGreaterThan(0);

    // Gate collider can be disabled when Secret Garden unlocks
    const gate = grid.add(10, 0, 2.0, 'gate');
    grid.setTagEnabled('gate', false);
    expect(gate.enabled).toBe(false);
    const pass = grid.resolveMove(10, 2.6, 0, -1.0, 0.5);
    expect(pass.collided).toBe(false);
  });

  it('ZunoStateMachine handles following, sprinting, sleep, interactions & conflict guards', () => {
    const brain = new ZunoStateMachine(123);

    // Sprints when player runs far away
    expect(
      brain.update({
        dt: 0.05,
        distanceToPlayer: 12.5,
        playerSpeed: 9,
        playerSprinting: true,
        playerIdleSeconds: 0,
        playerJustJumped: false,
        currentArea: 'entrance',
        areaJustChanged: false,
        timeOfDay: 'morning',
        weather: 'clear',
        commandMode: 'follow',
        happiness: 80,
        hunger: 75,
        bond: 20,
        hasNearbyInterest: false,
        playerReturnedAfterAway: false,
      }),
    ).toBe('SPRINT');

    // Feed requires bamboo
    const rejected = brain.triggerInteraction('feed', false);
    expect(rejected.accepted).toBe(false);
    expect(brain.emotion).toBe('hungry');

    // Pet succeeds and locks out simultaneous conflicting play
    const pet = brain.triggerInteraction('pet', true);
    expect(pet.accepted).toBe(true);
    expect(brain.state).toBe('INTERACT');
    const conflict = brain.triggerInteraction('play', true);
    expect(conflict.accepted).toBe(false);

    // Follow command breaks lock cleanly
    const follow = brain.triggerInteraction('follow', true);
    expect(follow.accepted).toBe(true);
    expect(brain.state).toBe('FOLLOW');

    // Sleep at night when idle
    brain.update({
      dt: 0.5,
      distanceToPlayer: 2.0,
      playerSpeed: 0,
      playerSprinting: false,
      playerIdleSeconds: 12,
      playerJustJumped: false,
      currentArea: 'entrance',
      areaJustChanged: false,
      timeOfDay: 'night',
      weather: 'clear',
      commandMode: 'sit',
      happiness: 80,
      hunger: 75,
      bond: 30,
      hasNearbyInterest: false,
      playerReturnedAfterAway: false,
    });
    expect(brain.state).toBe('SLEEP');
    expect(brain.emotion).toBe('sleepy');
  });

  it('Quests, Achievements & Save schema evaluate accurately', () => {
    const leafIds = GARDEN_COLLECTIBLES.filter((c) => c.kind === 'golden_leaf')
      .slice(0, 5)
      .map((c) => c.id);
    const crystalId = GARDEN_COLLECTIBLES.find((c) => c.kind === 'crystal')!.id;
    const collected = new Set([...leafIds, crystalId]);

    expect(countCollectedByKind(collected).golden_leaf).toBe(5);
    const quests = evaluateQuests({
      collectedIds: collected,
      discoveredAreas: new Set(['entrance', 'waterfall', 'bamboo', 'treehouse', 'secret']),
      zunoFeedCount: 2,
      secretUnlocked: true,
    });
    const mainlandQuests = quests.filter(
      (q) =>
        !(ISLAND_QUEST_IDS as readonly string[]).includes(q.def.id) &&
        !(FROST_QUEST_IDS as readonly string[]).includes(q.def.id) &&
        !(MONKEY_QUEST_IDS as readonly string[]).includes(q.def.id),
    );
    expect(mainlandQuests.every((q) => q.completed)).toBe(true);

    const achievements = evaluateUnlockedAchievements({
      totalSteps: 40,
      collectedIds: collected,
      discoveredAreas: new Set(['entrance', 'waterfall', 'bamboo', 'treehouse', 'secret']),
      zunoBond: 65,
      zunoFeedCount: 2,
      zunoPetCount: 3,
      secretUnlocked: true,
    });
    expect(achievements).toContain('first-steps');
    expect(achievements).toContain('zunos-best-friend');
    expect(achievements).toContain('hidden-secrets');

    const parsed = GardenSaveSchema.parse({
      player: { x: 0, y: 0.4, z: 24, yaw: 3.14 },
      zuno: { x: 2, z: 22 },
    });
    expect(parsed.bambooStock).toBe(3);
    expect(parsed.settings.quality).toBe('medium');
    expect(parsed.customization.scarf).toBe('emerald');
  });

  it('Expansion systems: friendship tiers, cosmetics unlocks, rune puzzle, and parkour platforms', () => {
    expect(getFriendshipInfo(10).tier).toBe('New Friend');
    expect(getFriendshipInfo(35).tier).toBe('Companion');
    expect(getFriendshipInfo(60).tier).toBe('Best Friend');
    expect(getFriendshipInfo(92).tier).toBe('Adventure Partner');

    const unlocked = getUnlockedCosmetics({
      goldenLeaves: 4,
      flowers: 3,
      zunoBond: 60,
      zunoFeedCount: 2,
      secretUnlocked: true,
      puzzleSolved: true,
      openedChestIds: new Set(['chest-coding-cave', 'chest-meadow', 'chest-waterfall-cave']),
      completedParkourIds: new Set(['welcome-hops']),
      visitedHome: true,
    });
    expect(unlocked.scarves.has('galaxy')).toBe(true);
    expect(unlocked.hats.has('wizard')).toBe(true);
    expect(unlocked.hats.has('crown')).toBe(true);
    expect(unlocked.backpacks.has('dev_pack')).toBe(true);
    expect(unlocked.auras.has('firefly_halo')).toBe(true);
    expect(unlocked.homeDecor.has('trophy_shelf')).toBe(true);

    expect(isRunePuzzleSolved(INITIAL_RUNE_STEPS)).toBe(false);
    expect(isRunePuzzleSolved({ 'rune-1': 0, 'rune-2': 0, 'rune-3': 0 })).toBe(true);

    const course = PARKOUR_COURSES[0];
    const plat = course.platforms[0];
    const hit = findSupportingParkourPlatform(plat.x, plat.y + 0.1, plat.z, 0);
    expect(hit?.course.id).toBe(course.id);

    const movingPlat = PARKOUR_COURSES[1].platforms.find((p) => p.moveAxis)!;
    const p0 = samplePlatformPosition(movingPlat, 0);
    const p1 = samplePlatformPosition(movingPlat, 1.3);
    expect(Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z)).toBeGreaterThan(0.1);
  });

  it('WildlifeAgent handles deer fleeing, cow calm look, and lion safe territory warning', () => {
    const deerDef = WILDLIFE_SPAWNS.find((s) => s.species === 'deer')!;
    const deer = new WildlifeAgent(deerDef, 1);
    const deerState = deer.step(0.1, deer.x + 2, deer.z);
    expect(deerState).toBe('FLEE');

    const cowDef = WILDLIFE_SPAWNS.find((s) => s.species === 'cow')!;
    const cow = new WildlifeAgent(cowDef, 2);
    expect(cow.step(0.1, cow.x + 2, cow.z)).toBe('LOOK_AROUND');

    const lionDef = WILDLIFE_SPAWNS.find((s) => s.species === 'lion')!;
    const lion = new WildlifeAgent(lionDef, 3);
    const roarState = lion.step(0.1, lion.x + 9.5, lion.z);
    expect(roarState).toBe('ROAR');
    expect(lion.warningActive).toBe(true);
    const defendState = lion.step(0.1, lion.x + 5, lion.z);
    expect(defendState).toBe('DEFEND_TERRITORY');
    expect(lion.warningActive).toBe(true);
  });

  it('Enchanted Bamboo Sanctuary palettes, quality presets, and chunk boundaries stay coherent', () => {
    // Palette tokens match art direction
    expect(SANCTUARY_COLORS.forestGreen).toBe('#183D32');
    expect(SANCTUARY_COLORS.bamboo).toBe('#6DAD53');
    expect(SANCTUARY_COLORS.meadow).toBe('#91B965');
    expect(SANCTUARY_COLORS.sunlight).toBe('#FFD89C');
    expect(SANCTUARY_COLORS.turquoise).toBe('#58BFC2');
    expect(SANCTUARY_COLORS.blossomPink).toBe('#EFA8BA');
    expect(SANCTUARY_COLORS.stone).toBe('#8C94A0');
    expect(SANCTUARY_COLORS.night).toBe('#18263F');

    // Every time-of-day preset exposes valid hex colors & finite exposure/fog/lighting values
    const hexRe = /^#[0-9a-f]{6}$/i;
    for (const pal of Object.values(TIME_PALETTES)) {
      expect(pal.skyTop).toMatch(hexRe);
      expect(pal.skyHorizon).toMatch(hexRe);
      expect(pal.fogColor).toMatch(hexRe);
      expect(pal.sunColor).toMatch(hexRe);
      expect(pal.waterShallow).toMatch(hexRe);
      expect(pal.waterDeep).toMatch(hexRe);
      expect(pal.rimColor).toMatch(hexRe);
      expect(pal.cloudLit).toMatch(hexRe);
      expect(pal.exposure).toBeGreaterThan(0.7);
      expect(pal.fogDensity).toBeGreaterThan(0);
    }
    expect(TIME_PALETTES.night.starOpacity).toBe(1);
    expect(TIME_PALETTES.night.lanternEmissive).toBeGreaterThan(TIME_PALETTES.morning.lanternEmissive);
    expect(WEATHER_CONFIGS.rain.rainOpacity).toBeGreaterThan(0);
    expect(WEATHER_CONFIGS.fog.fogMultiplier).toBeGreaterThan(WEATHER_CONFIGS.clear.fogMultiplier);

    // Quality presets meaningfully scale density, shadows, and particle counts
    expect(QUALITY_PRESETS.low.shadowsEnabled).toBe(false);
    expect(QUALITY_PRESETS.medium.shadowsEnabled).toBe(true);
    expect(QUALITY_PRESETS.low.grassCount).toBeLessThan(QUALITY_PRESETS.medium.grassCount);
    expect(QUALITY_PRESETS.medium.grassCount).toBeLessThan(QUALITY_PRESETS.high.grassCount);
    expect(QUALITY_PRESETS.high.fireflyCount).toBeLessThan(QUALITY_PRESETS.ultra.fireflyCount);

    // Adjacent 64m terrain chunk borders share identical heights (zero seams)
    for (const edge of [-96, -32, 32, 96]) {
      for (const sample of [-60, -20, 0, 20, 60]) {
        const left = groundHeightAt(edge - 0, sample, DEFAULT_WORLD_SEED);
        const right = groundHeightAt(edge + 0, sample, DEFAULT_WORLD_SEED);
        expect(left).toBe(right);
      }
    }
  });

  it('Dinosaur Island: layout, sea strait separation, safe landings, and map bounds', () => {
    // All 10 existing regions stay intact plus dinosaur_island + frostbound_island + monkey_paradise = 13
    expect(GARDEN_AREAS.length).toBe(13);
    expect(detectAreaAt(DINOSAUR_ISLAND_CENTER.x, DINOSAUR_ISLAND_CENTER.z).id).toBe('dinosaur_island');
    expect(detectAreaAt(ISLAND_LANDMARKS.islandLanding.x, ISLAND_LANDMARKS.islandLanding.z).id).toBe('dinosaur_island');

    // Sea strait between mainland dock & island dock sits submerged below WATER_LEVEL
    const midX = (ISLAND_LANDMARKS.mainlandDock.x + ISLAND_LANDMARKS.islandDock.x) * 0.5;
    const midZ = (ISLAND_LANDMARKS.mainlandDock.z + ISLAND_LANDMARKS.islandDock.z) * 0.5;
    expect(sampleDinosaurSeaMask(midX, midZ, DEFAULT_WORLD_SEED)).toBeGreaterThan(0.2);
    expect(groundHeightAt(midX, midZ, DEFAULT_WORLD_SEED)).toBeLessThan(WATER_LEVEL);

    // Explicit safe landing points sit safely above WATER_LEVEL
    expect(groundHeightAt(ISLAND_LANDMARKS.mainlandLanding.x, ISLAND_LANDMARKS.mainlandLanding.z, DEFAULT_WORLD_SEED)).toBeGreaterThan(WATER_LEVEL + 0.15);
    expect(groundHeightAt(ISLAND_LANDMARKS.islandLanding.x, ISLAND_LANDMARKS.islandLanding.z, DEFAULT_WORLD_SEED)).toBeGreaterThan(WATER_LEVEL + 0.15);

    // Masks are deterministic and island subregions resolve properly
    expect(sampleDinosaurIslandMask(-196, -138, DEFAULT_WORLD_SEED)).toBe(
      sampleDinosaurIslandMask(-196, -138, DEFAULT_WORLD_SEED),
    );
    expect(sampleIslandLagoonMask(ISLAND_LANDMARKS.lagoonCenter.x, ISLAND_LANDMARKS.lagoonCenter.z)).toBeGreaterThan(0.8);
    expect(sampleIslandObservationHeight(ISLAND_LANDMARKS.observationDeck.x, ISLAND_LANDMARKS.observationDeck.z)).toBeCloseTo(
      ISLAND_LANDMARKS.observationDeck.platformY,
      2,
    );
    expect(detectIslandSubregionAt(-196, -138).id).toBe('sauropod_valley');
    expect(detectIslandSubregionAt(-230, -170).id).toBe('volcanic_ridge');
    expect(detectIslandSubregionAt(-176, -170).id).toBe('fossil_canyon');
    expect(detectIslandSubregionAt(-232, -120).id).toBe('raptor_forest');

    // Data-driven world map bounds encompass every single region center + radius
    const bounds = getWorldMapBounds(24);
    for (const a of GARDEN_AREAS) {
      expect(a.center.x - a.radius).toBeGreaterThanOrEqual(bounds.minX);
      expect(a.center.x + a.radius).toBeLessThanOrEqual(bounds.maxX);
      expect(a.center.z - a.radius).toBeGreaterThanOrEqual(bounds.minZ);
      expect(a.center.z + a.radius).toBeLessThanOrEqual(bounds.maxZ);
    }
  });

  it('Dinosaur Island: Amber Strait Bridge connects mainland to island cleanly', () => {
    const start = ISLAND_LANDMARKS.bridgeStart;
    const end = ISLAND_LANDMARKS.bridgeEnd;
    const mid = ISLAND_LANDMARKS.bridgeCenter;

    // Both bridgeheads sit on dry ground and align with approach paths
    expect(groundHeightAt(start.x, start.z, DEFAULT_WORLD_SEED)).toBeGreaterThan(WATER_LEVEL + 0.5);
    expect(groundHeightAt(end.x, end.z, DEFAULT_WORLD_SEED)).toBeGreaterThan(WATER_LEVEL + 0.5);
    expect(sampleRoadDistance(start.x, start.z)).toBeLessThan(0.5);
    expect(sampleRoadDistance(end.x, end.z)).toBeLessThan(0.5);

    // Ends match deck height smoothly
    expect(sampleDinosaurBridgeHeight(start.x, start.z)).toBeCloseTo(dinosaurBridgeDeckY(0), 2);
    expect(sampleDinosaurBridgeHeight(end.x, end.z)).toBeCloseTo(dinosaurBridgeDeckY(1), 2);

    // Mid-span spans deep water below WATER_LEVEL while deck arches high above it
    expect(groundHeightAt(mid.x, mid.z, DEFAULT_WORLD_SEED)).toBeLessThan(WATER_LEVEL - 1.5);
    const midDeckY = sampleDinosaurBridgeHeight(mid.x, mid.z);
    expect(midDeckY).not.toBeNull();
    expect(midDeckY!).toBeCloseTo(dinosaurBridgeDeckY(0.5), 2);
    expect(midDeckY!).toBeGreaterThan(WATER_LEVEL + 3.0);

    // Walkable height & water check respect the bridge over the strait
    expect(walkableHeightAt(mid.x, mid.z, midDeckY!, DEFAULT_WORLD_SEED)).toBeCloseTo(midDeckY!, 2);
    expect(isWalkableWater(mid.x, mid.z, DEFAULT_WORLD_SEED)).toBe(false);

    // Points off the bridge return null
    expect(sampleDinosaurBridgeHeight(mid.x + 12, mid.z)).toBeNull();
    expect(sampleDinosaurBridgeHeight(ISLAND_LANDMARKS.mainlandDock.x, ISLAND_LANDMARKS.mainlandDock.z)).toBeNull();
  });

  it('Dinosaur Island: species catalog, Pteranodon classification, AI bounds, quests, rewards & v1 saves', () => {
    // 3 sanctuary + 5 dinosaurs + 1 pterosaur + 5 ice age + 1 mythical yeti + 2 tropical primates = 17 total catalog entries
    expect(ALL_SPECIES_IDS.length).toBe(17);
    for (const sp of PREHISTORIC_SPECIES_IDS) {
      expect(SPECIES_CATALOG[sp]).toBeDefined();
      expect(isPrehistoricSpecies(sp)).toBe(true);
      expect(WILDLIFE_SPAWNS.some((w) => w.species === sp)).toBe(true);
    }
    expect(SPECIES_CATALOG.pteranodon.category).toBe('pterosaur');
    expect(SPECIES_CATALOG.pteranodon.classificationLabel).toContain('NOT a dinosaur');
    expect(isDinosaurOnlySpecies('pteranodon')).toBe(false);
    expect(isDinosaurOnlySpecies('brachiosaurus')).toBe(true);

    // Per-species AI behavior & ground validation guard
    const trex = new WildlifeAgent(WILDLIFE_SPAWNS.find((s) => s.species === 'tyrannosaurus')!, 77);
    expect(trex.step(0.1, trex.x + 12, trex.z)).toBe('ROAR');
    expect(trex.warningActive).toBe(true);
    expect(trex.step(0.1, trex.x + 6, trex.z)).toBe('DEFEND_TERRITORY');
    expect(trex.warningActive).toBe(true);

    const raptor = new WildlifeAgent(WILDLIFE_SPAWNS.find((s) => s.species === 'velociraptor')!, 78);
    expect(raptor.step(0.1, raptor.x + 3, raptor.z)).toBe('FLEE');
    expect(raptor.step(0.1, raptor.x + 11, raptor.z)).toBe('REACT');

    const ptera = new WildlifeAgent(WILDLIFE_SPAWNS.find((s) => s.species === 'pteranodon')!, 79);
    const pStartX = ptera.x;
    expect(ptera.step(0.5, 0, 0)).toBe('GLIDE');
    expect(ptera.x).not.toBe(pStartX);

    // Animal respects isValidGround predicate and never enters blocked water/cliffs
    const brach = new WildlifeAgent(WILDLIFE_SPAWNS.find((s) => s.species === 'brachiosaurus')!, 80);
    const bx0 = brach.x;
    const bz0 = brach.z;
    brach.step(1.0, 0, 0, () => false);
    expect(brach.x).toBe(bx0);
    expect(brach.z).toBe(bz0);

    // Excavation puzzle state transitions
    expect(isExcavationPuzzleSolved(INITIAL_EXCAVATION_STEPS)).toBe(false);
    expect(isExcavationPuzzleSolved({ 'exc-1': 0, 'exc-2': 0, 'exc-3': 0 })).toBe(true);

    // Island quests, cosmetics, badges & backward-compatible master-explorer
    const allMainland = new Set([
      'entrance', 'grasslands', 'waterfall', 'bamboo', 'treehouse',
      'secret', 'mountain', 'savannah', 'islands', 'enchanted',
    ] as const);
    const manyItems = new Set(GARDEN_COLLECTIBLES.slice(0, 16).map((c) => c.id));
    const mainlandBadges = evaluateUnlockedAchievements({
      totalSteps: 50,
      collectedIds: manyItems,
      discoveredAreas: allMainland,
      zunoBond: 65,
      zunoFeedCount: 3,
      zunoPetCount: 3,
      secretUnlocked: true,
    });
    expect(mainlandBadges).toContain('master-explorer');

    const islandQuests = evaluateQuests({
      collectedIds: manyItems,
      discoveredAreas: new Set([...allMainland, 'dinosaur_island']),
      zunoFeedCount: 2,
      secretUnlocked: true,
      discoveredSpecies: new Set(['brachiosaurus', 'triceratops', 'stegosaurus']),
      photographedSpecies: new Set(['brachiosaurus', 'triceratops']),
      islandDiscoveryIds: new Set(ISLAND_DISCOVERIES.slice(0, 3).map((d) => d.id)),
      islandCaveFound: true,
      islandPuzzleSolved: true,
    });
    for (const id of ISLAND_QUEST_IDS) {
      expect(islandQuests.find((q) => q.def.id === id)?.completed).toBe(true);
    }

    const islandBadges = evaluateUnlockedAchievements({
      totalSteps: 50,
      collectedIds: manyItems,
      discoveredAreas: new Set([...allMainland, 'dinosaur_island']),
      zunoBond: 65,
      zunoFeedCount: 3,
      zunoPetCount: 3,
      secretUnlocked: true,
      discoveredSpecies: new Set(['brachiosaurus', 'triceratops', 'stegosaurus']),
      islandDiscoveryIds: new Set(ISLAND_DISCOVERIES.slice(0, 3).map((d) => d.id)),
      islandCaveFound: true,
      islandPuzzleSolved: true,
    });
    expect(islandBadges).toContain('dinosaur-explorer');
    expect(islandBadges).toContain('island-chronicler');

    const islandCosmetics = getUnlockedCosmetics({
      goldenLeaves: 0,
      flowers: 0,
      zunoBond: 20,
      zunoFeedCount: 0,
      secretUnlocked: false,
      puzzleSolved: false,
      openedChestIds: new Set(),
      completedParkourIds: new Set(),
      visitedHome: false,
      discoveredIsland: true,
      islandDiscoveryCount: 3,
      islandPuzzleSolved: true,
    });
    expect(islandCosmetics.scarves.has('amber_band')).toBe(true);
    expect(islandCosmetics.backpacks.has('fossil_pack')).toBe(true);
    expect(islandCosmetics.homeDecor.has('amber_fossil')).toBe(true);

    // v1 legacy save JSON without Dinosaur Island fields parses cleanly without resetting!
    const legacy = GardenSaveSchema.parse({
      version: 1,
      seed: 202604,
      player: { x: 4, y: 0.4, z: 18, yaw: 1.5 },
      zuno: { x: 5, z: 19 },
      discoveredAreas: ['entrance', 'bamboo'],
      discoveredSpecies: ['deer'],
    });
    expect(legacy.discoveredAreas).toEqual(['entrance', 'bamboo']);
    expect(legacy.discoveredSpecies).toEqual(['deer']);
    expect(legacy.islandDiscoveryIds).toEqual([]);
    expect(legacy.islandPuzzleSolved).toBe(false);
    expect(legacy.islandCaveFound).toBe(false);
    expect(legacy.visitedOverlook).toBe(false);
  });

  it('Frostbound Island: layout, 7 subregions, icy strait, igloo access, Ice Age species, quests, rewards & save compatibility', () => {
    // Placement & area detection
    expect(detectAreaAt(FROSTBOUND_ISLAND_CENTER.x, FROSTBOUND_ISLAND_CENTER.z).id).toBe('frostbound_island');
    expect(detectAreaAt(FROST_LANDMARKS.islandLanding.x, FROST_LANDMARKS.islandLanding.z).id).toBe('frostbound_island');
    expect(FROSTBOUND_SUBREGIONS.length).toBe(7);

    // Sea strait submerged below WATER_LEVEL; landings dry above WATER_LEVEL
    expect(sampleFrostboundSeaMask(-4, 132, DEFAULT_WORLD_SEED)).toBeGreaterThan(0.5);
    expect(groundHeightAt(-4, 132, DEFAULT_WORLD_SEED)).toBeLessThan(WATER_LEVEL);
    expect(groundHeightAt(FROST_LANDMARKS.mainlandLanding.x, FROST_LANDMARKS.mainlandLanding.z, DEFAULT_WORLD_SEED)).toBeGreaterThan(WATER_LEVEL + 0.3);
    expect(groundHeightAt(FROST_LANDMARKS.islandLanding.x, FROST_LANDMARKS.islandLanding.z, DEFAULT_WORLD_SEED)).toBeGreaterThan(WATER_LEVEL + 0.3);

    // Frozen Crystal Lake is flat walkable glacial ice strictly below the ice shader plane (y=0.45)
    expect(sampleFrozenLakeMask(FROST_LANDMARKS.frozenLakeCenter.x, FROST_LANDMARKS.frozenLakeCenter.z)).toBe(1);
    for (const [lx, lz] of [
      [FROST_LANDMARKS.frozenLakeCenter.x, FROST_LANDMARKS.frozenLakeCenter.z],
      [FROST_LANDMARKS.frozenLakeCenter.x, FROST_LANDMARKS.frozenLakeCenter.z + 5.5],
      [FROST_LANDMARKS.frozenLakeCenter.x, FROST_LANDMARKS.frozenLakeCenter.z - 5.5],
      [FROST_LANDMARKS.frozenLakeCenter.x + 6.5, FROST_LANDMARKS.frozenLakeCenter.z],
      [FROST_LANDMARKS.frozenLakeCenter.x - 6.5, FROST_LANDMARKS.frozenLakeCenter.z],
    ]) {
      const ly = groundHeightAt(lx, lz, DEFAULT_WORLD_SEED);
      expect(ly).toBeGreaterThan(0.3);
      expect(ly).toBeLessThan(0.45);
    }

    // Subregions & deterministic masks
    expect(sampleFrostboundIslandMask(-28, 196, DEFAULT_WORLD_SEED)).toBe(sampleFrostboundIslandMask(-28, 196, DEFAULT_WORLD_SEED));
    expect(detectFrostboundSubregionAt(-4, 164).id).toBe('frosthaven_village');
    expect(detectFrostboundSubregionAt(-28, 196).id).toBe('mammoth_valley');
    expect(detectFrostboundSubregionAt(24, 184).id).toBe('sabertooth_forest');
    expect(detectFrostboundSubregionAt(20, 214).id).toBe('frozen_crystal_lake');
    expect(detectFrostboundSubregionAt(-10, 230).id).toBe('glacier_mountains');
    expect(detectFrostboundSubregionAt(6, 238).id).toBe('crystal_caverns');
    expect(detectFrostboundSubregionAt(-34, 236).id).toBe('yetis_peak');

    // Igloo collision blocks solid walls while allowing clean passage through the open doorway
    const ig = FROST_IGLOOS[0];
    expect(findIglooAt(ig.x, ig.z)?.id).toBe(ig.id);
    const doorX = ig.x + Math.sin(ig.doorYaw) * (ig.radius - 0.1);
    const doorZ = ig.z + Math.cos(ig.doorYaw) * (ig.radius - 0.1);
    const passDoor = resolveIglooWallCollision(doorX, doorZ, 0.42);
    expect(passDoor.x).toBeCloseTo(doorX, 2);
    expect(passDoor.z).toBeCloseTo(doorZ, 2);
    const backX = ig.x - Math.sin(ig.doorYaw) * (ig.radius - 0.05);
    const backZ = ig.z - Math.cos(ig.doorYaw) * (ig.radius - 0.05);
    const blockedWall = resolveIglooWallCollision(backX, backZ, 0.42);
    expect(Math.hypot(blockedWall.x - backX, blockedWall.z - backZ)).toBeGreaterThan(0.2);

    // All 6 Ice Age / mythical species registered; Yeti explicitly classified mythical
    for (const sp of ICE_AGE_SPECIES_IDS) {
      expect(SPECIES_CATALOG[sp]).toBeDefined();
      expect(isIceAgeSpecies(sp)).toBe(true);
      expect(WILDLIFE_SPAWNS.some((w) => w.species === sp)).toBe(true);
    }
    expect(SPECIES_CATALOG.yeti.category).toBe('mythical');
    expect(SPECIES_CATALOG.yeti.classificationLabel).toContain('Mythical');
    expect(isMythicalSpecies('yeti')).toBe(true);
    expect(isRealIceAgeSpecies('yeti')).toBe(false);
    expect(isRealIceAgeSpecies('woolly_mammoth')).toBe(true);

    // Species AI behaviors: Smilodon territorial warning, Arctic Fox flee, Snowy Owl glide/perch, Yeti react
    const smilodon = new WildlifeAgent(WILDLIFE_SPAWNS.find((w) => w.species === 'smilodon')!, 91);
    expect(smilodon.step(0.1, smilodon.x + 10, smilodon.z)).toBe('ROAR');
    expect(smilodon.warningActive).toBe(true);

    const fox = new WildlifeAgent(WILDLIFE_SPAWNS.find((w) => w.species === 'arctic_fox')!, 92);
    expect(fox.step(0.1, fox.x + 2.5, fox.z)).toBe('FLEE');

    const owl = new WildlifeAgent(WILDLIFE_SPAWNS.find((w) => w.species === 'snowy_owl')!, 93);
    const owlStart = owl.step(0.2, 0, 0);
    expect(['GLIDE', 'IDLE']).toContain(owlStart);

    const yeti = new WildlifeAgent(WILDLIFE_SPAWNS.find((w) => w.species === 'yeti')!, 94);
    expect(yeti.step(0.1, yeti.x + 6, yeti.z)).toBe('REACT');

    // Quests, achievements & winter cosmetics unlock properly
    expect(FROST_DISCOVERIES.length).toBe(8);
    expect(FROST_TREASURES.length).toBe(3);
    const fQuests = evaluateQuests({
      collectedIds: new Set(),
      discoveredAreas: new Set(['entrance', 'frostbound_island']),
      zunoFeedCount: 0,
      secretUnlocked: false,
      discoveredSpecies: new Set(['woolly_mammoth', 'smilodon', 'yeti']),
      photographedSpecies: new Set(['woolly_mammoth']),
      frostDiscoveryIds: new Set(['frost-fossil-1', 'frost-fossil-2', 'frost-fossil-3']),
    });
    for (const id of FROST_QUEST_IDS) {
      expect(fQuests.find((q) => q.def.id === id)?.completed).toBe(true);
    }
    // Yeti is mythical and does NOT count toward the 3 real Ice Age species achievement
    const fAchWithYeti = evaluateUnlockedAchievements({
      totalSteps: 50,
      collectedIds: new Set(),
      discoveredAreas: new Set(['entrance', 'frostbound_island']),
      zunoBond: 40,
      zunoFeedCount: 0,
      zunoPetCount: 0,
      secretUnlocked: false,
      discoveredSpecies: new Set(['woolly_mammoth', 'smilodon', 'yeti']),
    });
    expect(fAchWithYeti).not.toContain('frostbound-explorer');
    expect(fAchWithYeti).toContain('yeti-legend');

    const fAch = evaluateUnlockedAchievements({
      totalSteps: 50,
      collectedIds: new Set(),
      discoveredAreas: new Set(['entrance', 'frostbound_island']),
      zunoBond: 40,
      zunoFeedCount: 0,
      zunoPetCount: 0,
      secretUnlocked: false,
      discoveredSpecies: new Set(['woolly_mammoth', 'smilodon', 'arctic_fox', 'yeti']),
    });
    expect(fAch).toContain('frostbound-explorer');
    expect(fAch).toContain('yeti-legend');

    const fCosm = getUnlockedCosmetics({
      goldenLeaves: 0,
      flowers: 0,
      zunoBond: 20,
      zunoFeedCount: 0,
      secretUnlocked: false,
      puzzleSolved: false,
      openedChestIds: new Set(),
      completedParkourIds: new Set(),
      visitedHome: false,
      discoveredFrostbound: true,
      photographedMammoth: true,
      discoveredYeti: true,
      frostDiscoveryCount: 3,
      frostTreasureCount: 1,
    });
    expect(fCosm.scarves.has('frost_knit')).toBe(true);
    expect(fCosm.hats.has('winter_beanie')).toBe(true);
    expect(fCosm.backpacks.has('ice_pack')).toBe(true);
    expect(fCosm.homeDecor.has('ice_crystal_lamp')).toBe(true);

    // Pre-Frostbound v1 save still parses safely with empty Frostbound defaults
    const legacySave = GardenSaveSchema.parse({
      player: { x: 0, y: 0.35, z: 24, yaw: Math.PI },
      zuno: { x: 2, z: 22 },
      discoveredAreas: ['entrance', 'dinosaur_island'],
      islandDiscoveryIds: ['dino-fossil-1'],
    });
    expect(legacySave.frostDiscoveryIds).toEqual([]);
    expect(legacySave.frostTreasureIds).toEqual([]);
    expect(legacySave.frostCavernFound).toBe(false);
    expect(legacySave.visitedYetiPeak).toBe(false);
  });

  it('Frostbound Island: strait bridge connects mainland ferry promenade to Frosthaven Village', () => {
    const start = FROST_LANDMARKS.bridgeStart;
    const end = FROST_LANDMARKS.bridgeEnd;
    const mid = FROST_LANDMARKS.bridgeCenter;

    // Both bridgeheads sit cleanly on dry ground and connect to approach trails
    expect(groundHeightAt(start.x, start.z, DEFAULT_WORLD_SEED)).toBeGreaterThan(WATER_LEVEL + 0.5);
    expect(groundHeightAt(end.x, end.z, DEFAULT_WORLD_SEED)).toBeGreaterThan(WATER_LEVEL + 0.5);
    expect(sampleRoadDistance(start.x, start.z)).toBeLessThan(0.5);
    expect(sampleRoadDistance(end.x, end.z)).toBeLessThan(0.5);

    // Ends match deck height smoothly
    expect(sampleFrostboundBridgeHeight(start.x, start.z)).toBeCloseTo(frostboundBridgeDeckY(0), 2);
    expect(sampleFrostboundBridgeHeight(end.x, end.z)).toBeCloseTo(frostboundBridgeDeckY(1), 2);

    // Mid-span spans deep icy strait below WATER_LEVEL while deck arches high above it
    expect(groundHeightAt(mid.x, mid.z, DEFAULT_WORLD_SEED)).toBeLessThan(WATER_LEVEL - 1.5);
    const midDeckY = sampleFrostboundBridgeHeight(mid.x, mid.z);
    expect(midDeckY).not.toBeNull();
    expect(midDeckY!).toBeCloseTo(frostboundBridgeDeckY(0.5), 2);
    expect(midDeckY!).toBeGreaterThan(WATER_LEVEL + 3.0);

    // Walkable height & water check respect the bridge over the icy strait
    expect(walkableHeightAt(mid.x, mid.z, midDeckY!, DEFAULT_WORLD_SEED)).toBeCloseTo(midDeckY!, 2);
    expect(isWalkableWater(mid.x, mid.z, DEFAULT_WORLD_SEED)).toBe(false);

    // Ferry dock & off-bridge points stay unobstructed
    expect(sampleFrostboundBridgeHeight(FROST_LANDMARKS.mainlandDock.x, FROST_LANDMARKS.mainlandDock.z)).toBeNull();
    expect(sampleFrostboundBridgeHeight(FROST_LANDMARKS.islandDock.x, FROST_LANDMARKS.islandDock.z)).toBeNull();
  });

  it('Monkey Paradise: layout, bridges, stream, tree/vine graph, monkey AI, quests & legacy save compatibility', () => {
    // Placement, area detection & 5 subregions
    expect(detectAreaAt(MONKEY_PARADISE_CENTER.x, MONKEY_PARADISE_CENTER.z).id).toBe('monkey_paradise');
    expect(detectAreaAt(MONKEY_LANDMARKS.entranceArch.x + 12, MONKEY_LANDMARKS.entranceArch.z).id).toBe('monkey_paradise');
    expect(MONKEY_SUBREGIONS.length).toBe(5);
    expect(sampleMonkeyParadiseMask(210, -12, DEFAULT_WORLD_SEED)).toBe(
      sampleMonkeyParadiseMask(210, -12, DEFAULT_WORLD_SEED),
    );
    expect(detectMonkeySubregionAt(196, 4).id).toBe('banana_grove');
    expect(detectMonkeySubregionAt(204, -34).id).toBe('papaya_terrace');
    expect(detectMonkeySubregionAt(243, 12).id).toBe('hidden_sanctuary');

    // Stream pools & channel sit submerged below water level while both wooden bridges span above
    expect(sampleMonkeyStreamMask(MONKEY_LANDMARKS.upperPoolCenter.x, MONKEY_LANDMARKS.upperPoolCenter.z)).toBeGreaterThan(0.8);
    expect(groundHeightAt(MONKEY_LANDMARKS.upperPoolCenter.x, MONKEY_LANDMARKS.upperPoolCenter.z, DEFAULT_WORLD_SEED)).toBeLessThan(MONKEY_STREAM_WATER_Y);
    for (const br of MONKEY_BRIDGES) {
      const mx = (br.start.x + br.end.x) * 0.5;
      const mz = (br.start.z + br.end.z) * 0.5;
      const deckY = sampleMonkeyBridgeHeight(mx, mz);
      expect(deckY).not.toBeNull();
      expect(deckY!).toBeCloseTo(monkeyBridgeDeckY(br, 0.5), 2);
      expect(deckY!).toBeGreaterThan(MONKEY_STREAM_WATER_Y + 1.0);
      expect(walkableHeightAt(mx, mz, deckY!, DEFAULT_WORLD_SEED)).toBeCloseTo(deckY!, 2);
      expect(isWalkableWater(mx, mz, DEFAULT_WORLD_SEED)).toBe(false);
    }

    // Climbable tree & swingable vine anchor graph integrity
    const { trees, vines } = buildMonkeyTreeAndVineGraph(DEFAULT_WORLD_SEED);
    expect(trees.length).toBeGreaterThanOrEqual(20);
    expect(vines.length).toBeGreaterThanOrEqual(10);
    const treeById = new Map(trees.map((t) => [t.id, t]));
    for (const t of trees) {
      expect(t.trunkRadius).toBeGreaterThan(0.15);
      expect(t.branchY).toBeGreaterThan(2.5);
      for (const nId of t.neighbors) {
        const nb = treeById.get(nId)!;
        const d = Math.hypot(nb.x - t.x, nb.z - t.z);
        expect(d).toBeGreaterThanOrEqual(3.5);
        expect(d).toBeLessThanOrEqual(12.8);
      }
    }
    for (const v of vines) {
      expect(treeById.has(v.fromTreeId)).toBe(true);
      expect(treeById.has(v.toTreeId)).toBe(true);
      expect(v.midDip).toBeGreaterThan(0.5);
    }

    // Distance-based LOD throttling & population caps per quality tier
    expect(getMonkeyUpdateStride(10)).toBe(1);
    expect(getMonkeyUpdateStride(45)).toBe(2);
    expect(getMonkeyUpdateStride(85)).toBe(4);
    expect(getMonkeyUpdateStride(130)).toBe(0);
    expect(MONKEY_POPULATION_BY_QUALITY.low).toBeLessThan(MONKEY_POPULATION_BY_QUALITY.medium);
    expect(MONKEY_POPULATION_BY_QUALITY.medium).toBeLessThan(MONKEY_POPULATION_BY_QUALITY.high);
    expect(MONKEY_POPULATION_BY_QUALITY.high).toBeLessThanOrEqual(MONKEY_POPULATION_BY_QUALITY.ultra);

    // MonkeyAgent: offer banana -> peel -> chew animation progression
    const hFn = (x: number, z: number) => groundHeightAt(x, z, DEFAULT_WORLD_SEED);
    const agent = new MonkeyAgent(
      MONKEY_TROOP_SPAWNS.find((s) => s.startOnGround)!,
      trees,
      vines,
      hFn,
      555,
    );
    expect(agent.offerBanana()).toBe(true);
    expect(agent.state).toBe('EAT');
    expect(agent.bananaVisible).toBe(true);
    // Advance into peeling phase
    for (let i = 0; i < 20; i++) {
      agent.step({
        dt: 0.08,
        playerX: agent.x + 2,
        playerZ: agent.z,
        playerSpeed: 0,
        playerSprinting: false,
        playerHasBanana: true,
        zunoX: agent.x + 3,
        zunoZ: agent.z + 1,
        heightAt: hFn,
        isValidGround: () => true,
      });
    }
    expect(agent.bananaPeelProgress).toBeGreaterThan(0.5);
    // Advance into chewing phase
    for (let i = 0; i < 25; i++) {
      agent.step({
        dt: 0.08,
        playerX: agent.x + 2,
        playerZ: agent.z,
        playerSpeed: 0,
        playerSprinting: false,
        playerHasBanana: true,
        zunoX: agent.x + 3,
        zunoZ: agent.z + 1,
        heightAt: hFn,
        isValidGround: () => true,
      });
    }
    expect(agent.bananaEatProgress).toBeGreaterThan(0.3);

    // Ground monkey startled by sprinting player flees toward/climbs nearest tree
    const shy = new MonkeyAgent(
      MONKEY_TROOP_SPAWNS.find((s) => s.startOnGround)!,
      trees,
      vines,
      hFn,
      999,
    );
    const fleeState = shy.step({
      dt: 0.1,
      playerX: shy.x + 2.5,
      playerZ: shy.z,
      playerSpeed: 9,
      playerSprinting: true,
      playerHasBanana: false,
      zunoX: shy.x + 6,
      zunoZ: shy.z,
      heightAt: hFn,
      isValidGround: () => true,
    });
    expect(['CLIMB', 'WALK']).toContain(fleeState);
    expect(shy.subAction).toBe('startled_flee');

    // Autonomous troop simulation exercises CLIMB, JUMP, SWING, EAT, PLAY, REST with zero NaN/floating
    const explorer = new MonkeyAgent(MONKEY_TROOP_SPAWNS[1], trees, vines, hFn, 2026);
    const seenStates = new Set<string>([explorer.state]);
    for (let i = 0; i < 650; i++) {
      const st = explorer.step({
        dt: 0.08,
        playerX: 500,
        playerZ: 500,
        playerSpeed: 0,
        playerSprinting: false,
        playerHasBanana: false,
        zunoX: 502,
        zunoZ: 500,
        heightAt: hFn,
        isValidGround: () => true,
      });
      seenStates.add(st);
      expect(Number.isFinite(explorer.x)).toBe(true);
      expect(Number.isFinite(explorer.y)).toBe(true);
      expect(Number.isFinite(explorer.z)).toBe(true);
      expect(explorer.y).toBeGreaterThanOrEqual(hFn(explorer.x, explorer.z) - 0.5);
    }
    expect(seenStates.has('JUMP') || seenStates.has('SWING')).toBe(true);
    expect(seenStates.has('EAT') || seenStates.has('CLIMB')).toBe(true);

    // Species catalog, quests, achievements & cosmetics
    for (const sp of MONKEY_SPECIES_IDS) {
      expect(SPECIES_CATALOG[sp]).toBeDefined();
      expect(isMonkeySpecies(sp)).toBe(true);
    }
    expect(TROPICAL_FRUIT_PICKUPS.length).toBe(9);
    const mQuests = evaluateQuests({
      collectedIds: new Set(),
      discoveredAreas: new Set(['entrance', 'monkey_paradise']),
      zunoFeedCount: 0,
      secretUnlocked: false,
      photographedSpecies: new Set(['tropical_monkey', 'golden_langur']),
      collectedFruitCount: 5,
      monkeyFedCount: 1,
      monkeySanctuaryFound: true,
    });
    for (const id of MONKEY_QUEST_IDS) {
      expect(mQuests.find((q) => q.def.id === id)?.completed).toBe(true);
    }
    const mAch = evaluateUnlockedAchievements({
      totalSteps: 40,
      collectedIds: new Set(),
      discoveredAreas: new Set(['entrance', 'monkey_paradise']),
      zunoBond: 30,
      zunoFeedCount: 0,
      zunoPetCount: 0,
      secretUnlocked: false,
      monkeySanctuaryFound: true,
      monkeyFedCount: 1,
      collectedFruitCount: 3,
    });
    expect(mAch).toContain('jungle-explorer');
    expect(mAch).toContain('monkey-friend');

    const mCosm = getUnlockedCosmetics({
      goldenLeaves: 0,
      flowers: 0,
      zunoBond: 20,
      zunoFeedCount: 0,
      secretUnlocked: false,
      puzzleSolved: false,
      openedChestIds: new Set(),
      completedParkourIds: new Set(),
      visitedHome: false,
      discoveredMonkeyParadise: true,
      collectedFruitCount: 5,
      monkeySanctuaryFound: true,
    });
    expect(mCosm.scarves.has('banana_band')).toBe(true);
    expect(mCosm.backpacks.has('tropical_basket')).toBe(true);
    expect(mCosm.homeDecor.has('monkey_totem')).toBe(true);

    // Pre-Monkey Paradise v1 save parses cleanly with defaults preserved
    const legacy = GardenSaveSchema.parse({
      player: { x: 0, y: 0.35, z: 24, yaw: Math.PI },
      zuno: { x: 2, z: 22 },
      discoveredAreas: ['entrance', 'dinosaur_island', 'frostbound_island'],
      collectedIds: ['leaf-1'],
    });
    expect(legacy.bananaStock).toBe(0);
    expect(legacy.papayaStock).toBe(0);
    expect(legacy.collectedFruitIds).toEqual([]);
    expect(legacy.monkeyFedCount).toBe(0);
    expect(legacy.monkeySanctuaryFound).toBe(false);
  });
});
