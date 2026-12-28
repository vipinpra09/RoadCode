import type { RoadmapFull, TopicDetail } from '../../../pages/RoadmapDetailPage';

export type WorkspaceSection = RoadmapFull['sections'][number];

export function getWorkspaceTopics(sections: RoadmapFull['sections']) {
  const topics = sections.flatMap((section) => section.topics);
  const byId = new Map(topics.map((topic) => [topic.id, topic]));
  const byTitle = new Map<string, TopicDetail[]>();
  const normalize = (title: string) => title.trim().toLowerCase();
  for (const topic of topics) {
    const title = normalize(topic.title);
    byTitle.set(title, [...(byTitle.get(title) ?? []), topic]);
  }

  const blocked = new Map<string, string[]>();
  for (const topic of topics) {
    if (topic.status !== 'NOT_STARTED') continue;
    const unfinished = (topic.prerequisites ?? []).flatMap((reference) => {
      const matches = byTitle.get(normalize(reference));
      const prerequisite = byId.get(reference) ?? (matches?.length === 1 ? matches[0] : undefined);
      return prerequisite && prerequisite.id !== topic.id && prerequisite.status !== 'COMPLETED'
        ? [prerequisite.title]
        : [];
    });
    if (unfinished.length > 0) blocked.set(topic.id, unfinished);
  }

  const current =
    topics.find((topic) => topic.status === 'IN_PROGRESS') ??
    topics.find((topic) => topic.status === 'NOT_STARTED' && !blocked.has(topic.id)) ??
    topics.find((topic) => topic.status === 'ON_HOLD') ??
    topics.find((topic) => topic.status !== 'COMPLETED');
  return { byId, blocked, currentId: current?.id };
}
