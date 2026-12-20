import { useMutation } from '@tanstack/react-query';
import {
  BookmarkPlus,
  ExternalLink,
  Link2,
  ListVideo,
  Play,
  Search,
  ShieldCheck,
  X,
  Youtube,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';
import { cn } from '../../lib/utils';
import {
  buildYouTubeSearchUrl,
  parseYouTubeUrl,
  type ParsedYouTubeResource,
} from '../../lib/youtube';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Input, Label } from '../ui/input';

export interface YouTubeRoadmapResource {
  id: string;
  title: string;
  url: string | null;
  type: string;
}

interface YouTubeLearningSectionProps {
  roadmapId: string;
  roadmapTitle: string;
  isOwner?: boolean;
  topicTitles?: string[];
  resources?: YouTubeRoadmapResource[];
}

interface ActivePreview {
  title: string;
  parsed: ParsedYouTubeResource;
  isSaved: boolean;
}

export function YouTubeLearningSection({
  roadmapId,
  roadmapTitle,
  isOwner = false,
  topicTitles = [],
  resources = [],
}: YouTubeLearningSectionProps) {
  const { toast } = useToast();
  const defaultQuery = `${roadmapTitle} tutorial`;
  const [searchQuery, setSearchQuery] = useState(defaultQuery);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [activePreview, setActivePreview] = useState<ActivePreview | null>(null);
  const [isPlayerLoaded, setIsPlayerLoaded] = useState(false);

  const suggestions = useMemo(() => {
    const unique = new Set<string>();
    const items: string[] = [];
    for (const raw of topicTitles) {
      const title = raw.trim();
      if (!title) continue;
      const key = title.toLowerCase();
      if (unique.has(key)) continue;
      unique.add(key);
      items.push(title);
      if (items.length >= 6) break;
    }
    return items;
  }, [topicTitles]);

  const savedVideos = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; title: string; parsed: ParsedYouTubeResource }> = [];
    for (const res of resources) {
      if (!res.url) continue;
      const parsed = parseYouTubeUrl(res.url);
      if (!parsed) continue;
      if (seen.has(parsed.canonicalWatchUrl)) continue;
      seen.add(parsed.canonicalWatchUrl);
      list.push({
        id: res.id,
        title: res.title || (parsed.kind === 'playlist' ? 'YouTube Playlist' : 'YouTube Video'),
        parsed,
      });
    }
    return list;
  }, [resources]);

  const saveResourceMutation = useMutation({
    mutationFn: (preview: ActivePreview) =>
      apiRequest<YouTubeRoadmapResource & { description?: string; verified?: boolean }>(
        '/resources',
        {
          method: 'POST',
          body: JSON.stringify({
            title: preview.title,
            url: preview.parsed.canonicalWatchUrl,
            type: 'YOUTUBE',
            visibility: 'PRIVATE',
            roadmapId,
            description:
              preview.parsed.kind === 'playlist'
                ? 'Saved YouTube learning playlist'
                : 'Saved YouTube learning video',
          }),
        },
      ),
    onSuccess: (created, preview) => {
      toast({ variant: 'success', title: 'Saved to roadmap resources' });
      setActivePreview((curr) =>
        curr && curr.parsed.canonicalWatchUrl === preview.parsed.canonicalWatchUrl
          ? { ...curr, isSaved: true }
          : curr,
      );
      queryClient.setQueryData<RoadmapFull>(['roadmap', roadmapId], (current) => {
        if (!current) return current;
        const existing = current.resources || [];
        if (existing.some((r) => r.id === created.id)) return current;
        return {
          ...current,
          resources: [
            {
              id: created.id,
              title: created.title,
              url: created.url,
              type: created.type,
              description: created.description ?? '',
              verified: Boolean(created.verified),
            },
            ...existing,
          ],
        };
      });
      queryClient.invalidateQueries({ queryKey: ['resources'], refetchType: 'none' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save video',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim() || defaultQuery;
    const url = buildYouTubeSearchUrl(trimmed);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleLoadUrlSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setUrlError('Paste a YouTube video or playlist URL to preview it.');
      return;
    }

    const parsed = parseYouTubeUrl(trimmed);
    if (!parsed) {
      setUrlError(
        'Enter a valid YouTube video or playlist URL (youtube.com/watch?v=..., youtu.be/..., shorts, live, or playlist?list=...).',
      );
      return;
    }

    const alreadySaved = savedVideos.some(
      (item) => item.parsed.canonicalWatchUrl === parsed.canonicalWatchUrl,
    );
    setUrlError(null);
    setIsPlayerLoaded(false);
    setActivePreview({
      title:
        parsed.kind === 'playlist'
          ? `${roadmapTitle} — Playlist`
          : `${roadmapTitle} — Video`,
      parsed,
      isSaved: alreadySaved,
    });
  };

  const handleSelectSaved = (item: {
    title: string;
    parsed: ParsedYouTubeResource;
  }) => {
    setUrlError(null);
    setIsPlayerLoaded(false);
    setActivePreview({
      title: item.title,
      parsed: item.parsed,
      isSaved: true,
    });
  };

  const handleClearPreview = () => {
    setIsPlayerLoaded(false);
    setActivePreview(null);
  };

  return (
    <Card className="overflow-hidden border-slate-200/90 dark:border-slate-800/80">
      <div className="h-1 w-full bg-gradient-to-r from-red-500 via-rose-500 to-blue-600" />
      <CardContent className="p-5 sm:p-7 space-y-6">
        {/* Section Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-red-200 bg-red-50 text-red-600 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-400">
              <Youtube className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-xl font-bold text-navy-900 dark:text-slate-100">
                  Learn with YouTube
                </h3>
                <Badge variant="slate" className="gap-1">
                  <ShieldCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  Privacy-Enhanced
                </Badge>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Search official YouTube tutorials or paste any video/playlist link to watch on
                demand without leaving your roadmap.
              </p>
            </div>
          </div>
        </div>

        {/* Search + Paste URL Grid */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Search YouTube Panel */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0B1221]/80"
          >
            <div className="space-y-3">
              <div>
                <Label htmlFor="yt-search-input" className="mb-1 flex items-center gap-1.5">
                  <Search className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                  Search YouTube Tutorials
                </Label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Opens an official YouTube search results page in a new tab.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="yt-search-input"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search "${roadmapTitle}" tutorials...`}
                  className="flex-1"
                />
                <Button
                  type="submit"
                  className="bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 sm:shrink-0"
                >
                  <ExternalLink className="h-4 w-4" />
                  Search YouTube
                </Button>
              </div>
            </div>

            {suggestions.length > 0 && (
              <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                  Topics:
                </span>
                {suggestions.map((topic) => {
                  const value = `${roadmapTitle} ${topic} tutorial`;
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setSearchQuery(value)}
                      className="max-w-[180px] truncate rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-red-300 hover:text-red-700 dark:border-slate-700/80 dark:bg-[#11192C] dark:text-slate-300 dark:hover:border-red-500/50 dark:hover:text-red-300"
                    >
                      {topic}
                    </button>
                  );
                })}
              </div>
            )}
          </form>

          {/* Paste Video or Playlist URL Panel */}
          <form
            onSubmit={handleLoadUrlSubmit}
            noValidate
            className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0B1221]/80"
          >
            <div className="space-y-3">
              <div>
                <Label htmlFor="yt-url-input" className="mb-1 flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  Paste Video or Playlist URL
                </Label>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Validates the ID locally and plays via youtube-nocookie.com only when requested.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="yt-url-input"
                  type="url"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (urlError) setUrlError(null);
                  }}
                  placeholder="https://www.youtube.com/watch?v=... or playlist link"
                  aria-invalid={Boolean(urlError)}
                  aria-describedby={urlError ? 'yt-url-error' : undefined}
                  className={cn(
                    'flex-1',
                    urlError && 'border-red-500 focus:border-red-500 focus:ring-red-500/15',
                  )}
                />
                <Button type="submit" variant="primary" className="sm:shrink-0">
                  <Play className="h-4 w-4" />
                  Load Preview
                </Button>
              </div>

              {urlError && (
                <p
                  id="yt-url-error"
                  role="alert"
                  className="text-xs font-medium text-red-600 dark:text-red-400"
                >
                  {urlError}
                </p>
              )}
            </div>

            <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
              Supports standard watch links, <span className="font-mono">youtu.be</span>, Shorts,
              Live streams, embed links, and playlists.
            </p>
          </form>
        </div>

        {/* Saved YouTube Resources from Roadmap */}
        {savedVideos.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Attached Roadmap Videos ({savedVideos.length})
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {savedVideos.map((item) => {
                const isSelected =
                  activePreview?.parsed.canonicalWatchUrl === item.parsed.canonicalWatchUrl;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-xl border p-3 transition-colors',
                      isSelected
                        ? 'border-red-400 bg-red-50/60 dark:border-red-500/50 dark:bg-red-500/10'
                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#11192C]/80 dark:hover:border-slate-700',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSaved(item)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                        {item.parsed.kind === 'playlist' ? (
                          <ListVideo className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Play className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-navy-900 dark:text-slate-100">
                          {item.title}
                        </span>
                        <span className="block text-[11px] capitalize text-slate-500 dark:text-slate-400">
                          {item.parsed.kind}
                        </span>
                      </span>
                    </button>
                    <a
                      href={item.parsed.canonicalWatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Watch ${item.title} on YouTube`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Lazy-Loaded Official YouTube Embed Area */}
        {activePreview && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950/95 shadow-soft dark:border-slate-700/80">
            {/* Player Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2.5 text-slate-100">
              <div className="flex min-w-0 items-center gap-2">
                <Badge
                  variant={activePreview.parsed.kind === 'playlist' ? 'blue' : 'red'}
                  className="shrink-0 capitalize"
                >
                  {activePreview.parsed.kind}
                </Badge>
                <p className="truncate text-sm font-semibold">{activePreview.title}</p>
              </div>
              <div className="flex items-center gap-2">
                {isOwner && !activePreview.isSaved && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={saveResourceMutation.isPending}
                    onClick={() => saveResourceMutation.mutate(activePreview)}
                    className="border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 hover:text-white dark:border-slate-700 dark:bg-slate-800"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Save to Roadmap
                  </Button>
                )}
                <button
                  type="button"
                  onClick={handleClearPreview}
                  aria-label="Close YouTube preview"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Facade Placeholder vs Mounted Official IFrame */}
            <div className="relative aspect-video w-full bg-[#060A14]">
              {isPlayerLoaded ? (
                <iframe
                  src={activePreview.parsed.embedUrl}
                  title={activePreview.title}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  loading="lazy"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-gradient-to-br from-slate-900 via-[#0F172A] to-slate-950 px-6 text-center text-white">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/15 text-red-400 shadow-lg">
                    {activePreview.parsed.kind === 'playlist' ? (
                      <ListVideo className="h-8 w-8" aria-hidden="true" />
                    ) : (
                      <Play className="h-8 w-8 fill-current" aria-hidden="true" />
                    )}
                  </div>
                  <div className="max-w-md space-y-1.5">
                    <p className="text-base font-bold text-white">
                      Ready to load {activePreview.parsed.kind} player
                    </p>
                    <p className="text-xs leading-relaxed text-slate-300">
                      Nothing is fetched from YouTube until you click below. Embeds use{' '}
                      <span className="font-mono text-slate-100">youtube-nocookie.com</span>.
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {activePreview.parsed.videoId
                        ? `Video ID: ${activePreview.parsed.videoId}`
                        : `Playlist ID: ${activePreview.parsed.playlistId}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <Button
                      type="button"
                      onClick={() => setIsPlayerLoaded(true)}
                      className="bg-red-600 text-white hover:bg-red-500"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Load Player
                    </Button>
                    <a
                      href={activePreview.parsed.canonicalWatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Watch on YouTube
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Fallback Footer Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/95 px-4 py-2.5 text-xs text-slate-300">
              <p>
                If playback is unavailable due to embedding or age restrictions, open it directly
                on YouTube.
              </p>
              <div className="flex items-center gap-2">
                {isPlayerLoaded && (
                  <button
                    type="button"
                    onClick={() => setIsPlayerLoaded(false)}
                    className="rounded-lg border border-slate-700 px-2.5 py-1 font-medium text-slate-200 transition-colors hover:bg-slate-800"
                  >
                    Unload Player
                  </button>
                )}
                <a
                  href={activePreview.parsed.canonicalWatchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 font-semibold text-white transition-colors hover:bg-slate-700"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  Watch on YouTube
                </a>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
