import { ArrowRight, Bookmark, Clock3, Copy, Heart, MessageSquare, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn, DIFFICULTY_LABELS, formatMinutes } from '../../lib/utils';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import type { RoadmapListItem } from './RoadmapCard';
import { RoadmapSubjectIllustration } from './RoadmapSubjectIllustration';

export function publicRoadmapPath(id: string) {
  return `/roadmaps/public/${id}`;
}

export function DiscoveryRoadmapCard({
  roadmap,
  row,
  cloning,
  bookmarkPending,
  onStart,
  onPreview,
  onBookmark,
  onFeedback,
  onShare,
}: {
  roadmap: RoadmapListItem;
  row: boolean;
  cloning: boolean;
  bookmarkPending: boolean;
  onStart: () => void;
  onPreview: () => void;
  onBookmark: () => void;
  onFeedback: () => void;
  onShare: () => void;
}) {
  const { community, progress } = roadmap;
  const phases = roadmap.sectionCount ?? roadmap.sectionPreviews?.length ?? 0;
  return (
    <Card className="flex min-w-0 flex-col border-slate-200 bg-white shadow-sm transition-colors hover:border-blue-300 dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-blue-500">
      <CardContent
        className={cn('flex flex-1 flex-col gap-3 p-4', row && 'xl:flex-row xl:items-center')}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <RoadmapSubjectIllustration
            category={roadmap.category}
            title={roadmap.title}
            className="size-14 rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <p className="break-words text-xs font-semibold text-blue-700 dark:text-blue-300">
              {roadmap.category}
            </p>
            <Link
              to={publicRoadmapPath(roadmap.id)}
              className="mt-1 block rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <h3 className="break-words font-display text-base font-bold leading-snug [overflow-wrap:anywhere] hover:text-blue-700 dark:hover:text-blue-300">
                {roadmap.title}
              </h3>
            </Link>
            <p className="mt-1.5 line-clamp-2 break-words text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {roadmap.description}
            </p>
          </div>
        </div>
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-medium">
              {DIFFICULTY_LABELS[roadmap.difficulty] ?? roadmap.difficulty}
            </span>
            <span>
              {phases} {phases === 1 ? 'phase' : 'phases'} · {progress.totalTopics} topics
            </span>
            {progress.totalEstimatedMinutes > 0 && (
              <span className="inline-flex items-center gap-1">
                <Clock3 size={13} aria-hidden="true" />{' '}
                {formatMinutes(progress.totalEstimatedMinutes)}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 border-t border-slate-100 pt-1 text-xs tabular-nums text-slate-600 dark:border-slate-800 dark:text-slate-300">
            {community && (
              <>
                <span
                  className="inline-flex items-center gap-1"
                  aria-label={`${community.likeCount} likes`}
                >
                  <Heart size={14} aria-hidden="true" />
                  {community.likeCount}
                </span>
                <span
                  className="inline-flex items-center gap-1"
                  aria-label={`${community.cloneCount} clones`}
                >
                  <Copy size={14} aria-hidden="true" />
                  {community.cloneCount}
                </span>
                {community.avgHoursSpent != null && <span>{community.avgHoursSpent}h avg</span>}
              </>
            )}
            <div className="ml-auto flex flex-wrap items-center">
              <Button
                variant="ghost"
                size="sm"
                className="h-11 px-2"
                aria-label={`Bookmark ${roadmap.title}`}
                aria-pressed={community?.userBookmarked ?? false}
                disabled={bookmarkPending}
                onClick={onBookmark}
              >
                <Bookmark
                  size={15}
                  aria-hidden="true"
                  className={cn(
                    community?.userBookmarked && 'fill-current text-blue-700 dark:text-blue-300',
                  )}
                />
                {community?.bookmarkCount ?? 0}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-11 px-2"
                aria-label={`Feedback for ${roadmap.title}`}
                onClick={onFeedback}
              >
                <MessageSquare size={15} aria-hidden="true" />
                {community?.feedbackCount ?? 0}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`Share ${roadmap.title}`}
                onClick={onShare}
              >
                <Share2 size={16} aria-hidden="true" />
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-11 flex-1 px-2.5 text-xs" loading={cloning} onClick={onStart}>
              Start Learning <ArrowRight size={15} aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              className="min-h-11 px-3 text-xs"
              aria-label={`Preview ${roadmap.title}`}
              onClick={onPreview}
            >
              Preview
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
