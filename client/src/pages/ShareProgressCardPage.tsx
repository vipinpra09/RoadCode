import { useQuery } from '@tanstack/react-query';
import { publicContentQueryOptions } from '../lib/queryClient';
import type { ShareProgressCardData } from '@roadcode/shared';
import { ArrowRight, CheckCircle2, Clock, Layers } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { apiRequest } from '../lib/api';

const FOREST_LOGO_VARS =
  '[--rc-text:#fffdf8] [--rc-primary:#bdeec6] [--rc-text-secondary:#c4d5ca] [--rc-border:#426353]';

export function ShareProgressCardPage() {
  const { slug } = useParams();

  const query = useQuery({
    ...publicContentQueryOptions,
    queryKey: ['share-progress-card', slug],
    queryFn: ({ signal }) => apiRequest<ShareProgressCardData>(`/roadmaps/share/${slug}`, { signal }),
    gcTime: 0,
    refetchOnWindowFocus: true,
    enabled: Boolean(slug),
    retry: false,
  });

  if (query.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--rc-forest-deep)] text-[#fffdf8]">
        <div
          role="status"
          aria-label="Loading progress card"
          className="h-9 w-9 animate-spin rounded-full border-[3px] border-[var(--rc-mint)] border-t-transparent"
        />
      </main>
    );
  }

  if (query.isError || !query.data) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[var(--rc-forest-deep)] p-6 text-center text-[#fffdf8]">
        <div className={FOREST_LOGO_VARS}>
          <RoadcodeLogo className="mb-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#fffdf8]">Progress card unavailable</h1>
        <p className="mt-2 max-w-md text-sm text-[var(--rc-forest-muted)]">
          This progress snapshot link may have been disabled or does not exist.
        </p>
        <Link to="/" className="mt-6">
          <Button className="bg-[var(--rc-mint)] text-[#13291f] hover:bg-[#a4dcae]">
            Back to RoadCode
          </Button>
        </Link>
      </main>
    );
  }

  const card = query.data;
  const hours = (card.progress.totalActualMinutes / 60).toFixed(1);
  const clampedPct = Math.max(0, Math.min(100, Math.round(card.progress.percentage || 0)));

  return (
    <main className="min-h-screen bg-[var(--rc-forest-deep)] px-4 py-10 text-[#fffdf8] sm:py-16">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/" className={`inline-flex items-center gap-2 ${FOREST_LOGO_VARS}`}>
            <RoadcodeLogo />
          </Link>
          <Badge className="border-[var(--rc-forest-line)] bg-[var(--rc-forest)] uppercase tracking-wider text-[var(--rc-mint)]">
            Live Progress Card
          </Badge>
        </div>

        <article className="overflow-hidden rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-6 shadow-elevated sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] text-[var(--rc-mint)]">
                  {card.category}
                </Badge>
                <Badge className="border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] text-[var(--rc-forest-muted)]">
                  {card.difficulty}
                </Badge>
              </div>
              <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#fffdf8] sm:text-3xl">
                {card.title}
              </h1>
              <p className="mt-1 text-sm text-[var(--rc-forest-muted)]">
                Tracked by <strong className="text-[#fffdf8]">{card.ownerName}</strong> (@
                {card.ownerUsername})
              </p>
            </div>
            <div className="text-right">
              <p className="text-4xl font-extrabold text-[var(--rc-mint)] sm:text-5xl">
                {card.progress.percentage}%
              </p>
              <p className="text-xs font-medium text-[var(--rc-forest-muted)]">Complete</p>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="Roadmap completion"
            aria-valuenow={clampedPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-5 h-3 w-full overflow-hidden rounded-full bg-[var(--rc-forest-deep)]"
          >
            <div
              className="h-full rounded-full bg-[var(--rc-mint)] transition-[width] duration-200 ease-out"
              style={{ width: `${clampedPct}%` }}
            />
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] p-3.5 text-center">
              <CheckCircle2 className="mx-auto h-4 w-4 text-[var(--rc-mint)]" />
              <p className="mt-1 text-lg font-bold text-[#fffdf8]">
                {card.progress.completedTopics}/{card.progress.totalTopics}
              </p>
              <p className="text-[11px] text-[var(--rc-forest-muted)]">Topics Done</p>
            </div>
            <div className="rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] p-3.5 text-center">
              <Clock className="mx-auto h-4 w-4 text-[var(--rc-mint)]" />
              <p className="mt-1 text-lg font-bold text-[#fffdf8]">{hours}h</p>
              <p className="text-[11px] text-[var(--rc-forest-muted)]">Hours Logged</p>
            </div>
            <div className="rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] p-3.5 text-center">
              <Layers className="mx-auto h-4 w-4 text-[var(--rc-mint)]" />
              <p className="mt-1 text-lg font-bold text-[#fffdf8]">{card.sections.length}</p>
              <p className="text-[11px] text-[var(--rc-forest-muted)]">Sections</p>
            </div>
          </div>

          {card.sections.length > 0 && (
            <div className="mt-7 space-y-3 border-t border-[var(--rc-forest-line)] pt-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--rc-forest-muted)]">
                Section Breakdown
              </h2>
              {card.sections.map((section, idx) => (
                <div key={`${section.title}-${idx}`} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[#fffdf8]">{section.title}</span>
                    <span className="shrink-0 font-semibold text-[var(--rc-forest-muted)]">
                      {section.completedTopics}/{section.totalTopics} ({section.percentage}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--rc-forest-deep)]">
                    <div
                      className="h-full rounded-full bg-[var(--rc-mint)]"
                      style={{ width: `${section.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rc-forest-line)] pt-5 text-xs text-[var(--rc-forest-muted)]">
            <span>
              Updated {new Date(card.updatedAt).toLocaleDateString('en-US', { dateStyle: 'medium' })}
            </span>
            <Link to={card.isPublicRoadmap ? `/roadmaps/public/${card.roadmapId}` : '/explore'}>
              <Button size="sm" className="bg-[var(--rc-mint)] text-[#13291f] hover:bg-[#a4dcae]">
                Explore on RoadCode
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </article>
      </div>
    </main>
  );
}
