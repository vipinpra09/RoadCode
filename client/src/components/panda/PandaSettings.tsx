import { Sparkles, Trees, Volume2, VolumeX } from 'lucide-react';
import { useBambooJungleMode, type BambooJungleMode } from '../bamboo-jungle';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/input';
import { usePandaMascot } from './PandaAnimationController';

export function PandaSettings() {
  const { preferences, updatePreferences, triggerEvent } = usePandaMascot();
  const [bambooMode, setBambooMode] = useBambooJungleMode();

  return (
    <Card className="border-[var(--rc-border)] shadow-sm">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-[var(--rc-wash)] text-[var(--rc-primary)]">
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
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5">
            <div>
              <p className="text-sm font-semibold text-[var(--rc-text)]">
                Show Panda Widget
              </p>
              <p className="text-xs text-[var(--rc-text-secondary)]">
                Keep your companion in the corner
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.enabled}
              onChange={(e) => updatePreferences({ enabled: e.target.checked, minimized: false })}
              className="size-4 accent-[var(--rc-primary)]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5">
            <div>
              <p className="text-sm font-semibold text-[var(--rc-text)]">
                Animations
              </p>
              <p className="text-xs text-[var(--rc-text-secondary)]">
                Breathing, blinking &amp; celebrations
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.animationsEnabled}
              onChange={(e) => updatePreferences({ animationsEnabled: e.target.checked })}
              className="size-4 accent-[var(--rc-primary)]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5">
            <div className="flex items-center gap-2">
              {preferences.soundEnabled ? (
                <Volume2 className="size-4 text-[var(--rc-primary)]" aria-hidden="true" />
              ) : (
                <VolumeX className="size-4 text-[var(--rc-text-secondary)]" aria-hidden="true" />
              )}
              <div>
                <p className="text-sm font-semibold text-[var(--rc-text)]">
                  Gentle Chimes
                </p>
                <p className="text-xs text-[var(--rc-text-secondary)]">
                  Soft sounds for milestones
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.soundEnabled}
              onChange={(e) => updatePreferences({ soundEnabled: e.target.checked })}
              className="size-4 accent-[var(--rc-primary)]"
            />
          </label>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5">
            <div>
              <p className="text-sm font-semibold text-[var(--rc-text)]">
                Nap Timer
              </p>
              <p className="text-xs text-[var(--rc-text-secondary)]">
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
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 sm:col-span-2">
            <div className="flex items-center gap-2.5">
              <Trees className="size-4 text-[var(--rc-primary)]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[var(--rc-text)]">
                  Bamboo Jungle Strip
                </p>
                <p className="text-xs text-[var(--rc-text-secondary)]">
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
              <option value="header">Header Strip</option>
              <option value="edge">Side Edge</option>
              <option value="off">Off</option>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rc-border)] pt-3">
          <p className="text-xs text-[var(--rc-text-secondary)]">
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
            className="text-xs font-semibold text-[var(--rc-primary)] hover:text-[var(--rc-primary-hover)] hover:underline"
          >
            Preview Happy Jump
          </button>
        </div>
      </CardContent>
    </Card>
  );
}
