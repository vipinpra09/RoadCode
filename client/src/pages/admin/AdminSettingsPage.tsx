import type { PlatformSettingsPayload } from '@roadcode/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { Input, Label } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { useToast } from '../../hooks/useToast';
import { apiRequest } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';

interface SettingsState {
  maintenanceMode: boolean;
  allowPublicRoadmapSubmissions: boolean;
  allowResourceSubmissions: boolean;
  requireModerationForPublicRoadmaps: boolean;
  aiAssistantEnabled: boolean;
  platformAnnouncement: string;
}

export function AdminSettingsPage() {
  const { toast } = useToast();
  const [form, setForm] = useState<SettingsState>({
    maintenanceMode: false,
    allowPublicRoadmapSubmissions: true,
    allowResourceSubmissions: true,
    requireModerationForPublicRoadmaps: false,
    aiAssistantEnabled: true,
    platformAnnouncement: '',
  });
  const [confirmSave, setConfirmSave] = useState(false);

  const query = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () =>
      apiRequest<{ settings: SettingsState; updatedAt: string | null }>('/admin/settings'),
  });

  useEffect(() => {
    if (query.data?.settings) {
      setForm(query.data.settings);
    }
  }, [query.data]);

  const saveMutation = useMutation({
    mutationFn: (payload: PlatformSettingsPayload) =>
      apiRequest('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Platform settings saved' });
      setConfirmSave(false);
      queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Save failed', description: err.message }),
  });

  if (query.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card className="border-[var(--rc-border)]">
        <CardHeader>
          <CardTitle>Platform Configuration & Feature Controls</CardTitle>
          <CardDescription>
            Every setting below is persisted in PostgreSQL, enforced by backend services, and
            recorded in the audit log.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {(
            [
              {
                key: 'allowPublicRoadmapSubmissions',
                title: 'Allow Public Roadmap Submissions',
                desc: 'Permit learners to publish new public roadmaps.',
              },
              {
                key: 'requireModerationForPublicRoadmaps',
                title: 'Require Moderation for New Public Roadmaps',
                desc: 'Mark newly created public roadmaps as PENDING_REVIEW.',
              },
              {
                key: 'allowResourceSubmissions',
                title: 'Allow Resource Submissions',
                desc: 'Permit learners to create new resource records.',
              },
              {
                key: 'aiAssistantEnabled',
                title: 'Enable Zuno AI Assistant',
                desc: 'Controls backend Gemini AI availability across the platform.',
              },
              {
                key: 'maintenanceMode',
                title: 'Maintenance Mode Flag',
                desc: 'Marks platform maintenance state for operational visibility.',
              },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4 transition hover:bg-[var(--rc-bg-secondary)]"
            >
              <div>
                <p className="text-sm font-semibold text-[var(--rc-text)]">{item.title}</p>
                <p className="text-xs text-[var(--rc-text-secondary)]">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={form[item.key]}
                onChange={(e) => setForm((f) => ({ ...f, [item.key]: e.target.checked }))}
                className="h-4 w-4 rounded border-[var(--rc-border)] accent-[var(--rc-primary)] focus:ring-[var(--rc-primary)]"
              />
            </label>
          ))}

          <div>
            <Label htmlFor="platform-announcement">Platform Announcement Banner (Optional)</Label>
            <Input
              id="platform-announcement"
              value={form.platformAnnouncement}
              onChange={(e) => setForm((f) => ({ ...f, platformAnnouncement: e.target.value }))}
              placeholder="e.g. Scheduled maintenance Sunday 02:00 UTC"
              maxLength={500}
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button variant="primary" onClick={() => setConfirmSave(true)}>
              <Save className="h-4 w-4" />
              Save Platform Settings
            </Button>
          </div>
        </CardContent>
      </Card>

      <AdminConfirmDialog
        open={confirmSave}
        onClose={() => setConfirmSave(false)}
        loading={saveMutation.isPending}
        title="Confirm Platform Settings Update"
        description="These settings take effect immediately across the backend and will be recorded in the administrator audit log."
        confirmLabel="Apply Settings"
        onConfirm={() => saveMutation.mutate(form)}
      />
    </div>
  );
}
