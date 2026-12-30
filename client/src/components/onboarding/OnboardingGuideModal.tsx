import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Compass,
  FileText,
  GitFork,
  Keyboard,
  ListVideo,
  Map as MapIcon,
  Play,
  Rocket,
  ShieldCheck,
  Sparkles,
  Trophy,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';

const COMPLETED_PREFIX = 'roadcode_onboarding_completed_';
const PENDING_PREFIX = 'roadcode_onboarding_pending_';
export const OPEN_ONBOARDING_EVENT = 'roadcode:open-onboarding';

export function markOnboardingPending(userId: string) {
  try {
    localStorage.setItem(`${PENDING_PREFIX}${userId}`, '1');
    localStorage.removeItem(`${COMPLETED_PREFIX}${userId}`);
  } catch {
    // ignore storage errors
  }
}

export function isOnboardingPending(userId: string): boolean {
  try {
    if (localStorage.getItem(`${COMPLETED_PREFIX}${userId}`) === '1') {
      return false;
    }
    return localStorage.getItem(`${PENDING_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(userId: string) {
  try {
    localStorage.setItem(`${COMPLETED_PREFIX}${userId}`, '1');
    localStorage.removeItem(`${PENDING_PREFIX}${userId}`);
  } catch {
    // ignore storage errors
  }
}

export function clearOnboardingAccountData(userId: string) {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${COMPLETED_PREFIX}${userId}`);
    window.localStorage.removeItem(`${PENDING_PREFIX}${userId}`);
  } catch {
    // ignore storage errors
  }
}

export function openOnboardingGuide() {
  window.dispatchEvent(new CustomEvent(OPEN_ONBOARDING_EVENT));
}

interface OnboardingHighlight {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  tone: string;
}

interface OnboardingStep {
  badge: string;
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  accentClass: string;
  highlights: OnboardingHighlight[];
  tip?: string;
  action?: {
    label: string;
    to: string;
  };
}

