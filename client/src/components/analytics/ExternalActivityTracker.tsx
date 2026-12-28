import { useMutation, useQuery } from '@tanstack/react-query';
import { parseActivityProfileUrl, type ExternalPlatform, type HeatmapDay } from '@roadcode/shared';
import {
  Code2,
  ExternalLink,
  Flame,
  GitBranch,
  Link2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Skeleton } from '../ui/skeleton';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';
import { cn, formatRelativeDate, getSafeUrl } from '../../lib/utils';

export interface ExternalActivityProfileDto {
  id: string;
  platform: ExternalPlatform;
  username: string;
  profileUrl: string;
  totalContributions: number;
  currentStreak: number;
  longestStreak: number;
  activeDays: number;
  stats: {
    totalLastYear?: number;
    totalSolved?: number;
    easySolved?: number;
    mediumSolved?: number;
    hardSolved?: number;
  };
  heatmap: HeatmapDay[];
  lastSyncedAt: string;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function buildCalendarWeeks(days: HeatmapDay[]) {
  if (!days || days.length === 0)
    return { weeks: [] as Array<Array<HeatmapDay | null>>, monthLabels: [] as string[] };

  const firstDate = new Date(`${days[0].date}T00:00:00.000Z`);
  const leadingEmpty = firstDate.getUTCDay(); // 0=Sun .. 6=Sat

  const padded: Array<HeatmapDay | null> = [
    ...Array.from({ length: leadingEmpty }, () => null),
    ...days,
  ];

  const weeks: Array<Array<HeatmapDay | null>> = [];
  for (let i = 0; i < padded.length; i += 7) {
    const slice = padded.slice(i, i + 7);
    while (slice.length < 7) slice.push(null);
    weeks.push(slice);
  }

  let prevMonth = -1;
  const monthLabels = weeks.map((week) => {
    const firstValid = week.find((d) => d !== null);
    if (!firstValid) return '';
    const m = new Date(`${firstValid.date}T00:00:00.000Z`).getUTCMonth();
    if (m !== prevMonth) {
      prevMonth = m;
      return MONTH_NAMES[m];
    }
    return '';
  });

  return { weeks, monthLabels };
}

function PlatformHeatmapCard({
  profile,
  onSync,
  onDelete,
  syncing,
  deleting,
  canSync,
}: {
  profile: ExternalActivityProfileDto;
  onSync: (id: string) => void;
  onDelete: (id: string) => void;
  syncing: boolean;
  deleting: boolean;
  canSync: boolean;
}) {
  const [hoveredDay, setHoveredDay] = useState<HeatmapDay | null>(null);
  const { weeks, monthLabels } = useMemo(
    () => buildCalendarWeeks(profile.heatmap || []),
    [profile.heatmap],
  );

  const isGithub = profile.platform === 'GITHUB';
  const palette = isGithub
    ? [
        'bg-[var(--rc-bg-secondary)] border border-[var(--rc-border)]',
        'bg-[#cce4cf] dark:bg-[#234532]',
        'bg-[#8dc498] dark:bg-[#2f6647]',
        'bg-[#3d8b5e] dark:bg-[#5ba879]',
        'bg-[#164532] dark:bg-[#bdeec6]',
      ]
    : [
        'bg-[var(--rc-bg-secondary)] border border-[var(--rc-border)]',
        'bg-amber-200 dark:bg-amber-900/60',
        'bg-amber-400 dark:bg-amber-700/80',
        'bg-orange-500 dark:bg-orange-500',
        'bg-orange-700 dark:bg-amber-300',
      ];

  return (
    <Card>
      <CardHeader className="border-b border-[var(--rc-border)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-lg border',
                isGithub
                  ? 'border-[var(--rc-forest-line)] bg-[var(--rc-forest)] text-[var(--rc-mint)]'
                  : 'border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]',
              )}
            >
              {isGithub ? <GitBranch className="h-5 w-5" /> : <Code2 className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-base">
                  {isGithub ? 'GitHub Contributions' : 'LeetCode Submissions'}
                </CardTitle>
                {(() => {
                  const safeProfileUrl = getSafeUrl(profile.profileUrl, false);
                  return safeProfileUrl ? (
                    <a
                      href={safeProfileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--rc-primary)] hover:text-[var(--rc-primary-hover)] hover:underline"
                    >
                      @{profile.username}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="text-xs font-semibold text-[var(--rc-text-secondary)]">
                      @{profile.username}
                    </span>
                  );
                })()}
              </div>
              <CardDescription>
                Last synced {formatRelativeDate(profile.lastSyncedAt)}
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={syncing}
              disabled={!canSync}
              onClick={() => onSync(profile.id)}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={deleting}
              onClick={() => onDelete(profile.id)}
              aria-label={`Disconnect ${profile.platform}`}
              className="text-[var(--rc-error)] hover:bg-[var(--rc-danger-bg)] hover:text-[var(--rc-danger-text)]"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {/* Summary Metrics */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3.5 py-2">
            <span className="text-[11px] font-medium text-[var(--rc-text-secondary)]">
              {isGithub ? 'Contributions (1y)' : 'Submissions (1y)'}
            </span>
            <p className="font-display text-lg font-bold text-[var(--rc-text)]">
              {profile.totalContributions.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3.5 py-2">
            <span className="text-[11px] font-medium text-[var(--rc-text-secondary)]">Active Days</span>
            <p className="font-display text-lg font-bold text-[var(--rc-text)]">{profile.activeDays}</p>
          </div>
          <div className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3.5 py-2">
            <span className="text-[11px] font-medium text-[var(--rc-text-secondary)]">Current Streak</span>
            <p className="flex items-center gap-1 font-display text-lg font-bold text-[var(--rc-text)]">
              <Flame className="h-4 w-4 text-[var(--rc-warning)]" />
              {profile.currentStreak}d
            </p>
          </div>
          <div className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3.5 py-2">
            <span className="text-[11px] font-medium text-[var(--rc-text-secondary)]">Longest Streak</span>
            <p className="font-display text-lg font-bold text-[var(--rc-text)]">{profile.longestStreak}d</p>
          </div>

          {!isGithub && profile.stats?.totalSolved !== undefined && (
            <div className="flex flex-wrap items-center gap-1.5 ml-auto">
              <Badge variant="slate">Solved: {profile.stats.totalSolved}</Badge>
              <Badge variant="green">Easy: {profile.stats.easySolved ?? 0}</Badge>
              <Badge variant="amber">Med: {profile.stats.mediumSolved ?? 0}</Badge>
              <Badge variant="red">Hard: {profile.stats.hardSolved ?? 0}</Badge>
            </div>
          )}
        </div>

        {/* 52-Week Calendar Grid */}
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex flex-col gap-1 min-w-max">
            {/* Month Labels */}
            <div className="flex gap-[3px] pl-8 text-[10px] font-medium text-[var(--rc-text-secondary)]">
              {monthLabels.map((lbl, idx) => (
                <div key={idx} className="w-[12px] overflow-visible whitespace-nowrap">
                  {lbl}
                </div>
              ))}
            </div>

            <div className="flex gap-1.5">
              {/* Weekday Labels */}
              <div className="flex flex-col justify-between py-1 text-[10px] font-medium text-[var(--rc-text-secondary)] w-6">
                <span>Mon</span>
                <span>Wed</span>
                <span>Fri</span>
              </div>

              {/* Grid Columns (Weeks) */}
              <div className="flex gap-[3px]">
                {weeks.map((week, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-[3px]">
                    {week.map((day, dIdx) =>
                      day ? (
                        <button
                          key={day.date}
                          type="button"
                          onMouseEnter={() => setHoveredDay(day)}
                          onFocus={() => setHoveredDay(day)}
                          title={`${day.count} ${
                            isGithub ? 'contributions' : 'submissions'
                          } on ${day.date}`}
                          className={cn(
                            'h-[12px] w-[12px] rounded-[2.5px] transition-transform hover:scale-125 focus:outline-none focus:ring-1 focus:ring-[var(--rc-primary)]',
                            palette[day.level] || palette[0],
                          )}
                        />
                      ) : (
                        <div key={`empty-${wIdx}-${dIdx}`} className="h-[12px] w-[12px]" />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Legend & Hover Detail */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--rc-text-secondary)]">
          <span>
            {hoveredDay
              ? `${hoveredDay.date}: ${hoveredDay.count} ${
                  isGithub ? 'contributions' : 'submissions'
                }`
              : 'Hover any square to inspect daily activity'}
          </span>
          <div className="flex items-center gap-1.5">
            <span>Less</span>
            {palette.map((bg, i) => (
              <span key={i} className={cn('h-3 w-3 rounded-[2.5px]', bg)} />
            ))}
            <span>More</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function ExternalActivityTracker({
  compact = false,
  separateCards = false,
}: {
  compact?: boolean;
  separateCards?: boolean;
}) {
  const { toast } = useToast();
  const [urlInput, setUrlInput] = useState('');
  const [githubInput, setGithubInput] = useState('');
  const [leetcodeInput, setLeetcodeInput] = useState('');
  const [connectingPlatform, setConnectingPlatform] = useState<ExternalPlatform | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const detected = useMemo(() => parseActivityProfileUrl(urlInput), [urlInput]);

  const profilesQuery = useQuery({
    queryKey: ['integrations', 'activity'],
    queryFn: () => apiRequest<ExternalActivityProfileDto[]>('/integrations/activity'),
  });

  const consentQuery = useQuery({
    queryKey: ['privacy', 'consent'],
    queryFn: () =>
      apiRequest<{
        current: { EXTERNAL_INTEGRATIONS: { granted: boolean } };
      }>('/privacy/consent'),
  });
  const externalConsentGranted = consentQuery.data?.current.EXTERNAL_INTEGRATIONS.granted ?? false;
  const consentMutation = useMutation({
    mutationFn: () =>
      apiRequest('/privacy/consent', {
        method: 'PUT',
        body: JSON.stringify({ purpose: 'EXTERNAL_INTEGRATIONS', granted: true }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['privacy', 'consent'] });
      toast({
        variant: 'success',
        title: 'External integrations enabled',
        description: 'You can now connect GitHub and LeetCode profiles.',
      });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Could not save consent', description: err.message }),
  });

  const connectMutation = useMutation({
    mutationFn: (url: string) =>
      apiRequest<ExternalActivityProfileDto>('/integrations/activity/connect', {
        method: 'POST',
        body: JSON.stringify({ url }),
      }),
    onSuccess: (saved) => {
      toast({
        variant: 'success',
        title: `${saved.platform === 'GITHUB' ? 'GitHub' : 'LeetCode'} heatmap detected!`,
        description: `Synced @${saved.username} (${saved.totalContributions} activities).`,
      });
      setUrlInput('');
      if (saved.platform === 'GITHUB') setGithubInput('');
      if (saved.platform === 'LEETCODE') setLeetcodeInput('');
      setConnectingPlatform(null);
      queryClient.invalidateQueries({ queryKey: ['integrations', 'activity'] });
    },
    onError: (err) => {
      setConnectingPlatform(null);
      toast({
        variant: 'error',
        title: 'Could not detect activity heatmap',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const syncMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<ExternalActivityProfileDto>(`/integrations/activity/${id}/sync`, {
        method: 'POST',
      }),
    onSuccess: (updated) => {
      setSyncingId(null);
      toast({
        variant: 'success',
        title: `Synced @${updated.username}`,
      });
      queryClient.invalidateQueries({ queryKey: ['integrations', 'activity'] });
    },
    onError: (err) => {
      setSyncingId(null);
      toast({
        variant: 'error',
        title: 'Sync failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/integrations/activity/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setDeletingId(null);
      toast({ variant: 'success', title: 'Profile disconnected' });
      queryClient.invalidateQueries({ queryKey: ['integrations', 'activity'] });
    },
    onError: (err) => {
      setDeletingId(null);
      toast({
        variant: 'error',
        title: 'Could not disconnect profile',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const profiles = profilesQuery.data || [];
  const githubProfile = profiles.find((p) => p.platform === 'GITHUB');
  const leetcodeProfile = profiles.find((p) => p.platform === 'LEETCODE');
  const consentNotice = !externalConsentGranted ? (
    <Card>
      <CardContent className="flex flex-col items-start justify-between gap-3 pt-5 sm:flex-row sm:items-center">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--rc-text)]">
            <ShieldCheck className="h-4 w-4 text-[var(--rc-primary)]" />
            Consent required for external integrations
          </p>
          <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">
            RoadCode will request public profile data from GitHub or LeetCode to display your activity.
            You can withdraw this consent in Settings at any time.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          loading={consentMutation.isPending || consentQuery.isLoading}
          disabled={consentQuery.isLoading}
          onClick={() => consentMutation.mutate()}
        >
          Allow integrations
        </Button>
      </CardContent>
    </Card>
  ) : null;

  if (separateCards) {
    const platformConfigs: Array<{
      platform: ExternalPlatform;
      title: string;
      placeholder: string;
      value: string;
      setValue: (v: string) => void;
      profile?: ExternalActivityProfileDto;
    }> = [
      {
        platform: 'GITHUB',
        title: 'GitHub Contributions Heatmap',
        placeholder: 'https://github.com/username',
        value: githubInput,
        setValue: setGithubInput,
        profile: githubProfile,
      },
      {
        platform: 'LEETCODE',
        title: 'LeetCode Submissions Heatmap',
        placeholder: 'https://leetcode.com/u/username',
        value: leetcodeInput,
        setValue: setLeetcodeInput,
        profile: leetcodeProfile,
      },
    ];

    if (profilesQuery.isLoading) {
      return (
        <div className="space-y-5">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      );
    }

    return (
      <div className="space-y-5">
        {consentNotice}
        {platformConfigs.map((cfg) =>
          cfg.profile ? (
            <PlatformHeatmapCard
              key={cfg.profile.id}
              profile={cfg.profile}
              syncing={syncingId === cfg.profile.id}
              deleting={deletingId === cfg.profile.id}
              canSync={externalConsentGranted}
              onSync={(id) => {
                setSyncingId(id);
                syncMutation.mutate(id);
              }}
              onDelete={(id) => {
                setDeletingId(id);
                deleteMutation.mutate(id);
              }}
            />
          ) : (
            <Card key={cfg.platform}>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      'flex h-10 w-10 items-center justify-center rounded-lg border',
                      cfg.platform === 'GITHUB'
                        ? 'border-[var(--rc-forest-line)] bg-[var(--rc-forest)] text-[var(--rc-mint)]'
                        : 'border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]',
                    )}
                  >
                    {cfg.platform === 'GITHUB' ? (
                      <GitBranch className="h-5 w-5" />
                    ) : (
                      <Code2 className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <CardTitle className="text-base">{cfg.title}</CardTitle>
                    <CardDescription>
                      Paste your {cfg.platform === 'GITHUB' ? 'GitHub' : 'LeetCode'} profile URL to
                      detect its contribution heatmap.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!cfg.value.trim()) return;
                    setConnectingPlatform(cfg.platform);
                    connectMutation.mutate(cfg.value);
                  }}
                  className="flex flex-col gap-3 sm:flex-row"
                >
                  <div className="relative flex-1">
                    <Link2 className="absolute left-3.5 top-3 h-4 w-4 text-[var(--rc-placeholder)]" />
                    <Input
                      value={cfg.value}
                      onChange={(e) => cfg.setValue(e.target.value)}
                      placeholder={cfg.placeholder}
                      className="pl-10"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="gradient"
                    loading={connectMutation.isPending && connectingPlatform === cfg.platform}
                    disabled={!cfg.value.trim() || !externalConsentGranted}
                  >
                    Track {cfg.platform === 'GITHUB' ? 'GitHub' : 'LeetCode'} Heatmap
                  </Button>
                </form>
              </CardContent>
            </Card>
          ),
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {consentNotice}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>GitHub &amp; LeetCode Activity Tracker</CardTitle>
              <CardDescription>
                Paste your public GitHub or LeetCode profile URL—RoadCode automatically detects the
                platform and imports your contribution heatmap.
              </CardDescription>
            </div>
            {detected && (
              <Badge variant={detected.platform === 'GITHUB' ? 'blue' : 'amber'}>
                Detected: {detected.platform === 'GITHUB' ? 'GitHub' : 'LeetCode'} (@
                {detected.username})
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (urlInput.trim()) connectMutation.mutate(urlInput);
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Link2 className="absolute left-3.5 top-3 h-4 w-4 text-[var(--rc-placeholder)]" />
              <Input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://github.com/username  or  https://leetcode.com/u/username"
                className="pl-10"
              />
            </div>
            <Button
              type="submit"
              variant="gradient"
              loading={connectMutation.isPending}
              disabled={!urlInput.trim() || !externalConsentGranted}
            >
              Detect &amp; Track Heatmap
            </Button>
          </form>
        </CardContent>
      </Card>

      {profilesQuery.isLoading ? (
        <Skeleton className="h-56 w-full" />
      ) : profiles.length > 0 && !compact ? (
        <div className="space-y-5">
          {profiles.map((profile) => (
            <PlatformHeatmapCard
              key={profile.id}
              profile={profile}
              syncing={syncingId === profile.id}
              deleting={deletingId === profile.id}
              canSync={externalConsentGranted}
              onSync={(id) => {
                setSyncingId(id);
                syncMutation.mutate(id);
              }}
              onDelete={(id) => {
                setDeletingId(id);
                deleteMutation.mutate(id);
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
