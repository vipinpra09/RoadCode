import type { RoadmapCommunitySummary, RoadmapProgressSummary } from '@roadcode/shared';
import {
  ArrowRight,
  Bookmark,
  Check,
  Clock,
  Copy,
  Flame,
  Globe,
  Heart,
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
  community?: RoadmapCommunitySummary;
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
  } = roadmap.progress;

  // Gamified XP & Level metrics derived from real roadmap progress
  const totalXp = Math.max(1000, totalTopics * 200);
  const earnedXp = Math.round((percentage / 100) * totalXp);
  const level =
    percentage >= 75 ? 4 : percentage >= 40 ? 3 : completedTopics > 0 || inProgressTopics > 0 ? 2 : 1;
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
      {/* Compact Tinted Header with Badges, Level/Streak & 48x48 Subject Badge */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-br from-blue-50/80 via-slate-50/60 to-emerald-50/60 px-5 py-3.5 dark:border-slate-800 dark:from-blue-950/35 dark:via-slate-900/70 dark:to-emerald-950/25">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {roadmap.isFeatured && roadmap.visibility === 'PUBLIC' && (
              <Badge variant="amber">Featured</Badge>
            )}
            <span className="inline-flex items-center rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-2xs">
              {roadmap.category}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
              <Sparkles className="h-3 w-3 text-amber-500" />+{totalXp.toLocaleString()} XP
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-100">
              Lvl {level}
            </span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span className="font-medium text-slate-600 dark:text-slate-300">
              {DIFFICULTY_LABELS[roadmap.difficulty] || roadmap.difficulty}
            </span>
            {roadmap.status === 'ACTIVE' && hasStarted ? (
              <span className="inline-flex items-center gap-1 font-semibold text-orange-600 dark:text-orange-400">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Active
              </span>
            ) : (
              <Badge variant={statusBadgeVariant(roadmap.status)}>
                {STATUS_LABELS[roadmap.status] || roadmap.status}
              </Badge>
            )}
            <span
              className="text-slate-400"
              title={roadmap.visibility === 'PUBLIC' ? 'Public roadmap' : 'Private roadmap'}
            >
              {roadmap.visibility === 'PUBLIC' ? (
                <Globe className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
            </span>
          </div>
        </div>

        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-white p-1 shadow-2xs dark:border-slate-700/80 dark:bg-slate-900">
          <img
            src={getSubjectImagePath(roadmap.category, roadmap.title)}
            alt=""
            loading="lazy"
            className="h-full w-full object-contain"
          />
        </div>
      </div>

      <CardContent className="flex flex-1 flex-col justify-between p-5">
        <div>
          {/* Aligned Title + Description */}
          <Link to={`/roadmaps/${roadmap.id}`} className="group block">
            <h3 className="min-h-[3.25rem] line-clamp-2 text-lg font-extrabold tracking-tight text-[#09090B] transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
              {roadmap.title}
            </h3>
          </Link>

          <p className="mt-1 min-h-[2.5rem] line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-slate-300">
            {roadmap.description || 'Structured learning roadmap ready for your next study session.'}
          </p>

          {/* Tactile Phase Pills */}
          <div className="mt-4">
            {phases.length > 0 ? (
              <div
                className={cn(
                  'grid gap-1.5',
                  phases.length === 1
                    ? 'grid-cols-1'
                    : phases.length === 2
                      ? 'grid-cols-2'
                      : phases.length === 3
                        ? 'grid-cols-3'
                        : 'grid-cols-4',
                )}
              >
                {phases.map((sec, idx) => {
                  const state = phaseStates[idx];
                  const isCompleted = state.done;
                  const isCurrent =
                    state.active || (!isCompleted && idx === firstIncompleteIdx);

                  return (
                    <div
                      key={sec.id}
                      title={sec.title}
                      className={cn(
                        'inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors',
                        isCompleted
                          ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : isCurrent
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400',
                      )}
                    >
                      <span>P{idx + 1}</span>
                      {isCompleted && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-zinc-500 dark:text-slate-400">
                {totalTopics} topics structured in this roadmap
              </p>
            )}
          </div>

          {/* Unified Progress Bar & Meta */}
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 tabular-nums text-slate-700 dark:text-slate-200">
                <Trophy className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                {completedTopics}/{totalTopics} topics
              </span>
              <span
                className={cn(
                  'font-bold tabular-nums',
                  percentage > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400',
                )}
              >
                {percentage}%
              </span>
            </div>

            <Progress value={percentage} className="h-2.5" />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatRelativeDate(roadmap.lastActivityAt)}
              </span>
              {earnedXp > 0 && (
                <span className="tabular-nums">
                  {earnedXp.toLocaleString()} XP
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Interactive Action Row */}
        <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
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
        {!isOwner && roadmap.community && (
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2.5 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Heart
                className={cn(
                  'h-3 w-3',
                  roadmap.community.userLiked && 'fill-rose-500 text-rose-500',
                )}
              />
              {roadmap.community.likeCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <Bookmark
                className={cn(
                  'h-3 w-3',
                  roadmap.community.userBookmarked && 'fill-amber-500 text-amber-500',
                )}
              />
              {roadmap.community.bookmarkCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <Copy className="h-3 w-3" />
              {roadmap.community.cloneCount}
            </span>
            {roadmap.community.avgHoursSpent && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                ~{roadmap.community.avgHoursSpent}h avg
              </span>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
