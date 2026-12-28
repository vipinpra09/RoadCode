import { BarChart3, CheckCircle2, Layers, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../../lib/utils';

type ShowcaseTab = 'roadmap' | 'analytics' | 'ai';

const SHOWCASE_TABS: { id: ShowcaseTab; label: string; icon: typeof Layers }[] = [
  { id: 'roadmap', label: 'Roadmap Hierarchy', icon: Layers },
  { id: 'analytics', label: 'Progress Analytics', icon: BarChart3 },
  { id: 'ai', label: 'Zuno AI', icon: Sparkles },
];

export function ProductShowcaseSection() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('roadmap');

  return (
    <section
      aria-labelledby="showcase-heading"
      className="border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="showcase-heading"
            className="font-display text-3xl font-extrabold tracking-tight text-[var(--rc-text)] sm:text-4xl"
          >
            One workspace from curriculum to mastery
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[var(--rc-text-secondary)]">
            Switch between structured roadmaps, real-data analytics, and Zuno AI assistance without
            leaving your study flow.
          </p>
        </div>

        {/* Interactive Workspace Tab Preview */}
        <div className="mt-10 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4 shadow-sm sm:p-6">
          <div
            role="tablist"
            aria-label="Product workspace views"
            className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-1"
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
                    'inline-flex min-h-[38px] items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]',
                    selected
                      ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                      : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg)] p-4 sm:p-6">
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
                                'bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]',
                              item.state === 'In Progress' &&
                                'bg-[var(--rc-wash)] text-[var(--rc-primary)]',
                              item.state === 'On Hold' &&
                                'bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]',
                              item.state === 'Not Started' &&
                                'bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)]',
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
                    <div className="h-full w-[68%] rounded-full bg-[var(--rc-primary)]" />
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
                        style={{ height: `${pct}%`, opacity: 0.45 + (pct / 100) * 0.55 }}
                        className="flex-1 rounded-t bg-[var(--rc-primary)]"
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
                        style={{ opacity: lvl === 0 ? 1 : [0, 0.25, 0.5, 0.75, 1][lvl] }}
                        className={cn(
                          'h-5 rounded',
                          lvl === 0 ? 'bg-[var(--rc-bg-secondary)]' : 'bg-[var(--rc-primary)]',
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
                <div className="rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-4 text-[#edf4ec]">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--rc-mint)]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Zuno AI · Editable Preview
                    </span>
                    <span className="font-mono text-[10px] text-[var(--rc-forest-muted)]">Zod-validated JSON</span>
                  </div>
                  <div className="mt-3 space-y-2 text-xs">
                    <div className="rounded-lg border border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] px-3 py-2">
                      <span className="font-mono text-[var(--rc-mint)]">Phase 1:</span> Foundations &amp;
                      Linear Algebra
                    </div>
                    <div className="rounded-lg border border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] px-3 py-2">
                      <span className="font-mono text-[var(--rc-mint)]">Phase 2:</span> Supervised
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
                  <div className="mt-3 flex items-center gap-2 text-xs font-medium text-[var(--rc-success-text)]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>All edge weights are non-negative</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
