import { useMutation } from '@tanstack/react-query';
import { Check, Copy, Download, ExternalLink, Globe, Share2 } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';

interface ShareCardProps {
  open: boolean;
  onClose: () => void;
  roadmapId: string;
  roadmapTitle: string;
  category: string;
  difficulty: string;
  progressPercentage: number;
  completedTopics: number;
  totalTopics: number;
  totalActualMinutes: number;
  shareSlug?: string | null;
  shareProgressEnabled?: boolean;
}

export function ShareProgressModal({
  open,
  onClose,
  roadmapId,
  roadmapTitle,
  category,
  difficulty,
  progressPercentage,
  completedTopics,
  totalTopics,
  totalActualMinutes,
  shareSlug,
  shareProgressEnabled = false,
}: ShareCardProps) {
  const { toast } = useToast();
  const [localSlug, setLocalSlug] = useState<string | null>(shareSlug ?? null);
  const [localEnabled, setLocalEnabled] = useState<boolean>(shareProgressEnabled);
  const [copiedKey, setCopiedKey] = useState<'link' | 'md' | null>(null);

  const effectiveEnabled = shareSlug !== undefined ? localEnabled : shareProgressEnabled;
  const effectiveSlug = localSlug ?? shareSlug ?? null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://roadcode.xyz';
  const shareUrl = effectiveSlug ? `${origin}/share/${effectiveSlug}` : '';
  const badgeUrl = effectiveSlug ? `${origin}/api/v1/roadmaps/share/${effectiveSlug}/badge.svg` : '';
  const markdownBadge =
    shareUrl && badgeUrl ? `[![RoadCode Progress](${badgeUrl})](${shareUrl})` : '';

  const toggleMutation = useMutation({
    mutationFn: (enabled: boolean) =>
      apiRequest<{
        roadmapId: string;
        shareSlug: string | null;
        shareProgressEnabled: boolean;
      }>(`/roadmaps/${roadmapId}/share-card`, {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      }),
    onSuccess: (data) => {
      setLocalSlug(data.shareSlug);
      setLocalEnabled(data.shareProgressEnabled);
      queryClient.setQueryData<Record<string, unknown> | undefined>(
        ['roadmap', roadmapId],
        (prev) =>
          prev
            ? {
                ...prev,
                shareSlug: data.shareSlug,
                shareProgressEnabled: data.shareProgressEnabled,
              }
            : prev,
      );
      toast({
        variant: 'success',
        title: data.shareProgressEnabled ? 'Progress card enabled' : 'Progress card disabled',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not update share setting',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const copyText = async (value: string, key: 'link' | 'md') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
      toast({ variant: 'success', title: key === 'link' ? 'Link copied' : 'Badge Markdown copied' });
    } catch {
      toast({ variant: 'error', title: 'Clipboard unavailable' });
    }
  };

  const downloadPngCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 1200, 630);
    bg.addColorStop(0, '#112c23');
    bg.addColorStop(1, '#10251e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 630);

    // Subtle accent glow
    const glow = ctx.createRadialGradient(980, 140, 20, 980, 140, 380);
    glow.addColorStop(0, 'rgba(189, 238, 198, 0.16)');
    glow.addColorStop(1, 'rgba(189, 238, 198, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1200, 630);

    // Border card
    ctx.strokeStyle = 'rgba(66, 99, 83, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, 1104, 534);

    // Brand label
    ctx.fillStyle = '#bdeec6';
    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
    ctx.fillText('ROADCODE  ·  PROGRESS SNAPSHOT', 92, 120);

    // Title
    ctx.fillStyle = '#fffdf8';
    ctx.font = 'bold 48px system-ui, -apple-system, sans-serif';
    const clippedTitle =
      roadmapTitle.length > 34 ? `${roadmapTitle.slice(0, 33)}…` : roadmapTitle;
    ctx.fillText(clippedTitle, 92, 205);

    // Meta line
    ctx.fillStyle = '#c4d5ca';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${category}  •  ${difficulty}`, 92, 256);

    // Progress percentage big
    ctx.fillStyle = '#bdeec6';
    ctx.font = '800 96px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${progressPercentage}%`, 92, 410);

    // Progress bar background
    ctx.fillStyle = 'rgba(255, 253, 248, 0.14)';
    ctx.fillRect(92, 445, 1016, 26);

    // Progress bar fill
    const fillWidth = Math.max(0, Math.min(1016, Math.round((progressPercentage / 100) * 1016)));
    ctx.fillStyle = '#a5d9b0';
    ctx.fillRect(92, 445, fillWidth, 26);

    // Stats footer
    ctx.fillStyle = '#edf4ec';
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    const hours = (totalActualMinutes / 60).toFixed(1);
    ctx.fillText(
      `${completedTopics} / ${totalTopics} Topics Completed    •    ${hours} Hours Logged`,
      92,
      528,
    );

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${roadmapTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-progress.png`;
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Share Progress Card"
      description="Share a live public snapshot or embed a dynamic progress badge in your GitHub README."
      maxWidth="max-w-lg"
    >
      <div className="space-y-5">
        {/* Preview Card */}
        <div className="rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] p-5 text-[#fffdf8] shadow-elevated">
          <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--rc-mint)]">
            RoadCode · Progress Snapshot
          </p>
          <h4 className="mt-1.5 truncate font-display text-lg font-bold text-[#fffdf8]">{roadmapTitle}</h4>
          <p className="text-xs text-[var(--rc-forest-muted)]">
            {category} · {difficulty}
          </p>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-[var(--rc-mint)]">{progressPercentage}%</span>
            <span className="text-xs text-[var(--rc-forest-muted)]">
              {completedTopics}/{totalTopics} topics · {(totalActualMinutes / 60).toFixed(1)}h
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[var(--rc-mint)] transition-all"
              style={{ width: `${Math.max(0, Math.min(100, progressPercentage))}%` }}
            />
          </div>
        </div>

        {/* Toggle public link */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Globe className="h-4 w-4 text-[var(--rc-primary)]" />
            <div>
              <p className="text-sm font-semibold text-[var(--rc-text)]">
                Public Progress Link &amp; Badge
              </p>
              <p className="text-xs text-[var(--rc-text-secondary)]">
                Anyone with the link can view your name, roadmap details, section progress, and study hours. Disabling sharing revokes the link.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant={effectiveEnabled ? 'outline' : 'primary'}
            loading={toggleMutation.isPending}
            onClick={() => toggleMutation.mutate(!effectiveEnabled)}
          >
            {effectiveEnabled ? 'Disable' : 'Enable'}
          </Button>
        </div>

        {effectiveEnabled && effectiveSlug && (
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
                Shareable Snapshot URL
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  readOnly
                  value={shareUrl}
                  className="h-9 flex-1 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 text-xs text-[var(--rc-text)]"
                />
                <Button type="button" size="sm" variant="outline" onClick={() => copyText(shareUrl, 'link')}>
                  {copiedKey === 'link' ? <Check className="h-3.5 w-3.5 text-[var(--rc-success-text)]" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy
                </Button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-[var(--rc-border)] px-2.5 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                  aria-label="Open shareable progress card"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
                GitHub README / Portfolio Badge
              </label>
              <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-2.5">
                <img src={badgeUrl} alt="RoadCode Progress Badge" className="h-6" />
                <Button type="button" size="sm" variant="outline" onClick={() => copyText(markdownBadge, 'md')}>
                  {copiedKey === 'md' ? <Check className="h-3.5 w-3.5 text-[var(--rc-success-text)]" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy Markdown
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--rc-border)] pt-4">
          <Button type="button" variant="outline" size="sm" onClick={downloadPngCard}>
            <Download className="h-3.5 w-3.5" />
            Download PNG Card
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={onClose}>
            <Share2 className="h-3.5 w-3.5" />
            Done
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
