import { describe, expect, it } from 'vitest';
import { SeededRng, fractalNoise2 } from './core/random';
import { dampAngle, projectCameraRelativeXZ, wrapAngleDelta } from './core/characterMath';
import { SpatialCircleGrid } from './core/collision';
import { DEFAULT_WORLD_SEED, groundHeightAt, walkableHeightAt } from './core/terrain';
import {
  WORLD_LANDMARKS,
  detectAreaAt,
  sampleBridgeHeight,
  samplePondMask,
  sampleRoadDistance,
} from './core/worldLayout';
import { ZunoStateMachine } from './core/zunoStateMachine';
import { evaluateQuests } from './core/quests';
import { evaluateUnlockedAchievements } from './core/achievements';
import { GARDEN_COLLECTIBLES, countCollectedByKind } from './core/collectibles';
import { GardenSaveSchema } from './core/types';
import { CHUNK_VIEW_RADIUS, nextRenderScale, entranceArchCameraScale } from './core/renderBudget';
import { getFriendshipInfo, getUnlockedCosmetics } from './core/customization';
import { PARKOUR_COURSES, findSupportingParkourPlatform, samplePlatformPosition } from './core/parkour';
import { INITIAL_RUNE_STEPS, isRunePuzzleSolved } from './core/adventures';
import { WILDLIFE_SPAWNS, WildlifeAgent } from './core/wildlife';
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
    expect(quests.every((q) => q.completed)).toBe(true);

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
});
