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
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#0a1914]/45 p-6 text-center text-[#edf4ec]">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--rc-forest-line)] bg-[#10251e]/90 p-6 shadow-2xl backdrop-blur-md sm:p-9">
            <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--rc-forest-line)] bg-[#112c23] px-4 py-1.5 text-xs font-semibold tracking-wide text-[var(--rc-mint)]">
              <span className="text-base">🐼</span>
              featuring Zuno the Pet Panda
            </div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight !text-[#edf4ec] drop-shadow-xl sm:text-6xl">
              Roadcode <span className="text-[var(--rc-mint)]">Garden</span>
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm text-[var(--rc-forest-muted)] drop-shadow sm:text-base">
              A living 3D sanctuary with waterfalls, bamboo forests, a canopy treehouse, and your loyal little panda companion.
            </p>

            <p className="mt-3 text-xs text-[var(--rc-forest-muted)]">Progress is saved in this browser for the current account or guest profile.</p>
            {saveStatus === 'corrupt' && <p role="status" className="mt-2 text-sm text-[#efd092]">This Garden save could not be read. You can start a new journey.</p>}
            {saveStatus === 'unavailable' && <p role="status" className="mt-2 text-sm text-[#efd092]">Browser storage is unavailable. Progress may be lost when you leave.</p>}
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {hasSave ? (
                <>
                  <button
                    type="button"
                    onClick={onContinue}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#bdeec6] px-7 py-3.5 text-sm font-bold text-[#13291f] shadow-xl transition hover:bg-[#a4dcae] sm:w-auto"
                  >
                    <Play className="size-4 fill-current" />
                    Continue
                  </button>
                  <button
                    type="button"
                    onClick={startNew}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--rc-forest-line)] bg-[#112c23] px-6 py-3.5 text-sm font-semibold text-[#edf4ec] transition hover:bg-[#1a3a2f] sm:w-auto"
                  >
                    New Journey
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={startNew}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#bdeec6] px-8 py-3.5 text-sm font-bold text-[#13291f] shadow-xl transition hover:bg-[#a4dcae] sm:w-auto"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rc-forest-line)] bg-[#112c23] px-4 py-2 text-xs font-semibold text-[#edf4ec] transition hover:bg-[#1a3a2f]"
              >
                <Settings className="size-3.5" />
                Settings
              </button>
              <button
                type="button"
                onClick={() => gardenStore.patch({ activePanel: 'controls' })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rc-forest-line)] bg-[#112c23] px-4 py-2 text-xs font-semibold text-[#edf4ec] transition hover:bg-[#1a3a2f]"
              >
                <Keyboard className="size-3.5" />
                Controls
              </button>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rc-forest-line)] bg-[#112c23] px-4 py-2 text-xs font-semibold text-[#edf4ec] transition hover:bg-[#1a3a2f]"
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
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0a1914]/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-6 text-[#edf4ec] shadow-2xl">
            <h2 className="text-center font-display text-2xl font-bold !text-[#edf4ec]">Paused</h2>
            <p className="mt-1 text-center text-xs text-[var(--rc-forest-muted)]">
              Your progress is saved automatically.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#bdeec6] px-4 py-3 text-sm font-bold text-[#13291f] transition hover:bg-[#a4dcae]"
              >
                <Play className="size-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => gardenStore.patch({ activePanel: 'quests' })}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--rc-forest-line)] bg-[#10251e] px-4 py-2.5 text-sm font-semibold text-[#edf4ec] transition hover:bg-[#1a3a2f]"
              >
                <Trophy className="size-4 text-[#efd092]" />
                Quests &amp; Achievements
              </button>
              <button
                type="button"
                onClick={() => gardenStore.patch({ activePanel: 'settings' })}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--rc-forest-line)] bg-[#10251e] px-4 py-2.5 text-sm font-semibold text-[#edf4ec] transition hover:bg-[#1a3a2f]"
              >
                <Settings className="size-4" />
                Settings
              </button>
              <button
                type="button"
                onClick={startNew}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--rc-forest-line)] bg-[#10251e] px-4 py-2.5 text-sm font-semibold text-[#edf4ec] transition hover:bg-[#1a3a2f]"
              >
                <RotateCcw className="size-4" />
                Restart Journey
              </button>
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--rc-forest-line)] px-4 py-2.5 text-sm font-medium text-[var(--rc-forest-muted)] transition hover:bg-[#10251e] hover:text-[#edf4ec]"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a1914]/70 p-4 backdrop-blur-sm">
          <div className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-6 text-[#edf4ec] shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold !text-[#edf4ec]">Garden Settings</h2>
              <button type="button" onClick={closePanel} className="rounded-lg p-1 text-[var(--rc-forest-muted)] hover:bg-[#1a3a2f] hover:text-[#edf4ec]">
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm">
              {/* Graphics Quality */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--rc-forest-muted)]">Graphics Quality</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['low', 'medium', 'high', 'ultra'] as QualityTier[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onUpdateSettings({ quality: q })}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold capitalize transition ${
                        settings.quality === q
                          ? 'bg-[#bdeec6] text-[#13291f]'
                          : 'border border-[var(--rc-forest-line)] bg-[#10251e] text-[#edf4ec] hover:bg-[#1a3a2f]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time of Day */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--rc-forest-muted)]">Time of Day</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['morning', 'afternoon', 'sunset', 'night'] as TimeOfDayPreset[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onUpdateSettings({ timeOfDay: t, autoCycleTime: false })}
                      className={`rounded-lg px-2 py-2 text-xs font-semibold capitalize transition ${
                        settings.timeOfDay === t
                          ? 'bg-[#efd092] text-[#13291f]'
                          : 'border border-[var(--rc-forest-line)] bg-[#10251e] text-[#edf4ec] hover:bg-[#1a3a2f]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Weather */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--rc-forest-muted)]">Weather</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['clear', 'rain', 'fog'] as WeatherKind[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onUpdateSettings({ weather: w })}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold capitalize transition ${
                        settings.weather === w
                          ? 'bg-[#7bb0a4] text-[#10251e]'
                          : 'border border-[var(--rc-forest-line)] bg-[#10251e] text-[#edf4ec] hover:bg-[#1a3a2f]'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              {/* Audio Volume */}
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold text-[var(--rc-forest-muted)]">Sound Volume</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  onChange={(e) => onUpdateSettings({ volume: Number(e.target.value), muted: false })}
                  className="w-40 accent-[#bdeec6]"
                />
              </div>

              {/* Camera Sensitivity */}
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold text-[var(--rc-forest-muted)]">Camera Sensitivity</span>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={settings.cameraSensitivity}
                  onChange={(e) => onUpdateSettings({ cameraSensitivity: Number(e.target.value) })}
                  className="w-40 accent-[#bdeec6]"
                />
              </div>

              {/* Toggles */}
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--rc-forest-line)] bg-[#10251e] px-3 py-2.5">
                <span className="text-xs font-medium">Auto Day/Night Cycle</span>
                <input
                  type="checkbox"
                  checked={settings.autoCycleTime}
                  onChange={(e) => onUpdateSettings({ autoCycleTime: e.target.checked })}
                  className="size-4 accent-[#bdeec6]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--rc-forest-line)] bg-[#10251e] px-3 py-2.5">
                <span className="text-xs font-medium">Show Zuno Emotion Indicator</span>
                <input
                  type="checkbox"
                  checked={settings.showZunoEmotion}
                  onChange={(e) => onUpdateSettings({ showZunoEmotion: e.target.checked })}
                  className="size-4 accent-[#bdeec6]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--rc-forest-line)] bg-[#10251e] px-3 py-2.5">
                <span className="text-xs font-medium">Invert Camera Y</span>
                <input
                  type="checkbox"
                  checked={settings.invertY}
                  onChange={(e) => onUpdateSettings({ invertY: e.target.checked })}
                  className="size-4 accent-[#bdeec6]"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ── CONTROLS PANEL ── */}
      {activePanel === 'controls' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a1914]/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-6 text-[#edf4ec] shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold !text-[#edf4ec]">Controls</h2>
              <button type="button" onClick={closePanel} className="rounded-lg p-1 text-[var(--rc-forest-muted)] hover:bg-[#1a3a2f] hover:text-[#edf4ec]">
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs text-[#edf4ec]">
              {[
                ['W A S D / Arrows', 'Move explorer'],
                ['Shift', 'Sprint (Zuno sprints with you!)'],
                ['Space', 'Jump'],
                ['Mouse Drag / Pinch', 'Rotate & zoom camera'],
                ['E', 'Pet/Feed Zuno & interact with landmarks'],
                ['Esc', 'Pause menu'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between rounded-lg border border-[var(--rc-forest-line)] bg-[#10251e] px-3 py-2">
                  <kbd className="rounded border border-[var(--rc-forest-line)] bg-[#1a3a2f] px-2 py-0.5 font-mono text-[11px] text-[var(--rc-mint)]">{k}</kbd>
                  <span>{desc}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[11px] text-[var(--rc-forest-muted)]">
              On mobile/touch devices, use the left virtual joystick, right jump/sprint buttons, and drag anywhere on the world to look around.
            </p>
          </div>
        </div>
      )}

      {/* ── QUESTS & ACHIEVEMENTS PANEL ── */}
      {activePanel === 'quests' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a1914]/70 p-4 backdrop-blur-sm">
          <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-6 text-[#edf4ec] shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold !text-[#edf4ec]">Quests &amp; Achievements</h2>
              <button type="button" onClick={closePanel} className="rounded-lg p-1 text-[var(--rc-forest-muted)] hover:bg-[#1a3a2f] hover:text-[#edf4ec]">
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--rc-mint)]">Exploration Quests</p>
              {quests.map((q) => (
                <div
                  key={q.def.id}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${
                    q.completed
                      ? 'border-[#385946] bg-[#1b2f24]'
                      : 'border-[var(--rc-forest-line)] bg-[#10251e]'
                  }`}
                >
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      {q.completed && <CheckCircle2 className="size-4 text-[var(--rc-mint)]" />}
                      {q.def.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--rc-forest-muted)]">{q.def.description}</p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-[#1a3a2f] px-2 py-1 text-xs font-bold text-[var(--rc-mint)]">
                    {q.progress}/{q.def.target}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-6 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#efd092]">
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
                          ? 'border-[#5e4b2a] bg-[#2d2415]'
                          : 'border-[var(--rc-forest-line)] bg-[#10251e] opacity-65'
                      }`}
                    >
                      <Icon className={`mt-0.5 size-4 shrink-0 ${unlocked ? 'text-[#efd092]' : 'text-[var(--rc-forest-muted)]'}`} />
                      <div>
                        <p className="text-xs font-bold">{a.title}</p>
                        <p className="text-[11px] text-[var(--rc-forest-muted)]">{a.description}</p>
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
