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

describe('RoadmapVisualizer Videos strip collapse', () => {
  it('shrinks the roadmap card to a strip when clicking Videos and expands back via Expand Roadmap', () => {
    renderVisualizer(true);

    const videosBtn = screen.getByRole('button', { name: /Videos/i });
    expect(videosBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText(/Show Completed/i)).toBeTruthy();

    fireEvent.click(videosBtn);

    expect(videosBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText(/Show Completed/i)).toBeNull();
    expect(screen.getByRole('button', { name: /Expand roadmap/i })).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Expand roadmap/i }));

    expect(videosBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText(/Show Completed/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Expand roadmap/i })).toBeNull();
  });

  it('toggles back open when clicking Videos again while shrunk', () => {
    renderVisualizer(true);

    const videosBtn = screen.getByRole('button', { name: /Videos/i });
    fireEvent.click(videosBtn);
    expect(videosBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(videosBtn);
    expect(videosBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText(/Show Completed/i)).toBeTruthy();
  });

  it('expands into the selected view when clicking a view tab while shrunk', () => {
    renderVisualizer(true);

    fireEvent.click(screen.getByRole('button', { name: /Videos/i }));
    expect(screen.getByRole('button', { name: /Expand roadmap/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Visual Flowchart/i }));
    expect(screen.queryByRole('button', { name: /Expand roadmap/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Videos/i }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    expect(screen.getAllByText('Arrays').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Linked Lists').length).toBeGreaterThan(0);
  });

  it('does not collapse when no videos section exists and opens YouTube search instead', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderVisualizer(false);

    const videosBtn = screen.getByRole('button', { name: /Videos/i });
    fireEvent.click(videosBtn);

    expect(videosBtn.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText(/Show Completed/i)).toBeTruthy();
    expect(openSpy).toHaveBeenCalledWith(
      'https://www.youtube.com/results?search_query=DSA%20Roadmap%20tutorial',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('always shows a permanent Collapse/Expand Roadmap button even without a videos section', () => {
    renderVisualizer(false);

    const collapseBtn = screen.getByRole('button', { name: /Collapse roadmap/i });
    expect(collapseBtn.getAttribute('aria-expanded')).toBe('true');
    const contentId = collapseBtn.getAttribute('aria-controls');
    expect(contentId).toBeTruthy();
    expect(document.getElementById(contentId!)).toBeTruthy();
    expect(screen.getByText(/Show Completed/i)).toBeTruthy();

    fireEvent.click(collapseBtn);

    const expandBtn = screen.getByRole('button', { name: /Expand roadmap/i });
    expect(expandBtn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: /Collapse roadmap/i })).toBeNull();
    expect(screen.queryByText(/Show Completed/i)).toBeNull();
    expect(document.getElementById(contentId!)).toBeNull();
    expect(screen.getByText('1/2')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();

    fireEvent.click(expandBtn);

    expect(screen.getByRole('button', { name: /Collapse roadmap/i }).getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(screen.getByText(/Show Completed/i)).toBeTruthy();
    expect(document.getElementById(contentId!)).toBeTruthy();
  });

  it('keeps the Collapse/Expand Roadmap toggle visible across view modes', () => {
    renderVisualizer(true);

    fireEvent.click(screen.getByRole('button', { name: /Visual Flowchart/i }));
    const collapseBtn = screen.getByRole('button', { name: /Collapse roadmap/i });
    expect(collapseBtn.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(collapseBtn);
    expect(screen.getByRole('button', { name: /Expand roadmap/i }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(screen.queryByText('Arrays')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Expand roadmap/i }));
    expect(screen.getAllByText('Arrays').length).toBeGreaterThan(0);
  });
});
