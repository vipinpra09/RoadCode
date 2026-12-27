import { useUploadSignal } from '../../hooks/useUploadSignal';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ATTACHMENT_ALLOWED_EXTENSIONS,
  ATTACHMENT_MAX_FILE_SIZE_BYTES,
  ATTACHMENT_MAX_PER_ROADMAP,
  type NoteItem,
  type RoadmapAttachmentItem,
} from '@roadcode/shared';
import {
  Eye,
  FileSpreadsheet,
  FileText,
  Loader2,
  Paperclip,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiRequest, uploadFormDataWithProgress } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { ConfirmDialog, Dialog } from '../ui/dialog';

const EMPTY_ATTACHMENTS: RoadmapAttachmentItem[] = [];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatUploadDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getFileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

export function RoadmapAttachmentsModal({
  open,
  onClose,
  roadmapId,
  roadmapTitle,
  isOwner,
  initialAttachments,
  onCountChange,
  onAttachmentsChange,
  onOpenFile,
}: {
  open: boolean;
  onClose: () => void;
  roadmapId: string;
  roadmapTitle: string;
  isOwner: boolean;
  initialAttachments?: RoadmapAttachmentItem[];
  onCountChange?: (count: number) => void;
  onAttachmentsChange?: (items: RoadmapAttachmentItem[]) => void;
  onOpenFile: (att: RoadmapAttachmentItem) => void;
}) {
  const uploadSignal = useUploadSignal();
  const { user } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sheetSearch, setSheetSearch] = useState('');
  const [pendingDelete, setPendingDelete] = useState<RoadmapAttachmentItem | null>(null);

  const isAuthenticated = Boolean(user);
  const basePath =
    isOwner || isAuthenticated
      ? `/roadmaps/${roadmapId}/attachments`
      : `/roadmaps/public/${roadmapId}/attachments`;
  const queryKey = ['roadmap-attachments', roadmapId, isOwner || isAuthenticated] as const;

  const attachmentsQuery = useQuery({
    queryKey,
    queryFn: () => apiRequest<RoadmapAttachmentItem[]>(basePath),
    enabled: open && Boolean(roadmapId),
    initialData: initialAttachments,
  });

  const studySheetsQuery = useQuery({
    queryKey: ['study-material', 'public', 'sheets'],
    queryFn: () => apiRequest<NoteItem[]>('/study-material/public?category=Sheets'),
    enabled: open,
    staleTime: 60_000,
  });

  const studySheets = useMemo(() => {
    const items = studySheetsQuery.data ?? [];
    const q = sheetSearch.trim().toLowerCase();
    return items
      .filter(
        (item) =>
          item.fileName.toLowerCase().endsWith('.xlsx') ||
          item.mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      )
      .filter((item) => {
        if (!q) return true;
        return `${item.title} ${item.fileName} ${item.description}`.toLowerCase().includes(q);
      })
      .map(
        (item): RoadmapAttachmentItem => ({
          id: item.id,
          roadmapId,
          fileName: item.title.toLowerCase().endsWith('.xlsx')
            ? item.title
            : item.fileName || `${item.title}.xlsx`,
          fileType: 'xlsx',
          mimeType:
            item.mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          sizeBytes: item.sizeBytes,
          fileUrl: item.fileUrl,
          storageType: 'object',
          createdAt: item.createdAt,
        }),
      );
  }, [roadmapId, sheetSearch, studySheetsQuery.data]);

  const attachments = useMemo(
    () => attachmentsQuery.data ?? initialAttachments ?? EMPTY_ATTACHMENTS,
    [attachmentsQuery.data, initialAttachments],
  );
  const limitReached = attachments.length >= ATTACHMENT_MAX_PER_ROADMAP;

  useEffect(() => {
    onCountChange?.(attachments.length);
    onAttachmentsChange?.(attachments);
  }, [attachments, onAttachmentsChange, onCountChange]);

  const syncRoadmapDetailCaches = (nextList: RoadmapAttachmentItem[]) => {
    queryClient.setQueryData(queryKey, nextList);
    queryClient.setQueryData<Record<string, unknown> | undefined>(
      ['roadmap', roadmapId],
      (prev) => (prev ? { ...prev, attachments: nextList } : prev),
    );
    queryClient.setQueryData<Record<string, unknown> | undefined>(
      ['public-roadmap-detail', roadmapId],
      (prev) => (prev ? { ...prev, attachments: nextList } : prev),
    );
  };

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      return uploadFormDataWithProgress<RoadmapAttachmentItem>(
        `/roadmaps/${roadmapId}/attachments`,
        formData,
        (pct) => setUploadProgress(pct),
        uploadSignal(),
      );
    },
    onSuccess: (created) => {
      setUploadProgress(null);
      setUploadError(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      const next = [created, ...attachments.filter((item) => item.id !== created.id)];
      syncRoadmapDetailCaches(next);
      toast({
        variant: 'success',
        title: 'File attached',
        description: `${created.fileName} is now attached to this flowchart.`,
      });
    },
    onError: (err) => {
      setUploadProgress(null);
      const message = err instanceof Error ? err.message : 'Failed to attach file.';
      setUploadError(message);
      toast({
        variant: 'error',
        title: 'Could not attach file',
        description: message,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (attachmentId: string) =>
      apiRequest<{ deleted: boolean }>(`/roadmaps/${roadmapId}/attachments/${attachmentId}`, {
        method: 'DELETE',
      }),
    onSuccess: (_data, attachmentId) => {
      const next = attachments.filter((item) => item.id !== attachmentId);
      syncRoadmapDetailCaches(next);
      setPendingDelete(null);
      toast({ variant: 'success', title: 'Attachment removed' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not remove attachment',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const handleSelectedFile = (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);

    if (limitReached) {
      setUploadError(
        `Maximum limit of ${ATTACHMENT_MAX_PER_ROADMAP} attachments per flowchart reached.`,
      );
      return;
    }

    const ext = getFileExtension(file.name);
    if (
      !ATTACHMENT_ALLOWED_EXTENSIONS.includes(
        ext as (typeof ATTACHMENT_ALLOWED_EXTENSIONS)[number],
      )
    ) {
      setUploadError('Sheets can be uploaded in .xlsx format only.');
      return;
    }

    if (file.size === 0) {
      setUploadError('The selected file is empty.');
      return;
    }

    if (file.size > ATTACHMENT_MAX_FILE_SIZE_BYTES) {
      setUploadError(
        `File is too large. Each attachment must be ${Math.round(
          ATTACHMENT_MAX_FILE_SIZE_BYTES / (1024 * 1024),
        )} MB or smaller.`,
      );
      return;
    }

    setUploadProgress(0);
    uploadMutation.mutate(file);
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="Attachments & Study Sheets"
        description={`${roadmapTitle} · Upload sheets in .xlsx format only (${attachments.length}/${ATTACHMENT_MAX_PER_ROADMAP})`}
        maxWidth="max-w-xl"
      >
        <div className="space-y-5">
          {isOwner && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!uploadMutation.isPending && !limitReached) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (uploadMutation.isPending || limitReached) return;
                handleSelectedFile(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                'rounded-2xl border-2 border-dashed p-5 text-center transition-colors',
                isDragging
                  ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                  : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-[#11192C]',
                limitReached && 'opacity-65',
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                disabled={uploadMutation.isPending || limitReached}
                onChange={(e) => handleSelectedFile(e.target.files?.[0])}
              />

              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-950/80 dark:text-blue-400">
                <Upload className="h-5 w-5" />
              </div>

              <p className="mt-2.5 text-sm font-semibold text-navy-900 dark:text-slate-100">
                Upload a sheet (.xlsx only)
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Drag and drop here or click to browse · Up to {ATTACHMENT_MAX_PER_ROADMAP} files,
                each up to {Math.round(ATTACHMENT_MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB
              </p>

              <div className="mt-3.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadMutation.isPending || limitReached}
                  loading={uploadMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  {limitReached ? 'Attachment limit reached' : 'Choose .xlsx Sheet'}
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
          )}

          {attachments.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/50 px-5 py-8 text-center dark:border-slate-800 dark:bg-[#0B1120]">
              <Paperclip className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                No attachments yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isOwner
                  ? 'Upload reference PDFs or Excel (.xlsx) sheets to keep them right with this flowchart.'
                  : 'The owner has not attached any PDF or Excel files to this flowchart yet.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {attachments.map((att) => {
                const isPdf = att.fileType === 'pdf';
                return (
                  <div
                    key={att.id}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-slate-300 dark:border-slate-700/80 dark:bg-[#11192C] dark:hover:border-slate-600 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                          isPdf
                            ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                            : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                        )}
                      >
                        {isPdf ? (
                          <FileText className="h-5 w-5" />
                        ) : (
                          <FileSpreadsheet className="h-5 w-5" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p
                          className="truncate text-sm font-semibold text-navy-900 dark:text-slate-100"
                          title={att.fileName}
                        >
                          {att.fileName}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <Badge
                            variant={isPdf ? 'red' : 'green'}
                            className="px-1.5 py-0 text-[10px] uppercase"
                          >
                            {isPdf ? 'PDF' : 'XLSX'}
                          </Badge>
                          <span>{formatFileSize(att.sizeBytes)}</span>
                          {att.createdAt && <span>· {formatUploadDate(att.createdAt)}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenFile(att)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>View</span>
                      </button>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => setPendingDelete(att)}
                          aria-label={`Delete ${att.fileName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-rose-900 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* All Study Material Excel Sheets */}
          <div className="space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                All Sheets (Study Material)
              </p>
              <Badge variant="green" className="text-[10px]">
                {studySheets.length} .xlsx
              </Badge>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={sheetSearch}
                onChange={(e) => setSheetSearch(e.target.value)}
                placeholder="Search sheets (Striver, NeetCode, Blind 75, SQL...)"
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            {studySheetsQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-6 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                Loading sheets…
              </div>
            ) : studySheetsQuery.isError ? (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300">
                Could not load Study Material sheets. Please try reopening this modal.
              </p>
            ) : studySheets.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-400">
                No matching .xlsx sheets found.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {studySheets.map((sheet) => (
                  <div
                    key={sheet.id}
                    className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3 transition hover:border-emerald-300 dark:border-slate-700/80 dark:bg-[#0B1120] dark:hover:border-emerald-500/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                        <FileSpreadsheet className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p
                          className="truncate text-sm font-semibold text-navy-900 dark:text-slate-100"
                          title={sheet.fileName}
                        >
                          {sheet.fileName}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <Badge variant="green" className="px-1.5 py-0 text-[10px] uppercase">
                            XLSX
                          </Badge>
                          {sheet.sizeBytes > 0 && <span>{formatFileSize(sheet.sizeBytes)}</span>}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenFile(sheet)}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>View Sheet</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id);
        }}
        title="Remove attachment?"
        message={`Are you sure you want to permanently remove "${pendingDelete?.fileName || 'this file'}" from this flowchart?`}
        confirmLabel="Remove"
        loading={deleteMutation.isPending}
      />
    </>
  );
}
