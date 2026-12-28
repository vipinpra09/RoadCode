import { Award, Maximize2 } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { usePandaMascot } from './PandaAnimationController';
import { PandaCharacter } from './PandaCharacter';
import { PandaConversationPanel } from './PandaConversationPanel';
import { PandaMessageBubble } from './PandaMessageBubble';
import type { PandaMoodState } from './types';

const MOOD_LABELS: Record<PandaMoodState, string> = {
  IDLE: 'Keeping you company',
  HAPPY: 'Happy for your progress!',
  EXCITED: 'Excited to learn!',
  CELEBRATING: 'Celebrating your win!',
  SLEEPING: 'Taking a little nap',
  WAKING_UP: 'Stretching & waking up',
  ENCOURAGING: 'Cheering you on',
};

const HIDDEN_ROUTES = ['/login', '/register', '/garden'];

export function PandaMascot() {
  const location = useLocation();
  const {
    mood,
    activeMessage,
    badge,
    panelOpen,
    setPanelOpen,
    dismissMessage,
    preferences,
    updatePreferences,
    progress,
    getIdlePrompt,
  } = usePandaMascot();

  // Hide on auth screens where the dedicated interactive auth panda already lives
  if (!preferences.enabled || HIDDEN_ROUTES.includes(location.pathname)) {
    return null;
  }

  const displayMessage = activeMessage?.text || getIdlePrompt();

  if (preferences.minimized) {
    return (
      <div
        className="fixed bottom-4 right-4 z-40"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <button
          type="button"
          onClick={() => updatePreferences({ minimized: false })}
          aria-label="Show panda learning companion"
          title="Show panda companion"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 text-xs font-semibold text-[var(--rc-text)] shadow-elevated transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
        >
          <span className="size-2 rounded-full bg-[var(--rc-primary)]" aria-hidden="true" />
          <span>Panda</span>
          <Maximize2 className="size-3.5 text-[var(--rc-text-secondary)]" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none fixed bottom-3 right-3 z-40 flex flex-col items-end sm:bottom-5 sm:right-5"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="pointer-events-auto flex flex-col items-end">
        <PandaConversationPanel
          open={panelOpen}
          message={displayMessage}
          moodLabel={MOOD_LABELS[mood]}
          progress={progress}
          preferences={preferences}
          onClose={() => setPanelOpen(false)}
          onMinimize={() => {
            setPanelOpen(false);
            updatePreferences({ minimized: true });
          }}
          onToggleSound={() => updatePreferences({ soundEnabled: !preferences.soundEnabled })}
          onToggleAnimations={() =>
            updatePreferences({ animationsEnabled: !preferences.animationsEnabled })
          }
        />

        {!panelOpen && (
          <PandaMessageBubble
            message={activeMessage}
            onDismiss={dismissMessage}
            animationsEnabled={preferences.animationsEnabled}
          />
        )}

        <div className="relative flex items-end gap-2">
          {badge && mood === 'CELEBRATING' && (
            <div className="mb-4 inline-flex items-center gap-1 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-button)] px-2.5 py-1 text-[11px] font-bold text-[var(--rc-button-text)] shadow-elevated">
              <Award className="size-3.5" aria-hidden="true" />
              <span>{badge}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              dismissMessage();
              setPanelOpen(!panelOpen);
            }}
            aria-expanded={panelOpen}
            aria-label={`Panda companion (${MOOD_LABELS[mood]}). Click to ${panelOpen ? 'close' : 'open'} progress panel`}
            data-panda-widget={mood}
            className={cn(
              'group relative flex size-16 items-center justify-center rounded-full bg-transparent transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] sm:size-20',
            )}
          >
            <PandaCharacter
              state={mood}
              animationsEnabled={preferences.animationsEnabled}
              className="h-full w-full drop-shadow-sm"
            />
          </button>
        </div>
      </div>
    </div>
  );
}