const STEPS: OnboardingStep[] = [
  {
    badge: 'Welcome',
    title: 'Welcome to RoadCode',
    description:
      'Your all-in-one workspace to plan CS & tech learning paths, study with videos and notes, and stay consistent every day.',
    icon: Rocket,
    accentClass: 'bg-[var(--rc-wash)] text-[var(--rc-primary)]',
    highlights: [
      {
        icon: MapIcon,
        title: 'Structured Roadmaps',
        description: 'Organize every subject into phases, topics, and subtopic checklists.',
        tone: 'text-[var(--rc-primary)]',
      },
      {
        icon: ListVideo,
        title: 'Built-in Video & Notes',
        description: 'Watch YouTube playlists and read study PDFs right inside your roadmap.',
        tone: 'text-[var(--rc-danger-text)]',
      },
      {
        icon: Sparkles,
        title: 'Zuno AI Tutor',
        description: 'Generate custom roadmaps, quiz yourself, and get unstuck anytime.',
        tone: 'text-[var(--rc-primary)]',
      },
    ],
    tip: 'This quick tour takes under a minute. You can replay it anytime from the Guide button in the top bar.',
  },
  {
    badge: 'Step 1 · Roadmaps',
    title: 'Create, Explore, or Import Roadmaps',
    description:
      'Start fast by cloning a ready-made roadmap, building one from scratch, or importing an existing plan.',
    icon: Compass,
    accentClass: 'bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]',
    highlights: [
      {
        icon: Compass,
        title: 'Explore & Clone',
        description: 'Browse public CS, DSA, and web roadmaps and clone them into your workspace.',
        tone: 'text-[var(--rc-success-text)]',
      },
      {
        icon: GitFork,
        title: 'Visual Graph Builder',
        description: 'Design connected learning paths visually with drag-and-drop nodes.',
        tone: 'text-[var(--rc-primary)]',
      },
      {
        icon: Upload,
        title: 'Import Existing Plans',
        description: 'Bring in JSON roadmaps or click + New Roadmap from the top bar.',
        tone: 'text-[var(--rc-warning-text)]',
      },
    ],
    action: {
      label: 'Explore Roadmaps',
      to: '/explore',
    },
  },
  {
    badge: 'Step 2 · Learning',
    title: 'Track Topics & Watch YouTube Playlists',
    description:
      'Open any roadmap to switch between the interactive graph and topic list, check off progress, and study without leaving the page.',
    icon: Play,
    accentClass: 'bg-[var(--rc-danger-bg)] text-[var(--rc-danger-text)]',
    highlights: [
      {
        icon: MapIcon,
        title: 'Update Topic Status',
        description: 'Mark topics as In Progress or Completed and jot down personal notes.',
        tone: 'text-[var(--rc-primary)]',
      },
      {
        icon: ListVideo,
        title: 'Playlist Player & Time Tracking',
        description:
          'Paste or open attached YouTube playlists in the player dock to auto-log study time.',
        tone: 'text-[var(--rc-danger-text)]',
      },
    ],
    tip: 'When you clone a roadmap, any attached playlists and resources are copied into your private workspace.',
    action: {
      label: 'Go to My Roadmaps',
      to: '/roadmaps',
    },
  },
  {
    badge: 'Step 3 · AI Assistant',
    title: 'Learn Faster with Zuno AI',
    description:
      'Use the Zuno AI button in the top bar for a quick chat anywhere, or open the full AI Workspace for deeper study tools.',
    icon: Sparkles,
    accentClass: 'bg-[var(--rc-wash)] text-[var(--rc-primary)]',
    highlights: [
      {
        icon: Sparkles,
        title: 'Generate & Improve Roadmaps',
        description: 'Describe your goal and timeline to get a structured curriculum.',
        tone: 'text-[var(--rc-primary)]',
      },
      {
        icon: BookOpen,
        title: 'Topic Quizzes & Explanations',
        description: 'Test what you learned on any topic directly from its inspector panel.',
        tone: 'text-[var(--rc-primary)]',
      },
    ],
    action: {
      label: 'Open Zuno AI',
      to: '/ai',
    },
  },
  {
    badge: 'Step 4 · Progress',
    title: 'Notes, Resources & Analytics',
    description:
      'Everything you need to stay organized and measure consistency lives right in the left sidebar.',
    icon: BarChart3,
    accentClass: 'bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]',
    highlights: [
      {
        icon: FileText,
        title: 'Free Notes & Resources',
        description: 'Access curated CS, DSA, and COA PDFs and save your own links.',
        tone: 'text-[var(--rc-primary)]',
      },
      {
        icon: BarChart3,
        title: 'Analytics & Streaks',
        description: 'Monitor study hours, heatmaps, and weekly momentum.',
        tone: 'text-[var(--rc-warning-text)]',
      },
      {
        icon: Trophy,
        title: 'Leaderboard',
        description: 'See how your consistency stacks up with fellow learners.',
        tone: 'text-[var(--rc-success-text)]',
      },
    ],
    action: {
      label: 'Browse Free Notes',
      to: '/notes',
    },
  },
  {
    badge: 'Ready',
    title: 'You’re All Set!',
    description:
      'A couple of quick shortcuts before you dive in—then pick your first roadmap and start your streak.',
    icon: ShieldCheck,
    accentClass: 'bg-[var(--rc-wash)] text-[var(--rc-primary)]',
    highlights: [
      {
        icon: Keyboard,
        title: 'Quick Search (Ctrl + K)',
        description: 'Jump to roadmaps or topics from anywhere using the header search bar.',
        tone: 'text-[var(--rc-primary)]',
      },
      {
        icon: ShieldCheck,
        title: 'Use the Same Sign-In Account',
        description:
          'Use the same verified email, Google, or GitHub account when you return to RoadCode.',
        tone: 'text-[var(--rc-success-text)]',
      },
    ],
    tip: 'Want more details? Click Guide in the header to replay this tour, or visit Docs in the sidebar.',
  },
];

