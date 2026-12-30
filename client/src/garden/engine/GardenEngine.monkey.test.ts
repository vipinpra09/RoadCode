// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MONKEY_LANDMARKS } from '../core/monkeyParadise';
import { gardenStore } from '../state/gardenStore';

const createMonkeyMock = vi.fn();

vi.mock('./monkeyParadiseWorld', () => ({
  createMonkeyParadiseWorld: (...args: unknown[]) => createMonkeyMock(...args),
}));

import { GardenEngine } from './GardenEngine';

function createFakeEngine() {
  const engine = Object.create(GardenEngine.prototype) as Record<string, any>;
  engine.seed = 202604;
  engine.settings = { quality: 'medium', timeOfDay: 'morning', weather: 'clear' };
  engine.px = 0;
  engine.pz = 24;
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
    playDiscovery: vi.fn(),
    playCollect: vi.fn(),
    playMonkeyChatter: vi.fn(),
  };
  engine.zuno = {
    commandMode: 'follow',
    x: 0,
    y: 0,
    z: 0,
    progress: { bond: 20, happiness: 80, hunger: 75, petCount: 0, feedCount: 0, playCount: 0, callCount: 0 },
    celebrateCollectible: vi.fn(),
  };
  engine.discoveredAreas = new Set(['entrance', 'monkey_paradise']);
  engine.collectedFruitIds = new Set();
  engine.bananaStock = 0;
  engine.papayaStock = 0;
  engine.monkeyFedCount = 0;
  engine.monkeySanctuaryFound = false;
  engine.monkeyWorld = null;
  engine.monkeyLoading = false;
  engine.monkeyLoaded = false;
  engine.monkeyLoadPromise = null;
  engine.monkeyLoadForce = false;
  engine.monkeyAutoLoadRetryAfter = 0;
  engine.ferryTimeoutId = null;
  engine.travelInProgress = false;
  engine.travelToken = 0;
  engine.disposed = false;
  engine.currentAreaId = 'entrance';
  engine.currentSubregionName = null;
  engine.applyMonkeyAtmosphere = vi.fn();
  engine.evaluateGoalsAndAchievements = vi.fn();
  engine.syncStoreFull = vi.fn();
  engine.persistProgress = vi.fn();
  return engine;
}

describe('GardenEngine Monkey Paradise lazy loading & disposal', () => {
  beforeEach(() => {
    gardenStore.resetForMount();
    createMonkeyMock.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lazy-loads Monkey Paradise on fast travel and disposes cleanly on leaving', async () => {
    const fakeBundle = {
      group: { name: 'MonkeyParadiseWorld' },
      syncState: vi.fn(),
      dispose: vi.fn(),
    };
    createMonkeyMock.mockReturnValue(fakeBundle);

    const engine = createFakeEngine();
    engine.fastTravelToRegion('monkey_paradise');
    expect(gardenStore.getState().ferryTransition?.active).toBe(true);

    await new Promise((r) => setTimeout(r, 15));

    expect(engine.monkeyWorld).toBe(fakeBundle);
    expect(engine.monkeyLoaded).toBe(true);
    expect(engine.currentAreaId).toBe('monkey_paradise');
    expect(engine.px).toBe(MONKEY_LANDMARKS.entranceArch.x + 6);
    expect(gardenStore.getState().ferryTransition).toBeNull();

    // Travel back to entrance unloads & disposes GPU bundle cleanly
    engine.fastTravelToRegion('entrance');
    expect(fakeBundle.dispose).toHaveBeenCalledTimes(1);
    expect(engine.scene.remove).toHaveBeenCalledWith(fakeBundle.group);
    expect(engine.monkeyWorld).toBeNull();
    expect(engine.monkeyLoaded).toBe(false);
  });

  it('recovers cleanly when lazy import fails and never teleports the player', async () => {
    createMonkeyMock.mockImplementationOnce(() => {
      throw new Error('Chunk load error');
    });

    const engine = createFakeEngine();
    engine.fastTravelToRegion('monkey_paradise');

    await new Promise((r) => setTimeout(r, 15));

    expect(engine.travelInProgress).toBe(false);
    expect(engine.monkeyWorld).toBeNull();
    expect(engine.px).toBe(0);
    expect(gardenStore.getState().ferryTransition).toBeNull();
    expect(gardenStore.getState().toasts.some((t) => /failed to load/i.test(t.title))).toBe(true);
  });
});
