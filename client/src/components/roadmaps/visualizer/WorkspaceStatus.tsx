import { Circle, Lock, PlayCircle } from 'lucide-react';
import { STATUS_LABELS } from '../../../lib/utils';
import type { TopicDetail } from '../../../pages/RoadmapDetailPage';
import { StatusIcon } from './graphNodePrimitives';

export function topicStateLabel(topic: TopicDetail, current: boolean, locked: boolean) {
  if (locked) return 'Prerequisites pending';
  if (current) return 'Current topic';
  return STATUS_LABELS[topic.status];
}

export function WorkspaceStatus({
  topic,
  current,
  locked,
}: {
  topic: TopicDetail;
  current: boolean;
  locked: boolean;
}) {
  return (
    <span className="inline-flex shrink-0 items-center" aria-hidden="true">
      {locked ? (
        <Lock size={15} className="text-slate-500 dark:text-slate-400" />
      ) : current ? (
        <PlayCircle size={17} className="text-blue-700 dark:text-blue-300" />
      ) : topic.status === 'NOT_STARTED' ? (
        <Circle size={15} className="text-slate-500 dark:text-slate-400" />
      ) : (
        <StatusIcon status={topic.status} />
      )}
    </span>
  );
}
