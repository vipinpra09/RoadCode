// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../hooks/useToast';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import { RoadmapWorkspace } from './RoadmapWorkspace';

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1', username: 'learner' } }),
}));

vi.mock('./RoadmapAttachmentViewerPanel', () => ({
  RoadmapAttachmentViewerPanel: ({
    attachment,
    onOpenYouTube,
  }: {
    attachment: { fileName: string };
    onOpenYouTube?: (url: string, title?: string) => void;
  }) => (
    <div data-testid="mock-attachment-viewer">
      <span>Previewing {attachment.fileName}</span>
      {onOpenYouTube && (
        <button
          type="button"
          onClick={() => onOpenYouTube('https://youtu.be/dQw4w9WgXcQ', 'Sheet Video')}
        >
          Open Sheet Video
        </button>
      )}
    </div>
  ),
}));

const sampleRoadmap: RoadmapFull = {
  id: '00000000-0000-4000-8000-000000000001',
  title: 'System Design Track',
  description: 'Distributed systems path',
  category: 'Architecture',
  difficulty: 'INTERMEDIATE',
  targetDurationDays: 30,
  dailyStudyMinutes: 60,
  visibility: 'PRIVATE',
  status: 'ACTIVE',
  ownerUsername: 'learner',
  isOwner: true,
  progress: {
    totalTopics: 1,
    completedTopics: 0,
    inProgressTopics: 1,
    onHoldTopics: 0,
    notStartedTopics: 0,
    percentage: 0,
    totalEstimatedMinutes: 60,
    totalActualMinutes: 15,
  },
  attachments: [
    {
      id: 'att-1',
      roadmapId: '00000000-0000-4000-8000-000000000001',
      fileName: 'system-design-sheet.xlsx',
      fileType: 'xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      sizeBytes: 1024,
      createdAt: '2026-12-20T00:00:00.000Z',
    },
  ],
  resources: [
    {
      id: 'res-yt-1',
      title: 'System Design Lecture 1',
      url: 'https://youtu.be/9bZkp7q19f0',
      type: 'YOUTUBE',
      description: 'Core architecture overview',
      verified: false,
    },
  ],
  sections: [
    {
      id: 'sec-1',
      title: 'Phase 1',
      description: '',
      phaseLabel: 'Phase 1',
      orderIndex: 0,
      topics: [
        {
          id: 'topic-1',
          sectionId: 'sec-1',
          title: 'Load Balancing',
          description: 'L4 vs L7 load balancers',
          notes: '',
          learningObjectives: [],
          subtopics: [],
          prerequisites: [],
          difficulty: 'INTERMEDIATE',
          priority: 'HIGH',
          estimatedMinutes: 60,
          actualMinutes: 15,
          status: 'IN_PROGRESS',
          resources: [],
        },
      ],
    },
  ],
};

