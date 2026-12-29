import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export interface YouTubePlaylistVideoItem {
  videoId: string;
  title: string;
  durationText?: string;
  author?: string;
  thumbnailUrl: string;
  position: number;
}

export interface YouTubePlaylistDetails {
  playlistId: string;
  title?: string;
  author?: string;
  source: 'api' | 'page' | 'feed';
  items: YouTubePlaylistVideoItem[];
  truncated: boolean;
}

const PLAYLIST_ID_REGEX = /^[A-Za-z0-9_-]{10,64}$/;
const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 50;
const MAX_PLAYLIST_ITEMS = 200;

const cache = new Map<string, { expiresAt: number; data: YouTubePlaylistDetails }>();
const inFlight = new Map<string, Promise<YouTubePlaylistDetails>>();

export function isValidYouTubePlaylistId(id: string): boolean {
  return PLAYLIST_ID_REGEX.test(id);
}

function defaultThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}

function decodeXmlEntities(input: string): string {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
  };
  return input.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#[xX][0-9a-fA-F]+);/g, (entity) => {
    if (entity[1] !== '#') return named[entity.slice(1, -1)];
    const hex = entity[2] === 'x' || entity[2] === 'X';
    const codePoint = Number.parseInt(entity.slice(hex ? 3 : 2, -1), hex ? 16 : 10);
    return codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff)
      ? String.fromCodePoint(codePoint)
      : '';
  });
}

function extractTextFromRuns(node: unknown): string | undefined {
  if (!node || typeof node !== 'object') return undefined;
  const obj = node as { simpleText?: unknown; runs?: Array<{ text?: unknown }> };
  if (typeof obj.simpleText === 'string' && obj.simpleText.trim()) {
    return obj.simpleText.trim();
  }
  if (Array.isArray(obj.runs)) {
    const joined = obj.runs
      .map((r) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
    if (joined) return joined;
  }
  return undefined;
}

/**
 * Extracts the JSON object assigned to `ytInitialData` from YouTube playlist HTML
 * using brace-depth scanning so strings containing braces do not break parsing.
 */
export function extractYtInitialDataJson(html: string): unknown | null {
  const markers = ['var ytInitialData = {', 'window["ytInitialData"] = {', 'ytInitialData = {'];
  let startIdx = -1;
  for (const marker of markers) {
    const found = html.indexOf(marker);
    if (found !== -1) {
      startIdx = html.indexOf('{', found);
      break;
    }
  }
  if (startIdx === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < html.length; i += 1) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(startIdx, i + 1)) as unknown;
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

export function parsePlaylistFromInitialData(
  playlistId: string,
  initialData: unknown,
): YouTubePlaylistDetails {
  const items: YouTubePlaylistVideoItem[] = [];
  const seen = new Set<string>();
  let truncated = false;
  let playlistTitle: string | undefined;
  let playlistAuthor: string | undefined;

  if (initialData && typeof initialData === 'object') {
    const root = initialData as {
      metadata?: { playlistMetadataRenderer?: { title?: string } };
      header?: {
        playlistHeaderRenderer?: {
          title?: unknown;
          ownerText?: unknown;
        };
      };
      sidebar?: {
        playlistSidebarRenderer?: {
          items?: Array<{
            playlistSidebarSecondaryInfoRenderer?: {
              videoOwner?: {
                videoOwnerRenderer?: {
                  title?: unknown;
                };
              };
            };
          }>;
        };
      };
      microformat?: { microformatDataRenderer?: { title?: string } };
    };
    playlistTitle =
      extractTextFromRuns(root.header?.playlistHeaderRenderer?.title) ||
      root.metadata?.playlistMetadataRenderer?.title ||
      root.microformat?.microformatDataRenderer?.title;
    playlistAuthor = extractTextFromRuns(root.header?.playlistHeaderRenderer?.ownerText);
    if (!playlistAuthor && Array.isArray(root.sidebar?.playlistSidebarRenderer?.items)) {
      for (const sideItem of root.sidebar.playlistSidebarRenderer.items) {
        const owner = extractTextFromRuns(
          sideItem?.playlistSidebarSecondaryInfoRenderer?.videoOwner?.videoOwnerRenderer?.title,
        );
        if (owner) {
          playlistAuthor = owner;
          break;
        }
      }
    }
  }

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const entry of node) walk(entry);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj.continuationItemRenderer || obj.continuationItemViewModel) {
      truncated = true;
    }
    const lockup = obj.lockupViewModel;
    if (lockup && typeof lockup === 'object') {
      const l = lockup as {
        contentId?: unknown;
        contentType?: unknown;
        metadata?: {
          lockupMetadataViewModel?: {
            title?: { content?: unknown };
          };
        };
        contentImage?: {
          thumbnailViewModel?: {
            image?: { sources?: Array<{ url?: unknown; width?: unknown }> };
            overlays?: Array<{
              thumbnailBottomOverlayViewModel?: {
                badges?: Array<{
                  thumbnailBadgeViewModel?: { text?: unknown };
                }>;
              };
            }>;
          };
        };
      };
      const contentType = typeof l.contentType === 'string' ? l.contentType : '';
      const videoId = typeof l.contentId === 'string' ? l.contentId : '';
      if (
        (!contentType || contentType === 'LOCKUP_CONTENT_TYPE_VIDEO') &&
        VIDEO_ID_REGEX.test(videoId) &&
        !seen.has(videoId)
      ) {
        if (items.length >= MAX_PLAYLIST_ITEMS) {
          truncated = true;
          return;
        }
        seen.add(videoId);
        const rawTitle = l.metadata?.lockupMetadataViewModel?.title?.content;
        const title =
          typeof rawTitle === 'string' && rawTitle.trim()
            ? rawTitle.trim()
            : `Video ${items.length + 1}`;
        const overlays = l.contentImage?.thumbnailViewModel?.overlays;
        let durationText: string | undefined;
        if (Array.isArray(overlays)) {
          for (const overlay of overlays) {
            const text =
              overlay?.thumbnailBottomOverlayViewModel?.badges?.[0]?.thumbnailBadgeViewModel?.text;
            if (typeof text === 'string' && text.trim()) {
              durationText = text.trim();
              break;
            }
          }
        }
        const sources = l.contentImage?.thumbnailViewModel?.image?.sources;
        const pickedThumb =
          Array.isArray(sources) && sources.length > 0
            ? sources.find((s) => typeof s?.url === 'string' && s.url.startsWith('https://'))
            : undefined;
        const safeThumb =
          pickedThumb && typeof pickedThumb.url === 'string'
            ? pickedThumb.url
            : defaultThumbnail(videoId);
        items.push({
          videoId,
          title,
          durationText,
          author: playlistAuthor,
          thumbnailUrl: safeThumb,
          position: items.length,
        });
      }
      return;
    }
    const renderer = obj.playlistVideoRenderer;
    if (renderer && typeof renderer === 'object') {
      const r = renderer as {
        videoId?: unknown;
        title?: unknown;
        lengthText?: unknown;
        shortBylineText?: unknown;
        thumbnail?: { thumbnails?: Array<{ url?: unknown }> };
      };
      const videoId = typeof r.videoId === 'string' ? r.videoId : '';
      if (VIDEO_ID_REGEX.test(videoId) && !seen.has(videoId)) {
        if (items.length >= MAX_PLAYLIST_ITEMS) {
          truncated = true;
          return;
        }
        seen.add(videoId);
        const title = extractTextFromRuns(r.title) || `Video ${items.length + 1}`;
        const thumbs = r.thumbnail?.thumbnails;
        const bestThumb =
          Array.isArray(thumbs) && thumbs.length > 0 && typeof thumbs[0]?.url === 'string'
            ? thumbs[0].url
            : defaultThumbnail(videoId);
        const safeThumb = bestThumb.startsWith('https://') ? bestThumb : defaultThumbnail(videoId);
        items.push({
          videoId,
          title,
          durationText: extractTextFromRuns(r.lengthText),
          author: extractTextFromRuns(r.shortBylineText),
          thumbnailUrl: safeThumb,
          position: items.length,
        });
      }
      return;
    }

    for (const value of Object.values(obj)) {
      if (value && typeof value === 'object') {
        walk(value);
      }
    }
  };

  walk(initialData);

  return {
    playlistId,
    title: playlistTitle,
    author: playlistAuthor,
    source: 'page',
    items,
    truncated,
  };
}

