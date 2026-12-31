import { useMutation, useQuery } from '@tanstack/react-query';
import {
  GRIEVANCE_CATEGORIES,
  PRIVACY_CONTACT,
  type ConsentPurpose,
  type GrievanceCategory,
} from '@roadcode/shared';
import {
  Download,
  FileWarning,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { ApiError, apiRequest, setCsrfToken } from '../../lib/api';
import { clearAccountBrowserData } from '../../lib/accountStorage';
import { queryClient } from '../../lib/queryClient';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input, Label, Select } from '../ui/input';

interface ConsentSummaryResponse {
  noticeVersion: string;
  ageAttestation: string | null;
  current: Record<
    ConsentPurpose,
    { granted: boolean; updatedAt: string | null; noticeVersion: string }
  >;
  history: Array<{
    id: string;
    purpose: string;
    granted: boolean;
    mechanism: string;
    noticeVersion: string;
    createdAt: string;
  }>;
}

interface NomineeResponse {
  nominee: {
    id: string;
    nomineeName: string;
    relationship: string;
    contactInfo: string;
    notes: string;
    updatedAt: string;
  } | null;
}

interface GrievanceListResponse {
  officer: {
    name: string;
    email: string;
    address: string;
    acknowledgementSlaHours: number;
    resolutionSlaDays: number;
  };
  tickets: Array<{
    id: string;
    referenceCode: string;
    category: string;
    subject: string;
    status: string;
    resolutionDueAt: string;
    createdAt: string;
  }>;
}