interface OnboardingGuideModalProps {
  userId: string;
  userName?: string;
}

export function OnboardingGuideModal({ userId, userName }: OnboardingGuideModalProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!userId) return;
    if (isOnboardingPending(userId)) {
      setStepIndex(0);
      setOpen(true);
    }
  }, [userId]);

  useEffect(() => {
    const handleOpen = () => {
      setStepIndex(0);
      setOpen(true);
    };
    window.addEventListener(OPEN_ONBOARDING_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_ONBOARDING_EVENT, handleOpen);
  }, []);

  const finishTour = useCallback(() => {
    markOnboardingCompleted(userId);
    setOpen(false);
  }, [userId]);

  const goNext = useCallback(() => {
    if (stepIndex < STEPS.length - 1) {
      setStepIndex((i) => i + 1);
    } else {
      finishTour();
    }
  }, [stepIndex, finishTour]);

  const goPrev = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, goNext, goPrev]);

  const step = STEPS[stepIndex];
  const StepIcon = step.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === STEPS.length - 1;
  const progressPct = Math.round(((stepIndex + 1) / STEPS.length) * 100);

  const handleActionClick = (to: string) => {
    finishTour();
    navigate(to);
  };

  return (
    <Dialog
      open={open}
      onClose={finishTour}
      title={stepIndex === 0 && userName ? `Welcome to RoadCode, ${userName}!` : step.title}
      description={step.badge}
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        {/* Progress bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--rc-text-secondary)]">
            <span>
              Step {stepIndex + 1} of {STEPS.length}
            </span>
            <span className="tabular-nums font-medium">{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--rc-bg-secondary)]">
            <div
              className="h-full rounded-full bg-[var(--rc-primary)] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Hero icon + copy */}
        <div className="flex items-start gap-4">
          <div
            className={cn(
              'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl',
              step.accentClass,
            )}
          >
            <StepIcon className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm leading-relaxed text-[var(--rc-text-secondary)]">
            {step.description}
          </p>
        </div>

        {/* Feature highlights */}
        <div className="grid gap-2.5 sm:grid-cols-2">
          {step.highlights.map((item, idx) => {
            const HighlightIcon = item.icon;
            const spanFull = step.highlights.length === 3 && idx === 0;
            return (
              <div
                key={item.title}
                className={cn(
                  'rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5',
                  spanFull && 'sm:col-span-2',
                )}
              >
                <div className="flex items-center gap-2">
                  <HighlightIcon className={cn('h-4 w-4 shrink-0', item.tone)} aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[var(--rc-text)]">
                    {item.title}
                  </h3>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--rc-text-secondary)]">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Optional contextual tip */}
        {step.tip && (
          <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-wash)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--rc-text)]">
            {step.tip}
          </div>
        )}

        {/* Step dots */}
        <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="Tour steps">
          {STEPS.map((s, idx) => (
            <button
              key={s.badge}
              type="button"
              role="tab"
              aria-selected={idx === stepIndex}
              aria-label={`Go to ${s.title}`}
              onClick={() => setStepIndex(idx)}
              className={cn(
                'h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]',
                idx === stepIndex
                  ? 'w-6 bg-[var(--rc-primary)]'
                  : 'w-2 bg-[var(--rc-border)] hover:bg-[var(--rc-text-secondary)]',
              )}
            />
          ))}
        </div>

        {/* Footer controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rc-border)] pt-4">
          <div className="flex items-center gap-2">
            {isLast ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleActionClick('/explore')}
              >
                <Compass className="h-3.5 w-3.5" />
                Explore Roadmaps
              </Button>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={finishTour}>
                Skip tour
              </Button>
            )}
            {!isLast && step.action && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleActionClick(step.action!.to)}
              >
                {step.action.label}
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <Button type="button" variant="outline" size="sm" onClick={goPrev}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
            )}
            <Button type="button" variant="gradient" size="sm" onClick={goNext}>
              {isLast ? (
                <>
                  Get Started
                  <Rocket className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Next
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