export function parsePlaylistAtomFeed(playlistId: string, xml: string): YouTubePlaylistDetails {
  const items: YouTubePlaylistVideoItem[] = [];
  const seen = new Set<string>();

  const feedTitleMatch = /<feed[\s\S]*?<title>([\s\S]*?)<\/title>/i.exec(xml);
  const playlistTitle = feedTitleMatch ? decodeXmlEntities(feedTitleMatch[1].trim()) : undefined;

  const feedAuthorMatch = /<feed[\s\S]*?<author>\s*<name>([\s\S]*?)<\/name>/i.exec(xml);
  const playlistAuthor = feedAuthorMatch ? decodeXmlEntities(feedAuthorMatch[1].trim()) : undefined;

  const entryMatches = xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi);
  for (const match of entryMatches) {
    const block = match[1];
    const idMatch = /<yt:videoId>([^<]+)<\/yt:videoId>/i.exec(block);
    const videoId = idMatch ? idMatch[1].trim() : '';
    if (!VIDEO_ID_REGEX.test(videoId) || seen.has(videoId)) continue;
    seen.add(videoId);

    const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(block);
    const authorMatch = /<author>\s*<name>([\s\S]*?)<\/name>/i.exec(block);

    items.push({
      videoId,
      title: titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : `Video ${items.length + 1}`,
      author: authorMatch ? decodeXmlEntities(authorMatch[1].trim()) : undefined,
      thumbnailUrl: defaultThumbnail(videoId),
      position: items.length,
    });
  }

  return {
    playlistId,
    title: playlistTitle,
    author: playlistAuthor,
    source: 'feed',
    items,
    truncated: items.length >= 15,
  };
}

