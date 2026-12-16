import type { RoadmapProgressSummary } from '@zuno/shared';
import { ArrowRight, Clock, Edit3, Globe, Lock, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  DIFFICULTY_LABELS,
  STATUS_LABELS,
  formatMinutes,
  formatRelativeDate,
} from '../../lib/utils';
import { Badge, statusBadgeVariant } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Progress } from '../ui/progress';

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
  visibility: string;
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

  return (
    <Card className="flex flex-col justify-between border-[#E4E4E7] bg-[#FAFAFA] transition-[border-color,box-shadow] duration-200 hover:border-[#18181B]/40 hover:bg-white hover:shadow-elevated dark:border-slate-800 dark:bg-[#0F172A] dark:hover:border-blue-500/40">
      <CardContent className="p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#059669] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              {roadmap.category}
            </span>
            <Badge variant={statusBadgeVariant(roadmap.status)}>
              {STATUS_LABELS[roadmap.status] || roadmap.status}
            </Badge>
            <Badge variant="slate">
              {DIFFICULTY_LABELS[roadmap.difficulty] || roadmap.difficulty}
            </Badge>
          </div>
          <span
            className="text-zinc-400 dark:text-slate-400"
            title={roadmap.visibility === 'PUBLIC' ? 'Public roadmap' : 'Private roadmap'}
          >
            {roadmap.visibility === 'PUBLIC' ? (
              <Globe className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
          </span>
        </div>

        <Link to={`/roadmaps/${roadmap.id}`} className="mt-3.5 block group">
          <h3 className="text-xl font-bold tracking-tight text-[#09090B] transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400 line-clamp-2">
            {roadmap.title}
          </h3>
        </Link>

        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-zinc-600 dark:text-slate-300 min-h-[2.75rem]">
          {roadmap.description || 'Structured learning roadmap ready for your next study session.'}
        </p>

        {/* Horizontal Phase Timeline Preview */}
        <div className="mt-4 rounded-xl border border-[#E4E4E7] bg-white p-3.5 dark:border-slate-800 dark:bg-[#0B111E]">
          {phases.length > 0 ? (
            <div className="relative">
              <div className="pointer-events-none absolute left-3 right-3 top-3 hidden h-px bg-[#E4E4E7] dark:bg-slate-700 sm:block" />
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {phases.map((sec, idx) => (
                  <div key={sec.id} className="relative flex flex-col gap-1">
                    <div className="flex items-center gap-1.5">
                      <span className="relative z-10 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#E4E4E7] bg-[#F4F4F5] font-mono text-[10px] font-bold text-[#18181B] dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-400">
                        0{idx + 1}
                      </span>
                      <span className="truncate text-[10px] font-medium text-zinc-500 dark:text-slate-400">
                        {sec.topics.length} topics
                      </span>
                    </div>
                    <p className="truncate text-xs font-semibold text-[#09090B] dark:text-slate-200">
                      {sec.title}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-slate-400">
              {roadmap.progress.totalTopics} topics structured in this roadmap
            </p>
          )}
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="tabular-nums text-slate-600 dark:text-slate-300">
              {roadmap.progress.completedTopics} / {roadmap.progress.totalTopics} topics completed
            </span>
            <span className="font-bold tabular-nums text-navy-900 dark:text-white">{roadmap.progress.percentage}%</span>
          </div>
          <Progress value={roadmap.progress.percentage} />
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Active {formatRelativeDate(roadmap.lastActivityAt)}
          </span>
          <span className="tabular-nums">
            {formatMinutes(roadmap.progress.totalActualMinutes)} /{' '}
            {formatMinutes(roadmap.progress.totalEstimatedMinutes)}
          </span>
        </div>

        <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Link to={`/roadmaps/${roadmap.id}`} className="flex-1">
            <Button variant="primary" size="sm" className="w-full">
              {isOwner ? 'Open Roadmap' : 'Explore Map'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>

          {!isOwner && onPreview && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPreview(roadmap)}
            >
              Preview
            </Button>
          )}
          {isOwner && onEdit && (
            <Button
              variant="outline"
              size="icon"
              aria-label={`Edit ${roadmap.title}`}
              onClick={() => onEdit(roadmap)}
            >
              <Edit3 className="h-4 w-4" />
            </Button>
          )}
          {isOwner && onDelete && (
            <Button
              variant="outline"
              size="icon"
              aria-label={`Delete ${roadmap.title}`}
              onClick={() => onDelete(roadmap)}
              className="text-red-600 hover:border-red-200 hover:bg-red-50"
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
