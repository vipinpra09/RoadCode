import { describe, expect, it } from 'vitest';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeSearchUrl,
  parseYouTubeUrl,
} from './youtube';

describe('YouTube URL utilities', () => {
  it('builds encoded official YouTube search URLs', () => {
    expect(buildYouTubeSearchUrl('React Hooks & Context API')).toBe(
      'https://www.youtube.com/results?search_query=React%20Hooks%20%26%20Context%20API',
    );
  });

  it('parses standard watch URLs and builds youtube-nocookie embed URLs', () => {
    const parsed = parseYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(parsed).toMatchObject({
      kind: 'video',
      videoId: 'dQw4w9WgXcQ',
      playlistId: null,
      canonicalWatchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
    });
  });

  it('parses youtu.be, shorts, live, embed, and mobile/music variants', () => {
    expect(parseYouTubeUrl('https://youtu.be/abc123DEF45')?.videoId).toBe('abc123DEF45');
    expect(parseYouTubeUrl('https://www.youtube.com/shorts/abc123DEF45')?.videoId).toBe(
      'abc123DEF45',
    );
    expect(parseYouTubeUrl('https://www.youtube.com/live/abc123DEF45')?.videoId).toBe(
      'abc123DEF45',
    );
    expect(parseYouTubeUrl('https://www.youtube-nocookie.com/embed/abc123DEF45')?.videoId).toBe(
      'abc123DEF45',
    );
    expect(parseYouTubeUrl('https://m.youtube.com/watch?v=abc123DEF45')?.videoId).toBe(
      'abc123DEF45',
    );
    expect(parseYouTubeUrl('https://music.youtube.com/watch?v=abc123DEF45')?.videoId).toBe(
      'abc123DEF45',
    );
    expect(parseYouTubeUrl('youtube.com/watch?v=abc123DEF45')?.videoId).toBe('abc123DEF45');
  });

  it('parses playlist URLs and video+playlist URLs', () => {
    const playlist = parseYouTubeUrl(
      'https://www.youtube.com/playlist?list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
    );
    expect(playlist).toMatchObject({
      kind: 'playlist',
      videoId: null,
      playlistId: 'PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
      canonicalWatchUrl:
        'https://www.youtube.com/playlist?list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
      embedUrl:
        'https://www.youtube-nocookie.com/embed/videoseries?list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb&rel=0',
    });

    const combined = parseYouTubeUrl(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
    );
    expect(combined).toMatchObject({
      kind: 'video',
      videoId: 'dQw4w9WgXcQ',
      playlistId: 'PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
      embedUrl:
        'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
    });
  });

  it('parses embed/videoseries playlist URLs', () => {
    const parsed = parseYouTubeUrl(
      'https://www.youtube-nocookie.com/embed/videoseries?list=PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb',
    );
    expect(parsed?.kind).toBe('playlist');
    expect(parsed?.playlistId).toBe('PLillGF-RfqbY3c2r0htQyVbDJJoBFE6Rb');
  });

  it('rejects non-YouTube domains, unsafe protocols, and malformed IDs', () => {
    expect(parseYouTubeUrl('')).toBeNull();
    expect(parseYouTubeUrl('https://evil.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseYouTubeUrl('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseYouTubeUrl('javascript:alert(1)')).toBeNull();
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(parseYouTubeUrl('https://www.youtube.com/playlist?list=bad')).toBeNull();
    expect(parseYouTubeUrl('https://www.youtube.com/channel/UC123456')).toBeNull();
    expect(buildYouTubeEmbedUrl('invalid', 'bad')).toBeNull();
  });
});
