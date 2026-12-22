import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  GitFork,
  Layers,
  Maximize2,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DIFFICULTY_LABELS, cn } from '../../lib/utils';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import type { RoadmapListItem } from '../roadmaps/RoadmapCard';
import { RoadmapMiniDiagram } from '../roadmaps/RoadmapMiniDiagram';
import { RoadmapSubjectIllustration } from '../roadmaps/RoadmapSubjectIllustration';
import { RoadmapVisualizer } from '../roadmaps/RoadmapVisualizer';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';

type ShowcaseTab = 'roadmap' | 'planner' | 'analytics' | 'ai';

const SHOWCASE_TABS: { id: ShowcaseTab; label: string; icon: typeof Layers }[] = [
  { id: 'roadmap', label: 'Roadmap Hierarchy', icon: Layers },
  { id: 'planner', label: 'Study Planner', icon: CalendarClock },
  { id: 'analytics', label: 'Progress Analytics', icon: BarChart3 },
  { id: 'ai', label: 'Zuno AI', icon: Sparkles },
];

interface ProductShowcaseProps {
  isAuthenticated: boolean;
  mlRoadmap: RoadmapListItem | null;
  mlDetail: RoadmapFull | undefined;
  mlDetailLoading: boolean;
  showMlChart: boolean;
  onToggleMlChart: () => void;
  onToast: (opts: { title: string; description?: string }) => void;
}

