// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROST_LANDMARKS } from '../core/frostboundIsland';
import { gardenStore } from '../state/gardenStore';

const createFrostMock = vi.fn();

vi.mock('./frostboundIslandWorld', () => ({
  createFrostboundIslandWorld: (...args: unknown[]) => createFrostMock(...args),
}));

import { GardenEngine } from './GardenEngine';

function createFakeEngine() {
  const engine = Object.create(GardenEngine.prototype) as Record<string, any>;
  engine.seed = 202604;
  engine.settings = { quality: 'high', timeOfDay: 'afternoon', weather: 'clear' };
  engine.px = FROST_LANDMARKS.mainlandLanding.x;
  engine.pz = FROST_LANDMARKS.mainlandLanding.z;
  engine.py = 0;
  engine.vx = 0;
  engine.vy = 0;
  engine.vz = 0;
  engine.elapsed = 0;
  engine.playerYaw = 0;
  engine.camTargetYaw = 0;
  engine.camYaw = 0;
  engine.camPivot = { set: vi.fn() };
  engine.chunks = { update: vi.fn() };
  engine.scene = { add: vi.fn(), remove: vi.fn() };
  engine.audio = {
    playDinosaurAmbience: vi.fn(),
    playDiscovery: vi.fn(),
  };
  engine.zuno = {
    commandMode: 'follow',
    x: 0,
    y: 0,
    z: 0,
    celebrateCollectible: vi.fn(),
  };
  engine.discoveredAreas = new Set(['entrance']);
  engine.frostDiscoveryIds = new Set();
  engine.frostTreasureIds = new Set();
  engine.frostWorld = null;
  engine.frostLoading = false;
  engine.frostLoaded = false;
  engine.frostLoadPromise = null;
  engine.frostLoadForce = false;
  engine.frostAutoLoadRetryAfter = 0;
  engine.ferryTimeoutId = null;
  engine.travelInProgress = false;
  engine.travelToken = 0;
  engine.disposed = false;
  engine.currentAreaId = 'grasslands';
  engine.currentSubregionName = null;
  engine.applyFrostAtmosphere = vi.fn();
  engine.evaluateGoalsAndAchievements = vi.fn();
  engine.syncStoreFull = vi.fn();
  engine.persistProgress = vi.fn();
  return engine;
}

describe('GardenEngine Frostbound ferry loading and concurrency safety', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    gardenStore.resetForMount();
    createFrostMock.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('recovers cleanly from Frostbound ferry load failure and allows retry without getting stuck', async () => {
    createFrostMock.mockImplementationOnce(() => {
      throw new Error('Network chunk failure');
    });
    const fakeBundle = {
      group: { name: 'FrostboundIslandWorld' },
      syncState: vi.fn(),
      dispose: vi.fn(),
    };
    createFrostMock.mockImplementationOnce(() => fakeBundle);

    const engine = createFakeEngine();

    // First attempt fails
    engine.crossFrostFerry(true);
    expect(gardenStore.getState().ferryTransition?.active).toBe(true);

    await vi.advanceTimersByTimeAsync(700);
    await Promise.resolve();

    expect(gardenStore.getState().ferryTransition).toBeNull();
    expect(engine.travelInProgress).toBe(false);
    expect(engine.frostWorld).toBeNull();
    expect(engine.pz).toBe(FROST_LANDMARKS.mainlandLanding.z);
    expect(
      gardenStore.getState().toasts.some((t) => /failed to load/i.test(t.title)),
    ).toBe(true);

    // Retry immediately succeeds
    engine.crossFrostFerry(true);
    await vi.advanceTimersByTimeAsync(700);
    await Promise.resolve();

    expect(gardenStore.getState().ferryTransition).toBeNull();
    expect(engine.travelInProgress).toBe(false);
    expect(engine.frostWorld).toBe(fakeBundle);
    expect(engine.pz).toBe(FROST_LANDMARKS.islandLanding.z);
    expect(engine.discoveredAreas.has('frostbound_island')).toBe(true);
    expect(createFrostMock).toHaveBeenCalledTimes(2);
  });

  it('prevents overlapping travel transitions and coalesces concurrent Frostbound loads', async () => {
    const fakeBundle = {
      group: { name: 'FrostboundIslandWorld' },
      syncState: vi.fn(),
      dispose: vi.fn(),
    };
    createFrostMock.mockReturnValue(fakeBundle);

    const engine = createFakeEngine();
    // Move far away to verify passive load upgrades to force=true when ferry starts
    engine.px = 500;
    engine.pz = 500;
    engine.discoveredAreas.add('frostbound_island');

    // Start overlapping passive load + ferry + dinosaur ferry + fast travel
    const passivePromise = engine.ensureFrostWorldLoaded(false);
    engine.crossFrostFerry(true);
    engine.crossFerry(true);
    engine.fastTravelToRegion('entrance');

    expect(await passivePromise).toBe(true);
    expect(engine.audio.playDinosaurAmbience).toHaveBeenCalledTimes(1);
    expect(engine.syncStoreFull).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(700);
    await Promise.resolve();

    expect(createFrostMock).toHaveBeenCalledTimes(1);
    expect(engine.frostWorld).toBe(fakeBundle);
    expect(engine.pz).toBe(FROST_LANDMARKS.islandLanding.z);
    expect(engine.travelInProgress).toBe(false);
    expect(gardenStore.getState().ferryTransition).toBeNull();
  });

  it('clears overlay and does not teleport on fast-travel load failure', async () => {
    createFrostMock.mockImplementationOnce(() => {
      throw new Error('Chunk unavailable');
    });

    const engine = createFakeEngine();
    engine.discoveredAreas.add('frostbound_island');
    const startZ = engine.pz;

    engine.fastTravelToRegion('frostbound_island');
    expect(gardenStore.getState().ferryTransition?.active).toBe(true);

    await Promise.resolve();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(10);

    expect(gardenStore.getState().ferryTransition).toBeNull();
    expect(engine.travelInProgress).toBe(false);
    expect(engine.pz).toBe(startZ);
    expect(
      gardenStore.getState().toasts.some((t) => /failed to load/i.test(t.title)),
    ).toBe(true);
  });
});