async function fetchPlaylistViaApi(playlistId: string): Promise<YouTubePlaylistDetails | null> {
  if (!env.youtubeApiKey) return null;

  const items: YouTubePlaylistVideoItem[] = [];
  const seen = new Set<string>();
  let pageToken = '';
  let truncated = false;
  let playlistTitle: string | undefined;
  let playlistAuthor: string | undefined;

  try {
    const metaUrl = new URL('https://www.googleapis.com/youtube/v3/playlists');
    metaUrl.searchParams.set('part', 'snippet');
    metaUrl.searchParams.set('id', playlistId);
    const metaRes = await fetch(metaUrl.toString(), {
      headers: { 'X-Goog-Api-Key': env.youtubeApiKey },
      signal: AbortSignal.timeout(8000),
    });
    if (metaRes.ok) {
      const metaJson = (await metaRes.json()) as {
        items?: Array<{ snippet?: { title?: string; channelTitle?: string } }>;
      };
      playlistTitle = metaJson.items?.[0]?.snippet?.title;
      playlistAuthor = metaJson.items?.[0]?.snippet?.channelTitle;
    }

    for (let page = 0; page < 4; page += 1) {
      const url = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
      url.searchParams.set('part', 'snippet');
      url.searchParams.set('maxResults', '50');
      url.searchParams.set('playlistId', playlistId);
      if (pageToken) url.searchParams.set('pageToken', pageToken);

      const res = await fetch(url.toString(), {
        headers: { 'X-Goog-Api-Key': env.youtubeApiKey },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        nextPageToken?: string;
        items?: Array<{
          snippet?: {
            title?: string;
            videoOwnerChannelTitle?: string;
            channelTitle?: string;
            resourceId?: { videoId?: string };
            thumbnails?: {
              medium?: { url?: string };
              default?: { url?: string };
            };
          };
        }>;
      };

      for (const entry of data.items ?? []) {
        const videoId = entry.snippet?.resourceId?.videoId || '';
        const title = (entry.snippet?.title || '').trim();
        if (!VIDEO_ID_REGEX.test(videoId) || seen.has(videoId)) continue;
        if (title === 'Private video' || title === 'Deleted video') continue;
        seen.add(videoId);
        const thumb =
          entry.snippet?.thumbnails?.medium?.url ||
          entry.snippet?.thumbnails?.default?.url ||
          defaultThumbnail(videoId);
        items.push({
          videoId,
          title: title || `Video ${items.length + 1}`,
          author: entry.snippet?.videoOwnerChannelTitle || entry.snippet?.channelTitle,
          thumbnailUrl: thumb.startsWith('https://') ? thumb : defaultThumbnail(videoId),
          position: items.length,
        });
      }

      if (!data.nextPageToken) break;
      if (page === 3) {
        truncated = true;
        break;
      }
      pageToken = data.nextPageToken;
    }

    if (items.length === 0) return null;
    return {
      playlistId,
      title: playlistTitle,
      author: playlistAuthor,
      source: 'api',
      items,
      truncated,
    };
  } catch {
    return null;
  }
}

async function fetchPlaylistViaPage(playlistId: string): Promise<YouTubePlaylistDetails | null> {
  try {
    const res = await fetch(
      `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}&hl=en`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!res.ok) return null;
    const html = await res.text();
    const initialData = extractYtInitialDataJson(html);
    if (!initialData) return null;
    const parsed = parsePlaylistFromInitialData(playlistId, initialData);
    return parsed.items.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchPlaylistViaFeed(playlistId: string): Promise<YouTubePlaylistDetails | null> {
  try {
    const res = await fetch(
      `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return null;
    const xml = await res.text();
    const parsed = parsePlaylistAtomFeed(playlistId, xml);
    return parsed.items.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function setCached(playlistId: string, data: YouTubePlaylistDetails) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(playlistId, { expiresAt: Date.now() + CACHE_TTL_MS, data });
}

export async function getYouTubePlaylistDetails(
  playlistId: string,
): Promise<YouTubePlaylistDetails> {
  if (!isValidYouTubePlaylistId(playlistId)) {
    throw new AppError('Invalid YouTube playlist ID.', 400, 'INVALID_PLAYLIST_ID');
  }

  const cached = cache.get(playlistId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const existing = inFlight.get(playlistId);
  if (existing) return existing;

  const task = (async () => {
    try {
      const result =
        (await fetchPlaylistViaApi(playlistId)) ??
        (await fetchPlaylistViaPage(playlistId)) ??
        (await fetchPlaylistViaFeed(playlistId));

      if (!result) {
        throw new AppError(
          'Could not load videos for this YouTube playlist. It may be private or unavailable.',
          404,
          'PLAYLIST_UNAVAILABLE',
        );
      }

      setCached(playlistId, result);
      return result;
    } finally {
      inFlight.delete(playlistId);
    }
  })();

  inFlight.set(playlistId, task);
  return task;
}
