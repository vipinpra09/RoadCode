import { useState } from 'react';
import { ConfirmDialog } from '../../components/ui/dialog';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  Crown,
  Flower2,
  Footprints,
  Heart,
  Keyboard,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { GARDEN_ACHIEVEMENTS } from '../core/achievements';
import type { GameSettings, QualityTier, TimeOfDayPreset, WeatherKind } from '../core/types';
import { gardenStore, useGardenSelector } from '../state/gardenStore';

interface GardenMenusProps {
  onPlayNew: () => void;
  onContinue: () => void;
  onResume: () => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
}

const ACHIEVEMENT_ICONS = {
  footprints: Footprints,
  flower: Flower2,
  heart: Heart,
  compass: Compass,
  sparkles: Sparkles,
  crown: Crown,
};

export function GardenMenus({
  onPlayNew,
  onContinue,
  onResume,
  onUpdateSettings,
}: GardenMenusProps) {
  const mode = useGardenSelector((s) => s.mode);
  const saveStatus = useGardenSelector((s) => s.saveStatus);
  const hasSave = saveStatus === 'saved';
  const [confirmRestart, setConfirmRestart] = useState(false);
  const startNew = () => {
    if (hasSave || saveStatus === 'corrupt') setConfirmRestart(true);
    else onPlayNew();
  };
  const activePanel = useGardenSelector((s) => s.activePanel);
  const settings = useGardenSelector((s) => s.settings);
  const quests = useGardenSelector((s) => s.quests);
  const unlockedIds = useGardenSelector((s) => s.unlockedAchievements);

  const closePanel = () => gardenStore.patch({ activePanel: 'none' });

  return (
    <>
      <ConfirmDialog
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        onConfirm={() => { setConfirmRestart(false); onPlayNew(); }}
        title="Start a new journey?"
        message="Your new journey will replace the existing Garden save in this browser."
        confirmLabel="Start New Journey"
      />
      {/* ── MAIN MENU (floating over live animated 3D Garden!) ── */}
      {mode === 'menu' && activePanel === 'none' && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-gradient-to-b from-slate-950/35 via-transparent to-slate-950/65 p-6 text-center text-white">
          <div className="w-full max-w-lg rounded-[2rem] border border-white/15 bg-slate-950/40 p-6 shadow-2xl backdrop-blur-sm sm:p-9">
            <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-300/35 bg-slate-950/45 px-4 py-1.5 text-xs font-semibold tracking-wide text-emerald-200 backdrop-blur-md">
              <span className="text-base">🐼</span>
              featuring Zuno the Pet Panda
            </div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight !text-white drop-shadow-xl sm:text-6xl">
              Roadcode <span className="text-emerald-300">Garden</span>
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm text-slate-100/95 drop-shadow sm:text-base">
              A living 3D sanctuary with waterfalls, bamboo forests, a canopy treehouse, and your loyal little panda companion.
            </p>

            <p className="mt-3 text-xs text-slate-200">Progress is saved in this browser for the current account or guest profile.</p>
            {saveStatus === 'corrupt' && <p role="status" className="mt-2 text-sm text-amber-200">This Garden save could not be read. You can start a new journey.</p>}
            {saveStatus === 'unavailable' && <p role="status" className="mt-2 text-sm text-amber-200">Browser storage is unavailable. Progress may be lost when you leave.</p>}
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {hasSave ? (
                <>
                  <button
                    type="button"
                    onClick={onContinue}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-7 py-3.5 text-sm font-bold text-slate-950 shadow-xl transition hover:scale-[1.02] hover:bg-emerald-300 sm:w-auto"
                  >
                    <Play className="size-4 fill-current" />
                    Continue
                  </button>
                  <button
                    type="button"
                    onClick={startNew}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/30 bg-slate-950/45 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-slate-900/70 sm:w-auto"
                  >
                    New Journey
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={startNew}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-8 py-3.5 text-sm font-bold text-slate-950 shadow-xl transition hover:scale-[1.02] hover:bg-emerald-300 sm:w-auto"
                >
                  <Play className="size-4 fill-current" />
                  Play Garden
                </button>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => gardenStore.patch({ activePanel: 'settings' })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-slate-950/40 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-slate-900/70"
              >
                <Settings className="size-3.5" />
                Settings
              </button>
              <button
                type="button"
                onClick={() => gardenStore.patch({ activePanel: 'controls' })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-slate-950/40 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-slate-900/70"
              >
                <Keyboard className="size-3.5" />
                Controls
              </button>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-slate-950/40 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-slate-900/70"
              >
                <ArrowLeft className="size-3.5" />
                Return to Roadcode
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ── PAUSE MENU ── */}
      {mode === 'paused' && activePanel === 'none' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/20 bg-slate-900/90 p-6 text-white shadow-2xl">
            <h2 className="text-center font-display text-2xl font-bold">Paused</h2>
            <p className="mt-1 text-center text-xs text-slate-400">
              Your progress is saved automatically.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-300"
              >
                <Play className="size-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => gardenStore.patch({ activePanel: 'quests' })}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                <Trophy className="size-4 text-amber-300" />
                Quests &amp; Achievements
              </button>
              <button
                type="button"
                onClick={() => gardenStore.patch({ activePanel: 'settings' })}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                <Settings className="size-4" />
                Settings
              </button>
              <button
                type="button"
                onClick={startNew}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                <RotateCcw className="size-4" />
                Restart Journey
              </button>
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white"
              >
                <ArrowLeft className="size-4" />
                Return to Roadcode
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ── SETTINGS PANEL ── */}
      {activePanel === 'settings' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/20 bg-slate-900/95 p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Garden Settings</h2>
              <button type="button" onClick={closePanel} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white">
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm">
              {/* Graphics Quality */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Graphics Quality</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['low', 'medium', 'high', 'ultra'] as QualityTier[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onUpdateSettings({ quality: q })}
                      className={`rounded-xl px-3 py-2 text-xs font-semibold capitalize transition ${
                        settings.quality === q
                          ? 'bg-emerald-400 text-slate-950'
                          : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time of Day */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Time of Day</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['morning', 'afternoon', 'sunset', 'night'] as TimeOfDayPreset[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onUpdateSettings({ timeOfDay: t, autoCycleTime: false })}
                      className={`rounded-xl px-2 py-2 text-xs font-semibold capitalize transition ${
                        settings.timeOfDay === t
                          ? 'bg-amber-300 text-slate-950'
                          : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Weather */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Weather</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['clear', 'rain', 'fog'] as WeatherKind[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onUpdateSettings({ weather: w })}
                      className={`rounded-xl px-3 py-2 text-xs font-semibold capitalize transition ${
                        settings.weather === w
                          ? 'bg-sky-300 text-slate-950'
                          : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              {/* Audio Volume */}
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold text-slate-300">Sound Volume</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  onChange={(e) => onUpdateSettings({ volume: Number(e.target.value), muted: false })}
                  className="w-40 accent-emerald-400"
                />
              </div>

              {/* Camera Sensitivity */}
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold text-slate-300">Camera Sensitivity</span>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={settings.cameraSensitivity}
                  onChange={(e) => onUpdateSettings({ cameraSensitivity: Number(e.target.value) })}
                  className="w-40 accent-emerald-400"
                />
              </div>

              {/* Toggles */}
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                <span className="text-xs font-medium">Auto Day/Night Cycle</span>
                <input
                  type="checkbox"
                  checked={settings.autoCycleTime}
                  onChange={(e) => onUpdateSettings({ autoCycleTime: e.target.checked })}
                  className="size-4 accent-emerald-400"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                <span className="text-xs font-medium">Show Zuno Emotion Indicator</span>
                <input
                  type="checkbox"
                  checked={settings.showZunoEmotion}
                  onChange={(e) => onUpdateSettings({ showZunoEmotion: e.target.checked })}
                  className="size-4 accent-emerald-400"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                <span className="text-xs font-medium">Invert Camera Y</span>
                <input
                  type="checkbox"
                  checked={settings.invertY}
                  onChange={(e) => onUpdateSettings({ invertY: e.target.checked })}
                  className="size-4 accent-emerald-400"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ── CONTROLS PANEL ── */}
      {activePanel === 'controls' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-white/20 bg-slate-900/95 p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Controls</h2>
              <button type="button" onClick={closePanel} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white">
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs text-slate-200">
              {[
                ['W A S D / Arrows', 'Move explorer'],
                ['Shift', 'Sprint (Zuno sprints with you!)'],
                ['Space', 'Jump'],
                ['Mouse Drag / Pinch', 'Rotate & zoom camera'],
                ['E', 'Pet/Feed Zuno & interact with landmarks'],
                ['Esc', 'Pause menu'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                  <kbd className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-emerald-300">{k}</kbd>
                  <span>{desc}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[11px] text-slate-400">
              On mobile/touch devices, use the left virtual joystick, right jump/sprint buttons, and drag anywhere on the world to look around.
            </p>
          </div>
        </div>
      )}

      {/* ── QUESTS & ACHIEVEMENTS PANEL ── */}
      {activePanel === 'quests' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/20 bg-slate-900/95 p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Quests &amp; Achievements</h2>
              <button type="button" onClick={closePanel} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white">
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">Exploration Quests</p>
              {quests.map((q) => (
                <div
                  key={q.def.id}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${
                    q.completed
                      ? 'border-emerald-400/35 bg-emerald-500/10'
                      : 'border-white/10 bg-white/5'
                  }`}
                >
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      {q.completed && <CheckCircle2 className="size-4 text-emerald-300" />}
                      {q.def.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-300">{q.def.description}</p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-slate-800 px-2 py-1 text-xs font-bold text-emerald-300">
                    {q.progress}/{q.def.target}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-6 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Achievements ({unlockedIds.length}/{GARDEN_ACHIEVEMENTS.length})
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {GARDEN_ACHIEVEMENTS.map((a) => {
                  const unlocked = unlockedIds.includes(a.id);
                  const Icon = ACHIEVEMENT_ICONS[a.icon];
                  return (
                    <div
                      key={a.id}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 ${
                        unlocked
                          ? 'border-amber-300/40 bg-amber-400/10'
                          : 'border-white/10 bg-white/5 opacity-60'
                      }`}
                    >
                      <Icon className={`mt-0.5 size-4 shrink-0 ${unlocked ? 'text-amber-300' : 'text-slate-400'}`} />
                      <div>
                        <p className="text-xs font-bold">{a.title}</p>
                        <p className="text-[11px] text-slate-300">{a.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
