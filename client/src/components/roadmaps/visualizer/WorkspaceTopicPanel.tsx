import type { TopicStatus } from '@roadcode/shared';
import { BookOpen, Check, ExternalLink, FileText, Play } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DIFFICULTY_LABELS,
  RESOURCE_TYPE_LABELS,
  STATUS_LABELS,
  cn,
  formatMinutes,
  getSafeUrl,
} from '../../../lib/utils';
import { parseYouTubeUrl } from '../../../lib/youtube';
import type { RoadmapFull, TopicDetail } from '../../../pages/RoadmapDetailPage';
import { Badge, statusBadgeVariant } from '../../ui/badge';
import { Button, buttonVariants } from '../../ui/button';
import { Select, Textarea } from '../../ui/input';
import { YouTubeLearningSection, type YouTubeExternalSelection } from '../YouTubeLearningSection';
import { WorkspacePractice } from './WorkspacePractice';
import type { WorkspaceSection } from './workspaceTopics';

export interface WorkspaceTopicActions {
  savingProgress: boolean;
  onStatusChange: (topicId: string, status: TopicStatus) => void;
  onToggleSubtopic: (topic: TopicDetail, subtopicId: string) => void;
  onSaveNotes: (topicId: string, notes: string) => Promise<unknown>;
  onQuizTopic: (topicId: string) => void;
}