export function DpdpRightsCenter() {
  const { user, setUser, refreshUser, getClerkToken, clearClerkSession, runWithClerkReauth } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [nomineeName, setNomineeName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [nomineeNotes, setNomineeNotes] = useState('');

  const [grievanceCategory, setGrievanceCategory] = useState<GrievanceCategory>('CONSENT');
  const [grievanceSubject, setGrievanceSubject] = useState('');
  const [grievanceDescription, setGrievanceDescription] = useState('');

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [exporting, setExporting] = useState(false);

  const consentQuery = useQuery({
    queryKey: ['privacy', 'consent'],
    queryFn: () => apiRequest<ConsentSummaryResponse>('/privacy/consent'),
  });

  const nomineeQuery = useQuery({
    queryKey: ['privacy', 'nominee'],
    queryFn: () => apiRequest<NomineeResponse>('/privacy/nominee'),
  });

  const grievanceQuery = useQuery({
    queryKey: ['privacy', 'grievances'],
    queryFn: () => apiRequest<GrievanceListResponse>('/privacy/grievances'),
  });

  useEffect(() => {
    const n = nomineeQuery.data?.nominee;
    if (n) {
      setNomineeName(n.nomineeName);
      setRelationship(n.relationship);
      setContactInfo(n.contactInfo);
      setNomineeNotes(n.notes || '');
    }
  }, [nomineeQuery.data]);

  const ageMutation = useMutation({
    mutationFn: () => apiRequest<ConsentSummaryResponse>('/privacy/age-confirmation', {
      method: 'POST', body: JSON.stringify({ confirmed: true }),
    }),
    onSuccess: (data) => {
      queryClient.setQueryData(['privacy', 'consent'], data);
      void queryClient.invalidateQueries({ queryKey: ['privacy', 'consent'] });
      void refreshUser();
      setAgeConfirmed(false);
      toast({ variant: 'success', title: 'Age confirmation saved', description: 'AI consent remains a separate choice.' });
    },
    onError: (err) => toast({ variant: 'error', title: 'Could not confirm age', description: err instanceof Error ? err.message : undefined }),
  });

  const consentMutation = useMutation({
    mutationFn: (vars: { purpose: ConsentPurpose; granted: boolean }) =>
      apiRequest<ConsentSummaryResponse>('/privacy/consent', {
        method: 'PUT',
        body: JSON.stringify({
          purpose: vars.purpose,
          granted: vars.granted,
          mechanism: 'settings_toggle',
        }),
      }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['privacy', 'consent'] });
      toast({
        variant: 'success',
        title: vars.granted ? 'Consent granted' : 'Consent withdrawn',
        description: `Preference for ${vars.purpose} has been recorded.`,
      });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Could not update consent',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const nomineeMutation = useMutation({
    mutationFn: () =>
      apiRequest('/privacy/nominee', {
        method: 'PUT',
        body: JSON.stringify({
          nomineeName,
          relationship,
          contactInfo,
          notes: nomineeNotes,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['privacy', 'nominee'] });
      toast({ variant: 'success', title: 'Representative saved' });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Could not save nominee',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const removeNomineeMutation = useMutation({
    mutationFn: () =>
      apiRequest('/privacy/nominee', {
        method: 'DELETE',
      }),
    onSuccess: () => {
      setNomineeName('');
      setRelationship('');
      setContactInfo('');
      setNomineeNotes('');
      queryClient.invalidateQueries({ queryKey: ['privacy', 'nominee'] });
      toast({ title: 'Nominee removed' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not remove nominee',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const grievanceMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ acknowledgementMessage: string }>('/privacy/grievances', {
        method: 'POST',
        body: JSON.stringify({
          category: grievanceCategory,
          subject: grievanceSubject,
          description: grievanceDescription,
        }),
      }),
    onSuccess: (res) => {
      setGrievanceSubject('');
      setGrievanceDescription('');
      queryClient.invalidateQueries({ queryKey: ['privacy', 'grievances'] });
      toast({
        variant: 'success',
        title: 'Grievance submitted',
        description: res.acknowledgementMessage,
      });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Could not submit grievance',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const eraseMutation = useMutation({
    mutationFn: async () => {
      const erasedUserId = user?.id ?? null;
      const isOAuthOnly = user?.hasPassword === false;
      if (!isOAuthOnly) {
        const res = await apiRequest<{
          erased: boolean;
          scope?: {
            roadcodeDataDeleted?: boolean;
            storageFilesQueuedForDeletion?: number;
            clerkIdentityStatus?: 'not_linked' | 'deleted' | 'not_configured' | 'failed';
            auditLogsRetainedAnonymized?: boolean;
          };
        }>('/privacy/account', {
          method: 'DELETE',
          body: JSON.stringify({ currentPassword: deletePassword, confirmationText: deleteConfirmText }),
        });
        return { ...res, erasedUserId };
      }
      const performErase = async (): Promise<
        | {
            erased: boolean;
            scope?: {
              roadcodeDataDeleted?: boolean;
              storageFilesQueuedForDeletion?: number;
              clerkIdentityStatus?: 'not_linked' | 'deleted' | 'not_configured' | 'failed';
              auditLogsRetainedAnonymized?: boolean;
            };
          }
        | Record<string, unknown>
      > => {
        const token = await getClerkToken();
        if (!token) {
          throw new Error('Could not verify your sign-in session. Please sign out and sign back in.');
        }
        const challenge = await apiRequest<{ challengeToken: string }>('/auth/reauth/challenge', {
          method: 'POST',
          body: JSON.stringify({ action: 'ERASE_ACCOUNT' }),
        });
        try {
          return await apiRequest<{
            erased: boolean;
            scope?: {
              roadcodeDataDeleted?: boolean;
              storageFilesQueuedForDeletion?: number;
              clerkIdentityStatus?: 'not_linked' | 'deleted' | 'not_configured' | 'failed';
              auditLogsRetainedAnonymized?: boolean;
            };
          }>('/privacy/account', {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              reauthMethod: 'clerk',
              reauthChallenge: challenge.challengeToken,
              confirmationText: deleteConfirmText,
            }),
          });
        } catch (err) {
          if (
            err instanceof ApiError &&
            err.status === 403 &&
            err.code === 'REVERIFICATION_REQUIRED' &&
            err.details &&
            typeof err.details === 'object' &&
            'clerk_error' in err.details
          ) {
            return err.details as Record<string, unknown>;
          }
          throw err;
        }
      };
      const result = runWithClerkReauth
        ? await runWithClerkReauth(performErase)
        : await performErase();
      if (!result || typeof result !== 'object' || !('erased' in result)) {
        throw new Error('Recent verification is required to delete your account. Please try again.');
      }
      return {
        ...(result as {
          erased: boolean;
          scope?: {
            roadcodeDataDeleted?: boolean;
            storageFilesQueuedForDeletion?: number;
            clerkIdentityStatus?: 'not_linked' | 'deleted' | 'not_configured' | 'failed';
            auditLogsRetainedAnonymized?: boolean;
          };
        }),
        erasedUserId,
      };
    },
    onSuccess: async (res) => {
      if (res?.erased && res.erasedUserId) {
        clearAccountBrowserData(res.erasedUserId);
      }
      let clerkSignOutFailed = false;
      try {
        await clearClerkSession();
      } catch {
        clerkSignOutFailed = true;
      }
      setCsrfToken(null);
      queryClient.clear();
      setUser(null);

      const clerkStatus = res?.scope?.clerkIdentityStatus;
      const queuedFiles = res?.scope?.storageFilesQueuedForDeletion ?? 0;
      const details: string[] = ['Your RoadCode account and learning records were deleted.'];
      if (queuedFiles > 0) {
        details.push(`${queuedFiles} uploaded file(s) were queued for storage deletion.`);
      }
      if (clerkStatus === 'deleted') {
        details.push('Your sign-in identity was also deleted.');
      } else if (clerkStatus === 'failed' || clerkStatus === 'not_configured') {
        details.push(
          `Your external sign-in identity could not be deleted automatically — contact ${PRIVACY_CONTACT.email} if you want it removed.`,
        );
      }
      details.push('Anonymized security/audit records retain no user link.');
      if (clerkSignOutFailed) {
        details.push('Use the retry banner to finish ending your browser sign-in session.');
      }
      toast({
        variant:
          clerkSignOutFailed || clerkStatus === 'failed' || clerkStatus === 'not_configured'
            ? 'warning'
            : 'default',
        title: 'RoadCode account deleted',
        description: details.join(' '),
      });
      navigate('/');
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Account erasure failed',
        description: err instanceof Error ? err.message : undefined,
      }),
  });

  const handleExportData = async () => {
    setExporting(true);
    try {
      const data = await apiRequest<Record<string, unknown>>('/privacy/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `roadcode-dpdp-data-export-${user?.username || 'user'}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast({
        variant: 'success',
        title: 'Personal data exported',
        description: 'Downloaded your personal data export.',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Export failed',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setExporting(false);
    }
  };

  const aiGranted = consentQuery.data?.current.AI_PROCESSING?.granted ?? false;
  const extGranted = consentQuery.data?.current.EXTERNAL_INTEGRATIONS?.granted ?? false;
  const officer = grievanceQuery.data?.officer;

  return (
    <div id="dpdp-rights" className="space-y-6 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold text-[var(--rc-text)]">
            Privacy &amp; Data Controls
          </h3>
          <p className="text-sm text-[var(--rc-text-secondary)]">
            Manage your preferences, download your data, add a representative, or contact privacy support.
          </p>
        </div>
        <Link to="/privacy">
          <Button variant="outline" size="sm">
            <ShieldCheck className="h-4 w-4 text-[var(--rc-primary)]" />
            Privacy Notice (EN / हिन्दी)
          </Button>
        </Link>
      </div>

      {/* 1. Consent Preferences & Access Export */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[var(--rc-primary)]" />
            <CardTitle>Data &amp; AI Preferences</CardTitle>
          </div>
          <CardDescription>
            Withdrawing optional consent is as easy as granting it. Every change is saved to your history.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {consentQuery.data && <div className="space-y-2 rounded-xl border border-[var(--rc-border)] p-4">
            <p className="text-sm font-semibold">Age confirmation: {consentQuery.data.ageAttestation === 'ADULT' ? 'Adult confirmed' : consentQuery.data.ageAttestation === 'MINOR' ? 'Minor' : 'Not confirmed'}</p>
            {consentQuery.data.ageAttestation === null && <>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ageConfirmed} onChange={(event) => setAgeConfirmed(event.target.checked)} /> I confirm that I am 18 years of age or older.</label>
              <Button type="button" size="sm" disabled={!ageConfirmed || ageMutation.isPending} onClick={() => ageMutation.mutate()}>Confirm age</Button>
            </>}
          </div>}
          <div className="flex flex-col gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--rc-text)]">
                Zuno AI Processing (Google Gemini &amp; TinyFish Search)
              </p>
              <p className="text-xs text-[var(--rc-text-secondary)]">
                Allows sending roadmap and study prompts to Google Gemini and Resource Finder queries (with preferred resource types) to TinyFish Search API, falling back to Gemini if unavailable. Personal details are automatically masked.
              </p>
              {consentQuery.data?.ageAttestation === null && !aiGranted && <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">Confirm your age in the age confirmation section above before granting AI consent. This is a self-confirmation; consent is a separate choice.</p>}
              {consentQuery.data?.ageAttestation === 'MINOR' && !aiGranted && <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">AI processing is unavailable for minor accounts.</p>}
            </div>
            <Button
              type="button"
              variant={aiGranted ? 'outline' : 'gradient'}
              size="sm"
              loading={consentMutation.isPending}
              disabled={!aiGranted && consentQuery.data?.ageAttestation !== 'ADULT'}
              onClick={() =>
                consentMutation.mutate({ purpose: 'AI_PROCESSING', granted: !aiGranted })
              }
            >
              {aiGranted ? 'Withdraw AI Consent' : 'Grant AI Consent'}
            </Button>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--rc-text)]">External Activity Sync (GitHub / LeetCode)</p>
              <p className="text-xs text-[var(--rc-text-secondary)]">
                Allows fetching public coding heatmaps from your connected GitHub or LeetCode handle.
              </p>
            </div>
            <Button
              type="button"
              variant={extGranted ? 'outline' : 'gradient'}
              size="sm"
              loading={consentMutation.isPending}
              onClick={() =>
                consentMutation.mutate({
                  purpose: 'EXTERNAL_INTEGRATIONS',
                  granted: !extGranted,
                })
              }
            >
              {extGranted ? 'Withdraw Sync Consent' : 'Grant Sync Consent'}
            </Button>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-wash)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--rc-text)]">Download Your Data</p>
              <p className="text-xs text-[var(--rc-text-secondary)]">
                Download a complete JSON archive of your account, roadmaps, sessions, and consent history.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={exporting}
              onClick={handleExportData}
            >
              <Download className="h-4 w-4" />
              Download My Data
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 2. Right to Nominate (Sec 14) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-[var(--rc-primary)]" />
            <CardTitle>Account Representative</CardTitle>
          </div>
          <CardDescription>
            Designate someone who can manage your account and data if you are unable to.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              nomineeMutation.mutate();
            }}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div>
              <Label htmlFor="nom-name">Nominee Full Name</Label>
              <Input
                id="nom-name"
                required
                value={nomineeName}
                onChange={(e) => setNomineeName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
              />
            </div>
            <div>
              <Label htmlFor="nom-rel">Relationship</Label>
              <Input
                id="nom-rel"
                required
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g. Spouse, Parent, Sibling"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="nom-contact">Contact Reference (Email / Phone / Address)</Label>
              <Input
                id="nom-contact"
                required
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="How our privacy team can verify and contact your representative"
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap justify-end gap-2">
              {nomineeQuery.data?.nominee && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => removeNomineeMutation.mutate()}
                  loading={removeNomineeMutation.isPending}
                >
                  Remove Nominee
                </Button>
              )}
              <Button type="submit" variant="primary" loading={nomineeMutation.isPending}>
                Save Nominee
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 3. Grievance Redressal (Sec 13 & Rule 9) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileWarning className="h-5 w-5 text-[var(--rc-warning-text)]" />
            <CardTitle>Privacy Support</CardTitle>
          </div>
          <CardDescription>
            {officer
              ? `Privacy Contact: ${officer.name} (${officer.email}) • Ack within ${officer.acknowledgementSlaHours}h, resolution within ${officer.resolutionSlaDays} days.`
              : 'Send a privacy or data protection request directly to our privacy team.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              grievanceMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="grv-cat">Category</Label>
                <Select
                  id="grv-cat"
                  value={grievanceCategory}
                  onChange={(e) => setGrievanceCategory(e.target.value as GrievanceCategory)}
                >
                  {GRIEVANCE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat.replace('_', ' ')}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="grv-subj">Subject</Label>
                <Input
                  id="grv-subj"
                  required
                  value={grievanceSubject}
                  onChange={(e) => setGrievanceSubject(e.target.value)}
                  placeholder="Brief summary of your request or concern"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="grv-desc">Details</Label>
              <textarea
                id="grv-desc"
                required
                rows={3}
                value={grievanceDescription}
                onChange={(e) => setGrievanceDescription(e.target.value)}
                placeholder="Describe your grievance (at least 10 characters)..."
                className="w-full rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3.5 py-2.5 text-sm text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] focus:border-[var(--rc-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" loading={grievanceMutation.isPending}>
                Submit Grievance
              </Button>
            </div>
          </form>

          {grievanceQuery.data && grievanceQuery.data.tickets.length > 0 && (
            <div className="space-y-2 border-t border-[var(--rc-border)] pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--rc-text-secondary)]">
                Your Grievance Tickets
              </p>
              {grievanceQuery.data.tickets.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--rc-border)] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-[var(--rc-primary)]">{t.referenceCode}</span>
                    <span className="mx-2 text-[var(--rc-text-secondary)]">•</span>
                    <span className="font-medium text-[var(--rc-text)]">{t.subject}</span>
                  </div>
                  <span className="rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] px-2.5 py-0.5 font-semibold text-[var(--rc-success-text)]">
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. Right to Erasure / Delete Account (Sec 12) */}
      <Card className="border-[var(--rc-danger-border)]">
        <CardHeader>
          <div className="flex items-center gap-2 text-[var(--rc-danger-text)]">
            <Trash2 className="h-5 w-5" />
            <CardTitle>Delete Account</CardTitle>
          </div>
          <CardDescription>
            Deletes your RoadCode account, roadmaps, study logs, AI conversations, and consent records, and queues your uploaded files for removal. If you use a connected sign-in, RoadCode also attempts to delete that sign-in identity (Google/GitHub accounts are unaffected). Anonymized security and audit logs retain no user reference.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              eraseMutation.mutate();
            }}
            className="grid gap-4 sm:grid-cols-2"
          >
            {user?.hasPassword === false ? (
              <div className="flex items-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3.5 py-2.5 text-xs text-[var(--rc-text-secondary)]">
                Requires recent re-verification before deleting your account.
              </div>
            ) : (
              <div>
                <Label htmlFor="del-pass">Current Password</Label>
                <Input
                  id="del-pass"
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                />
              </div>
            )}
            <div>
              <Label htmlFor="del-confirm">Type DELETE to confirm</Label>
              <Input
                id="del-confirm"
                required
                placeholder="DELETE"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button
                type="submit"
                variant="danger"
                loading={eraseMutation.isPending}
                disabled={
                  deleteConfirmText !== 'DELETE' ||
                  (user?.hasPassword !== false && !deletePassword)
                }
              >
                <Trash2 className="h-4 w-4" />
                Permanently Erase My Data
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
