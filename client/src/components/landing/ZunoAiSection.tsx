import { BarChart3, CheckCircle2, HelpCircle, Sparkles, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';

type AiCapabilityId = 'generator' | 'improver' | 'analyst' | 'tester';

const AI_CAPABILITIES: {
  id: AiCapabilityId;
  title: string;
  subtitle: string;
  icon: typeof Sparkles;
}[] = [
  {
    id: 'generator',
    title: 'Roadmap Generator',
    subtitle: 'Goal + level + daily hours → editable structured preview',
    icon: Sparkles,
  },
  {
    id: 'improver',
    title: 'Roadmap Improver',
    subtitle: 'Expand depth, simplify for beginners, or add industry focus',
    icon: Wand2,
  },
  {
    id: 'analyst',
    title: 'Progress Analyst',
    subtitle: 'Recommendations grounded strictly in your real database metrics',
    icon: BarChart3,
  },
  {
    id: 'tester',
    title: 'Knowledge Tester',
    subtitle: 'Targeted MCQ, True/False, and Short Answer checks per topic',
    icon: HelpCircle,
  },
];

export function ZunoAiSection({ isAuthenticated }: { isAuthenticated: boolean }) {
  const [selected, setSelected] = useState<AiCapabilityId>('generator');

  return (
    <section
      id="zuno-ai"
      aria-labelledby="zuno-ai-heading"
      className="relative overflow-hidden border-b border-slate-800 bg-[#080D1A] py-16 text-slate-100 sm:py-24 lg:py-28"
    >
      <div className="pointer-events-none absolute -top-24 left-1/3 h-80 w-80 rounded-full bg-[#8B5CF6]/15 blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/35 bg-violet-500/15 px-3.5 py-1 text-xs font-semibold text-violet-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Zuno AI · Powered by Server-Side Gemini</span>
            </div>
            <h2
              id="zuno-ai-heading"
              className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.65rem]"
            >
              AI that respects your curriculum and your real metrics
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-300 sm:text-base">
              Zuno AI runs server-side with strict Zod JSON validation and never overwrites your
              roadmaps without your confirmation.
            </p>
          </div>

          <Link to={isAuthenticated ? '/ai' : '/register'} className="shrink-0">
            <Button className="h-11 rounded-[10px] bg-[#8B5CF6] px-5 text-sm font-semibold text-white hover:bg-[#7C3AED]">
              {isAuthenticated ? 'Open Zuno AI Workspace' : 'Try Zuno AI Free'}
            </Button>
          </Link>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-12">
          {/* Capability Selector */}
          <div className="space-y-3 lg:col-span-5" role="tablist" aria-label="Zuno AI capabilities">
            {AI_CAPABILITIES.map((cap, idx) => {
              const Icon = cap.icon;
              const isActive = selected === cap.id;
              return (
                <button
                  key={cap.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => setSelected(cap.id)}
                  className={cn(
                    'flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]',
                    isActive
                      ? 'border-[#8B5CF6]/70 bg-[#182235] shadow-elevated'
                      : 'border-[#263449] bg-[#111827]/80 hover:border-slate-600 hover:bg-[#111827]',
                  )}
                >
                  <div
                    className={cn(
                      'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                      isActive
                        ? 'bg-[#8B5CF6]/20 text-violet-300'
                        : 'bg-slate-800 text-slate-400',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-violet-400">0{idx + 1}</span>
                      <span className="font-display text-sm font-bold text-white sm:text-base">
                        {cap.title}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{cap.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Preview Panel */}
          <div className="rounded-3xl border border-[#263449] bg-[#111827] p-5 shadow-elevated sm:p-7 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#263449] pb-4">
              <div className="flex items-center gap-2 font-mono text-xs text-violet-300">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>
                  zuno-ai / {AI_CAPABILITIES.find((c) => c.id === selected)?.title}
                </span>
              </div>
              <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 font-mono text-[10px] text-violet-300">
                Preview Mode
              </span>
            </div>

            {selected === 'generator' && (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-[#263449] bg-[#0D1424] p-4 text-xs">
                  <div className="font-mono text-[11px] text-slate-400">Prompt Input</div>
                  <div className="mt-1.5 text-slate-200">
                    Goal: <span className="text-violet-300">Backend Engineering with Go</span> ·
                    Level: <span className="text-violet-300">Intermediate</span> · Daily:{' '}
                    <span className="text-violet-300">1.5 hrs</span>
                  </div>
                </div>
                <div className="rounded-xl border border-violet-500/30 bg-[#0D1424] p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      Editable Structured Preview (unsaved)
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">
                      Confirm to save
                    </span>
                  </div>
                  <div className="mt-3 space-y-2 text-xs text-slate-300">
                    <div className="rounded-lg border border-[#263449] bg-[#182235] px-3 py-2">
                      1. Concurrency Primitives — Goroutines, Channels, Context
                    </div>
                    <div className="rounded-lg border border-[#263449] bg-[#182235] px-3 py-2">
                      2. HTTP Services &amp; SQL — Middleware, Connection Pooling
                    </div>
                    <div className="rounded-lg border border-[#263449] bg-[#182235] px-3 py-2">
                      3. Observability &amp; Testing — Benchmarks, Structured Logs
                    </div>
                  </div>
                </div>
              </div>
            )}

            {selected === 'improver' && (
              <div className="mt-5 space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { mode: 'Expand Depth', desc: 'Adds advanced subtopics & edge cases' },
                    { mode: 'Beginner-Friendly', desc: 'Breaks dense topics into smaller steps' },
                    { mode: 'Industry Focus', desc: 'Adds production & system design angles' },
                  ].map((opt) => (
                    <div
                      key={opt.mode}
                      className="rounded-xl border border-[#263449] bg-[#0D1424] p-3.5 text-xs"
                    >
                      <div className="font-semibold text-violet-300">{opt.mode}</div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{opt.desc}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-[#263449] bg-[#0D1424] p-4 text-xs text-slate-300">
                  <span className="font-mono text-emerald-400">+ Added subtopic:</span>{' '}
                  Idempotency keys &amp; retry backoff strategies under{' '}
                  <span className="text-white">Distributed APIs</span> (pending your approval).
                </div>
              </div>
            )}

            {selected === 'analyst' && (
              <div className="mt-5 space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { label: 'Completion', value: '68%' },
                    { label: '7-Day Study', value: '11.2 hrs' },
                    { label: 'Pending Topics', value: '9 topics' },
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-xl border border-[#263449] bg-[#0D1424] p-3.5"
                    >
                      <div className="text-[11px] text-slate-400">{metric.label}</div>
                      <div className="mt-1 font-display text-xl font-bold tabular-nums text-white">
                        {metric.value}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-violet-500/30 bg-[#0D1424] p-4 text-xs leading-relaxed text-slate-300">
                  <div className="font-semibold text-violet-300">Real-Metric Insight</div>
                  <p className="mt-1.5">
                    Your study pace is steady at 1.6h/day, but Phase 2 has 2 topics marked In
                    Progress for over 5 days. Focus your next two 45m sessions on finishing{' '}
                    <span className="text-white">Async Event Loops</span> before unlocking Phase 3.
                  </p>
                </div>
              </div>
            )}

            {selected === 'tester' && (
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                  {['Multiple Choice (MCQ)', 'True / False', 'Short Answer'].map((fmt) => (
                    <span
                      key={fmt}
                      className="rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-violet-300"
                    >
                      {fmt}
                    </span>
                  ))}
                </div>
                <div className="rounded-xl border border-[#263449] bg-[#0D1424] p-4 text-xs">
                  <div className="font-semibold text-white">
                    Q1 (MCQ): Why does Raft require a majority quorum for leader election?
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                      <span>To guarantee at most one leader can be elected per term</span>
                    </div>
                    <div className="rounded-lg border border-[#263449] bg-[#182235] px-3 py-2 text-slate-400">
                      To eliminate the need for persistent log storage
                    </div>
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
