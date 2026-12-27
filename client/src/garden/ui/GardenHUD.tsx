import {
  CloudRain,
  Compass,
  Cookie,
  Flower2,
  Gem,
  Heart,
  Leaf,
  Map as MapIcon,
  Moon,
  Palette,
  Pause,
  Play,
  Sparkles,
  Sun,
  Sunset,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { Binoculars, Camera } from 'lucide-react';
import { getFriendshipInfo } from '../core/customization';
import { totalCollectiblesByKind } from '../core/collectibles';
import type { TimeOfDayPreset, WeatherKind, ZunoInteractionAction } from '../core/types';
import { gardenStore, useGardenSelector } from '../state/gardenStore';

const TOTALS = totalCollectiblesByKind();

const EMOTION_EMOJI: Record<string, string> = {
  happy: '😊',
  curious: '🧐',
  sleepy: '😴',
  excited: '🤩',
  hungry: '🎋',
  surprised: '😮',
};

interface GardenHUDProps {
  onPause: () => void;
  onInteract: () => void;
  onZunoAction: (action: ZunoInteractionAction) => void;
  onToggleMute: () => void;
  onCycleTime: (preset: TimeOfDayPreset) => void;
  onCycleWeather: (weather: WeatherKind) => void;
  onThrowBall: () => void;
}

export function GardenHUD({
  onPause,
  onInteract,
  onZunoAction,
  onToggleMute,
  onCycleTime,
  onCycleWeather,
  onThrowBall,
}: GardenHUDProps) {
  const mode = useGardenSelector((s) => s.mode);
  const currentAreaName = useGardenSelector((s) => s.currentAreaName);
  const collectedCounts = useGardenSelector((s) => s.collectedCounts);
  const bambooStock = useGardenSelector((s) => s.bambooStock);
  const quests = useGardenSelector((s) => s.quests);
  const unlockedCount = useGardenSelector((s) => s.unlockedAchievements.length);
  const nearbyPrompt = useGardenSelector((s) => s.nearbyPrompt);
  const zunoMenuOpen = useGardenSelector((s) => s.zunoMenuOpen);
  const zunoState = useGardenSelector((s) => s.zunoState);
  const zunoEmotion = useGardenSelector((s) => s.zunoEmotion);
  const zunoCommandMode = useGardenSelector((s) => s.zunoCommandMode);
  const zunoProgress = useGardenSelector((s) => s.zunoProgress);
  const settings = useGardenSelector((s) => s.settings);
  const toasts = useGardenSelector((s) => s.toasts);
  const debugStats = useGardenSelector((s) => s.debugStats);
  const activeParkour = useGardenSelector((s) => s.activeParkour);
  const openedChestsCount = useGardenSelector((s) => s.openedChestIds.length);
  const discoveredSpeciesCount = useGardenSelector((s) => s.discoveredSpecies.length);
  const lionWarning = useGardenSelector((s) => s.lionWarning);
  const friendship = getFriendshipInfo(zunoProgress.bond);

  if (mode !== 'playing') return null;

  const activeQuest = quests.find((q) => !q.completed) ?? quests[0];
  const nextTime: TimeOfDayPreset =
    settings.timeOfDay === 'morning'
      ? 'afternoon'
      : settings.timeOfDay === 'afternoon'
        ? 'sunset'
        : settings.timeOfDay === 'sunset'
          ? 'night'
          : 'morning';
  const nextWeather: WeatherKind =
    settings.weather === 'clear' ? 'rain' : settings.weather === 'rain' ? 'fog' : 'clear';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row: Area + Collectibles + Quick Controls */}
      <div className="flex items-start justify-between gap-3">
        {/* Left: Area & Collectible pills */}
        <div className="flex flex-col gap-2">
          <div className="inline-flex w-fit items-center gap-2 rounded-2xl border border-white/20 bg-slate-950/45 px-3.5 py-2 text-white shadow-lg backdrop-blur-md">
            <Compass className="size-4 text-emerald-300" />
            <span className="font-display text-sm font-semibold tracking-tight">
              {currentAreaName}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/40 px-2.5 py-1 text-xs font-semibold text-amber-200 backdrop-blur-md">
              <Leaf className="size-3.5 text-amber-300" />
              {collectedCounts.golden_leaf}/{TOTALS.golden_leaf}
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/40 px-2.5 py-1 text-xs font-semibold text-lime-200 backdrop-blur-md">
              <Sparkles className="size-3.5 text-lime-300" />
              {bambooStock}
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/40 px-2.5 py-1 text-xs font-semibold text-pink-200 backdrop-blur-md">
              <Flower2 className="size-3.5 text-pink-300" />
              {collectedCounts.flower}/{TOTALS.flower}
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/40 px-2.5 py-1 text-xs font-semibold text-yellow-200 backdrop-blur-md">
              <Cookie className="size-3.5 text-yellow-300" />
              {collectedCounts.coin}/{TOTALS.coin}
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/40 px-2.5 py-1 text-xs font-semibold text-purple-200 backdrop-blur-md">
              <Gem className="size-3.5 text-purple-300" />
              {collectedCounts.crystal}/{TOTALS.crystal}
            </div>
          </div>
        </div>

        {/* Right: Active Quest + Mini Controls */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCycleTime(nextTime)}
              title={`Time: ${settings.timeOfDay} (click to switch)`}
              className="flex size-9 items-center justify-center rounded-xl border border-white/20 bg-slate-950/45 text-white backdrop-blur-md transition hover:bg-slate-900/70"
            >
              {settings.timeOfDay === 'night' ? (
                <Moon className="size-4 text-blue-200" />
              ) : settings.timeOfDay === 'sunset' ? (
                <Sunset className="size-4 text-amber-300" />
              ) : (
                <Sun className="size-4 text-yellow-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onCycleWeather(nextWeather)}
              title={`Weather: ${settings.weather} (click to switch)`}
              className="flex size-9 items-center justify-center rounded-xl border border-white/20 bg-slate-950/45 text-white backdrop-blur-md transition hover:bg-slate-900/70"
            >
              {settings.weather === 'rain' ? (
                <CloudRain className="size-4 text-sky-300" />
              ) : settings.weather === 'fog' ? (
                <Wind className="size-4 text-slate-300" />
              ) : (
                <Sparkles className="size-4 text-emerald-300" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={settings.muted ? 'Unmute Audio' : 'Mute Audio'}
              className="flex size-9 items-center justify-center rounded-xl border border-white/20 bg-slate-950/45 text-white backdrop-blur-md transition hover:bg-slate-900/70"
            >
              {settings.muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
            <button
              type="button"
              onClick={() => gardenStore.patch({ activePanel: 'map' })}
              title="Garden Map (M)"
              className="flex size-9 items-center justify-center rounded-xl border border-white/20 bg-slate-950/45 text-emerald-200 backdrop-blur-md transition hover:bg-slate-900/70"
            >
              <MapIcon className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => gardenStore.patch({ activePanel: 'wildlife' })}
              title="Wildlife Journal (L)"
              className="flex h-9 items-center gap-1 rounded-xl border border-white/20 bg-slate-950/45 px-2 text-xs font-semibold text-lime-200 backdrop-blur-md transition hover:bg-slate-900/70"
            >
              <Binoculars className="size-4 text-lime-300" />
              <span>{discoveredSpeciesCount}/3</span>
            </button>
            <button
              type="button"
              onClick={() => gardenStore.patch({ activePanel: 'customize' })}
              title="Customize Zuno & Home (C)"
              className="flex size-9 items-center justify-center rounded-xl border border-white/20 bg-slate-950/45 text-pink-200 backdrop-blur-md transition hover:bg-slate-900/70"
            >
              <Palette className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => gardenStore.patch({ activePanel: 'quests' })}
              title="Quests & Achievements (J)"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-slate-950/45 px-2.5 text-xs font-semibold text-amber-200 backdrop-blur-md transition hover:bg-slate-900/70"
            >
              <Trophy className="size-4 text-amber-300" />
              <span>{unlockedCount}</span>
            </button>
            <button
              type="button"
              onClick={onPause}
              title="Pause (Esc)"
              className="flex size-9 items-center justify-center rounded-xl border border-white/20 bg-slate-950/45 text-white backdrop-blur-md transition hover:bg-slate-900/70"
            >
              <Pause className="size-4" />
            </button>
          </div>

          {lionWarning && (
            <div className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/60 bg-amber-950/80 px-3.5 py-2 text-xs font-bold text-amber-200 shadow-lg backdrop-blur-md">
              <span>🦁</span>
              <span>Lion Territory — Step Back Safely</span>
            </div>
          )}

          {activeParkour && (
            <div className="inline-flex items-center gap-2 rounded-2xl border border-amber-300/40 bg-slate-950/65 px-3.5 py-2 text-xs font-bold text-amber-200 shadow-lg backdrop-blur-md">
              <Timer className="size-4 text-amber-300" />
              <span>{activeParkour.name}</span>
              <span className="font-mono text-white">{activeParkour.elapsed.toFixed(1)}s</span>
              <span className="text-[10px] text-emerald-300">CP {activeParkour.checkpoint}</span>
            </div>
          )}

          {activeQuest && (
            <button
              type="button"
              onClick={() => gardenStore.patch({ activePanel: 'quests' })}
              className="pointer-events-auto hidden max-w-xs rounded-2xl border border-white/15 bg-slate-950/45 px-3.5 py-2 text-right text-white shadow-lg backdrop-blur-md transition hover:bg-slate-900/65 sm:block"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Current Quest
              </p>
              <p className="text-xs font-semibold">{activeQuest.def.title}</p>
              <p className="text-[11px] text-slate-300">
                {activeQuest.progress}/{activeQuest.def.target}
              </p>
            </button>
          )}
        </div>
      </div>

      {/* Center-top gentle toast notifications */}
      <div className="pointer-events-none fixed left-1/2 top-16 z-30 flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="rounded-2xl border border-white/20 bg-slate-950/70 px-4 py-2 text-center text-white shadow-xl backdrop-blur-md"
          >
            <p className="font-display text-xs font-bold tracking-tight sm:text-sm">
              {t.title}
            </p>
            {t.subtitle && (
              <p className="mt-0.5 text-[11px] text-emerald-200/90">{t.subtitle}</p>
            )}
          </div>
        ))}
      </div>

      {/* Bottom Row: Zuno Companion Card + Interaction Prompt */}
      <div className="flex items-end justify-between gap-3">
        {/* Zuno Mini Companion Card */}
        <div className="pointer-events-auto hidden flex-col gap-2 sm:flex">
          {zunoMenuOpen && (
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/20 bg-slate-950/70 p-2 shadow-2xl backdrop-blur-xl">
              <button
                type="button"
                onClick={() => onZunoAction('pet')}
                className="rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/35"
              >
                Pet
              </button>
              <button
                type="button"
                onClick={() => onZunoAction('feed')}
                className="rounded-xl bg-lime-500/20 px-3 py-1.5 text-xs font-semibold text-lime-100 transition hover:bg-lime-500/35"
              >
                Feed ({bambooStock})
              </button>
              <button
                type="button"
                onClick={() => onZunoAction('play')}
                className="rounded-xl bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/35"
              >
                Play
              </button>
              <button
                type="button"
                onClick={() => onZunoAction('call')}
                className="rounded-xl bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 transition hover:bg-sky-500/35"
              >
                Call
              </button>
              <button
                type="button"
                onClick={onThrowBall}
                className="rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/35"
              >
                Ball (T)
              </button>
              <button
                type="button"
                onClick={() => onZunoAction(zunoCommandMode === 'sit' ? 'follow' : 'sit')}
                className="rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/35"
              >
                {zunoCommandMode === 'sit' ? 'Follow' : 'Sit'}
              </button>
              <button
                type="button"
                onClick={() => gardenStore.patch({ activePanel: 'customize', zunoMenuOpen: false })}
                className="rounded-xl bg-purple-500/20 px-3 py-1.5 text-xs font-semibold text-purple-100 transition hover:bg-purple-500/35"
              >
                Style
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => gardenStore.patch({ zunoMenuOpen: !zunoMenuOpen })}
            className="flex items-center gap-2.5 rounded-2xl border border-white/20 bg-slate-950/50 px-3.5 py-2 text-left text-white shadow-lg backdrop-blur-md transition hover:bg-slate-900/75"
          >
            <div className="flex size-9 items-center justify-center rounded-xl bg-white/90 text-lg shadow">
              🐼
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display text-xs font-bold">Zuno</span>
                {settings.showZunoEmotion && (
                  <span className="text-xs" aria-label={zunoEmotion}>
                    {EMOTION_EMOJI[zunoEmotion] ?? '😊'}
                  </span>
                )}
                <span className="rounded-md bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-200">
                  {zunoState}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-300">
                <span className="flex items-center gap-0.5">
                  <Heart className="size-3 text-rose-400" />
                  {Math.round(zunoProgress.bond)}
                </span>
                <span className="text-emerald-300">{friendship.tier}</span>
                <span>Chests {openedChestsCount}/5</span>
              </div>
            </div>
          </button>
        </div>

        {/* Center Minimal Interaction Prompt */}
        {nearbyPrompt && (
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto mx-auto mb-1 hidden items-center gap-2.5 rounded-2xl border border-emerald-300/40 bg-slate-950/70 px-4 py-2 text-white shadow-xl backdrop-blur-md transition hover:bg-slate-900/85 sm:flex"
          >
            <kbd className="flex size-6 items-center justify-center rounded-lg bg-emerald-400 font-mono text-xs font-bold text-slate-950">
              {nearbyPrompt.keyHint}
            </kbd>
            <div className="text-left">
              <p className="text-xs font-bold">{nearbyPrompt.label}</p>
              {nearbyPrompt.sublabel && (
                <p className="text-[10px] text-emerald-200/85">{nearbyPrompt.sublabel}</p>
              )}
            </div>
          </button>
        )}

        {/* Right: Tiny Key Hints or Debug telemetry */}
        <div className="hidden items-center gap-2 sm:flex">
          {debugStats ? (
            <div className="rounded-xl border border-white/15 bg-slate-950/60 px-2.5 py-1 font-mono text-[10px] text-emerald-300 backdrop-blur-md">
              {debugStats.fps} fps · {debugStats.calls} calls · {Math.round(debugStats.triangles / 1000)}k tris
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/35 px-2.5 py-1 text-[10px] text-slate-200/90 backdrop-blur-md">
              <Camera className="size-3 text-lime-300" />
              <span>P Photo · L Wildlife · M Map · C Style</span>
            </div>
          )}
        </div>
      </div>

      {/* Hidden quick Play icon placeholder if needed */}
      <span className="sr-only">
        <Play />
      </span>
    </div>
  );
}
