export type YouTubeResourceKind = 'video' | 'playlist';

export interface ParsedYouTubeResource {
  kind: YouTubeResourceKind;
  videoId: string | null;
  playlistId: string | null;
  canonicalWatchUrl: string;
  embedUrl: string;
  sourceUrl: string;
}

const YOUTUBE_HOSTNAMES = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const SHORT_HOSTNAMES = new Set(['youtu.be', 'www.youtu.be']);

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID_REGEX = /^[A-Za-z0-9_-]{10,64}$/;

export function isValidYouTubeVideoId(id?: string | null): id is string {
  return typeof id === 'string' && VIDEO_ID_REGEX.test(id);
}

export function isValidYouTubePlaylistId(id?: string | null): id is string {
  return typeof id === 'string' && PLAYLIST_ID_REGEX.test(id);
}

export function buildYouTubeSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`;
}

export function buildYouTubeEmbedUrl(
  videoId: string | null,
  playlistId: string | null,
): string | null {
  if (isValidYouTubeVideoId(videoId)) {
    const base = `https://www.youtube-nocookie.com/embed/${videoId}`;
    const params = new URLSearchParams({ rel: '0' });
    if (isValidYouTubePlaylistId(playlistId)) {
      params.set('list', playlistId);
    }
    return `${base}?${params.toString()}`;
  }

  if (isValidYouTubePlaylistId(playlistId)) {
    const params = new URLSearchParams({ list: playlistId, rel: '0' });
    return `https://www.youtube-nocookie.com/embed/videoseries?${params.toString()}`;
  }

  return null;
}

export function buildYouTubeWatchUrl(
  videoId: string | null,
  playlistId: string | null,
): string | null {
  if (isValidYouTubeVideoId(videoId)) {
    const params = new URLSearchParams({ v: videoId });
    if (isValidYouTubePlaylistId(playlistId)) {
      params.set('list', playlistId);
    }
    return `https://www.youtube.com/watch?${params.toString()}`;
  }

  if (isValidYouTubePlaylistId(playlistId)) {
    const params = new URLSearchParams({ list: playlistId });
    return `https://www.youtube.com/playlist?${params.toString()}`;
  }

  return null;
}

function normalizeCandidateUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed;
  } catch {
    // Allow pasting domain-prefixed links without protocol (e.g. youtube.com/watch?v=...)
    if (/^(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(trimmed)) {
      try {
        return new URL(`https://${trimmed}`);
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function parseYouTubeUrl(raw: string): ParsedYouTubeResource | null {
  const parsed = normalizeCandidateUrl(raw);
  if (!parsed) return null;

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split('/').filter(Boolean);
  const rawListId = parsed.searchParams.get('list');
  const playlistId = isValidYouTubePlaylistId(rawListId) ? rawListId : null;
  let videoId: string | null = null;

  if (SHORT_HOSTNAMES.has(host)) {
    const candidate = segments[0] ?? null;
    if (isValidYouTubeVideoId(candidate)) {
      videoId = candidate;
    }
  } else if (YOUTUBE_HOSTNAMES.has(host)) {
    if (parsed.pathname === '/watch') {
      const candidate = parsed.searchParams.get('v');
      if (isValidYouTubeVideoId(candidate)) {
        videoId = candidate;
      }
    } else if (segments[0] === 'embed' && segments[1] === 'videoseries') {
      // Playlist-only embed URL
    } else if (
      (segments[0] === 'embed' ||
        segments[0] === 'shorts' ||
        segments[0] === 'live' ||
        segments[0] === 'v') &&
      segments[1]
    ) {
      if (isValidYouTubeVideoId(segments[1])) {
        videoId = segments[1];
      }
    } else if (parsed.pathname === '/playlist') {
      // Playlist URL handled via playlistId below
    } else {
      return null;
    }
  } else {
    return null;
  }

  if (!videoId && !playlistId) {
    return null;
  }

  const embedUrl = buildYouTubeEmbedUrl(videoId, playlistId);
  const canonicalWatchUrl = buildYouTubeWatchUrl(videoId, playlistId);
  if (!embedUrl || !canonicalWatchUrl) {
    return null;
  }

  return {
    kind: videoId ? 'video' : 'playlist',
    videoId,
    playlistId,
    canonicalWatchUrl,
    embedUrl,
    sourceUrl: parsed.toString(),
  };
}
