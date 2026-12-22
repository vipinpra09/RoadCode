import { useMutation, useQuery } from '@tanstack/react-query';
import { isPdfNoteUrl, NOTE_PDF_MAX_FILE_SIZE_BYTES } from '@roadcode/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminConfirmDialog } from '../../components/admin/AdminConfirmDialog';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Dialog } from '../../components/ui/dialog';
import { Input, Label, Select, Textarea } from '../../components/ui/input';
import { Skeleton } from '../../components/ui/skeleton';
import { useToast } from '../../hooks/useToast';
import { apiRequest, uploadFormDataWithProgress } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';
import { cn, getSafeUrl } from '../../lib/utils';

interface AdminResourceRow {
  id: string;
  title: string;
  url: string | null;
  type: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  verified: boolean;
  moderationStatus: string;
  user: { id: string; username: string };
  roadmap: { id: string; title: string } | null;
  createdAt: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function AdminResourcesPage() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('ALL');
  const [visibility, setVisibility] = useState('ALL');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<AdminResourceRow | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newType, setNewType] = useState('DOCUMENTATION');
  const [newVisibility, setNewVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [newVerified, setNewVerified] = useState(true);
  const [newDescription, setNewDescription] = useState('');

  // PDF upload (UploadThing) state
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfDescription, setPdfDescription] = useState('');
  const [pdfVisibility, setPdfVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [pdfVerified, setPdfVerified] = useState(true);
  const [pdfDragging, setPdfDragging] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<number | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('upload') === 'pdf') {
      setPdfOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('upload');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const uploadThingStatusQuery = useQuery({
    queryKey: ['admin', 'resources', 'uploadthing-status'],
    queryFn: () =>
      apiRequest<{ configured: boolean; maxFileSizeBytes: number }>(
        '/admin/resources/uploadthing-status',
      ),
    enabled: pdfOpen,
    staleTime: 60_000,
  });

  const query = useQuery({
    queryKey: ['admin', 'resources', search, type, visibility, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (type !== 'ALL') params.set('type', type);
      if (visibility !== 'ALL') params.set('visibility', visibility);
      return apiRequest<{
        items: AdminResourceRow[];
        pagination: { page: number; totalPages: number; total: number };
      }>(`/admin/resources?${params.toString()}`);
    },
  });

  const moderateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiRequest(`/admin/resources/${id}/moderation`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Resource updated' });
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Update failed', description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/admin/resources/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Resource removed' });
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
      queryClient.invalidateQueries({ queryKey: ['public-notes'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Delete failed', description: err.message }),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) =>
      apiRequest<{ deletedCount: number }>('/admin/resources/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
    onSuccess: (res) => {
      toast({
        variant: 'success',
        title: `Deleted ${res.deletedCount} resource${res.deletedCount === 1 ? '' : 's'}`,
      });
      setSelectedIds([]);
      setBulkDeleteOpen(false);
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['public-notes'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Bulk delete failed', description: err.message }),
  });

  const resetPdfModal = () => {
    setPdfFile(null);
    setPdfTitle('');
    setPdfDescription('');
    setPdfVisibility('PUBLIC');
    setPdfVerified(true);
    setPdfProgress(null);
    setPdfError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSelectPdf = (file: File | undefined) => {
    if (!file) return;
    setPdfError(null);
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('Only .pdf files are supported.');
      return;
    }
    if (file.size === 0) {
      setPdfError('The selected PDF file is empty.');
      return;
    }
    if (file.size > NOTE_PDF_MAX_FILE_SIZE_BYTES) {
      setPdfError(
        `PDF is too large. Maximum allowed size is ${Math.round(
          NOTE_PDF_MAX_FILE_SIZE_BYTES / (1024 * 1024),
        )} MB.`,
      );
      return;
    }
    setPdfFile(file);
    if (!pdfTitle.trim()) {
      setPdfTitle(file.name.replace(/\.pdf$/i, '').trim());
    }
  };

  const uploadPdfMutation = useMutation({
    mutationFn: async () => {
      if (!pdfFile) throw new Error('Select a PDF file first.');
      const formData = new FormData();
      formData.append('file', pdfFile);
      formData.append('title', pdfTitle.trim());
      formData.append('description', pdfDescription.trim());
      formData.append('visibility', pdfVisibility);
      formData.append('verified', String(pdfVerified));
      setPdfProgress(0);
      return uploadFormDataWithProgress('/admin/resources/upload-pdf', formData, (pct) =>
        setPdfProgress(pct),
      );
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'PDF uploaded to UploadThing',
        description:
          pdfVisibility === 'PUBLIC'
            ? 'Anyone can now download this PDF from the Notes tab.'
            : 'Saved as a private PDF resource.',
      });
      setPdfOpen(false);
      resetPdfModal();
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['public-notes'] });
    },
    onError: (err) => {
      setPdfProgress(null);
      const message = err instanceof Error ? err.message : 'PDF upload failed.';
      setPdfError(message);
      toast({ variant: 'error', title: 'Upload failed', description: message });
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/admin/resources', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          url: newUrl.trim() || null,
          type: newType,
          visibility: newVisibility,
          verified: newVerified,
          description: newDescription.trim(),
        }),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Public resource created' });
      setCreateOpen(false);
      setNewTitle('');
      setNewUrl('');
      setNewType('DOCUMENTATION');
      setNewVisibility('PUBLIC');
      setNewVerified(true);
      setNewDescription('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['public-notes'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Create failed', description: err.message }),
  });

  const items = query.data?.items || [];
  const pagination = query.data?.pagination;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A] sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search resource title, URL, or owner..."
            className="pl-9"
          />
        </div>
        <Select
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
          className="sm:w-44"
        >
          <option value="ALL">All Types</option>
          <option value="DOCUMENTATION">DOCUMENTATION</option>
          <option value="ARTICLE">ARTICLE</option>
          <option value="COURSE">COURSE</option>
          <option value="YOUTUBE">YOUTUBE</option>
          <option value="GITHUB">GITHUB</option>
          <option value="BOOK">BOOK</option>
          <option value="OTHER">OTHER</option>
        </Select>
        <Select
          value={visibility}
          onChange={(e) => {
            setVisibility(e.target.value);
            setPage(1);
          }}
          className="sm:w-40"
        >
          <option value="ALL">All Visibility</option>
          <option value="PUBLIC">PUBLIC</option>
          <option value="PRIVATE">PRIVATE</option>
        </Select>
        {selectedIds.length > 0 && (
          <Button
            type="button"
            variant="outline"
            className="border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-950/30"
            onClick={() => setBulkDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete Selected ({selectedIds.length})
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => setPdfOpen(true)}>
          <Upload className="h-4 w-4" />
          Upload PDF
        </Button>
        <Button type="button" variant="gradient" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Public Resource
        </Button>
      </div>

      <Card className="overflow-hidden border-slate-200 dark:border-slate-800">
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No resources found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all resources on page"
                        checked={items.length > 0 && items.every((r) => selectedIds.includes(r.id))}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? items.map((r) => r.id) : [])
                        }
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                    </th>
                    <th className="px-4 py-3">Resource</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-4 py-3">Moderation</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((res) => (
                    <tr key={res.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${res.title}`}
                          checked={selectedIds.includes(res.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, res.id]
                                : prev.filter((id) => id !== res.id),
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-semibold text-navy-900 dark:text-white">
                          <span>{res.title}</span>
                          {isPdfNoteUrl(res.url) && (
                            <Badge variant="red" className="px-1.5 py-0 text-[10px] uppercase">
                              PDF
                            </Badge>
                          )}
                        </div>
                        {(() => {
                          const safeUrl = getSafeUrl(res.url, true);
                          const isPdf = isPdfNoteUrl(safeUrl);
                          return safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              {...(isPdf ? { download: true } : {})}
                              className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                            >
                              {isPdf ? (
                                <>
                                  <Download className="h-3 w-3 shrink-0" />
                                  <span>Download PDF</span>
                                </>
                              ) : (
                                <>
                                  <span className="max-w-xs truncate">{safeUrl}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </>
                              )}
                            </a>
                          ) : null;
                        })()}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="slate">{res.type}</Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">@{res.user.username}</td>
                      <td className="px-4 py-3">
                        <Badge variant={res.visibility === 'PUBLIC' ? 'blue' : 'slate'}>
                          {res.visibility}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            res.moderationStatus === 'APPROVED'
                              ? 'green'
                              : res.moderationStatus === 'REJECTED'
                                ? 'red'
                                : 'slate'
                          }
                        >
                          {res.moderationStatus}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              moderateMutation.mutate({
                                id: res.id,
                                payload: {
                                  visibility: res.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC',
                                },
                              })
                            }
                            title={res.visibility === 'PUBLIC' ? 'Unpublish' : 'Publish'}
                          >
                            {res.visibility === 'PUBLIC' ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <Globe className="h-3.5 w-3.5 text-blue-600" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              moderateMutation.mutate({
                                id: res.id,
                                payload: {
                                  moderationStatus: 'APPROVED',
                                  visibility: 'PUBLIC',
                                  verified: true,
                                },
                              })
                            }
                            title="Approve"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              moderateMutation.mutate({
                                id: res.id,
                                payload: {
                                  moderationStatus: 'REJECTED',
                                  visibility: 'PRIVATE',
                                  verified: false,
                                },
                              })
                            }
                            title="Reject"
                          >
                            <XCircle className="h-3.5 w-3.5 text-amber-600" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteTarget(res)}
                            title="Delete resource"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} resources)
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {deleteTarget && (
        <AdminConfirmDialog
          open
          onClose={() => setDeleteTarget(null)}
          loading={deleteMutation.isPending}
          variant="danger"
          title={`Delete "${deleteTarget.title}"`}
          description="This permanently removes this resource record."
          confirmLabel="Delete Resource"
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        />
      )}

      {bulkDeleteOpen && (
        <AdminConfirmDialog
          open
          onClose={() => setBulkDeleteOpen(false)}
          loading={bulkDeleteMutation.isPending}
          variant="danger"
          title={`Delete ${selectedIds.length} selected resource${selectedIds.length === 1 ? '' : 's'}`}
          description="This permanently removes all selected resource records from the database."
          confirmLabel="Delete Selected"
          onConfirm={() => bulkDeleteMutation.mutate(selectedIds)}
        />
      )}

      <Dialog
        open={pdfOpen}
        onClose={() => {
          if (uploadPdfMutation.isPending) return;
          setPdfOpen(false);
          resetPdfModal();
        }}
        title="Upload PDF Note (UploadThing)"
        description="Upload a PDF to UploadThing so anyone can download it from the Notes tab."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pdfFile) {
              setPdfError('Please select a PDF file to upload.');
              return;
            }
            setPdfError(null);
            uploadPdfMutation.mutate();
          }}
        >
          {uploadThingStatusQuery.data && !uploadThingStatusQuery.data.configured && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <strong>UploadThing is not configured yet.</strong> Set{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5 font-mono dark:bg-amber-900/50">
                  UPLOADTHING_TOKEN
                </code>{' '}
                in your environment (or Cloudflare Worker secrets) and keep your UploadThing app ACL
                as <code className="font-mono">public-read</code>.
              </p>
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploadPdfMutation.isPending) setPdfDragging(true);
            }}
            onDragLeave={() => setPdfDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setPdfDragging(false);
              if (uploadPdfMutation.isPending) return;
              handleSelectPdf(e.dataTransfer.files?.[0]);
            }}
            className={cn(
              'rounded-2xl border-2 border-dashed p-5 text-center transition-colors',
              pdfDragging
                ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-[#11192C]',
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              disabled={uploadPdfMutation.isPending}
              onChange={(e) => handleSelectPdf(e.target.files?.[0])}
            />

            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <FileText className="h-5 w-5" />
            </div>

            {pdfFile ? (
              <div className="mt-2.5">
                <p className="truncate text-sm font-semibold text-navy-900 dark:text-slate-100">
                  {pdfFile.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {formatFileSize(pdfFile.size)} · Ready to upload
                </p>
              </div>
            ) : (
              <>
                <p className="mt-2.5 text-sm font-semibold text-navy-900 dark:text-slate-100">
                  Drag &amp; drop a PDF or click to browse
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  PDF only · Max {Math.round(NOTE_PDF_MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB ·
                  Served as a direct download
                </p>
              </>
            )}

            <div className="mt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadPdfMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                {pdfFile ? 'Change PDF' : 'Choose PDF'}
              </Button>
            </div>

            {pdfProgress !== null && (
              <div className="mx-auto mt-3 max-w-xs">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-150"
                    style={{ width: `${pdfProgress}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Uploading... {pdfProgress}%
                </p>
              </div>
            )}

            {pdfError && (
              <p className="mt-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                {pdfError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-pdf-title">Title</Label>
            <Input
              id="admin-pdf-title"
              value={pdfTitle}
              onChange={(e) => setPdfTitle(e.target.value)}
              placeholder="e.g. DSA Cheatsheet & Notes"
              disabled={uploadPdfMutation.isPending}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-pdf-visibility">Visibility</Label>
              <Select
                id="admin-pdf-visibility"
                value={pdfVisibility}
                onChange={(e) => setPdfVisibility(e.target.value as 'PUBLIC' | 'PRIVATE')}
                disabled={uploadPdfMutation.isPending}
              >
                <option value="PUBLIC">PUBLIC (Notes tab download)</option>
                <option value="PRIVATE">PRIVATE (Admin only)</option>
              </Select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={pdfVerified}
                  onChange={(e) => setPdfVerified(e.target.checked)}
                  disabled={uploadPdfMutation.isPending}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Verified note</span>
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-pdf-desc">Description (optional)</Label>
            <Textarea
              id="admin-pdf-desc"
              rows={2}
              value={pdfDescription}
              onChange={(e) => setPdfDescription(e.target.value)}
              placeholder="Short summary of what is inside this PDF..."
              disabled={uploadPdfMutation.isPending}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={uploadPdfMutation.isPending}
              onClick={() => {
                setPdfOpen(false);
                resetPdfModal();
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="gradient"
              loading={uploadPdfMutation.isPending}
              disabled={
                uploadPdfMutation.isPending ||
                !pdfFile ||
                uploadThingStatusQuery.data?.configured === false
              }
            >
              {uploadPdfMutation.isPending ? 'Uploading...' : 'Upload & Publish PDF'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Public Resource"
        description="Publish a curated, pre-approved resource directly to the public catalog."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newTitle.trim()) return;
            createMutation.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="admin-res-title">Title</Label>
            <Input
              id="admin-res-title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Designing Data-Intensive Applications"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-res-url">URL (optional)</Label>
            <Input
              id="admin-res-url"
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-res-type">Type</Label>
              <Select
                id="admin-res-type"
                value={newType}
                onChange={(e) => setNewType(e.target.value)}
              >
                <option value="DOCUMENTATION">DOCUMENTATION</option>
                <option value="ARTICLE">ARTICLE</option>
                <option value="COURSE">COURSE</option>
                <option value="YOUTUBE">YOUTUBE</option>
                <option value="GITHUB">GITHUB</option>
                <option value="BOOK">BOOK</option>
                <option value="OTHER">OTHER</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-res-visibility">Visibility</Label>
              <Select
                id="admin-res-visibility"
                value={newVisibility}
                onChange={(e) => setNewVisibility(e.target.value as 'PUBLIC' | 'PRIVATE')}
              >
                <option value="PUBLIC">PUBLIC</option>
                <option value="PRIVATE">PRIVATE</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-res-desc">Description</Label>
            <Textarea
              id="admin-res-desc"
              rows={3}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Concise summary of what learners will get from this resource..."
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={newVerified}
              onChange={(e) => setNewVerified(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Mark as verified resource</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Publishing...' : 'Publish Resource'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
