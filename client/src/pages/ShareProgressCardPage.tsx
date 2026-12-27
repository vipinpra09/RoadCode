import { useQuery } from '@tanstack/react-query';
import type { ShareProgressCardData } from '@roadcode/shared';
import { ArrowRight, CheckCircle2, Clock, Layers } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Progress } from '../components/ui/progress';
import { apiRequest } from '../lib/api';

export function ShareProgressCardPage() {
  const { slug } = useParams();

  const query = useQuery({
    queryKey: ['share-progress-card', slug],
    queryFn: ({ signal }) => apiRequest<ShareProgressCardData>(`/roadmaps/share/${slug}`, { signal }),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
    enabled: Boolean(slug),
    retry: false,
  });

  if (query.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        <div
          role="status"
          aria-label="Loading progress card"
          className="h-9 w-9 animate-spin rounded-full border-3 border-blue-500 border-t-transparent"
        />
      </main>
    );
  }

  if (query.isError || !query.data) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-center text-white">
        <RoadcodeLogo className="mb-6" />
        <h1 className="font-display text-2xl font-bold">Progress card unavailable</h1>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          This progress snapshot link may have been disabled or does not exist.
        </p>
        <Link to="/" className="mt-6">
          <Button variant="primary">Back to RoadCode</Button>
        </Link>
      </main>
    );
  }

  const card = query.data;
  const hours = (card.progress.totalActualMinutes / 60).toFixed(1);

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 px-4 py-10 text-white sm:py-16">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2">
            <RoadcodeLogo />
          </Link>
          <Badge variant="blue" className="uppercase tracking-wider">
            Live Progress Card
          </Badge>
        </div>

        <article className="overflow-hidden rounded-3xl border border-slate-700/70 bg-slate-900/90 p-6 shadow-2xl sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="blue">{card.category}</Badge>
                <Badge variant="slate">{card.difficulty}</Badge>
              </div>
              <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {card.title}
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Tracked by <strong className="text-slate-200">{card.ownerName}</strong> (@
                {card.ownerUsername})
              </p>
            </div>
            <div className="text-right">
              <p className="text-4xl font-extrabold text-blue-400 sm:text-5xl">
                {card.progress.percentage}%
              </p>
              <p className="text-xs font-medium text-slate-400">Complete</p>
            </div>
          </div>

          <div className="mt-5">
            <Progress value={card.progress.percentage} className="h-3 bg-slate-800" />
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 text-center">
              <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-400" />
              <p className="mt-1 text-lg font-bold text-white">
                {card.progress.completedTopics}/{card.progress.totalTopics}
              </p>
              <p className="text-[11px] text-slate-400">Topics Done</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 text-center">
              <Clock className="mx-auto h-4 w-4 text-blue-400" />
              <p className="mt-1 text-lg font-bold text-white">{hours}h</p>
              <p className="text-[11px] text-slate-400">Hours Logged</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 text-center">
              <Layers className="mx-auto h-4 w-4 text-violet-400" />
              <p className="mt-1 text-lg font-bold text-white">{card.sections.length}</p>
              <p className="text-[11px] text-slate-400">Sections</p>
            </div>
          </div>

          {card.sections.length > 0 && (
            <div className="mt-7 space-y-3 border-t border-slate-800 pt-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Section Breakdown
              </h2>
              {card.sections.map((section, idx) => (
                <div key={`${section.title}-${idx}`} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-200">{section.title}</span>
                    <span className="shrink-0 font-semibold text-slate-400">
                      {section.completedTopics}/{section.totalTopics} ({section.percentage}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400"
                      style={{ width: `${section.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5 text-xs text-slate-400">
            <span>
              Updated {new Date(card.updatedAt).toLocaleDateString('en-US', { dateStyle: 'medium' })}
            </span>
            <Link to={card.isPublicRoadmap ? `/roadmaps/public/${card.roadmapId}` : '/explore'}>
              <Button size="sm" variant="primary">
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
