import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as apiModule from '../../lib/api';
import { ToastProvider } from '../../hooks/useToast';
import { YouTubeLearningSection } from './YouTubeLearningSection';

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: '11111111-1111-4111-8111-111111111111' } }) }));

function renderSection(props?: Partial<React.ComponentProps<typeof YouTubeLearningSection>>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <YouTubeLearningSection
          roadmapId="rm-1"
          roadmapTitle="TypeScript Mastery"
          topicTitles={['Generics', 'Utility Types']}
          {...props}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('YouTubeLearningSection', () => {
  it.each(['unavailable', 'rejected'])('does not report a successful copy when clipboard is %s', async (mode) => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: mode === 'rejected' ? { writeText: vi.fn().mockRejectedValue(new Error('denied')) } : undefined });
    try {
      renderSection({ studyStudio: true, resources: [{ id: 'copy-video', title: 'Saved video', url: 'https://youtu.be/dQw4w9WgXcQ', type: 'YOUTUBE' }] });
      fireEvent.click(screen.getByText('Saved video'));
      fireEvent.click(screen.getByRole('button', { name: 'Video options and topic suggestions' }));
      fireEvent.click(screen.getByRole('button', { name: /Copy link/i }));
      await waitFor(() => expect(screen.getByText('Could not copy link')).toBeTruthy());
      expect(screen.queryByText('Copied')).toBeNull();
      expect(screen.getByText(/Copy this link manually/)).toBeTruthy();
    } finally {
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('reports a failed quick playlist save and allows retry without losing the URL', async () => {
    vi.spyOn(apiModule, 'apiRequest').mockRejectedValue(new Error('Save failed'));
    renderSection({
      isOwner: true,
      resources: [{ id: 'existing', title: 'Saved', url: 'https://youtu.be/9bZkp7q19f0', type: 'YOUTUBE' }],
    });
    fireEvent.click(screen.getByText('Saved'));
    const input = screen.getByLabelText('Paste playlist link') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'https://youtu.be/dQw4w9WgXcQ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Playlist' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Save failed'));
    expect(input.value).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect((screen.getByRole('button', { name: 'Add Playlist' }) as HTMLButtonElement).disabled).toBe(false);
  });
  it('opens an encoded official YouTube search URL in a new tab', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderSection();

    const searchInput = screen.getByLabelText(/Search YouTube Tutorials/i);
    fireEvent.change(searchInput, { target: { value: 'TypeScript & Generics' } });
    fireEvent.click(screen.getByRole('button', { name: /Search YouTube/i }));

    expect(openSpy).toHaveBeenCalledWith(
      'https://www.youtube.com/results?search_query=TypeScript%20%26%20Generics',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('fills the search input when a topic chip is clicked', () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Generics' }));
    const searchInput = screen.getByLabelText(/Search YouTube Tutorials/i) as HTMLInputElement;
    expect(searchInput.value).toBe('TypeScript Mastery Generics tutorial');
  });

  it('shows validation error for invalid URLs and does not mount an iframe', () => {
    const { container } = renderSection();

    const urlInput = screen.getByLabelText(/Paste Video or Playlist URL/i);
    fireEvent.change(urlInput, { target: { value: 'https://example.com/not-youtube' } });
    fireEvent.click(screen.getByRole('button', { name: /Load Preview/i }));

    expect(screen.getByRole('alert').textContent).toMatch(/Enter a valid YouTube/i);
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('lazy-loads youtube-nocookie iframe only when Load Player is clicked and supports unloading', () => {
    const { container } = renderSection();

    const urlInput = screen.getByLabelText(/Paste Video or Playlist URL/i);
    fireEvent.change(urlInput, {
      target: { value: 'https://youtu.be/dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Load Preview/i }));

    // Facade shown, no iframe mounted yet
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByText(/Video ID: dQw4w9WgXcQ/i)).toBeTruthy();

    // Watch on YouTube fallback link is present
    const watchLinks = screen.getAllByRole('link', { name: /Watch on YouTube/i });
    expect(watchLinks[0].getAttribute('href')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

    // Click Load Player -> mounts privacy-enhanced iframe
    fireEvent.click(screen.getByRole('button', { name: /Load Player/i }));
    const iframe = container.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('src')).toContain(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&enablejsapi=1',
    );

    // Unload Player removes iframe
    fireEvent.click(screen.getByRole('button', { name: /Unload Player/i }));
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('lists attached roadmap YouTube resources and previews them on demand', () => {
    const { container } = renderSection({
      resources: [
        {
          id: 'res-1',
          title: 'Full TypeScript Course',
          url: 'https://www.youtube.com/playlist?list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
          type: 'YOUTUBE',
        },
        {
          id: 'res-2',
          title: 'Non-YouTube Docs',
          url: 'https://www.typescriptlang.org/docs/',
          type: 'DOCUMENTATION',
        },
      ],
    });

    expect(screen.getByText('Full TypeScript Course')).toBeTruthy();
    expect(screen.queryByText('Non-YouTube Docs')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();

    fireEvent.click(screen.getByText('Full TypeScript Course'));
    expect(container.querySelector('iframe')).toBeNull();
    expect(
      screen.getByText(/Playlist ID: PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb/i),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Load Player/i }));
    const iframe = container.querySelector('iframe');
    expect(iframe?.getAttribute('src')).toContain(
      'https://www.youtube-nocookie.com/embed/videoseries?list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb&rel=0&enablejsapi=1',
    );
  });

  it('tracks YouTube playback time via official postMessage events and logs to study-sessions', async () => {
    vi.useFakeTimers();
    const apiSpy = vi.spyOn(apiModule, 'apiRequest').mockImplementation(async (_path, options) => { const body = JSON.parse(String(options?.body)); return { id: 'saved', userId: body.expectedAccountId, idempotencyKey: body.idempotencyKey }; });

    const { container } = renderSection({
      isOwner: true,
      trackStudyTime: true,
      topics: [{ id: 'topic-1', title: 'Generics' }],
    });

    fireEvent.change(screen.getByLabelText(/Paste Video or Playlist URL/i), {
      target: { value: 'https://youtu.be/dQw4w9WgXcQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Load Preview/i }));
    fireEvent.click(screen.getByRole('button', { name: /Load Player/i }));

    // Select a topic to credit watch time toward
    fireEvent.change(screen.getByLabelText(/Topic:/i), { target: { value: 'topic-1' } });

    const iframe = container.querySelector('iframe')!;
    const source = iframe.contentWindow;

    // Untrusted origin must be ignored
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://evil.example.com',
          source,
          data: JSON.stringify({ event: 'onStateChange', info: 1 }),
        }),
      );
      vi.advanceTimersByTime(65_000);
    });
    expect(apiSpy).not.toHaveBeenCalled();

    // Official PLAYING event starts counting
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://www.youtube-nocookie.com',
          source,
          data: JSON.stringify({ event: 'onStateChange', info: 1 }),
        }),
      );
    });
    expect(screen.getByText(/Counting 00:00/i)).toBeTruthy();

    // Advance 61 seconds -> auto-logs 1 minute to /study-sessions
    await act(async () => {
      vi.advanceTimersByTime(61_000);
      await Promise.resolve();
    });

    expect(apiSpy).toHaveBeenCalledTimes(1);
    const [path, opts] = apiSpy.mock.calls[0];
    expect(path).toBe('/study-sessions');
    const body = JSON.parse(String(opts?.body));
    expect(body).toMatchObject({
      roadmapId: 'rm-1',
      topicId: 'topic-1',
      durationSeconds: 60,
      completed: true,
    });
    expect(body.notes).toContain('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

    // Pause stops counting
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://www.youtube-nocookie.com',
          source,
          data: JSON.stringify({ event: 'onStateChange', info: 2 }),
        }),
      );
    });
    expect(screen.getByText(/Paused/i)).toBeTruthy();
  });

  it.each([15, 30, 59, 60, 90])('records %i seconds of playback without counting paused time', async (seconds) => {
    vi.useFakeTimers();
    const request = vi.spyOn(apiModule, 'apiRequest').mockImplementation(async (_path, options) => { const body = JSON.parse(String(options?.body)); return { id: 'saved', userId: body.expectedAccountId, idempotencyKey: body.idempotencyKey }; });
    const { container } = renderSection({ isOwner: true, trackStudyTime: true });
    fireEvent.change(screen.getByLabelText(/Paste Video or Playlist URL/i), { target: { value: 'https://youtu.be/dQw4w9WgXcQ' } });
    fireEvent.click(screen.getByRole('button', { name: /Load Preview/i }));
    fireEvent.click(screen.getByRole('button', { name: /Load Player/i }));
    const source = container.querySelector('iframe')!.contentWindow;
    const state = (info: number) => window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source, data: JSON.stringify({ event: 'onStateChange', info }) }));
    act(() => state(1));
    await act(async () => { vi.advanceTimersByTime(seconds * 1000); await Promise.resolve(); });
    await act(async () => { state(2); await Promise.resolve(); });
    await act(async () => { vi.advanceTimersByTime(30_000); await Promise.resolve(); });
    const total = request.mock.calls.filter(([path]) => path === '/study-sessions').reduce((sum, [, options]) => sum + JSON.parse(String(options?.body)).durationSeconds, 0);
    expect(total).toBe(seconds);
  });

  it('warns when browser storage cannot save study time', async () => {
    vi.useFakeTimers();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
    const { container } = renderSection({ isOwner: true, trackStudyTime: true });
    fireEvent.change(screen.getByLabelText(/Paste Video or Playlist URL/i), { target: { value: 'https://youtu.be/dQw4w9WgXcQ' } });
    fireEvent.click(screen.getByRole('button', { name: /Load Preview/i }));
    fireEvent.click(screen.getByRole('button', { name: /Load Player/i }));
    const source = container.querySelector('iframe')!.contentWindow;
    act(() => window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source, data: JSON.stringify({ event: 'onStateChange', info: 1 }) })));
    await act(async () => { vi.advanceTimersByTime(2000); await Promise.resolve(); });
    expect(screen.getByRole('alert').textContent).toContain('browser storage is unavailable');
  });

  it('rotates the draft key if another tab seals it before playback resumes', async () => {
    vi.useFakeTimers();
    const request = vi.spyOn(apiModule, 'apiRequest').mockImplementation(async (_path, options) => { const body = JSON.parse(String(options?.body)); return { id: 'saved', userId: body.expectedAccountId, idempotencyKey: body.idempotencyKey }; });
    const { container } = renderSection({ isOwner: true, trackStudyTime: true });
    fireEvent.change(screen.getByLabelText(/Paste Video or Playlist URL/i), { target: { value: 'https://youtu.be/dQw4w9WgXcQ' } });
    fireEvent.click(screen.getByRole('button', { name: /Load Preview/i }));
    fireEvent.click(screen.getByRole('button', { name: /Load Player/i }));
    const source = container.querySelector('iframe')!.contentWindow;
    const state = (info: number) => window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source, data: JSON.stringify({ event: 'onStateChange', info }) }));
    act(() => state(1));
    await act(async () => { vi.advanceTimersByTime(5000); await Promise.resolve(); });
    const key = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).find((entry) => entry?.startsWith('roadcode:youtube-study:v1:'))!;
    const draft = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...draft, sealed: true }));
    await act(async () => { vi.advanceTimersByTime(5000); state(2); await Promise.resolve(); });
    const bodies = request.mock.calls.map(([, options]) => JSON.parse(String(options?.body)));
    const first = bodies.find((body) => body.idempotencyKey === draft.id);
    const second = bodies.find((body) => body.idempotencyKey !== draft.id);
    expect(first.durationSeconds).toBe(5);
    expect(second.durationSeconds).toBe(5);
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey);
  });

  it('seals a draft when tracking is switched off and uses a new key when resumed', async () => {
    vi.useFakeTimers();
    const request = vi.spyOn(apiModule, 'apiRequest').mockImplementation(async (_path, options) => { const body = JSON.parse(String(options?.body)); return { id: 'saved', userId: body.expectedAccountId, idempotencyKey: body.idempotencyKey }; });
    const { container } = renderSection({ isOwner: true, trackStudyTime: true });
    fireEvent.change(screen.getByLabelText(/Paste Video or Playlist URL/i), { target: { value: 'https://youtu.be/dQw4w9WgXcQ' } });
    fireEvent.click(screen.getByRole('button', { name: /Load Preview/i }));
    fireEvent.click(screen.getByRole('button', { name: /Load Player/i }));
    const source = container.querySelector('iframe')!.contentWindow;
    const state = (info: number) => window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source, data: JSON.stringify({ event: 'onStateChange', info }) }));
    act(() => state(1));
    await act(async () => { vi.advanceTimersByTime(5000); await Promise.resolve(); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Counting/ })); await Promise.resolve(); });
    await act(async () => { vi.advanceTimersByTime(15_000); await Promise.resolve(); });
    act(() => fireEvent.click(screen.getByRole('button', { name: /Tracking Off/i })));
    await act(async () => { vi.advanceTimersByTime(5000); state(2); await Promise.resolve(); });
    const bodies = request.mock.calls.map(([, options]) => JSON.parse(String(options?.body)));
    expect(bodies.map((body) => body.durationSeconds)).toEqual([5, 5]);
    expect(bodies[0].idempotencyKey).not.toBe(bodies[1].idempotencyKey);
  });

  it('does not count hidden playback and resumes when visible', async () => {
    vi.useFakeTimers();
    const request = vi.spyOn(apiModule, 'apiRequest').mockImplementation(async (_path, options) => { const body = JSON.parse(String(options?.body)); return { id: 'saved', userId: body.expectedAccountId, idempotencyKey: body.idempotencyKey }; });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const { container } = renderSection({ isOwner: true, trackStudyTime: true });
    fireEvent.change(screen.getByLabelText(/Paste Video or Playlist URL/i), { target: { value: 'https://youtu.be/dQw4w9WgXcQ' } });
    fireEvent.click(screen.getByRole('button', { name: /Load Preview/i }));
    fireEvent.click(screen.getByRole('button', { name: /Load Player/i }));
    const source = container.querySelector('iframe')!.contentWindow;
    const state = (info: number) => window.dispatchEvent(new MessageEvent('message', { origin: 'https://www.youtube-nocookie.com', source, data: JSON.stringify({ event: 'onStateChange', info }) }));
    act(() => state(1));
    await act(async () => { vi.advanceTimersByTime(15_000); await Promise.resolve(); });
    await act(async () => { visibility.mockReturnValue('hidden'); document.dispatchEvent(new Event('visibilitychange')); await Promise.resolve(); });
    await act(async () => { vi.advanceTimersByTime(30_000); await Promise.resolve(); });
    act(() => { visibility.mockReturnValue('visible'); document.dispatchEvent(new Event('visibilitychange')); });
    await act(async () => { vi.advanceTimersByTime(15_000); state(2); await Promise.resolve(); });
    const total = request.mock.calls.filter(([path]) => path === '/study-sessions').reduce((sum, [, options]) => sum + JSON.parse(String(options?.body)).durationSeconds, 0);
    expect(total).toBe(30);
  });

  it('opens and loads an attached roadmap YouTube link immediately via externalSelection', () => {
    const { container } = renderSection({
      externalSelection: {
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        title: 'Attached Lecture',
        nonce: 1,
      },
    });

    expect(screen.getByText('Attached Lecture')).toBeTruthy();
    const iframe = container.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('src')).toContain(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&enablejsapi=1',
    );
  });

  it('shows the saved videos playlist beside the player with Previous/Next controls', () => {
    const { container } = renderSection({
      resources: [
        {
          id: 'res-1',
          title: 'Part 1: Basics',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          type: 'YOUTUBE',
        },
        {
          id: 'res-2',
          title: 'Part 2: Advanced',
          url: 'https://youtu.be/9bZkp7q19f0',
          type: 'YOUTUBE',
        },
      ],
    });

    fireEvent.click(screen.getByText('Part 1: Basics'));
    expect(screen.getByLabelText('Roadmap video playlist')).toBeTruthy();
    expect(screen.getByText('1 / 2 videos')).toBeTruthy();

    // Load player, then step Next -> auto-loads next item while keeping iframe mounted
    fireEvent.click(screen.getByRole('button', { name: /Load Player/i }));
    expect(container.querySelector('iframe')?.getAttribute('src')).toContain('dQw4w9WgXcQ');

    fireEvent.click(screen.getByRole('button', { name: /Next video/i }));
    expect(screen.getByText('2 / 2 videos')).toBeTruthy();
    expect(container.querySelector('iframe')?.getAttribute('src')).toContain('9bZkp7q19f0');

    fireEvent.click(screen.getByRole('button', { name: /Previous video/i }));
    expect(screen.getByText('1 / 2 videos')).toBeTruthy();
    expect(container.querySelector('iframe')?.getAttribute('src')).toContain('dQw4w9WgXcQ');
  });

  it('loads and displays all videos inside a selected attached playlist', async () => {
    const apiSpy = vi.spyOn(apiModule, 'apiRequest').mockResolvedValue({
      playlistId: 'PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
      title: 'Full TypeScript Playlist',
      source: 'page',
      truncated: false,
      items: [
        {
          videoId: 'dQw4w9WgXcQ',
          title: 'Episode 1: Setup',
          durationText: '10:00',
          thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
          position: 0,
        },
        {
          videoId: '9bZkp7q19f0',
          title: 'Episode 2: Generics',
          durationText: '15:20',
          thumbnailUrl: 'https://i.ytimg.com/vi/9bZkp7q19f0/mqdefault.jpg',
          position: 1,
        },
      ],
    });

    const { container } = renderSection({
      resources: [
        {
          id: 'res-pl',
          title: 'Full TypeScript Course',
          url: 'https://www.youtube.com/playlist?list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
          type: 'YOUTUBE',
        },
      ],
    });

    fireEvent.click(screen.getByText('Full TypeScript Course'));
    expect(apiSpy).toHaveBeenCalledWith(
      '/youtube/playlist/PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    expect(await screen.findByText('Episode 1: Setup')).toBeTruthy();
    expect(screen.getByText('Episode 2: Generics')).toBeTruthy();
    expect(screen.getByText('2 videos')).toBeTruthy();

    fireEvent.click(screen.getByText('Episode 2: Generics'));
    expect(screen.getByText('2 / 2 videos')).toBeTruthy();
    const iframe = container.querySelector('iframe');
    expect(iframe?.getAttribute('src')).toContain('9bZkp7q19f0');
    expect(iframe?.getAttribute('src')).toContain('list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb');
  });

  it('splits the right column equally between playlist and Zuno AI chat matching the video height', async () => {
    const apiSpy = vi.spyOn(apiModule, 'apiRequest').mockResolvedValue({
      conversationId: 'conv-1',
      assistantMessage: { content: 'Generics let you write reusable typed code.' },
    });

    const uuidRoadmapId = '11111111-1111-4111-8111-111111111111';
    renderSection({
      roadmapId: uuidRoadmapId,
      resources: [
        {
          id: 'res-1',
          title: 'Part 1: Basics',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          type: 'YOUTUBE',
        },
      ],
    });

    fireEvent.click(screen.getByText('Part 1: Basics'));

    const playlist = screen.getByLabelText('Roadmap video playlist');
    const zunoChat = screen.getByLabelText('Zuno AI Chat');
    expect(playlist).toBeTruthy();
    expect(zunoChat).toBeTruthy();
    expect(playlist.parentElement).toBe(zunoChat.parentElement);
    expect(playlist.parentElement?.className).toContain('lg:absolute');
    expect(playlist.parentElement?.className).toContain('lg:inset-0');
    expect(playlist.className).toContain('lg:flex-1');
    expect(zunoChat.className).toContain('lg:flex-1');

    fireEvent.change(screen.getByLabelText('Ask Zuno AI'), {
      target: { value: 'What are generics?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message to Zuno AI' }));

    expect(await screen.findByText('Generics let you write reusable typed code.')).toBeTruthy();
    expect(apiSpy).toHaveBeenCalledWith('/ai/chat', {
      method: 'POST',
      body: JSON.stringify({
        roadmapId: uuidRoadmapId,
        message: '[Video title: "Part 1: Basics". No transcript or video content is available. Do not claim to have watched or summarized the video. Clearly state that any explanation is general and based only on the title.] What are generics?',
      }),
    });
  });

  it('shows a sign-in prompt in Zuno AI chat when enableAiChat is false', () => {
    renderSection({
      enableAiChat: false,
      resources: [
        {
          id: 'res-1',
          title: 'Part 1: Basics',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          type: 'YOUTUBE',
        },
      ],
    });

    fireEvent.click(screen.getByText('Part 1: Basics'));
    expect(screen.getByText(/Sign in to chat with Zuno AI/i)).toBeTruthy();
    expect(screen.queryByLabelText('Ask Zuno AI')).toBeNull();
  });

  it('tracks time separately per topic and video and preserves failed requests for retry without misattribution', async () => {
    vi.useFakeTimers();
    const apiSpy = vi.spyOn(apiModule, 'apiRequest');
    apiSpy.mockRejectedValueOnce(new Error('Network down'));
    apiSpy.mockImplementation(async (_path, options) => { const body = JSON.parse(String(options?.body)); return { id: 'saved', userId: body.expectedAccountId, idempotencyKey: body.idempotencyKey }; });

    const { container } = renderSection({
      isOwner: true,
      trackStudyTime: true,
      topics: [
        { id: 'topic-a', title: 'Generics' },
        { id: 'topic-b', title: 'Utility Types' },
      ],
      resources: [
        { id: 'v1', title: 'Video One', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', type: 'YOUTUBE' },
        { id: 'v2', title: 'Video Two', url: 'https://youtu.be/9bZkp7q19f0', type: 'YOUTUBE' },
      ],
    });

    // Open Video One, load player, choose topic-a
    fireEvent.click(screen.getByText('Video One'));
    fireEvent.click(screen.getByRole('button', { name: /Load Player/i }));
    fireEvent.change(screen.getByLabelText(/Topic:/i), { target: { value: 'topic-a' } });

    const iframe = container.querySelector('iframe')!;
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://www.youtube-nocookie.com',
          source: iframe.contentWindow,
          data: JSON.stringify({ event: 'onStateChange', info: 1 }),
        }),
      );
    });

    // Watch 45 seconds on Video One / topic-a
    await act(async () => {
      vi.advanceTimersByTime(45_000);
      await Promise.resolve();
    });

    // Switch to Video Two -> flushes Video One/topic-a (fails due to mockRejectedValueOnce)
    await act(async () => {
      fireEvent.click(screen.getByText('Video Two'));
      await Promise.resolve();
    });
    expect(apiSpy).toHaveBeenCalledTimes(1);
    const failedBody = JSON.parse(String(apiSpy.mock.calls[0][1]?.body));
    expect(failedBody.topicId).toBe('topic-a');
    expect(failedBody.notes).toContain('dQw4w9WgXcQ');

    // Switch topic to topic-b while on Video Two and watch 61 seconds
    fireEvent.change(screen.getByLabelText(/Topic:/i), { target: { value: 'topic-b' } });
    const iframe2 = container.querySelector('iframe')!;
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://www.youtube-nocookie.com',
          source: iframe2.contentWindow,
          data: JSON.stringify({ event: 'onStateChange', info: 1 }),
        }),
      );
    });
    await act(async () => {
      vi.advanceTimersByTime(61_000);
      await Promise.resolve();
    });

    // Retries preserve their original key and context; the other video is independent.
    const bodies = apiSpy.mock.calls.map(([, opts]) => JSON.parse(String(opts?.body)));
    const secondBody = bodies.find((body) => body.topicId === 'topic-b');
    expect(secondBody.notes).toContain('9bZkp7q19f0');
    expect(secondBody.durationSeconds).toBe(60);
    const retries = bodies.filter((body) => body.idempotencyKey === failedBody.idempotencyKey);
    expect(retries.length).toBeGreaterThanOrEqual(2);
    expect(retries.every((body) => body.topicId === 'topic-a' && body.notes.includes('dQw4w9WgXcQ'))).toBe(true);

  });
});
