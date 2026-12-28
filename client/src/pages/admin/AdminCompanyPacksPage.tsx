import { useUploadSignal } from '../../hooks/useUploadSignal';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  COMPANY_PACK_ROLES,
  COMPANY_PACK_TIMEFRAMES,
  POPULAR_COMPANIES,
  type CompanyPackItem,
  type Difficulty,
} from '@roadcode/shared';
import { Download, Globe, Lock, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Dialog } from '../../components/ui/dialog';
import { Input, Select } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { useToast } from '../../hooks/useToast';
import { apiRequest, uploadFormDataWithProgress } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';
import { DIFFICULTY_LABELS, getSafeUrl } from '../../lib/utils';

interface AdminCompanyPacksResponse {
  items: CompanyPackItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function AdminCompanyPacksPage() {
  const uploadSignal = useUploadSignal();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState('ALL');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CompanyPackItem | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  // Form state
  const [company, setCompany] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [role, setRole] = useState<string>('SDE');
  const [timeframe, setTimeframe] = useState<string>('Last 6 Months');
  const [difficulty, setDifficulty] = useState<Difficulty>('INTERMEDIATE');
  const [questionCount, setQuestionCount] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (searchParams.get('upload') === 'pdf') {
      setUploadOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('upload');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const query = useQuery({
    queryKey: ['admin-company-packs', search, visibilityFilter],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '50' });
      if (search.trim()) params.set('search', search.trim());
      if (visibilityFilter !== 'ALL') params.set('visibility', visibilityFilter);
      return apiRequest<AdminCompanyPacksResponse>(`/admin/company-packs?${params.toString()}`);
    },
  });

  const statusQuery = useQuery({
    queryKey: ['admin-company-packs-status'],
    queryFn: () =>
      apiRequest<{ configured: boolean; maxFileSizeBytes: number }>(
        '/admin/company-packs/uploadthing-status',
      ),
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Please choose a PDF file to upload.');
      if (!company.trim()) throw new Error('Company name is required.');
      const fd = new FormData();
      fd.append('file', file);
      fd.append('company', company.trim());
      if (title.trim()) fd.append('title', title.trim());
      fd.append('description', description.trim());
      fd.append('role', role);
      fd.append('timeframe', timeframe);
      fd.append('difficulty', difficulty);
      if (questionCount.trim()) fd.append('questionCount', questionCount.trim());
      fd.append('visibility', visibility);
      return uploadFormDataWithProgress<CompanyPackItem>(
        '/admin/company-packs/upload',
        fd,
        (pct) => setUploadProgress(pct),
        uploadSignal(),
      );
    },
    onSuccess: (created) => {
      setUploadProgress(null);
      setUploadOpen(false);
      setCompany('');
      setTitle('');
      setDescription('');
      setQuestionCount('');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      queryClient.invalidateQueries({ queryKey: ['admin-company-packs'] });
      queryClient.invalidateQueries({ queryKey: ['company-packs'] });
      toast({
        variant: 'success',
        title: 'Company Pack uploaded',
        description: `${created.company} — ${created.title}`,
      });
    },
    onError: (err) => {
      setUploadProgress(null);
      toast({
        variant: 'error',
        title: 'Upload failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const toggleVisibilityMutation = useMutation({
    mutationFn: ({ id, nextVis }: { id: string; nextVis: 'PUBLIC' | 'PRIVATE' }) =>
      apiRequest<CompanyPackItem>(`/admin/company-packs/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ visibility: nextVis }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-company-packs'] });
      queryClient.invalidateQueries({ queryKey: ['company-packs'] });
      toast({ variant: 'success', title: 'Visibility updated' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/admin/company-packs/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-company-packs'] });
      queryClient.invalidateQueries({ queryKey: ['company-packs'] });
      toast({ variant: 'success', title: 'Company Pack deleted' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const items = query.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--rc-text)]">
            Company Packs
          </h1>
          <p className="mt-1 text-sm text-[var(--rc-text-secondary)]">
            Upload and manage downloadable company-wise interview question PDFs.
          </p>
        </div>
        <Button variant="gradient" onClick={() => setUploadOpen(true)}>
          <Plus className="h-4 w-4" />
          Upload Company Pack
        </Button>
      </div>

      {statusQuery.data && !statusQuery.data.configured && (
        <div className="rounded-xl border border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] px-4 py-3 text-xs text-[var(--rc-warning-text)]">
          <strong>UPLOADTHING_TOKEN</strong> is not configured. PDF uploads require UploadThing to
          be set up on this server.
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--rc-placeholder)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company or title..."
            className="pl-9"
          />
        </div>
        <Select
          value={visibilityFilter}
          onChange={(e) => setVisibilityFilter(e.target.value)}
          className="w-40"
        >
          <option value="ALL">All Visibility</option>
          <option value="PUBLIC">PUBLIC</option>
          <option value="PRIVATE">PRIVATE</option>
        </Select>
      </div>

      <Card className="overflow-hidden border-[var(--rc-border)]">
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--rc-text-secondary)]">
              No Company Packs uploaded yet. Click <strong>Upload Company Pack</strong> to add your
              first PDF.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-xs uppercase text-[var(--rc-text-secondary)]">
                  <tr>
                    <th className="px-4 py-3">Pack</th>
                    <th className="px-4 py-3">Company</th>
                    <th className="px-4 py-3">Role / Time</th>
                    <th className="px-4 py-3">Size</th>
                    <th className="px-4 py-3">Downloads</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rc-border)]">
                  {items.map((pack) => {
                    const safeUrl = getSafeUrl(pack.fileUrl, true);
                    return (
                      <tr key={pack.id} className="hover:bg-[var(--rc-bg-secondary)]">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[var(--rc-text)]">
                            {pack.title}
                          </div>
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-[var(--rc-primary)] hover:underline"
                            >
                              <Download className="h-3 w-3" />
                              <span className="max-w-xs truncate">{pack.fileName}</span>
                            </a>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="blue">{pack.company}</Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--rc-text-secondary)]">
                          <div>{pack.role}</div>
                          <div className="text-[11px] text-[var(--rc-placeholder)]">
                            {pack.timeframe} · {DIFFICULTY_LABELS[pack.difficulty]}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--rc-text-secondary)]">
                          {formatFileSize(pack.sizeBytes)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--rc-text)]">
                            <Download className="h-3 w-3 text-[var(--rc-primary)]" />
                            {(pack.downloadCount ?? 0).toLocaleString()}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={pack.visibility === 'PUBLIC' ? 'blue' : 'slate'}>
                            {pack.visibility}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              title={pack.visibility === 'PUBLIC' ? 'Make Private' : 'Publish'}
                              onClick={() =>
                                toggleVisibilityMutation.mutate({
                                  id: pack.id,
                                  nextVis: pack.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC',
                                })
                              }
                            >
                              {pack.visibility === 'PUBLIC' ? (
                                <Lock className="h-3.5 w-3.5" />
                              ) : (
                                <Globe className="h-3.5 w-3.5 text-[var(--rc-primary)]" />
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              title="Delete Company Pack"
                              onClick={() => setDeleteTarget(pack)}
                              className="text-[var(--rc-danger-text)] hover:bg-[var(--rc-danger-bg)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Company Pack PDF"
        description="Publish a downloadable company-wise interview question PDF to /company-packs."
        maxWidth="max-w-lg"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            uploadMutation.mutate();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
                Company *
              </label>
              <Input
                list="popular-companies-list"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Google"
                required
                className="mt-1"
              />
              <datalist id="popular-companies-list">
                {POPULAR_COMPANIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
                Role
              </label>
              <Select value={role} onChange={(e) => setRole(e.target.value)} className="mt-1">
                {COMPANY_PACK_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
              Title (optional)
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Google SDE Interview Questions (Last 6 Months)"
              className="mt-1"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
                Timeframe
              </label>
              <Select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                className="mt-1"
              >
                {COMPANY_PACK_TIMEFRAMES.map((tf) => (
                  <option key={tf} value={tf}>
                    {tf}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
                Difficulty
              </label>
              <Select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="mt-1"
              >
                <option value="BEGINNER">Beginner</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
                <option value="EXPERT">Expert</option>
              </Select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
                Questions #
              </label>
              <Input
                type="number"
                min={1}
                max={10000}
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
                placeholder="e.g. 120"
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of topics included in this PDF..."
              className="mt-1 w-full rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] p-2.5 text-xs text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
                Visibility
              </label>
              <Select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'PUBLIC' | 'PRIVATE')}
                className="mt-1"
              >
                <option value="PUBLIC">PUBLIC (Visible on Company Packs)</option>
                <option value="PRIVATE">PRIVATE (Admin only)</option>
              </Select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--rc-text-secondary)]">
                PDF File *
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                required
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-xs text-[var(--rc-text-secondary)] file:mr-2 file:rounded-lg file:border-0 file:bg-[var(--rc-wash)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[var(--rc-primary)] hover:file:opacity-90"
              />
            </div>
          </div>

          {uploadProgress !== null && (
            <div className="space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--rc-bg-secondary)]">
                <div
                  className="h-full rounded-full bg-[var(--rc-primary)] transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-right text-[11px] text-[var(--rc-text-secondary)]">Uploading… {uploadProgress}%</p>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[var(--rc-border)] pt-3">
            <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gradient" loading={uploadMutation.isPending}>
              <Upload className="h-4 w-4" />
              Upload PDF
            </Button>
          </div>
        </form>
      </Dialog>

      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        title="Delete Company Pack?"
        description={`This will permanently remove "${deleteTarget?.title || 'this pack'}" and its stored PDF file.`}
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
