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
    isMaximized,
    onToggleMaximize,
    onOpenYouTube,
  }: {
    attachment: { fileName: string };
    isMaximized?: boolean;
    onToggleMaximize?: () => void;
    onOpenYouTube?: (url: string, title?: string) => void;
  }) => (
    <div data-testid="mock-attachment-viewer" data-maximized={String(Boolean(isMaximized))}>
      <span>Previewing {attachment.fileName}</span>
      {onToggleMaximize && (
        <button type="button" onClick={onToggleMaximize}>
          {isMaximized ? 'Restore document viewer' : 'Maximize document viewer'}
        </button>
      )}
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

function renderWorkspace(
  initialEntry = '/roadmaps/00000000-0000-4000-8000-000000000001',
  roadmapOverride?: RoadmapFull,
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <RoadmapWorkspace
            roadmap={roadmapOverride ?? sampleRoadmap}
            title={(roadmapOverride ?? sampleRoadmap).title}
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
  window.localStorage.clear();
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
  it('opens in 68/32 Split layout with Playlist tab active by default and compact header', () => {
    const sidebarEventSpy = vi.fn();
    window.addEventListener('roadcode:sidebar-collapsed', sidebarEventSpy);

    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: /Resume Learning/i }));

    expect(screen.getByLabelText('Study Studio')).toBeTruthy();
    expect(screen.getByLabelText('YouTube video workspace')).toBeTruthy();
    expect(screen.getByLabelText('Study companion panel')).toBeTruthy();
    expect(sidebarEventSpy).toHaveBeenCalledTimes(1);

    // Compact header removes duplicate Resume Learning and separate size presets
    expect(screen.queryByRole('button', { name: /Resume Learning/i })).toBeNull();
    expect(screen.queryByRole('group', { name: 'YouTube stage size' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Standard' })).toBeNull();

    // Navigation retains Flow Graph, Timeline, Study Studio
    const viewNav = screen.getByRole('group', { name: 'Roadmap view' });
    expect(within(viewNav).getByRole('button', { name: /Flow Graph/i })).toBeTruthy();
    expect(within(viewNav).getByRole('button', { name: /Timeline/i })).toBeTruthy();
    expect(within(viewNav).getByRole('button', { name: /Study Studio/i })).toBeTruthy();

    // Layout selector uses Split & Stacked + separate Focus button
    const layoutNav = screen.getByRole('group', { name: 'Study Studio layout' });
    expect(within(layoutNav).getByRole('button', { name: /Split/i })).toBeTruthy();
    expect(within(layoutNav).getByRole('button', { name: /Stacked/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Focus$/i })).toBeTruthy();

    // Default split ratio is 68% with keyboard-resizable vertical divider
    const separator = screen.getByRole('separator', {
      name: /Resize video and companion panel/i,
    });
    expect(separator.getAttribute('aria-orientation')).toBe('vertical');
    expect(separator.getAttribute('aria-valuenow')).toBe('68');
    fireEvent.keyDown(separator, { key: 'ArrowRight' });
    expect(separator.getAttribute('aria-valuenow')).toBe('71');

    // Companion dock defaults to Playlist tab with 3 clearly labeled tabs
    const playlistTab = screen.getByRole('tab', { name: /^Playlist$/i });
    const docsTab = screen.getByRole('tab', { name: /^Docs/i });
    const aiTab = screen.getByRole('tab', { name: /^Zuno AI$/i });
    expect(playlistTab.getAttribute('aria-selected')).toBe('true');
    expect(docsTab.getAttribute('aria-selected')).toBe('false');
    expect(aiTab.getAttribute('aria-selected')).toBe('false');

    // Auto-selects the first saved YouTube resource (facade only, no iframe yet)
    const ytWorkspace = screen.getByLabelText('YouTube video workspace');
    const playlistPanel = screen.getByLabelText('Playlist panel');
    expect(within(ytWorkspace).getByText('System Design Lecture 1')).toBeTruthy();
    expect(within(playlistPanel).getByText('System Design Lecture 1')).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();

    // Keyboard tab navigation switches between Playlist, Docs, and Zuno AI
    playlistTab.focus();
    fireEvent.keyDown(playlistTab, { key: 'ArrowRight' });
    expect(docsTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Previewing system-design-sheet.xlsx')).toBeTruthy();

    // Docs maximize toggles full-workspace overlay without unmounting viewer
    fireEvent.click(screen.getByRole('button', { name: 'Maximize document viewer' }));
    expect(screen.getByTestId('mock-attachment-viewer').getAttribute('data-maximized')).toBe('true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('mock-attachment-viewer').getAttribute('data-maximized')).toBe('false');

    // Clicking a YouTube link in Docs loads it in the player
    fireEvent.click(screen.getByRole('button', { name: 'Open Sheet Video' }));
    expect(within(ytWorkspace).getByText('Sheet Video')).toBeTruthy();

    // Clicking Summarize quick action automatically switches companion dock to Zuno AI and dispatches prompt
    const zunoAskSpy = vi.fn();
    window.addEventListener('roadcode:zuno-ask', zunoAskSpy);
    fireEvent.click(screen.getByRole('button', { name: 'Summarize' }));
    expect(aiTab.getAttribute('aria-selected')).toBe('true');
    expect(zunoAskSpy).toHaveBeenCalledTimes(1);
    window.removeEventListener('roadcode:zuno-ask', zunoAskSpy);

    // Zuno AI draft input persists across tab switches
    const composer = screen.getByLabelText('Ask Zuno AI') as HTMLInputElement;
    fireEvent.change(composer, { target: { value: 'Explain sharding' } });
    fireEvent.click(playlistTab);
    expect(playlistTab.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(aiTab);
    expect((screen.getByLabelText('Ask Zuno AI') as HTMLInputElement).value).toBe('Explain sharding');

    // Focus mode hides companion panel without losing video state
    fireEvent.click(screen.getByRole('button', { name: /^Focus$/i }));
    const ytStage = screen.getByLabelText('YouTube video workspace') as HTMLElement;
    expect(ytStage.style.width).toBe('100%');
    expect(screen.getByLabelText('Study companion panel').hasAttribute('hidden')).toBe(true);
    expect(within(ytStage).getByText('Sheet Video')).toBeTruthy();

    // Exit Focus restores companion panel
    fireEvent.click(screen.getByRole('button', { name: /Exit Focus/i }));
    expect(screen.getByLabelText('Study companion panel').hasAttribute('hidden')).toBe(false);

    // Switching to Stacked shows all 3 panels side by side
    fireEvent.click(screen.getByRole('button', { name: /Stacked/i }));
    expect(screen.queryByRole('tablist', { name: 'Study companion tabs' })).toBeNull();
    expect(screen.getByLabelText('Playlist panel')).toBeTruthy();
    expect(screen.getByLabelText('Docs panel')).toBeTruthy();
    expect(screen.getByLabelText('Zuno AI panel')).toBeTruthy();

    window.removeEventListener('roadcode:sidebar-collapsed', sidebarEventSpy);
  });

  it('persists layout and split width preferences in localStorage', () => {
    window.localStorage.setItem(
      'roadcode_study_studio_prefs_v1',
      JSON.stringify({ layout: 'split', leftPct: 62 }),
    );
    renderWorkspace('/roadmaps/00000000-0000-4000-8000-000000000001?mode=study');

    const separator = screen.getByRole('separator', {
      name: /Resize video and companion panel/i,
    });
    expect(separator.getAttribute('aria-valuenow')).toBe('62');

    fireEvent.click(screen.getByRole('button', { name: /Stacked/i }));
    const saved = JSON.parse(window.localStorage.getItem('roadcode_study_studio_prefs_v1') || '{}');
    expect(saved.layout).toBe('stacked');
    expect(saved.leftPct).toBe(62);
  });

  it('shows clean empty states when no videos or documents are attached', () => {
    renderWorkspace('/roadmaps/00000000-0000-4000-8000-000000000001?mode=study', {
      ...sampleRoadmap,
      attachments: [],
      resources: [],
    });

    expect(screen.getByText(/Ready to watch & learn/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /^Docs$/i }));
    expect(screen.getByText(/No documents attached/i)).toBeTruthy();
  });

  it('places video first with tabs directly beneath on mobile widths', () => {
    stubDesktopMatchMedia(false);
    renderWorkspace('/roadmaps/00000000-0000-4000-8000-000000000001?mode=study');

    expect(screen.getByLabelText('Study Studio')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Study Studio layout' })).toBeNull();
    expect(screen.getByRole('tablist', { name: 'Study companion tabs' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Playlist$/i }).getAttribute('aria-selected')).toBe('true');
  });

  it('includes YouTube URLs saved on graph nodes in Study Studio', () => {
    renderWorkspace('/roadmaps/00000000-0000-4000-8000-000000000001?mode=study', {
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
    });

    const ytWorkspace = screen.getByLabelText('YouTube video workspace');
    const playlistPanel = screen.getByLabelText('Playlist panel');
    expect(within(ytWorkspace).getByText('Graph Node Lecture')).toBeTruthy();
    expect(within(playlistPanel).getByText('Graph Node Lecture')).toBeTruthy();
    expect(within(playlistPanel).queryByText('Docs Node')).toBeNull();
  });
});