function stubDesktopMatchMedia(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function renderWorkspace(initialEntry = '/roadmaps/00000000-0000-4000-8000-000000000001') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <RoadmapWorkspace
            roadmap={sampleRoadmap}
            title={sampleRoadmap.title}
            cloned={false}
            actions={{
              savingProgress: false,
              onStatusChange: vi.fn(),
              onToggleSubtopic: vi.fn(),
              onSaveNotes: vi.fn(),
              onQuizTopic: vi.fn(),
            }}
            menu={<button type="button">Menu</button>}
            emptyState={<div>Empty</div>}
            classic={<div>Classic</div>}
          />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  stubDesktopMatchMedia(true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('RoadmapWorkspace Study Studio', () => {
  it('opens YouTube, Playlist, Zuno AI, and Attached Docs boxes together when Resume Learning is clicked', () => {
    const sidebarEventSpy = vi.fn();
    window.addEventListener('roadcode:sidebar-collapsed', sidebarEventSpy);

    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: /Resume Learning/i }));

    expect(screen.getByLabelText('Study Studio')).toBeTruthy();
    expect(screen.getByLabelText('YouTube video workspace')).toBeTruthy();
    expect(screen.getByLabelText('Playlist box')).toBeTruthy();
    expect(screen.getByLabelText('Zuno AI box')).toBeTruthy();
    expect(screen.getByLabelText('Attached Docs box')).toBeTruthy();

    // Auto-selects the first saved YouTube resource in both the player and Playlist box (facade only, no iframe yet)
    const ytWorkspace = screen.getByLabelText('YouTube video workspace');
    const playlistBox = screen.getByLabelText('Playlist box');
    expect(within(ytWorkspace).getByText('System Design Lecture 1')).toBeTruthy();
    expect(within(playlistBox).getByText('System Design Lecture 1')).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
    // Auto-opens the first attached doc inside the Attached Docs box
    expect(screen.getByText('Previewing system-design-sheet.xlsx')).toBeTruthy();
    expect(sidebarEventSpy).toHaveBeenCalledTimes(1);

    // Default layout opens Playlist, Attached Docs, and Zuno AI side by side below YouTube
    const companion = screen.getByLabelText('Study companion boxes');
    expect(companion.className).toContain('lg:grid-cols-3');

    // Horizontal height separator resizes the YouTube stage (default 480px, keyboard adjustable)
    const heightSep = screen.getByRole('separator', {
      name: /Resize YouTube video height/i,
    });
    expect(heightSep.getAttribute('aria-orientation')).toBe('horizontal');
    expect(heightSep.getAttribute('aria-valuenow')).toBe('480');
    fireEvent.keyDown(heightSep, { key: 'ArrowDown' });
    expect(heightSep.getAttribute('aria-valuenow')).toBe('504');

    // Stage size presets adjust player height cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Max' }));
    expect(heightSep.getAttribute('aria-valuenow')).toBe('640');
    fireEvent.click(screen.getByRole('button', { name: 'Standard' }));
    expect(heightSep.getAttribute('aria-valuenow')).toBe('360');

    // Collapsing Attached Docs in Side by Side mode removes it from grid placement so Playlist + Zuno AI share 2 columns
    const docsToggle = screen.getByRole('button', { name: /^Attached Docs/i, pressed: true });
    fireEvent.click(docsToggle);
    expect(companion.className).toContain('md:grid-cols-2');
    expect(companion.className).not.toContain('lg:grid-cols-3');
    const collapsedDocsBox = screen.getByLabelText('Attached Docs box');
    expect(collapsedDocsBox.classList.contains('hidden')).toBe(true);
    expect(collapsedDocsBox.classList.contains('flex')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /^Attached Docs/i, pressed: false }));
    expect(companion.className).toContain('lg:grid-cols-3');
    expect(screen.getByLabelText('Attached Docs box').classList.contains('hidden')).toBe(false);

    // Quick Ask Zuno AI chip reopens Zuno AI box and dispatches prompt event
    const zunoAskSpy = vi.fn();
    window.addEventListener('roadcode:zuno-ask', zunoAskSpy);
    const aiToggle = screen.getByRole('button', { name: /^Zuno AI$/i, pressed: true });
    fireEvent.click(aiToggle);
    expect(screen.getByRole('button', { name: 'Summarize' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Summarize' }));
    expect(zunoAskSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /^Zuno AI$/i, pressed: true })).toBeTruthy();
    window.removeEventListener('roadcode:zuno-ask', zunoAskSpy);

    // Switching to Split layout enables the vertical width splitter (default 66%, keyboard adjustable)
    fireEvent.click(screen.getByRole('button', { name: /Split/i }));
    const separator = screen.getByRole('separator', {
      name: /Resize YouTube video and study panels/i,
    });
    expect(separator.getAttribute('aria-valuenow')).toBe('66');
    fireEvent.keyDown(separator, { key: 'ArrowRight' });
    expect(separator.getAttribute('aria-valuenow')).toBe('69');

    // Wide Video (theater mode) hides the companion column and gives YouTube 100% width
    fireEvent.click(screen.getByRole('button', { name: /Wide Video/i }));
    const ytStage = screen.getByLabelText('YouTube video workspace') as HTMLElement;
    expect(ytStage.style.width).toBe('100%');
    expect(screen.getByLabelText('Study companion boxes').hasAttribute('hidden')).toBe(true);

    // Restoring boxes brings back all three boxes
    fireEvent.click(screen.getByRole('button', { name: /Show Boxes/i }));
    expect(screen.getByLabelText('Study companion boxes').hasAttribute('hidden')).toBe(false);

    // Clicking a YouTube link in Attached Docs loads it in the Study Studio YouTube player
    fireEvent.click(screen.getByRole('button', { name: 'Open Sheet Video' }));
    expect(screen.getByLabelText('Study Studio')).toBeTruthy();
    expect(within(screen.getByLabelText('YouTube video workspace')).getByText('Sheet Video')).toBeTruthy();

    window.removeEventListener('roadcode:sidebar-collapsed', sidebarEventSpy);
  });

  it('opens Study Studio immediately when navigating with ?mode=study', () => {
    renderWorkspace('/roadmaps/00000000-0000-4000-8000-000000000001?mode=study');

    expect(screen.getByLabelText('Study Studio')).toBeTruthy();
    expect(screen.getByLabelText('YouTube video workspace')).toBeTruthy();
    expect(screen.getByLabelText('Playlist box')).toBeTruthy();
    expect(screen.getByLabelText('Zuno AI box')).toBeTruthy();
    expect(screen.getByLabelText('Attached Docs box')).toBeTruthy();
  });

  it('shows expandable empty YouTube stage and empty Attached Docs box when none are attached', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/roadmaps/00000000-0000-4000-8000-000000000001?mode=study']}>
            <RoadmapWorkspace
              roadmap={{ ...sampleRoadmap, attachments: [], resources: [] }}
              title={sampleRoadmap.title}
              cloned={false}
              actions={{
                savingProgress: false,
                onStatusChange: vi.fn(),
                onToggleSubtopic: vi.fn(),
                onSaveNotes: vi.fn(),
                onQuizTopic: vi.fn(),
              }}
              menu={<button type="button">Menu</button>}
              emptyState={<div>Empty</div>}
              classic={<div>Classic</div>}
            />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText(/Ready to watch & learn/i)).toBeTruthy();
    expect(screen.getByText(/No attached documents or sheets yet/i)).toBeTruthy();
  });

  it('hides YouTube stage size presets below the desktop breakpoint', () => {
    stubDesktopMatchMedia(false);
    renderWorkspace('/roadmaps/00000000-0000-4000-8000-000000000001?mode=study');

    expect(screen.getByLabelText('Study Studio')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'YouTube stage size' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Standard' })).toBeNull();
  });

  it('includes YouTube URLs saved on graph nodes in Study Studio', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/roadmaps/00000000-0000-4000-8000-000000000001?mode=study']}>
            <RoadmapWorkspace
              roadmap={{
                ...sampleRoadmap,
                attachments: [],
                resources: [],
                graphData: {
                  nodes: [
                    {
                      id: 'n-video-1',
                      kind: 'TOPIC',
                      title: 'Graph Node Lecture',
                      description: 'Stored directly on graph node',
                      url: 'https://youtu.be/9bZkp7q19f0',
                      difficulty: 'BEGINNER',
                      priority: 'HIGH',
                      estimatedMinutes: 45,
                      x: 100,
                      y: 100,
                    },
                    {
                      id: 'n-non-yt',
                      kind: 'TOPIC',
                      title: 'Docs Node',
                      description: '',
                      url: 'https://example.com/docs',
                      difficulty: 'BEGINNER',
                      priority: 'MEDIUM',
                      estimatedMinutes: 30,
                      x: 350,
                      y: 100,
                    },
                  ],
                  edges: [],
                  topicNodeMap: { 'n-video-1': 'topic-1' },
                },
              }}
              title={sampleRoadmap.title}
              cloned={false}
              actions={{
                savingProgress: false,
                onStatusChange: vi.fn(),
                onToggleSubtopic: vi.fn(),
                onSaveNotes: vi.fn(),
                onQuizTopic: vi.fn(),
              }}
              menu={<button type="button">Menu</button>}
              emptyState={<div>Empty</div>}
              classic={<div>Classic</div>}
            />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );

    const ytWorkspace = screen.getByLabelText('YouTube video workspace');
    const playlistBox = screen.getByLabelText('Playlist box');
    expect(within(ytWorkspace).getByText('Graph Node Lecture')).toBeTruthy();
    expect(within(playlistBox).getByText('Graph Node Lecture')).toBeTruthy();
    expect(within(playlistBox).queryByText('Docs Node')).toBeNull();
  });
});
