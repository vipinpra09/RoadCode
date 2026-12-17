import type { RoadmapProgressSummary } from '@zuno/shared';
import {
  ArrowRight,
  Check,
  Clock,
  Flame,
  Globe,
  Lock,
  Settings2,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  DIFFICULTY_LABELS,
  STATUS_LABELS,
  cn,
  formatMinutes,
  formatRelativeDate,
} from '../../lib/utils';
import { Badge, statusBadgeVariant } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Progress } from '../ui/progress';
import { getSubjectImagePath } from './RoadmapSubjectIllustration';

export interface RoadmapSectionPreview {
  id: string;
  title: string;
  phaseLabel: string | null;
  topics: Array<{
    id: string;
    title: string;
    status: string;
  }>;
}

export interface RoadmapListItem {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: string;
  dailyStudyMinutes?: number | null;
  visibility: string;
  isFeatured?: boolean;
  status: string;
  lastActivityAt: string;
  sectionCount?: number;
  resourceCount?: number;
  ownerUsername?: string;
  sectionPreviews?: RoadmapSectionPreview[];
  progress: RoadmapProgressSummary;
}

export function RoadmapCard({
  roadmap,
  onEdit,
  onDelete,
  isOwner = true,
  onClone,
  onPreview,
  cloning = false,
}: {
  roadmap: RoadmapListItem;
  onEdit?: (roadmap: RoadmapListItem) => void;
  onDelete?: (roadmap: RoadmapListItem) => void;
  isOwner?: boolean;
  onClone?: (roadmap: RoadmapListItem) => void;
  onPreview?: (roadmap: RoadmapListItem) => void;
  cloning?: boolean;
}) {
  const phases = (roadmap.sectionPreviews || []).slice(0, 4);
  const {
    totalTopics,
    completedTopics,
    inProgressTopics,
    percentage,
    totalEstimatedMinutes,
    totalActualMinutes,
  } = roadmap.progress;

  // Gamified XP & Level metrics derived from real roadmap progress
  const totalXp = Math.max(1000, totalTopics * 200);
  const earnedXp = Math.round((percentage / 100) * totalXp);
  const level =
    percentage >= 75 ? 4 : percentage >= 40 ? 3 : completedTopics > 0 || inProgressTopics > 0 ? 2 : 1;
  const remainingMinutes = Math.max(0, totalEstimatedMinutes - totalActualMinutes);
  const dailyGoal = roadmap.dailyStudyMinutes || 45;
  const hasStarted = completedTopics > 0 || inProgressTopics > 0;

  // Determine which milestone phase is currently active vs completed vs locked
  const phaseStates = phases.map((sec) => {
    const done = sec.topics.length > 0 && sec.topics.every((t) => t.status === 'COMPLETED');
    const active =
      !done && sec.topics.some((t) => t.status === 'COMPLETED' || t.status === 'IN_PROGRESS');
    return { done, active };
  });
  const firstIncompleteIdx = phaseStates.findIndex((p) => !p.done);

  return (
    <Card className="group/card relative flex flex-col justify-between overflow-hidden border-[#E4E4E7] bg-white shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-elevated dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-blue-500/40">
      {/* Full-width Top Hero Header with Badges + Isometric Subject Image */}
      <div className="relative flex min-h-[144px] items-stretch justify-between gap-2 overflow-hidden border-b border-slate-100 !bg-white px-5 pt-4 pb-3 dark:border-slate-800 sm:px-6">
        <div className="relative z-10 flex flex-col justify-between gap-2.5 py-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {roadmap.isFeatured && roadmap.visibility === 'PUBLIC' && (
              <Badge variant="amber">Featured</Badge>
            )}
            <span className="inline-flex items-center rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-2xs">
              {roadmap.category}
            </span>
            <Badge variant={statusBadgeVariant(roadmap.status)}>
              {STATUS_LABELS[roadmap.status] || roadmap.status}
            </Badge>
          </div>

          {roadmap.status === 'ACTIVE' && (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold !text-slate-700">
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              <span>Active Streak</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold !text-slate-800">
              Lvl {level}{' '}
              <span className="font-medium !text-slate-500">
                • {DIFFICULTY_LABELS[roadmap.difficulty] || roadmap.difficulty}
              </span>
            </span>
            <span
              className="!text-slate-400"
              title={roadmap.visibility === 'PUBLIC' ? 'Public roadmap' : 'Private roadmap'}
            >
              {roadmap.visibility === 'PUBLIC' ? (
                <Globe className="h-3.5 w-3.5 text-blue-600" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
        </div>

        <div className="relative flex w-36 shrink-0 items-center justify-end sm:w-44">
          <img
            src={getSubjectImagePath(roadmap.category, roadmap.title)}
            alt=""
            loading="lazy"
            className="h-32 w-full object-contain object-right sm:h-36"
          />
        </div>
      </div>

      <CardContent className="flex flex-1 flex-col justify-between p-5 sm:p-6">
        <div>
          {/* Title + XP Pill Row */}
          <div className="flex items-start justify-between gap-3">
            <Link to={`/roadmaps/${roadmap.id}`} className="block min-w-0 flex-1 group">
              <h3 className="text-lg font-extrabold tracking-tight text-[#09090B] transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400 line-clamp-2 sm:text-xl">
                {roadmap.title}
              </h3>
            </Link>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
              <Sparkles className="h-3 w-3 text-amber-500" />+{totalXp.toLocaleString()} XP
            </span>
          </div>

          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-zinc-600 dark:text-slate-300 min-h-[2.6rem]">
            {roadmap.description || 'Structured learning roadmap ready for your next study session.'}
          </p>

          {/* Gamified Milestone Timeline */}
          <div className="mt-4 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 dark:border-slate-800 dark:bg-[#0B111E]">
            {phases.length > 0 ? (
              <div className="relative">
                <div className="pointer-events-none absolute left-4 right-4 top-3.5 hidden h-0.5 bg-slate-200 dark:bg-slate-700 sm:block" />
                <div
                  className={cn(
                    'grid gap-2.5',
                    phases.length === 1
                      ? 'grid-cols-1'
                      : phases.length === 2
                        ? 'grid-cols-2'
                        : phases.length === 3
                          ? 'grid-cols-3'
                          : 'grid-cols-2 sm:grid-cols-4',
                  )}
                >
                  {phases.map((sec, idx) => {
                    const state = phaseStates[idx];
                    const isCompleted = state.done;
                    const isCurrent =
                      state.active || (!isCompleted && idx === firstIncompleteIdx);
                    const isLocked = !isCompleted && !isCurrent;

                    return (
                      <div key={sec.id} className="relative flex flex-col gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              'relative z-10 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-bold shadow-2xs transition-colors',
                              isCompleted
                                ? 'border-emerald-500 bg-emerald-500 text-white'
                                : isCurrent
                                  ? 'border-blue-600 bg-blue-600 text-white ring-2 ring-blue-500/20'
                                  : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400',
                            )}
                          >
                            {isCompleted ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              `0${idx + 1}`
                            )}
                          </span>
                          {isLocked && (
                            <Lock
                              className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500"
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate text-[10px] font-medium text-zinc-500 dark:text-slate-400">
                            {sec.topics.length}t
                          </span>
                        </div>
                        <p className="truncate text-xs font-semibold text-[#09090B] dark:text-slate-200">
                          {sec.title}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                {totalTopics} topics structured in this roadmap
              </p>
            )}
          </div>

          {/* Progress & XP Sub-section */}
          <div className="mt-4 space-y-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-900/50">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 tabular-nums text-slate-700 dark:text-slate-200">
                <Trophy className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                {completedTopics} / {totalTopics} topics completed
              </span>
              <span className="font-bold tabular-nums text-blue-600 dark:text-blue-400">
                {percentage}%
              </span>
            </div>

            <Progress value={percentage} />

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className="tabular-nums text-violet-700 dark:text-violet-300 font-semibold">
                {earnedXp.toLocaleString()} / {totalXp.toLocaleString()} XP
              </span>
              <span className="tabular-nums">Daily Goal: {dailyGoal}m</span>
            </div>
          </div>

          {/* Time Metrics Row */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Active {formatRelativeDate(roadmap.lastActivityAt)}
            </span>
            <span className="tabular-nums">
              {formatMinutes(totalActualMinutes)} / {formatMinutes(totalEstimatedMinutes)} total
              {remainingMinutes > 0 ? ` · ${formatMinutes(remainingMinutes)} left` : ''}
            </span>
          </div>
        </div>

        {/* Bottom Interactive Action Row */}
        <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Link to={`/roadmaps/${roadmap.id}`} className="flex-1">
            <Button
              variant="primary"
              size="sm"
              className="w-full rounded-xl bg-blue-600 font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              {!isOwner ? 'Explore Map' : hasStarted ? 'Resume Learning' : 'Start Learning'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>

          {!isOwner && onPreview && (
            <Button variant="outline" size="sm" onClick={() => onPreview(roadmap)}>
              Preview
            </Button>
          )}
          {isOwner && onEdit && (
            <Button
              variant="outline"
              size="icon"
              aria-label={`Edit ${roadmap.title}`}
              onClick={() => onEdit(roadmap)}
              className="rounded-xl"
            >
              <Settings2 className="h-4 w-4" />
            </Button>
          )}
          {isOwner && onDelete && (
            <Button
              variant="outline"
              size="icon"
              aria-label={`Delete ${roadmap.title}`}
              onClick={() => onDelete(roadmap)}
              className="rounded-xl text-red-600 hover:border-red-200 hover:bg-red-50 dark:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
          {!isOwner && onClone && (
            <Button
              variant="gradient"
              size="sm"
              loading={cloning}
              onClick={() => onClone(roadmap)}
            >
              Clone
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
