import { useState } from 'react';
import { Check, Home, Lock, Map as MapIcon, Minus, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import {
  ALL_SPECIES_IDS,
  SPECIES_CATALOG,
  type WildlifeCategory,
} from '../core/wildlife';
import { ISLAND_LANDMARKS } from '../core/dinosaurIsland';
import { FROST_LANDMARKS } from '../core/frostboundIsland';
import { MONKEY_LANDMARKS } from '../core/monkeyParadise';
import {
  AURA_OPTIONS,
  BACKPACK_OPTIONS,
  HAT_OPTIONS,
  HOME_DECOR_OPTIONS,
  SCARF_OPTIONS,
  getFriendshipInfo,
  getUnlockedCosmetics,
  type HomeDecorId,
  type ZunoCustomization,
} from '../core/customization';
import { PANDA_HOME_POS, SECRET_CAVES, TREASURE_CHESTS } from '../core/adventures';
import { PARKOUR_COURSES } from '../core/parkour';
import { GARDEN_AREAS, getWorldMapBounds } from '../core/worldLayout';
import type { GardenAreaId } from '../core/types';
import { gardenStore, useGardenSelector } from '../state/gardenStore';
import { ZunoPreviewCanvas } from './ZunoPreviewCanvas';

interface GardenExpansionPanelsProps {
  onSetCustomization: (partial: Partial<ZunoCustomization>) => void;
  onToggleHomeDecor: (id: HomeDecorId) => void;
  onFastTravel: (areaId: GardenAreaId) => void;
}

export function GardenExpansionPanels({
  onSetCustomization,
  onToggleHomeDecor,
  onFastTravel,
}: GardenExpansionPanelsProps) {
  const activePanel = useGardenSelector((s) => s.activePanel);
  const customization = useGardenSelector((s) => s.customization);
  const homeDecor = useGardenSelector((s) => s.homeDecor);
  const collectedCounts = useGardenSelector((s) => s.collectedCounts);
  const zunoProgress = useGardenSelector((s) => s.zunoProgress);
  const secretUnlocked = useGardenSelector((s) => s.secretUnlocked);
  const puzzleSolved = useGardenSelector((s) => s.puzzleSolved);
  const openedChestIds = useGardenSelector((s) => s.openedChestIds);
  const parkourBestTimes = useGardenSelector((s) => s.parkourBestTimes);
  const visitedHome = useGardenSelector((s) => s.visitedHome);
  const discoveredAreas = useGardenSelector((s) => s.discoveredAreas);
  const discoveredCaveIds = useGardenSelector((s) => s.discoveredCaveIds);
  const discoveredSpecies = useGardenSelector((s) => s.discoveredSpecies);
  const photographedSpecies = useGardenSelector((s) => s.photographedSpecies);
  const islandDiscoveryIds = useGardenSelector((s) => s.islandDiscoveryIds);
  const islandPuzzleSolved = useGardenSelector((s) => s.islandPuzzleSolved);
  const frostDiscoveryIds = useGardenSelector((s) => s.frostDiscoveryIds);
  const frostTreasureIds = useGardenSelector((s) => s.frostTreasureIds);
  const collectedFruitIds = useGardenSelector((s) => s.collectedFruitIds);
  const monkeySanctuaryFound = useGardenSelector((s) => s.monkeySanctuaryFound);
  const mapCoords = useGardenSelector((s) => s.mapCoords);
  const [mapZoom, setMapZoom] = useState(1);
  const [speciesFilter, setSpeciesFilter] = useState<'all' | WildlifeCategory>('all');

  if (activePanel !== 'customize' && activePanel !== 'map' && activePanel !== 'wildlife') return null;

  const close = () => gardenStore.patch({ activePanel: 'none' });
  const friendship = getFriendshipInfo(zunoProgress.bond);
  const unlocked = getUnlockedCosmetics({
    goldenLeaves: collectedCounts.golden_leaf,
    flowers: collectedCounts.flower,
    zunoBond: zunoProgress.bond,
    zunoFeedCount: zunoProgress.feedCount,
    secretUnlocked,
    puzzleSolved,
    openedChestIds: new Set(openedChestIds),
    completedParkourIds: new Set(Object.keys(parkourBestTimes)),
    visitedHome,
    discoveredIsland: discoveredAreas.includes('dinosaur_island'),
    islandDiscoveryCount: islandDiscoveryIds.length,
    islandPuzzleSolved,
    discoveredFrostbound: discoveredAreas.includes('frostbound_island'),
    photographedMammoth: photographedSpecies.includes('woolly_mammoth'),
    discoveredYeti: discoveredSpecies.includes('yeti'),
    frostDiscoveryCount: frostDiscoveryIds.length,
    frostTreasureCount: frostTreasureIds.length,
    discoveredMonkeyParadise: discoveredAreas.includes('monkey_paradise'),
    collectedFruitCount: collectedFruitIds.length,
    monkeySanctuaryFound,
  });

  if (activePanel === 'wildlife') {
    const filteredSpecies = ALL_SPECIES_IDS.filter(
      (id) => speciesFilter === 'all' || SPECIES_CATALOG[id].category === speciesFilter,
    );
    const totalCount = ALL_SPECIES_IDS.length;
    const filterTabs: Array<{ id: 'all' | WildlifeCategory; label: string }> = [
      { id: 'all', label: `All (${totalCount})` },
      { id: 'sanctuary', label: 'Sanctuary' },
      { id: 'dinosaur', label: 'Dinosaurs' },
      { id: 'pterosaur', label: 'Pterosaurs' },
      { id: 'ice_age', label: 'Ice Age' },
      { id: 'tropical', label: 'Tropical' },
      { id: 'mythical', label: 'Mythical' },
    ];
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a1914]/70 p-4 backdrop-blur-sm">
        <div className="max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-6 text-[#edf4ec] shadow-2xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold !text-[#edf4ec]">Wildlife Journal</h2>
              <p className="text-xs text-[var(--rc-forest-muted)]">
                Discovered {discoveredSpecies.length}/{totalCount} · Photographed {photographedSpecies.length}/{totalCount} · Dino Finds {islandDiscoveryIds.length}/10 · Frost Finds {frostDiscoveryIds.length}/8
              </p>
            </div>
            <button
              type="button"
              onClick={close}
              className="rounded-lg p-1 text-[var(--rc-forest-muted)] hover:bg-[#1a3a2f] hover:text-[#edf4ec]"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSpeciesFilter(tab.id)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  speciesFilter === tab.id
                    ? 'border-[#E4A34D]/70 bg-[#2d2415] text-[#ffd89c]'
                    : 'border-[var(--rc-forest-line)] bg-[#10251e] text-[var(--rc-forest-muted)] hover:bg-[#1a3a2f]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-3">
            {filteredSpecies.map((id) => {
              const info = SPECIES_CATALOG[id];
              const found = discoveredSpecies.includes(id);
              const snapped = photographedSpecies.includes(id);
              return (
                <div
                  key={id}
                  className={`rounded-xl border p-4 ${
                    found
                      ? 'border-[#385946] bg-[#1b2f24]'
                      : 'border-[var(--rc-forest-line)] bg-[#10251e] opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{found ? info.emoji : '❓'}</span>
                      <div>
                        <p className="font-display text-sm font-bold">
                          {found ? info.name : 'Undiscovered Species'}
                        </p>
                        <p className="text-[11px] text-[var(--rc-mint)]">{info.habitat}</p>
                        <p className="text-[10px] text-[#E4A34D]">
                          {info.classificationLabel} · {info.era} · {info.diet}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                        snapped
                          ? 'bg-[#2d2415] text-[#efd092] border border-[#5e4b2a]'
                          : 'bg-[#1a3a2f] text-[var(--rc-forest-muted)]'
                      }`}
                    >
                      {snapped ? '📸 Photographed' : 'Press P nearby'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[var(--rc-forest-muted)]">
                    {found ? info.behaviorFact : `Explore ${info.habitat} to discover this species.`}
                  </p>
                  {found && (
                    <p className="mt-1 text-[10px] font-semibold text-[#8fa396]">
                      Temperament: {info.temperament}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (activePanel === 'customize') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a1914]/70 p-4 backdrop-blur-sm">
        <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-6 text-[#edf4ec] shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="size-5 text-[var(--rc-mint)]" />
              <h2 className="font-display text-xl font-bold !text-[#edf4ec]">Customize Zuno &amp; Home</h2>
            </div>
            <button
              type="button"
              onClick={close}
              className="rounded-lg p-1 text-[var(--rc-forest-muted)] hover:bg-[#1a3a2f] hover:text-[#edf4ec]"
            >
              <X className="size-5" />
            </button>
          </div>

          <div className="mt-4 grid gap-5 md:grid-cols-[240px_1fr]">
            {/* Live 3D Preview + Friendship Bar */}
            <div className="space-y-3">
              <ZunoPreviewCanvas customization={customization} />
              <div className="rounded-xl border border-[var(--rc-forest-line)] bg-[#10251e] p-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[var(--rc-mint)]">{friendship.tier}</span>
                  <span className="text-[var(--rc-forest-muted)]">Lv.{friendship.level}</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#1a3a2f]">
                  <div
                    className="h-full rounded-full bg-[#bdeec6] transition-all"
                    style={{ width: `${Math.round(friendship.progress01 * 100)}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-[var(--rc-forest-muted)]">
                  {friendship.nextTier
                    ? `Bond ${Math.round(zunoProgress.bond)}/${friendship.maxBond} → ${friendship.nextTier}`
                    : 'Maximum bond reached! Adventure Partners forever.'}
                </p>
              </div>
            </div>

            {/* Cosmetic Selectors */}
            <div className="space-y-4 text-xs">
              <div>
                <p className="mb-1.5 font-bold uppercase tracking-wider text-[var(--rc-forest-muted)]">Scarves</p>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {SCARF_OPTIONS.map((opt) => {
                    const isUnlocked = unlocked.scarves.has(opt.id);
                    const active = customization.scarf === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!isUnlocked}
                        title={isUnlocked ? opt.label : opt.unlockHint}
                        onClick={() => onSetCustomization({ scarf: opt.id })}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-[var(--rc-mint)] bg-[#263d2f] text-[#edf4ec]'
                            : isUnlocked
                              ? 'border-[var(--rc-forest-line)] bg-[#10251e] hover:bg-[#1a3a2f]'
                              : 'cursor-not-allowed border-[var(--rc-forest-line)] bg-[#10251e]/50 opacity-50'
                        }`}
                      >
                        <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: opt.color }} />
                        <span className="truncate font-semibold">{opt.label}</span>
                        {!isUnlocked && <Lock className="ml-auto size-3 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-1.5 font-bold uppercase tracking-wider text-[var(--rc-forest-muted)]">Hats</p>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {HAT_OPTIONS.map((opt) => {
                    const isUnlocked = unlocked.hats.has(opt.id);
                    const active = customization.hat === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!isUnlocked}
                        title={isUnlocked ? opt.label : opt.unlockHint}
                        onClick={() => onSetCustomization({ hat: opt.id })}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-[#e5cca0] bg-[#2d2415] text-[#efd092]'
                            : isUnlocked
                              ? 'border-[var(--rc-forest-line)] bg-[#10251e] hover:bg-[#1a3a2f]'
                              : 'cursor-not-allowed border-[var(--rc-forest-line)] bg-[#10251e]/50 opacity-50'
                        }`}
                      >
                        <span className="truncate font-semibold">{opt.label}</span>
                        {!isUnlocked && <Lock className="ml-auto size-3 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-1.5 font-bold uppercase tracking-wider text-[var(--rc-forest-muted)]">Backpacks</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {BACKPACK_OPTIONS.map((opt) => {
                    const isUnlocked = unlocked.backpacks.has(opt.id);
                    const active = customization.backpack === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!isUnlocked}
                        title={isUnlocked ? opt.label : opt.unlockHint}
                        onClick={() => onSetCustomization({ backpack: opt.id })}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-[#7bb0a4] bg-[#1b3530] text-[#edf4ec]'
                            : isUnlocked
                              ? 'border-[var(--rc-forest-line)] bg-[#10251e] hover:bg-[#1a3a2f]'
                              : 'cursor-not-allowed border-[var(--rc-forest-line)] bg-[#10251e]/50 opacity-50'
                        }`}
                      >
                        <span className="truncate font-semibold">{opt.label}</span>
                        {!isUnlocked && <Lock className="ml-auto size-3 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-1.5 font-bold uppercase tracking-wider text-[var(--rc-forest-muted)]">Auras</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {AURA_OPTIONS.map((opt) => {
                    const isUnlocked = unlocked.auras.has(opt.id);
                    const active = customization.aura === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!isUnlocked}
                        title={isUnlocked ? opt.label : opt.unlockHint}
                        onClick={() => onSetCustomization({ aura: opt.id })}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-[var(--rc-mint)] bg-[#263d2f] text-[var(--rc-mint)]'
                            : isUnlocked
                              ? 'border-[var(--rc-forest-line)] bg-[#10251e] hover:bg-[#1a3a2f]'
                              : 'cursor-not-allowed border-[var(--rc-forest-line)] bg-[#10251e]/50 opacity-50'
                        }`}
                      >
                        <span className="truncate font-semibold">{opt.label}</span>
                        {!isUnlocked && <Lock className="ml-auto size-3 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-1.5 flex items-center gap-1.5 font-bold uppercase tracking-wider text-[var(--rc-forest-muted)]">
                  <Home className="size-3.5" />
                  Panda Home Decor (Treehouse Village)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {HOME_DECOR_OPTIONS.map((opt) => {
                    const isUnlocked = unlocked.homeDecor.has(opt.id);
                    const active = homeDecor.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!isUnlocked}
                        title={isUnlocked ? opt.label : opt.unlockHint}
                        onClick={() => onToggleHomeDecor(opt.id)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-[var(--rc-mint)] bg-[#263d2f] text-[#edf4ec]'
                            : isUnlocked
                              ? 'border-[var(--rc-forest-line)] bg-[#10251e] hover:bg-[#1a3a2f]'
                              : 'cursor-not-allowed border-[var(--rc-forest-line)] bg-[#10251e]/50 opacity-50'
                        }`}
                      >
                        {active ? (
                          <Check className="size-3.5 shrink-0 text-[var(--rc-mint)]" />
                        ) : !isUnlocked ? (
                          <Lock className="size-3 shrink-0" />
                        ) : null}
                        <span className="truncate font-semibold">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Data-driven Zoomable Full-World Map Panel (all 11 regions including Dinosaur Island!)
  const bounds = getWorldMapBounds(22);
  const toNorm = (x: number, z: number) => ({
    px: Math.max(4, Math.min(96, ((x - bounds.minX) / bounds.width) * 100)),
    py: Math.max(4, Math.min(96, ((z - bounds.minZ) / bounds.height) * 100)),
  });
  const toPct = (x: number, z: number) => {
    const n = toNorm(x, z);
    return { left: `${n.px}%`, top: `${n.py}%` };
  };
  const mDockPt = toNorm(ISLAND_LANDMARKS.mainlandDock.x, ISLAND_LANDMARKS.mainlandDock.z);
  const iDockPt = toNorm(ISLAND_LANDMARKS.islandDock.x, ISLAND_LANDMARKS.islandDock.z);
  const mBridgePt = toNorm(ISLAND_LANDMARKS.bridgeStart.x, ISLAND_LANDMARKS.bridgeStart.z);
  const iBridgePt = toNorm(ISLAND_LANDMARKS.bridgeEnd.x, ISLAND_LANDMARKS.bridgeEnd.z);
  const fMainDockPt = toNorm(FROST_LANDMARKS.mainlandDock.x, FROST_LANDMARKS.mainlandDock.z);
  const fIslDockPt = toNorm(FROST_LANDMARKS.islandDock.x, FROST_LANDMARKS.islandDock.z);
  const fMainBridgePt = toNorm(FROST_LANDMARKS.bridgeStart.x, FROST_LANDMARKS.bridgeStart.z);
  const fIslBridgePt = toNorm(FROST_LANDMARKS.bridgeEnd.x, FROST_LANDMARKS.bridgeEnd.z);
  const monkeyTrailStart = toNorm(64, -14);
  const monkeyTrailEnd = toNorm(MONKEY_LANDMARKS.entranceArch.x, MONKEY_LANDMARKS.entranceArch.z);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a1914]/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-6 text-[#edf4ec] shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapIcon className="size-5 text-[var(--rc-mint)]" />
            <h2 className="font-display text-xl font-bold !text-[#edf4ec]">Open-World Map</h2>
            <span className="rounded-lg border border-[#385946] bg-[#1b2f24] px-2 py-0.5 text-[10px] font-bold text-[var(--rc-mint)]">
              {discoveredAreas.length}/{GARDEN_AREAS.length} Regions
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMapZoom((z) => Math.max(0.85, Math.round((z - 0.25) * 100) / 100))}
              className="rounded-lg border border-[var(--rc-forest-line)] bg-[#10251e] p-1.5 text-[#edf4ec] hover:bg-[#1a3a2f]"
              title="Zoom Out"
            >
              <Minus className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMapZoom((z) => Math.min(2.25, Math.round((z + 0.25) * 100) / 100))}
              className="rounded-lg border border-[var(--rc-forest-line)] bg-[#10251e] p-1.5 text-[#edf4ec] hover:bg-[#1a3a2f]"
              title="Zoom In"
            >
              <Plus className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMapZoom(1)}
              className="rounded-lg border border-[var(--rc-forest-line)] bg-[#10251e] p-1.5 text-[#edf4ec] hover:bg-[#1a3a2f]"
              title="Reset Zoom"
            >
              <RotateCcw className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={close}
              className="rounded-lg p-1 text-[var(--rc-forest-muted)] hover:bg-[#1a3a2f] hover:text-[#edf4ec]"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        <div className="relative mt-4 aspect-[4/3] w-full overflow-auto rounded-xl border border-[var(--rc-forest-line)] bg-[radial-gradient(circle_at_center,#1b3b2d_0%,#10251e_65%,#0a1914_100%)]">
          <div
            className="relative h-full w-full origin-center transition-transform duration-150"
            style={{ transform: `scale(${mapZoom})` }}
          >
          {/* Amber Strait Bridge & Dashed Ferry Route across the sea strait */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <line
              x1={mBridgePt.px}
              y1={mBridgePt.py}
              x2={iBridgePt.px}
              y2={iBridgePt.py}
              stroke="#E4A34D"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.95"
            />
            <line
              x1={mDockPt.px}
              y1={mDockPt.py}
              x2={iDockPt.px}
              y2={iDockPt.py}
              stroke="#4EAFB7"
              strokeWidth="0.6"
              strokeDasharray="1.6 1.2"
              opacity="0.85"
            />
            <line
              x1={fMainBridgePt.px}
              y1={fMainBridgePt.py}
              x2={fIslBridgePt.px}
              y2={fIslBridgePt.py}
              stroke="#bae6fd"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.95"
            />
            <line
              x1={fMainDockPt.px}
              y1={fMainDockPt.py}
              x2={fIslDockPt.px}
              y2={fIslDockPt.py}
              stroke="#7cc4e8"
              strokeWidth="0.7"
              strokeDasharray="1.6 1.2"
              opacity="0.9"
            />
            <line
              x1={monkeyTrailStart.px}
              y1={monkeyTrailStart.py}
              x2={monkeyTrailEnd.px}
              y2={monkeyTrailEnd.py}
              stroke="#facc15"
              strokeWidth="0.8"
              strokeDasharray="1.4 1.1"
              opacity="0.9"
            />
          </svg>

          {/* Regions (click discovered region to fast travel!) */}
          {GARDEN_AREAS.map((a) => {
            const pos = toPct(a.center.x, a.center.z);
            const found = discoveredAreas.includes(a.id);
            const isIsland = a.id === 'dinosaur_island';
            const isFrost = a.id === 'frostbound_island';
            const isMonkey = a.id === 'monkey_paradise';
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => onFastTravel(a.id)}
                title={
                  found
                    ? `Fast travel to ${a.name}`
                    : isIsland
                      ? 'Board the ferry from the west coast past Ancient Wilderness!'
                      : isFrost
                        ? 'Head south past Grand Flower Valley and take the ferry to Frostbound Island!'
                        : isMonkey
                          ? 'Follow the winding eastern rainforest trail beyond Bamboo Kingdom!'
                          : `Unexplored: ${a.name}`
                }
                style={{ left: pos.left, top: pos.top }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 text-center focus:outline-none"
              >
                <div
                  className={`mx-auto flex size-12 items-center justify-center rounded-full border transition ${
                    found
                      ? 'opacity-70 group-hover:scale-110 group-hover:opacity-95'
                      : isIsland || isFrost || isMonkey
                        ? 'opacity-60 border-dashed'
                        : 'opacity-25'
                  }`}
                  style={{ borderColor: a.accentColor, backgroundColor: `${a.accentColor}26` }}
                >
                  {isIsland && <span className="text-base">🦕</span>}
                  {isFrost && <span className="text-base">🦣</span>}
                  {isMonkey && <span className="text-base">🐒</span>}
                </div>
                <p className="mt-0.5 whitespace-nowrap rounded bg-[#0a1914]/75 px-1 text-[9px] font-bold drop-shadow" style={{ color: found || isIsland || isFrost || isMonkey ? a.accentColor : '#8fa396' }}>
                  {found ? a.name : isIsland ? 'Dinosaur Island (Ferry)' : isFrost ? 'Frostbound Island (Ferry)' : isMonkey ? 'Monkey Paradise (East Trail)' : '???'}
                </p>
              </button>
            );
          })}

          {/* Ferry Dock Markers */}
          <div style={toPct(ISLAND_LANDMARKS.mainlandDock.x, ISLAND_LANDMARKS.mainlandDock.z)} title="Mainland Ferry Dock" className="absolute -translate-x-1/2 -translate-y-1/2 text-xs">
            🛶
          </div>
          <div style={toPct(ISLAND_LANDMARKS.islandDock.x, ISLAND_LANDMARKS.islandDock.z)} title="Amber Cove Return Dock" className="absolute -translate-x-1/2 -translate-y-1/2 text-xs">
            ⚓
          </div>
          <div style={toPct(FROST_LANDMARKS.mainlandDock.x, FROST_LANDMARKS.mainlandDock.z)} title="Frostbound Mainland Ferry Dock" className="absolute -translate-x-1/2 -translate-y-1/2 text-xs">
            ❄️
          </div>
          <div style={toPct(FROST_LANDMARKS.islandDock.x, FROST_LANDMARKS.islandDock.z)} title="Frosthaven Arrival Dock" className="absolute -translate-x-1/2 -translate-y-1/2 text-xs">
            🧊
          </div>

          {/* Panda Home */}
          <div
            style={toPct(PANDA_HOME_POS.x, PANDA_HOME_POS.z)}
            title="Zuno's Home"
            className="absolute -translate-x-1/2 -translate-y-1/2 text-sm"
          >
            🏠
          </div>

          {/* Treasure Chests */}
          {TREASURE_CHESTS.map((c) => {
            const opened = openedChestIds.includes(c.id);
            return (
              <div
                key={c.id}
                style={toPct(c.x, c.z)}
                title={`${c.label}${opened ? ' (Opened)' : ''}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 text-xs ${opened ? 'opacity-35' : ''}`}
              >
                {c.codingThemed ? '💎' : '🎁'}
              </div>
            );
          })}

          {/* Secret Caves */}
          {SECRET_CAVES.map((cv) => (
            <div
              key={cv.id}
              style={toPct(cv.entranceX, cv.entranceZ)}
              title={`${cv.name}${discoveredCaveIds.includes(cv.id) ? ' (Discovered)' : ''}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 text-xs"
            >
              🪨
            </div>
          ))}

          {/* Parkour Start Pads */}
          {PARKOUR_COURSES.map((pk) => (
            <div
              key={pk.id}
              style={toPct(pk.start.x, pk.start.z)}
              title={`Parkour: ${pk.name} (${pk.difficulty})`}
              className="absolute -translate-x-1/2 -translate-y-1/2 size-2.5 rounded-full bg-emerald-400 ring-2 ring-emerald-200/60"
            />
          ))}

          {/* Zuno */}
          <div
            style={toPct(mapCoords.zx, mapCoords.zz)}
            title="Zuno"
            className="absolute -translate-x-1/2 -translate-y-1/2 text-sm drop-shadow"
          >
            🐼
          </div>

          {/* Player */}
          <div
            style={toPct(mapCoords.px, mapCoords.pz)}
            title="You"
            className="absolute -translate-x-1/2 -translate-y-1/2 size-3.5 rounded-full border-2 border-[#fbf9f2] bg-cyan-400 shadow-lg"
          />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px] text-[var(--rc-forest-muted)]">
          <span>🔵 You</span>
          <span>🐼 Zuno</span>
          <span>🦕 Dinosaur Island</span>
          <span>🐒 Monkey Paradise</span>
          <span>🛶 Ferry</span>
          <span>🏠 Home</span>
          <span>🎁 Treasure</span>
          <span>💎 Coding Cave</span>
          <span>🟢 Parkour</span>
        </div>
      </div>
    </div>
  );
}
