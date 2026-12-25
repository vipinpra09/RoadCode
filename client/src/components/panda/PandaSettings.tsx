import { Sparkles, Trees, Volume2, VolumeX } from 'lucide-react';
import { useBambooJungleMode, type BambooJungleMode } from '../bamboo-jungle';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/input';
import { usePandaMascot } from './PandaAnimationController';

export function PandaSettings() {
  const { preferences, updatePreferences, triggerEvent } = usePandaMascot();
  const [bambooMode, setBambooMode] = useBambooJungleMode();

  return (
    <Card className="border-slate-200/90 shadow-sm dark:border-slate-800/80">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-[#9AC6A4]">
            <Sparkles className="size-5" aria-hidden="true" />
          </div>
          <div>
            <CardTitle>Panda Companion</CardTitle>
            <CardDescription>
              Customize your interactive learning mascot, motion, and gentle audio chimes.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0E110F]">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-[#EDF1EE]">
                Show Panda Widget
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Keep your companion in the corner
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.enabled}
              onChange={(e) => updatePreferences({ enabled: e.target.checked, minimized: false })}
              className="size-4 accent-emerald-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0E110F]">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-[#EDF1EE]">
                Animations
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Breathing, blinking &amp; celebrations
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.animationsEnabled}
              onChange={(e) => updatePreferences({ animationsEnabled: e.target.checked })}
              className="size-4 accent-emerald-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0E110F]">
            <div className="flex items-center gap-2">
              {preferences.soundEnabled ? (
                <Volume2 className="size-4 text-emerald-600 dark:text-[#9AC6A4]" aria-hidden="true" />
              ) : (
                <VolumeX className="size-4 text-slate-400" aria-hidden="true" />
              )}
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-[#EDF1EE]">
                  Gentle Chimes
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Soft sounds for milestones
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.soundEnabled}
              onChange={(e) => updatePreferences({ soundEnabled: e.target.checked })}
              className="size-4 accent-emerald-600"
            />
          </label>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0E110F]">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-[#EDF1EE]">
                Nap Timer
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sleep after inactivity
              </p>
            </div>
            <Select
              aria-label="Panda inactivity timeout"
              value={String(preferences.inactivityMinutes)}
              onChange={(e) =>
                updatePreferences({ inactivityMinutes: Number(e.target.value) || 2 })
              }
              className="h-9 w-28"
            >
              <option value="1">1 min</option>
              <option value="2">2 min</option>
              <option value="5">5 min</option>
              <option value="10">10 min</option>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0E110F] sm:col-span-2">
            <div className="flex items-center gap-2.5">
              <Trees className="size-4 text-emerald-600 dark:text-[#9AC6A4]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-[#EDF1EE]">
                  Bamboo Jungle Strip
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Choose where the scroll-reactive bamboo jungle appears
                </p>
              </div>
            </div>
            <Select
              aria-label="Bamboo jungle placement"
              value={bambooMode}
              onChange={(e) => setBambooMode(e.target.value as BambooJungleMode)}
              className="h-9 w-36"
            >
              <option value="auto">Auto (Smart)</option>
              <option value="header">Header Strip</option>
              <option value="edge">Side Edge</option>
              <option value="off">Off</option>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Preferences are saved automatically in your browser.
          </p>
          <button
            type="button"
            onClick={() =>
              triggerEvent({
                type: 'TOPIC_COMPLETED',
                contextTitle: 'Settings Preview',
              })
            }
            className="text-xs font-semibold text-emerald-700 hover:underline dark:text-[#9AC6A4]"
          >
            Preview Happy Jump
          </button>
        </div>
      </CardContent>
    </Card>
  );
}
