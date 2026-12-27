import { useState } from 'react';
import { Check, Home, Lock, Map as MapIcon, Minus, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import { SPECIES_CATALOG, type WildlifeSpeciesId } from '../core/wildlife';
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
import { GARDEN_AREAS } from '../core/worldLayout';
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
  const mapCoords = useGardenSelector((s) => s.mapCoords);
  const [mapZoom, setMapZoom] = useState(1);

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
  });

  if (activePanel === 'wildlife') {
    const speciesList: WildlifeSpeciesId[] = ['deer', 'cow', 'lion'];
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
        <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/20 bg-slate-900/95 p-6 text-white shadow-2xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold">Wildlife Journal</h2>
              <p className="text-xs text-slate-400">
                Discovered {discoveredSpecies.length}/3 · Photographed {photographedSpecies.length}/3
              </p>
            </div>
            <button
              type="button"
              onClick={close}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {speciesList.map((id) => {
              const info = SPECIES_CATALOG[id];
              const found = discoveredSpecies.includes(id);
              const snapped = photographedSpecies.includes(id);
              return (
                <div
                  key={id}
                  className={`rounded-2xl border p-4 ${
                    found
                      ? 'border-emerald-400/35 bg-emerald-500/10'
                      : 'border-white/10 bg-white/5 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{found ? info.emoji : '❓'}</span>
                      <div>
                        <p className="font-display text-sm font-bold">
                          {found ? info.name : 'Undiscovered Species'}
                        </p>
                        <p className="text-[11px] text-emerald-200/90">{info.habitat}</p>
                      </div>
                    </div>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                        snapped
                          ? 'bg-amber-400/25 text-amber-200'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {snapped ? '📸 Photographed' : 'Press P nearby'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-300">
                    {found ? info.behaviorFact : `Explore ${info.habitat} to discover this species.`}
                  </p>
                  {found && (
                    <p className="mt-1 text-[10px] font-semibold text-slate-400">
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
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
        <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/20 bg-slate-900/95 p-6 text-white shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="size-5 text-emerald-300" />
              <h2 className="font-display text-xl font-bold">Customize Zuno &amp; Home</h2>
            </div>
            <button
              type="button"
              onClick={close}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="size-5" />
            </button>
          </div>

          <div className="mt-4 grid gap-5 md:grid-cols-[240px_1fr]">
            {/* Live 3D Preview + Friendship Bar */}
            <div className="space-y-3">
              <ZunoPreviewCanvas customization={customization} />
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-emerald-300">{friendship.tier}</span>
                  <span className="text-slate-300">Lv.{friendship.level}</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all"
                    style={{ width: `${Math.round(friendship.progress01 * 100)}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  {friendship.nextTier
                    ? `Bond ${Math.round(zunoProgress.bond)}/${friendship.maxBond} → ${friendship.nextTier}`
                    : 'Maximum bond reached! Adventure Partners forever.'}
                </p>
              </div>
            </div>

            {/* Cosmetic Selectors */}
            <div className="space-y-4 text-xs">
              <div>
                <p className="mb-1.5 font-bold uppercase tracking-wider text-slate-400">Scarves</p>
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
                        className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-emerald-300 bg-emerald-400/20 text-white'
                            : isUnlocked
                              ? 'border-white/10 bg-white/5 hover:bg-white/10'
                              : 'cursor-not-allowed border-white/5 bg-slate-950/40 opacity-50'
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
                <p className="mb-1.5 font-bold uppercase tracking-wider text-slate-400">Hats</p>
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
                        className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-amber-300 bg-amber-400/20 text-white'
                            : isUnlocked
                              ? 'border-white/10 bg-white/5 hover:bg-white/10'
                              : 'cursor-not-allowed border-white/5 bg-slate-950/40 opacity-50'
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
                <p className="mb-1.5 font-bold uppercase tracking-wider text-slate-400">Backpacks</p>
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
                        className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-sky-300 bg-sky-400/20 text-white'
                            : isUnlocked
                              ? 'border-white/10 bg-white/5 hover:bg-white/10'
                              : 'cursor-not-allowed border-white/5 bg-slate-950/40 opacity-50'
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
                <p className="mb-1.5 font-bold uppercase tracking-wider text-slate-400">Auras</p>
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
                        className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-purple-300 bg-purple-400/20 text-white'
                            : isUnlocked
                              ? 'border-white/10 bg-white/5 hover:bg-white/10'
                              : 'cursor-not-allowed border-white/5 bg-slate-950/40 opacity-50'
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
                <p className="mb-1.5 flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-400">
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
                        className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-emerald-300 bg-emerald-500/20 text-white'
                            : isUnlocked
                              ? 'border-white/10 bg-white/5 hover:bg-white/10'
                              : 'cursor-not-allowed border-white/5 bg-slate-950/40 opacity-50'
                        }`}
                      >
                        {active ? (
                          <Check className="size-3.5 shrink-0 text-emerald-300" />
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

  // Interactive Zoomable Full-World Map Panel (all 10 streamed regions!)
  const toPct = (x: number, z: number) => ({
    left: `${Math.max(4, Math.min(96, ((x + 230) / 460) * 100))}%`,
    top: `${Math.max(4, Math.min(96, ((z + 240) / 440) * 100))}%`,
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl border border-white/20 bg-slate-900/95 p-6 text-white shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapIcon className="size-5 text-emerald-300" />
            <h2 className="font-display text-xl font-bold">Open-World Map</h2>
            <span className="rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              {discoveredAreas.length}/{GARDEN_AREAS.length} Regions
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMapZoom((z) => Math.max(0.85, Math.round((z - 0.25) * 100) / 100))}
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-200 hover:bg-white/15"
              title="Zoom Out"
            >
              <Minus className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMapZoom((z) => Math.min(2.25, Math.round((z + 0.25) * 100) / 100))}
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-200 hover:bg-white/15"
              title="Zoom In"
            >
              <Plus className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMapZoom(1)}
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-200 hover:bg-white/15"
              title="Reset Zoom"
            >
              <RotateCcw className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={close}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        <div className="relative mt-4 aspect-[4/3] w-full overflow-auto rounded-2xl border border-white/15 bg-[radial-gradient(circle_at_center,#1e3a2f_0%,#0f1f26_65%,#091119_100%)]">
          <div
            className="relative h-full w-full origin-center transition-transform duration-150"
            style={{ transform: `scale(${mapZoom})` }}
          >
          {/* Regions (click discovered region to fast travel!) */}
          {GARDEN_AREAS.map((a) => {
            const pos = toPct(a.center.x, a.center.z);
            const found = discoveredAreas.includes(a.id);
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => onFastTravel(a.id)}
                title={found ? `Fast travel to ${a.name}` : `Unexplored: ${a.name}`}
                style={{ left: pos.left, top: pos.top }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 text-center focus:outline-none"
              >
                <div
                  className={`mx-auto size-12 rounded-full border transition ${found ? 'opacity-55 group-hover:scale-110 group-hover:opacity-85' : 'opacity-20'}`}
                  style={{ borderColor: a.accentColor, backgroundColor: `${a.accentColor}22` }}
                />
                <p className="mt-0.5 whitespace-nowrap text-[9px] font-bold drop-shadow" style={{ color: found ? a.accentColor : '#64748b' }}>
                  {found ? a.name : '???'}
                </p>
              </button>
            );
          })}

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
            className="absolute -translate-x-1/2 -translate-y-1/2 size-3.5 rounded-full border-2 border-white bg-sky-400 shadow-lg"
          />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-300">
          <span>🔵 You</span>
          <span>🐼 Zuno</span>
          <span>🏠 Home</span>
          <span>🎁 Treasure</span>
          <span>💎 Coding Cave</span>
          <span>🟢 Parkour</span>
        </div>
      </div>
    </div>
  );
}
