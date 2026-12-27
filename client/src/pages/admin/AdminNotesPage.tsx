import { useUploadSignal } from '../../hooks/useUploadSignal';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  inferNoteCategoryFromName,
  NOTE_CATEGORIES,
  NOTE_CATEGORY_LABELS,
  NOTE_PDF_MAX_FILE_SIZE_BYTES,
  type NoteItem,
} from '@roadcode/shared';
import {
  AlertTriangle,
  Download,
  Edit3,
  FileText,
  Globe,
  Lock,
  Search,
  Trash2,
  Upload,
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

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return 'PDF';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function AdminNotesPage() {
  const uploadSignal = useUploadSignal();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [visibility, setVisibility] = useState('ALL');
  const [page, setPage] = useState(1);

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<string>('General');
  const [newDescription, setNewDescription] = useState('');
  const [newVisibility, setNewVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Edit modal
  const [editTarget, setEditTarget] = useState<NoteItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<string>('General');
  const [editDescription, setEditDescription] = useState('');
  const [editVisibility, setEditVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PUBLIC');

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<NoteItem | null>(null);

  useEffect(() => {
    if (searchParams.get('upload') === 'pdf') {
      setUploadOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('upload');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const notesQuery = useQuery({
    queryKey: ['admin', 'notes', search, categoryFilter, visibility, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (visibility !== 'ALL') params.set('visibility', visibility);
      return apiRequest<{
        items: NoteItem[];
        pagination: { page: number; totalPages: number; total: number };
      }>(`/admin/notes?${params.toString()}`);
    },
  });

  const statusQuery = useQuery({
    queryKey: ['admin', 'notes', 'uploadthing-status'],
    queryFn: () =>
      apiRequest<{ configured: boolean; maxFileSizeBytes: number }>(
        '/admin/notes/uploadthing-status',
      ),
    enabled: uploadOpen,
    staleTime: 60_000,
  });

  const resetUploadModal = () => {
    setPdfFile(null);
    setNewTitle('');
    setNewCategory('General');
    setNewDescription('');
    setNewVisibility('PUBLIC');
    setUploadProgress(null);
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSelectPdf = (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setUploadError('Only .pdf files are supported.');
      return;
    }
    if (file.size === 0) {
      setUploadError('The selected PDF file is empty.');
      return;
    }
    if (file.size > NOTE_PDF_MAX_FILE_SIZE_BYTES) {
      setUploadError(
        `PDF is too large. Maximum allowed size is ${Math.round(
          NOTE_PDF_MAX_FILE_SIZE_BYTES / (1024 * 1024),
        )} MB.`,
      );
      return;
    }
    setPdfFile(file);
    if (!newTitle.trim()) {
      setNewTitle(file.name.replace(/\.pdf$/i, '').trim());
    }
    if (newCategory === 'General') {
      setNewCategory(inferNoteCategoryFromName(file.name));
    }
  };

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!pdfFile) throw new Error('Select a PDF file first.');
      const formData = new FormData();
      formData.append('file', pdfFile);
      formData.append('title', newTitle.trim());
      formData.append('category', newCategory.trim() || 'General');
      formData.append('description', newDescription.trim());
      formData.append('visibility', newVisibility);
      setUploadProgress(0);
      return uploadFormDataWithProgress<NoteItem>('/admin/notes/upload', formData, (pct) =>
        setUploadProgress(pct),
        uploadSignal(),
      );
    },
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'PDF note uploaded',
        description:
          newVisibility === 'PUBLIC'
            ? 'Anyone can now download it from the Notes tab.'
            : 'Saved as a private note (hidden from learners).',
      });
      setUploadOpen(false);
      resetUploadModal();
      queryClient.invalidateQueries({ queryKey: ['admin', 'notes'] });
      queryClient.invalidateQueries({ queryKey: ['public-notes'] });
    },
    onError: (err) => {
      setUploadProgress(null);
      const message = err instanceof Error ? err.message : 'PDF upload failed.';
      setUploadError(message);
      toast({ variant: 'error', title: 'Upload failed', description: message });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        title?: string;
        category?: string;
        description?: string;
        visibility?: 'PUBLIC' | 'PRIVATE';
      };
    }) =>
      apiRequest<NoteItem>(`/admin/notes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Note updated' });
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'notes'] });
      queryClient.invalidateQueries({ queryKey: ['public-notes'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Update failed', description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/admin/notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Note deleted' });
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'notes'] });
      queryClient.invalidateQueries({ queryKey: ['public-notes'] });
    },
    onError: (err) =>
      toast({ variant: 'error', title: 'Delete failed', description: err.message }),
  });

  const items = notesQuery.data?.items || [];
  const pagination = notesQuery.data?.pagination;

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
            placeholder="Search note title, filename, or owner..."
            className="pl-9"
          />
        </div>
        <Select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="sm:w-44"
          aria-label="Filter notes by subject"
        >
          <option value="ALL">All Subjects</option>
          {NOTE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat} — {NOTE_CATEGORY_LABELS[cat] || cat}
            </option>
          ))}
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
        <Button type="button" variant="gradient" onClick={() => setUploadOpen(true)}>
          <Upload className="h-4 w-4" />
          Upload PDF Note
        </Button>
      </div>

      <Card className="overflow-hidden border-slate-200 dark:border-slate-800">
        <CardContent className="p-0">
          {notesQuery.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No PDF notes uploaded yet. Click <strong>Upload PDF Note</strong> to publish notes to
              the Notes tab.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
                  <tr>
                    <th className="px-4 py-3">Note</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Size</th>
                    <th className="px-4 py-3">Downloads</th>
                    <th className="px-4 py-3">Uploaded By</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((note) => {
                    const safeUrl = getSafeUrl(note.fileUrl, true);
                    return (
                      <tr key={note.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 font-semibold text-navy-900 dark:text-white">
                            <span>{note.title}</span>
                            <Badge variant="red" className="px-1.5 py-0 text-[10px] uppercase">
                              PDF
                            </Badge>
                          </div>
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              download={note.fileName}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                            >
                              <Download className="h-3 w-3 shrink-0" />
                              <span className="max-w-xs truncate">{note.fileName}</span>
                            </a>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="blue"
                            title={NOTE_CATEGORY_LABELS[note.category] || note.category}
                          >
                            {note.category || 'General'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {formatFileSize(note.sizeBytes)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            <Download className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                            {(note.downloadCount ?? 0).toLocaleString()}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          @{note.ownerUsername || 'admin'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={note.visibility === 'PUBLIC' ? 'blue' : 'slate'}>
                            {note.visibility}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {formatDate(note.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                updateMutation.mutate({
                                  id: note.id,
                                  payload: {
                                    visibility: note.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC',
                                  },
                                })
                              }
                              title={note.visibility === 'PUBLIC' ? 'Make Private' : 'Publish'}
                            >
                              {note.visibility === 'PUBLIC' ? (
                                <Lock className="h-3.5 w-3.5" />
                              ) : (
                                <Globe className="h-3.5 w-3.5 text-blue-600" />
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditTarget(note);
                                setEditTitle(note.title);
                                setEditCategory(note.category || 'General');
                                setEditDescription(note.description);
                                setEditVisibility(note.visibility);
                              }}
                              title="Edit note"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(note)}
                              title="Delete note"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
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

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} notes)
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

      <Dialog
        open={uploadOpen}
        onClose={() => {
          if (uploadMutation.isPending) return;
          setUploadOpen(false);
          resetUploadModal();
        }}
        title="Upload PDF Note"
        description="Files uploaded here are stored in UploadThing and shown in the Notes tab — not in Resources."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pdfFile) {
              setUploadError('Please select a PDF file to upload.');
              return;
            }
            setUploadError(null);
            uploadMutation.mutate();
          }}
        >
          {statusQuery.data && !statusQuery.data.configured && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <strong>UploadThing is not configured yet.</strong> Set{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5 font-mono dark:bg-amber-900/50">
                  UPLOADTHING_TOKEN
                </code>{' '}
                in your environment or Cloudflare Worker secrets.
              </p>
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploadMutation.isPending) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (uploadMutation.isPending) return;
              handleSelectPdf(e.dataTransfer.files?.[0]);
            }}
            className={cn(
              'rounded-2xl border-2 border-dashed p-5 text-center transition-colors',
              isDragging
                ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-[#11192C]',
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              disabled={uploadMutation.isPending}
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
                disabled={uploadMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                {pdfFile ? 'Change PDF' : 'Choose PDF'}
              </Button>
            </div>

            {uploadProgress !== null && (
              <div className="mx-auto mt-3 max-w-xs">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Uploading... {uploadProgress}%
                </p>
              </div>
            )}

            {uploadError && (
              <p className="mt-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                {uploadError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-note-title">Title</Label>
            <Input
              id="admin-note-title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. COA Handwritten Notes"
              disabled={uploadMutation.isPending}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-note-category">Subject</Label>
              <Select
                id="admin-note-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                disabled={uploadMutation.isPending}
              >
                {NOTE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat} — {NOTE_CATEGORY_LABELS[cat] || cat}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-note-visibility">Visibility</Label>
              <Select
                id="admin-note-visibility"
                value={newVisibility}
                onChange={(e) => setNewVisibility(e.target.value as 'PUBLIC' | 'PRIVATE')}
                disabled={uploadMutation.isPending}
              >
                <option value="PUBLIC">PUBLIC (Notes tab download)</option>
                <option value="PRIVATE">PRIVATE (Admin only)</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-note-desc">Description (optional)</Label>
            <Textarea
              id="admin-note-desc"
              rows={2}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Short summary of what is inside this PDF..."
              disabled={uploadMutation.isPending}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={uploadMutation.isPending}
              onClick={() => {
                setUploadOpen(false);
                resetUploadModal();
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="gradient"
              loading={uploadMutation.isPending}
              disabled={
                uploadMutation.isPending ||
                !pdfFile ||
                statusQuery.data?.configured === false
              }
            >
              {uploadMutation.isPending ? 'Uploading...' : 'Upload & Publish Note'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit Note"
        description="Update title, description, or visibility."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editTarget || !editTitle.trim()) return;
            updateMutation.mutate({
              id: editTarget.id,
              payload: {
                title: editTitle.trim(),
                category: editCategory.trim() || 'General',
                description: editDescription.trim(),
                visibility: editVisibility,
              },
            });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="edit-note-title">Title</Label>
            <Input
              id="edit-note-title"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-note-category">Subject</Label>
              <Select
                id="edit-note-category"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
              >
                {NOTE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat} — {NOTE_CATEGORY_LABELS[cat] || cat}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-note-visibility">Visibility</Label>
              <Select
                id="edit-note-visibility"
                value={editVisibility}
                onChange={(e) => setEditVisibility(e.target.value as 'PUBLIC' | 'PRIVATE')}
              >
                <option value="PUBLIC">PUBLIC</option>
                <option value="PRIVATE">PRIVATE</option>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-note-desc">Description</Label>
            <Textarea
              id="edit-note-desc"
              rows={3}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="gradient" loading={updateMutation.isPending}>
              Save Changes
            </Button>
          </div>
        </form>
      </Dialog>

      {deleteTarget && (
        <AdminConfirmDialog
          open
          onClose={() => setDeleteTarget(null)}
          loading={deleteMutation.isPending}
          variant="danger"
          title={`Delete "${deleteTarget.title}"`}
          description="This permanently removes this note from the Notes section and deletes its PDF from UploadThing."
          confirmLabel="Delete Note"
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        />
      )}
    </div>
  );
}
