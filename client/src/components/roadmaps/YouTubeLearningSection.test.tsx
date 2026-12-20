import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../hooks/useToast';
import { YouTubeLearningSection } from './YouTubeLearningSection';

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
  vi.restoreAllMocks();
});

describe('YouTubeLearningSection', () => {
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
    expect(iframe?.getAttribute('src')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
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
    expect(iframe?.getAttribute('src')).toBe(
      'https://www.youtube-nocookie.com/embed/videoseries?list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb&rel=0',
    );
  });
});
