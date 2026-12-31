import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../hooks/useToast';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import { RoadmapVisualizer } from './RoadmapVisualizer';

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: null }),
}));

const sampleRoadmap: RoadmapFull = {
  id: 'rm-1',
  title: 'DSA Roadmap',
  description: 'Learn algorithms step by step',
  category: 'DSA',
  difficulty: 'INTERMEDIATE',
  targetDurationDays: 30,
  dailyStudyMinutes: 60,
  visibility: 'PUBLIC',
  status: 'ACTIVE',
  ownerUsername: 'alice',
  isOwner: true,
  progress: {
    totalTopics: 2,
    completedTopics: 1,
    inProgressTopics: 1,
    onHoldTopics: 0,
    notStartedTopics: 0,
    percentage: 50,
    totalEstimatedMinutes: 120,
    totalActualMinutes: 60,
  },
  sections: [
    {
      id: 'sec-1',
      title: 'Foundations',
      description: 'Core basics',
      phaseLabel: 'Phase 1',
      orderIndex: 0,
      topics: [
        {
          id: 't-1',
          sectionId: 'sec-1',
          title: 'Arrays',
          description: 'Array basics',
          notes: '',
          learningObjectives: [],
          subtopics: [],
          prerequisites: [],
          difficulty: 'BEGINNER',
          priority: 'HIGH',
          estimatedMinutes: 60,
          actualMinutes: 60,
          status: 'COMPLETED',
          resources: [],
        },
        {
          id: 't-2',
          sectionId: 'sec-1',
          title: 'Linked Lists',
          description: 'Pointer basics',
          notes: '',
          learningObjectives: [],
          subtopics: [],
          prerequisites: [],
          difficulty: 'INTERMEDIATE',
          priority: 'MEDIUM',
          estimatedMinutes: 60,
          actualMinutes: 0,
          status: 'IN_PROGRESS',
          resources: [],
        },
      ],
    },
  ],
};

function renderVisualizer(withVideosSection = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <div>
          <RoadmapVisualizer
            roadmap={sampleRoadmap}
            onStatusChange={vi.fn()}
            onToggleSubtopic={vi.fn()}
            onSaveNotes={vi.fn()}
            onStudyTopic={vi.fn()}
            onQuizTopic={vi.fn()}
          />
          {withVideosSection && <div id="roadmap-videos-section">Videos</div>}
        </div>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('RoadmapVisualizer toolbar', () => {
  it('does not render Collapse/Expand Roadmap controls', () => {
    renderVisualizer(true);

    expect(screen.queryByRole('button', { name: /Collapse roadmap/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Expand roadmap/i })).toBeNull();
    expect(screen.getByText(/Show Completed/i)).toBeTruthy();
    expect(screen.getAllByText('Arrays').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Linked Lists').length).toBeGreaterThan(0);
  });

  it('scrolls to the videos section when clicking Videos without collapsing the roadmap', () => {
    renderVisualizer(true);

    const videosBtn = screen.getByRole('button', { name: /Videos/i });
    fireEvent.click(videosBtn);

    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
    expect(screen.getByText(/Show Completed/i)).toBeTruthy();
    expect(screen.getAllByText('Arrays').length).toBeGreaterThan(0);
  });

  it('opens YouTube search when no videos section exists', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderVisualizer(false);

    fireEvent.click(screen.getByRole('button', { name: /Videos/i }));

    expect(screen.getByText(/Show Completed/i)).toBeTruthy();
    expect(openSpy).toHaveBeenCalledWith(
      'https://www.youtube.com/results?search_query=DSA%20Roadmap%20tutorial',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('displays newly synced sections and topics alongside custom graphData without losing existing nodes', () => {
    const customRoadmap: RoadmapFull = {
      ...sampleRoadmap,
      graphData: {
        nodes: [
          {
            id: 'custom-phase-1',
            kind: 'PHASE',
            title: 'Foundations',
            description: '',
            difficulty: 'BEGINNER',
            priority: 'MEDIUM',
            estimatedMinutes: 60,
            x: 100,
            y: 100,
          },
          {
            id: 'custom-topic-1',
            kind: 'TOPIC',
            title: 'Arrays',
            description: '',
            difficulty: 'BEGINNER',
            priority: 'HIGH',
            estimatedMinutes: 60,
            x: 420,
            y: 100,
          },
        ],
        edges: [
          { id: 'custom-edge-1', source: 'custom-phase-1', target: 'custom-topic-1', label: 'next' },
        ],
        sectionNodeMap: { 'custom-phase-1': 'sec-1' },
        topicNodeMap: { 'custom-topic-1': 't-1' },
      },
      sections: [
        ...sampleRoadmap.sections,
        {
          id: 'sec-2',
          title: 'Synced Phase',
          description: 'Added upstream',
          phaseLabel: 'Phase 2',
          orderIndex: 1,
          topics: [
            {
              id: 't-3',
              sectionId: 'sec-2',
              title: 'Synced Graphs Topic',
              description: 'New topic from upstream',
              notes: '',
              learningObjectives: [],
              subtopics: [],
              prerequisites: [],
              difficulty: 'ADVANCED',
              priority: 'HIGH',
              estimatedMinutes: 90,
              actualMinutes: 0,
              status: 'NOT_STARTED',
              resources: [],
            },
          ],
        },
      ],
    };

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <RoadmapVisualizer
            roadmap={customRoadmap}
            onStatusChange={vi.fn()}
            onToggleSubtopic={vi.fn()}
            onSaveNotes={vi.fn()}
            onStudyTopic={vi.fn()}
            onQuizTopic={vi.fn()}
          />
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(screen.getAllByText('Arrays').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Linked Lists').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Synced Phase').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Synced Graphs Topic').length).toBeGreaterThan(0);
    expect(screen.getByText('next')).toBeTruthy();
  });
});