export function ProductShowcaseSection({
  isAuthenticated,
  mlRoadmap,
  mlDetail,
  mlDetailLoading,
  showMlChart,
  onToggleMlChart,
  onToast,
}: ProductShowcaseProps) {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('roadmap');

  const promptGuestAuth = (actionLabel: string) => {
    onToast({
      title: `Create a free account to ${actionLabel}`,
      description: 'You are exploring the Machine Learning visual chart in guest preview mode.',
    });
  };

  return (
    <section
      aria-labelledby="showcase-heading"
      className="border-b border-slate-200/80 bg-[#F8FAFC] py-16 sm:py-24 lg:py-28 dark:border-slate-800/80 dark:bg-[#0B1120]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[#2563EB] dark:text-blue-400">
            Inside the Workspace
          </span>
          <h2
            id="showcase-heading"
            className="mt-2.5 font-condensed text-4xl font-extrabold uppercase tracking-[0.01em] text-[#081C3A] sm:text-5xl dark:text-white"
          >
            One workspace from curriculum to mastery
          </h2>
          <p className="mt-3 font-mono text-[14px] leading-relaxed text-[#334155] sm:text-[15px] dark:text-slate-300">
            Switch between structured roadmaps, daily study tasks, real-data analytics, and
            Zuno AI assistance without leaving your flow.
          </p>
        </div>

        {/* Interactive Workspace Tab Preview */}
        <div className="mlh-navy-panel mt-10 rounded-2xl border border-[#12325B] p-4 shadow-elevated sm:p-6">
          <div
            role="tablist"
            aria-label="Product workspace views"
            className="flex flex-wrap gap-2 border-b border-white/10 pb-4"
          >
            {SHOWCASE_TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'inline-flex min-h-[40px] items-center gap-2 rounded-[8px] px-3.5 py-2 font-mono text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:text-[13px]',
                    selected
                      ? 'bg-white text-[#081C3A] shadow-2xs'
                      : 'bg-white/10 text-blue-100/80 hover:bg-white/15 hover:text-white',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-[#080D1A]">
            {activeTab === 'roadmap' && (
              <div className="grid gap-4 md:grid-cols-3">
                {[
                  {
                    phase: 'Phase 1 · Core Foundations',
                    progress: '3 / 3 topics',
                    items: [
                      { label: 'Asymptotic Complexity', state: 'Completed' },
                      { label: 'Arrays, Hash Maps & Sets', state: 'Completed' },
                      { label: 'Recursion & Backtracking', state: 'Completed' },
                    ],
                  },
                  {
                    phase: 'Phase 2 · Trees & Graphs',
                    progress: '2 / 3 topics',
                    items: [
                      { label: 'Binary Search & Heaps', state: 'Completed' },
                      { label: 'BFS, DFS & Shortest Paths', state: 'In Progress' },
                      { label: 'Topological Sort & Union-Find', state: 'Not Started' },
                    ],
                  },
                  {
                    phase: 'Phase 3 · Dynamic Programming',
                    progress: '0 / 2 topics',
                    items: [
                      { label: 'Memoization & 1D DP', state: 'Not Started' },
                      { label: '2D Grid & Knapsack Patterns', state: 'On Hold' },
                    ],
                  },
                ].map((col) => (
                  <div
                    key={col.phase}
                    className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--rc-text)]">{col.phase}</span>
                      <span className="font-mono text-[10px] text-[var(--rc-text-muted)]">
                        {col.progress}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {col.items.map((item) => (
                        <div
                          key={item.label}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium text-[var(--rc-text)]">
                            {item.label}
                          </span>
                          <span
                            className={cn(
                              'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                              item.state === 'Completed' &&
                                'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
                              item.state === 'In Progress' &&
                                'bg-blue-500/15 text-blue-600 dark:text-blue-300',
                              item.state === 'On Hold' &&
                                'bg-amber-500/15 text-amber-600 dark:text-amber-300',
                              item.state === 'Not Started' &&
                                'bg-slate-500/15 text-[var(--rc-text-muted)]',
                            )}
                          >
                            {item.state}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'planner' && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--rc-text)]">
                      Today&apos;s Planned Sessions
                    </span>
                    <span className="font-mono text-[11px] text-[var(--rc-primary)]">
                      2 scheduled
                    </span>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {[
                      {
                        topic: 'BFS, DFS & Shortest Paths',
                        duration: 'In Progress',
                        status: 'Active Focus Topic',
                        active: true,
                      },
                      {
                        topic: 'Raft Leader Election Notes',
                        duration: 'Planned',
                        status: 'Scheduled Today',
                        active: false,
                      },
                    ].map((session) => (
                      <div
                        key={session.topic}
                        className={cn(
                          'flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs',
                          session.active
                            ? 'border-[var(--rc-primary)]/40 bg-blue-500/5 dark:bg-blue-500/10'
                            : 'border-[var(--rc-border)] bg-[var(--rc-bg-secondary)]',
                        )}
                      >
                        <div>
                          <div className="font-semibold text-[var(--rc-text)]">{session.topic}</div>
                          <div className="mt-0.5 text-[11px] text-[var(--rc-text-muted)]">
                            {session.status}
                          </div>
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-[var(--rc-primary)]">
                          {session.duration}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4">
                  <span className="text-xs font-bold text-[var(--rc-text)]">
                    Active Topic &amp; Session Notes
                  </span>
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-4 py-3">
                    <span className="font-mono text-2xl font-bold tabular-nums text-[var(--rc-text)]">
                      00:34:18
                    </span>
                    <Badge variant="blue">Focusing</Badge>
                  </div>
                  <p className="mt-3 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg)] p-3 font-mono text-[11px] leading-relaxed text-[var(--rc-text-secondary)]">
                    // Session note: Dijkstra uses a min-heap for non-negative edge weights;
                    Bellman-Ford handles negative cycles.
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'analytics' && (
              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4">
                  <span className="text-xs font-medium text-[var(--rc-text-muted)]">
                    Dynamic Roadmap Completion
                  </span>
                  <div className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[var(--rc-text)]">
                    68%
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--rc-bg-secondary)]">
                    <div className="h-full w-[68%] rounded-full roadcode-gradient-bg" />
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-[var(--rc-text-muted)]">
                    Completed Topics / Total Topics × 100
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4">
                  <span className="text-xs font-medium text-[var(--rc-text-muted)]">
                    Weekly Study Hours
                  </span>
                  <div className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[var(--rc-text)]">
                    14.5h
                  </div>
                  <div className="mt-3 flex h-12 items-end gap-1.5" aria-hidden="true">
                    {[42, 65, 50, 88, 72, 95, 60].map((pct, idx) => (
                      <div
                        key={idx}
                        style={{ height: `${pct}%` }}
                        className="flex-1 rounded-t bg-blue-500/75 dark:bg-blue-400/80"
                      />
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4">
                  <span className="text-xs font-medium text-[var(--rc-text-muted)]">
                    Daily Activity Heatmap
                  </span>
                  <div className="mt-3 grid grid-cols-7 gap-1.5" aria-hidden="true">
                    {[1, 2, 0, 3, 2, 4, 3, 2, 3, 4, 1, 2, 3, 4].map((lvl, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          'h-5 rounded',
                          lvl === 0 && 'bg-[var(--rc-bg-secondary)]',
                          lvl === 1 && 'bg-blue-500/20',
                          lvl === 2 && 'bg-blue-500/40',
                          lvl === 3 && 'bg-blue-500/70',
                          lvl === 4 && 'bg-blue-600',
                        )}
                      />
                    ))}
                  </div>
                  <p className="mt-2.5 text-[11px] text-[var(--rc-text-muted)]">
                    Streaks &amp; completions computed from your activity
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'ai' && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-violet-500/30 bg-[#0D1424] p-4 text-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Zuno AI · Editable Preview
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">Zod-validated JSON</span>
                  </div>
                  <div className="mt-3 space-y-2 text-xs">
                    <div className="rounded-lg border border-slate-700/80 bg-[#111827] px-3 py-2">
                      <span className="font-mono text-violet-400">Phase 1:</span> Foundations &amp;
                      Linear Algebra
                    </div>
                    <div className="rounded-lg border border-slate-700/80 bg-[#111827] px-3 py-2">
                      <span className="font-mono text-violet-400">Phase 2:</span> Supervised
                      Learning &amp; Evaluation
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4">
                  <span className="text-xs font-bold text-[var(--rc-text)]">
                    Knowledge Tester (MCQ · True/False · Short Answer)
                  </span>
                  <p className="mt-2 text-xs text-[var(--rc-text-secondary)]">
                    Which condition guarantees Dijkstra&apos;s algorithm returns optimal shortest
                    paths?
                  </p>
                  <div className="mt-3 flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>All edge weights are non-negative</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Featured Public Machine Learning Roadmap (Preserved) */}
        {mlRoadmap && (
          <div id="ml-roadmap" className="mt-14">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--rc-primary)]">
                  Live Public Track
                </span>
                <h3 className="mt-1 font-display text-2xl font-bold text-[var(--rc-text)] sm:text-3xl">
                  Machine Learning Roadmap
                </h3>
                <p className="mt-1.5 max-w-2xl text-sm text-[var(--rc-text-secondary)]">
                  Preview the complete Machine Learning curriculum and open its interactive visual
                  chart right here—no account or login required.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  variant={showMlChart ? 'secondary' : 'gradient'}
                  onClick={onToggleMlChart}
                  className="rounded-[10px]"
                >
                  {showMlChart ? (
                    <>
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                      Hide Visual Chart
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      Show Visual Chart
                    </>
                  )}
                </Button>
                <Link to={`/roadmaps/public/${mlRoadmap.id}`}>
                  <Button variant="outline" className="rounded-[10px]">
                    <Maximize2 className="h-4 w-4" aria-hidden="true" />
                    Full Page Chart
                  </Button>
                </Link>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-soft">
              <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                <div className="flex max-w-2xl items-start gap-4">
                  <RoadmapSubjectIllustration
                    category={mlRoadmap.category}
                    title={mlRoadmap.title}
                    className="hidden sm:flex"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="blue">{mlRoadmap.category}</Badge>
                      <Badge variant="slate">
                        {DIFFICULTY_LABELS[mlRoadmap.difficulty] || mlRoadmap.difficulty}
                      </Badge>
                      <span className="text-xs font-medium text-[var(--rc-text-muted)]">
                        {mlRoadmap.sectionCount || 0} phases · {mlRoadmap.progress.totalTopics}{' '}
                        topics
                      </span>
                    </div>
                    <h4 className="mt-3 font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                      {mlRoadmap.title}
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                      {mlRoadmap.description}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onToggleMlChart}
                    className="rounded-[10px]"
                  >
                    {showMlChart ? 'Collapse Visual Chart' : 'Preview Visual Chart Free'}
                  </Button>
                  <Link to={isAuthenticated ? `/roadmaps/${mlRoadmap.id}` : '/register'}>
                    <Button variant="gradient" className="rounded-[10px]">
                      <GitFork className="h-4 w-4" aria-hidden="true" />
                      {isAuthenticated ? 'Open in Workspace' : 'Clone & Track Free'}
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="mt-5">
                <RoadmapMiniDiagram
                  sections={mlRoadmap.sectionPreviews || []}
                  totalTopics={mlRoadmap.progress.totalTopics}
                />
              </div>

              {showMlChart && (
                <div className="mt-6 border-t border-[var(--rc-border)] pt-6">
                  {mlDetailLoading ? (
                    <Skeleton className="h-[460px] w-full rounded-2xl" />
                  ) : mlDetail ? (
                    <RoadmapVisualizer
                      roadmap={mlDetail}
                      onStatusChange={() =>
                        isAuthenticated
                          ? onToast({
                              title: 'Open this roadmap in your workspace to update progress',
                            })
                          : promptGuestAuth('track topic status')
                      }
                      onToggleSubtopic={() =>
                        isAuthenticated
                          ? onToast({
                              title: 'Open this roadmap in your workspace to check off subtopics',
                            })
                          : promptGuestAuth('check off subtopics')
                      }
                      onSaveNotes={() =>
                        isAuthenticated
                          ? onToast({
                              title: 'Open this roadmap in your workspace to save notes',
                            })
                          : promptGuestAuth('save study notes')
                      }
                      onStudyTopic={() =>
                        isAuthenticated
                          ? onToast({
                              title: 'Open this roadmap in your workspace to log study sessions',
                            })
                          : promptGuestAuth('log study sessions')
                      }
                      onQuizTopic={() =>
                        isAuthenticated
                          ? onToast({
                              title: 'Open this roadmap in your workspace to take AI quizzes',
                            })
                          : promptGuestAuth('take AI quizzes')
                      }
                    />
                  ) : (
                    <p className="text-sm text-[var(--rc-text-muted)]">
                      Unable to load the visual chart right now. Please try again.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
