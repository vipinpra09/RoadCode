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
import { RoadmapMiniDiagram } from './RoadmapMiniDiagram';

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
  return (
    <Card className="flex flex-col justify-between transition-[border-color,box-shadow] duration-200 hover:border-blue-300 hover:shadow-elevated dark:hover:border-blue-500/40">
      <CardContent className="p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="blue">{roadmap.category}</Badge>
            <Badge variant={statusBadgeVariant(roadmap.status)}>
              {STATUS_LABELS[roadmap.status] || roadmap.status}
            </Badge>
            <Badge variant="slate">
              {DIFFICULTY_LABELS[roadmap.difficulty] || roadmap.difficulty}
            </Badge>
          </div>
          <span
            className="text-slate-400"
            title={roadmap.visibility === 'PUBLIC' ? 'Public roadmap' : 'Private roadmap'}
          >
            {roadmap.visibility === 'PUBLIC' ? (
              <Globe className="h-4 w-4 text-blue-500" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
          </span>
        </div>

        <Link to={`/roadmaps/${roadmap.id}`} className="mt-3 block group">
          <h3 className="text-lg font-bold text-navy-900 group-hover:text-blue-600 transition-colors line-clamp-2">
            {roadmap.title}
          </h3>
        </Link>

        <p className="mt-1.5 line-clamp-2 text-sm text-slate-600 min-h-[2.5rem]">
          {roadmap.description || 'Structured learning roadmap ready for your next study session.'}
        </p>

        {/* Live Visual SVG Roadmap Mini-Diagram */}
        <div className="mt-4">
          <RoadmapMiniDiagram
            sections={roadmap.sectionPreviews || []}
            totalTopics={roadmap.progress.totalTopics}
          />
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