function TopicNotes({
  topic,
  savingProgress,
  onSaveNotes,
}: Pick<WorkspaceTopicActions, 'savingProgress' | 'onSaveNotes'> & { topic: TopicDetail }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold">Personal notes</h3>
        {draft === null && (
          <Button
            size="sm"
            variant="ghost"
            className="min-h-11"
            onClick={() => {
              setSaveError(false);
              setDraft(topic.notes ?? '');
            }}
          >
            Edit notes
          </Button>
        )}
      </div>
      {draft === null ? (
        <p className="whitespace-pre-wrap break-words rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3 text-sm text-[var(--rc-text)]">
          {topic.notes || 'No personal notes yet.'}
        </p>
      ) : (
        <form
          className="space-y-2"
          onSubmit={async (event) => {
            event.preventDefault();
            setSaveError(false);
            try {
              await onSaveNotes(topic.id, draft);
              setDraft(null);
            } catch {
              setSaveError(true);
            }
          }}
        >
          <Textarea
            aria-label="Personal notes"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Write a takeaway or a question to revisit."
            disabled={savingProgress}
            maxLength={20000}
          />
          {saveError && (
            <p role="alert" className="text-sm text-[var(--rc-danger-text)]">
              Could not save notes. Try again.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={savingProgress}
              onClick={() => setDraft(null)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={savingProgress}>
              Save notes
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function getTopicResources(roadmap: RoadmapFull, section: WorkspaceSection, topic: TopicDetail) {
  const links = [
    ...(topic.resources ?? []),
    ...(roadmap.resources ?? []).filter(
      (resource) =>
        resource.topicId === topic.id || (!resource.topicId && resource.sectionId === section.id),
    ),
  ];
  const graph = roadmap.graphData;
  for (const node of graph?.nodes ?? []) {
    const mappedId = graph?.topicNodeMap?.[node.id];
    const matches =
      node.kind === 'PHASE'
        ? node.title.trim().toLowerCase() === section.title.trim().toLowerCase()
        : mappedId
          ? mappedId === topic.id
          : node.title.trim().toLowerCase() === topic.title.trim().toLowerCase();
    if (matches && node.url) {
      links.push({
        id: `node:${node.id}`,
        title: node.title,
        url: node.url,
        description: '',
        type: 'OTHER',
        verified: false,
      });
    }
  }
  const seen = new Set<string>();
  return links.filter((link) => {
    const key = getSafeUrl(link.url, true) || link.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const toolClass = 'min-h-11 px-2.5 text-xs';

export function WorkspaceTopicPanel({
  roadmap,
  topic,
  section,
  prerequisites,
  actions,
}: {
  roadmap: RoadmapFull;
  topic: TopicDetail;
  section: WorkspaceSection;
  prerequisites?: string[];
  actions: WorkspaceTopicActions;
}) {
  const [tab, setTab] = useState<'overview' | 'notes' | 'practice'>('overview');
  const [video, setVideo] = useState<YouTubeExternalSelection | null>(null);
  const resources = useMemo(
    () => getTopicResources(roadmap, section, topic),
    [roadmap, section, topic],
  );
  const topics = useMemo(() => [{ id: topic.id, title: topic.title }], [topic.id, topic.title]);

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={statusBadgeVariant(topic.status)}>{STATUS_LABELS[topic.status]}</Badge>
        <span className="text-xs text-[var(--rc-text-secondary)]">
          {DIFFICULTY_LABELS[topic.difficulty]} · {formatMinutes(topic.estimatedMinutes)} estimated
        </span>
      </div>
      {prerequisites?.length ? (
        <p className="rounded-lg border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] p-2.5 text-xs text-[var(--rc-warning-text)]">
          Recommended first: {prerequisites.join(', ')}
        </p>
      ) : null}

      {roadmap.isOwner && (
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Topic status"
            className="min-h-11 min-w-[8.5rem] flex-1 text-xs"
            disabled={actions.savingProgress}
            value={topic.status}
            onChange={(event) =>
              actions.onStatusChange(topic.id, event.target.value as TopicStatus)
            }
          >
            {(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'ON_HOLD'] as const).map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
          {topic.status !== 'COMPLETED' && (
            <Button
              size="sm"
              className="min-h-11 grow"
              disabled={actions.savingProgress}
              onClick={() => actions.onStatusChange(topic.id, 'COMPLETED')}
            >
              <Check size={15} /> Mark complete
            </Button>
          )}
        </div>
      )}

      {roadmap.isOwner && (
        <div
          role="group"
          aria-label="Topic resources"
          className="flex flex-wrap gap-1 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-1"
        >
          {(['overview', 'notes', 'practice'] as const).map((item) => (
            <Button
              key={item}
              size="sm"
              variant={tab === item ? 'outline' : 'ghost'}
              className={cn(toolClass, 'flex-1 capitalize')}
              aria-pressed={tab === item}
              onClick={() => {
                setVideo(null);
                setTab(item);
              }}
            >
              {item}
            </Button>
          ))}
        </div>
      )}

      {roadmap.isOwner && (
        <div hidden={tab !== 'notes'}>
          <TopicNotes
            topic={topic}
            savingProgress={actions.savingProgress}
            onSaveNotes={actions.onSaveNotes}
          />
        </div>
      )}
      {roadmap.isOwner && (
        <div hidden={tab !== 'practice'}>
          <WorkspacePractice
            roadmapId={roadmap.id}
            topic={topic}
            onOpenQuiz={() => actions.onQuizTopic(topic.id)}
          />
        </div>
      )}
      {tab === 'overview' && (
        <div className="space-y-4">
          {topic.description && (
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--rc-text)]">
              {topic.description}
            </p>
          )}
          {[
            { label: 'Learning objectives', items: topic.learningObjectives },
            { label: 'Prerequisites', items: topic.prerequisites },
          ].map(({ label, items }) =>
            items?.length ? (
              <section key={label}>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-bold">
                  <BookOpen size={15} className="text-[var(--rc-primary)]" /> {label}
                </h3>
                <ul className="list-disc space-y-1 break-words pl-5 text-sm text-[var(--rc-text-secondary)]">
                  {items.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </section>
            ) : null,
          )}
          {topic.subtopics?.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-bold">
                Checklist{' '}
                <span className="ml-1 text-xs font-medium text-[var(--rc-text-secondary)]">
                  {topic.subtopics.filter((subtopic) => subtopic.completed).length}/
                  {topic.subtopics.length}
                </span>
              </h3>
              {topic.subtopics.map((subtopic) => (
                <label
                  key={subtopic.id}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-[var(--rc-primary)]"
                    checked={subtopic.completed}
                    disabled={!roadmap.isOwner || actions.savingProgress}
                    onChange={() => actions.onToggleSubtopic(topic, subtopic.id)}
                  />
                  <span className={cn('min-w-0 break-words', subtopic.completed && 'line-through')}>
                    {subtopic.title}
                  </span>
                </label>
              ))}
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-sm font-bold">Videos &amp; related resources</h3>
            {video && (
              <YouTubeLearningSection
                compact
                inResourcePanel
                enableAiChat={false}
                roadmapId={roadmap.id}
                roadmapTitle={roadmap.title}
                isOwner={roadmap.isOwner}
                resources={resources}
                topics={topics}
                initialTopicId={topic.id}
                externalSelection={video}
                onClosePreview={() => setVideo(null)}
              />
            )}
            {resources.length === 0 && (
              <p className="text-sm text-[var(--rc-text-secondary)]">
                No resources have been added to this topic yet.
              </p>
            )}
            {resources.map((resource) => {
              const safeUrl = getSafeUrl(resource.url, true);
              const playable = safeUrl && parseYouTubeUrl(safeUrl);
              return (
                <div
                  key={resource.id}
                  className="flex min-w-0 items-start gap-2.5 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 py-2"
                >
                  <span className="mt-1.5 shrink-0 text-[var(--rc-text-secondary)]">
                    {playable ? <Play size={15} /> : <FileText size={15} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold">{resource.title}</p>
                    <p className="text-xs text-[var(--rc-text-secondary)]">
                      {playable ? 'YouTube' : RESOURCE_TYPE_LABELS[resource.type] || resource.type}
                    </p>
                    {resource.description && (
                      <p className="mt-1 break-words text-xs text-[var(--rc-text-secondary)]">
                        {resource.description}
                      </p>
                    )}
                  </div>
                  {playable ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-11 shrink-0"
                      aria-label={`Play ${resource.title}`}
                      title="Play video"
                      onClick={() =>
                        setVideo({ url: safeUrl, title: resource.title, nonce: Date.now() })
                      }
                    >
                      <Play size={16} />
                    </Button>
                  ) : safeUrl ? (
                    <a
                      className={cn(
                        buttonVariants({ variant: 'ghost', size: 'icon' }),
                        'size-11 shrink-0',
                      )}
                      href={safeUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      aria-label={`Open ${resource.title}`}
                    >
                      <ExternalLink size={16} />
                    </a>
                  ) : null}
                </div>
              );
            })}
          </section>
        </div>
      )}
    </div>
  );
}
