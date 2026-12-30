import type { RoadmapCommunitySummary, RoadmapProgressSummary } from '@roadcode/shared';
import {
  ArrowRight,
  Bookmark,
  Check,
  Clock,
  Copy,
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
  createdAt?: string;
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
    <Card className="group/card relative flex flex-col justify-between overflow-hidden border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-sm transition-colors duration-150 hover:border-[var(--rc-primary)]">
      <CardContent className="flex flex-1 flex-col justify-between p-5">
        <div>
          {/* Clean Top Meta Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="blue">{roadmap.category}</Badge>
                {roadmap.isFeatured && roadmap.visibility === 'PUBLIC' && (
                  <Badge variant="amber">Featured</Badge>
                )}
                <Badge variant={statusBadgeVariant(roadmap.status)}>
                  {STATUS_LABELS[roadmap.status] || roadmap.status}
                </Badge>
              </div>
              <div className="flex items-center gap-2 text-xs text-[var(--rc-text-secondary)]">
                <span>{DIFFICULTY_LABELS[roadmap.difficulty] || roadmap.difficulty}</span>
                <span aria-hidden="true">·</span>
                <span
                  className="inline-flex items-center gap-1"
                  title={roadmap.visibility === 'PUBLIC' ? 'Public roadmap' : 'Private roadmap'}
                >
                  {roadmap.visibility === 'PUBLIC' ? (
                    <>
                      <Globe className="size-3 text-[var(--rc-primary)]" aria-hidden="true" />
                      Public
                    </>
                  ) : (
                    <>
                      <Lock className="size-3" aria-hidden="true" />
                      Private
                    </>
                  )}
                </span>
              </div>
            </div>

            <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-1">
              <img
                src={getSubjectImagePath(roadmap.category, roadmap.title)}
                alt=""
                loading="lazy"
                className="h-full w-full object-contain"
              />
            </div>
          </div>

          {/* Title + Description */}
          <Link to={`/roadmaps/${isOwner ? '' : 'public/'}${roadmap.id}`} className="group mt-3.5 block">
            <h3 className="line-clamp-2 font-display text-lg font-bold leading-snug text-[var(--rc-text)] transition-colors group-hover:text-[var(--rc-primary)]">
              {roadmap.title}
            </h3>
          </Link>

          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
            {roadmap.description || 'Structured learning roadmap ready for your next study session.'}
          </p>

          {/* Compact Phase Progress Strip */}
          {phases.length > 0 && (
            <div
              className={cn(
                'mt-4 grid gap-1.5',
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
                      'inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold',
                      isCompleted
                        ? 'bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]'
                        : isCurrent
                          ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                          : 'bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)]',
                    )}
                  >
                    <span>P{idx + 1}</span>
                    {isCompleted && <Check className="size-3 shrink-0" aria-hidden="true" />}
                  </div>
                );
              })}
            </div>
          )}

          {/* Unified Progress Bar & Meta */}
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 tabular-nums text-[var(--rc-text)]">
                <Trophy className="size-3.5 text-[var(--rc-warning-text)]" aria-hidden="true" />
                {completedTopics}/{totalTopics} topics
              </span>
              <span
                className={cn(
                  'font-semibold tabular-nums',
                  percentage >= 100
                    ? 'text-[var(--rc-success-text)]'
                    : percentage > 0
                      ? 'text-[var(--rc-primary)]'
                      : 'text-[var(--rc-text-secondary)]',
                )}
              >
                {percentage}%
              </span>
            </div>

            <Progress value={percentage} className="h-2" />

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--rc-text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3" aria-hidden="true" />
                {formatRelativeDate(roadmap.lastActivityAt)}
              </span>
              {hasStarted && (
                <span className="inline-flex items-center gap-1 tabular-nums text-[var(--rc-text-secondary)]">
                  <Sparkles className="size-3 text-[var(--rc-warning-text)]" aria-hidden="true" />
                  {earnedXp.toLocaleString()} XP · Lvl {level}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Interactive Action Row */}
        <div className="mt-4 flex items-center gap-2 border-t border-[var(--rc-border)] pt-3.5">
          <Link
            to={`/roadmaps/${isOwner ? '' : 'public/'}${roadmap.id}${isOwner && hasStarted ? '?mode=study' : ''}`}
            className="flex-1"
          >
            <Button variant="primary" size="sm" className="w-full">
              {!isOwner ? 'Explore Map' : hasStarted ? 'Resume Learning' : 'Start Learning'}
              <ArrowRight className="size-3.5" aria-hidden="true" />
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
              className="size-8"
            >
              <Settings2 className="size-3.5" />
            </Button>
          )}
          {isOwner && onDelete && (
            <Button
              variant="outline"
              size="icon"
              aria-label={`Delete ${roadmap.title}`}
              onClick={() => onDelete(roadmap)}
              className="size-8 text-[var(--rc-danger-text)] hover:border-[var(--rc-danger-border)] hover:bg-[var(--rc-danger-bg)] hover:text-[var(--rc-danger-text)]"
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
          {!isOwner && onClone && (
            <Button
              variant="outline"
              size="sm"
              loading={cloning}
              onClick={() => onClone(roadmap)}
            >
              Clone
            </Button>
          )}
        </div>
        {!isOwner && roadmap.community && (
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--rc-border)] pt-2.5 text-[11px] font-medium tabular-nums text-[var(--rc-text-secondary)]">
            <span className="inline-flex items-center gap-1">
              <Heart
                className={cn(
                  'size-3',
                  roadmap.community.userLiked && 'fill-[var(--rc-danger-text)] text-[var(--rc-danger-text)]',
                )}
              />
              {roadmap.community.likeCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <Bookmark
                className={cn(
                  'size-3',
                  roadmap.community.userBookmarked && 'fill-[var(--rc-warning-text)] text-[var(--rc-warning-text)]',
                )}
              />
              {roadmap.community.bookmarkCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <Copy className="size-3" />
              {roadmap.community.cloneCount}
            </span>
            {roadmap.community.avgHoursSpent && (
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3" />
                ~{roadmap.community.avgHoursSpent}h avg
              </span>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
