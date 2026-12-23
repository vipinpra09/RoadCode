import type { RoadmapAttachmentItem } from '@roadcode/shared';
import {
  AlertCircle,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  Play,
  Search,
  X,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { cn, getSafeUrl } from '../../lib/utils';
import { parseYouTubeUrl } from '../../lib/youtube';
import { Badge } from '../ui/badge';
import {
  columnIndexToLetters,
  parseXlsxWorkbook,
  type ParsedXlsxCell,
  type ParsedXlsxSheet,
} from './xlsxPreview';

const URL_IN_TEXT_RE = /https?:\/\/[^\s<>"']+/gi;

function splitUrlTrailingPunctuation(rawUrl: string): { url: string; trailing: string } {
  let url = rawUrl;
  let trailing = '';
  while (url.length > 0 && /[.,;:!?)]$/.test(url)) {
    const ch = url[url.length - 1];
    if (ch === ')') {
      const openCount = (url.match(/\(/g) || []).length;
      const closeCount = (url.match(/\)/g) || []).length;
      if (closeCount <= openCount) break;
    }
    trailing = ch + trailing;
    url = url.slice(0, -1);
  }
  return { url, trailing };
}

function renderCellContent(
  cell: ParsedXlsxCell,
  onOpenYouTube?: (url: string, title?: string) => void,
) {
  const safeHref = getSafeUrl(cell.href, false);
  if (safeHref) {
    const isRawUrlLabel = !cell.value || /^https?:\/\//i.test(cell.value.trim());
    if (onOpenYouTube && parseYouTubeUrl(safeHref)) {
      return (
        <button
          type="button"
          onClick={() => onOpenYouTube(safeHref, isRawUrlLabel ? undefined : cell.value)}
          title={`Play in built-in YouTube player: ${safeHref}`}
          className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25"
        >
          <Play className="h-2.5 w-2.5 shrink-0 fill-current" />
          <span className="truncate max-w-[160px]">{isRawUrlLabel ? 'Watch' : cell.value}</span>
        </button>
      );
    }
    return (
      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        title={safeHref}
        className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25"
      >
        <span className="truncate max-w-[160px]">{isRawUrlLabel ? 'Open' : cell.value}</span>
        <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-80" />
      </a>
    );
  }

  const text = cell.value;
  if (!text || (!text.includes('http://') && !text.includes('https://'))) {
    return text;
  }

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  URL_IN_TEXT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_IN_TEXT_RE.exec(text)) !== null) {
    const start = match.index;
    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start));
    }
    const { url, trailing } = splitUrlTrailingPunctuation(match[0]);
    const safeUrl = getSafeUrl(url, false);
    if (safeUrl) {
      if (onOpenYouTube && parseYouTubeUrl(safeUrl)) {
        parts.push(
          <button
            key={`${start}-${safeUrl}`}
            type="button"
            onClick={() => onOpenYouTube(safeUrl)}
            title={`Play in built-in YouTube player: ${safeUrl}`}
            className="inline-flex items-center gap-1 text-red-600 underline decoration-red-400/70 underline-offset-2 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
          >
            <Play className="h-3 w-3 shrink-0 fill-current" />
            <span>{url}</span>
          </button>,
        );
      } else {
        parts.push(
          <a
            key={`${start}-${safeUrl}`}
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={safeUrl}
            className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25"
          >
            <span>Open</span>
            <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-80" />
          </a>,
        );
      }
    } else {
      parts.push(url);
    }
    if (trailing) parts.push(trailing);
    lastIndex = start + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(bytes / 1024 >= 10 ? 0 : 1)} KB`;
}

export function RoadmapAttachmentViewerPanel({
  attachment,
  attachments,
  getDownloadUrl,
  onSelect,
  onClose,
  onOpenYouTube,
  embedded = false,
}: {
  attachment: RoadmapAttachmentItem;
  attachments: RoadmapAttachmentItem[];
  getDownloadUrl: (att: RoadmapAttachmentItem, inline?: boolean) => string;
  onSelect: (att: RoadmapAttachmentItem) => void;
  onClose: () => void;
  onOpenYouTube?: (url: string, title?: string) => void;
  embedded?: boolean;
}) {
  const isPdf = attachment.fileType === 'pdf';
  const [sheets, setSheets] = useState<ParsedXlsxSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [xlsxLoading, setXlsxLoading] = useState(false);
  const [xlsxError, setXlsxError] = useState<string | null>(null);
  const [rowFilter, setRowFilter] = useState('');

  useEffect(() => {
    if (isPdf) {
      setSheets([]);
      setXlsxError(null);
      setXlsxLoading(false);
      return;
    }

    let cancelled = false;
    setXlsxLoading(true);
    setXlsxError(null);
    setSheets([]);
    setActiveSheetIdx(0);

    const downloadUrl = getDownloadUrl(attachment, false);
    const isCrossOrigin = /^https?:\/\//i.test(downloadUrl) && !downloadUrl.startsWith(window.location.origin);

    fetch(downloadUrl, isCrossOrigin ? { credentials: 'omit' } : { credentials: 'include' })
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load spreadsheet (${res.status}).`);
        return res.arrayBuffer();
      })
      .then((buf) => parseXlsxWorkbook(buf))
      .then((parsed) => {
        if (!cancelled) setSheets(parsed);
      })
      .catch((err) => {
        if (!cancelled) {
          setXlsxError(err instanceof Error ? err.message : 'Could not preview this Excel file.');
        }
      })
      .finally(() => {
        if (!cancelled) setXlsxLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [attachment, getDownloadUrl, isPdf]);

  const activeSheet = sheets[activeSheetIdx];

  const visibleColIndices = useMemo(() => {
    if (!activeSheet) return [];
    const indices: number[] = [];
    for (let colIdx = 0; colIdx < activeSheet.colCount; colIdx += 1) {
      const hasContent = activeSheet.rows.some((row) => {
        const cell = row[colIdx];
        return Boolean(cell && (cell.value.trim() || cell.href));
      });
      if (hasContent) indices.push(colIdx);
    }
    return indices.length > 0
      ? indices
      : Array.from({ length: activeSheet.colCount }, (_, idx) => idx);
  }, [activeSheet]);

  const filteredRows = useMemo(() => {
    if (!activeSheet) return [];
    const q = rowFilter.trim().toLowerCase();
    return activeSheet.rows
      .map((row, idx) => ({ row, rowNumber: idx + 1 }))
      .filter(({ row }) => {
        if (!q) return true;
        return visibleColIndices.some((colIdx) => {
          const cell = row[colIdx];
          if (!cell) return false;
          return (
            cell.value.toLowerCase().includes(q) ||
            (cell.href ? cell.href.toLowerCase().includes(q) : false)
          );
        });
      });
  }, [activeSheet, rowFilter, visibleColIndices]);

  return (
    <aside
      aria-label={`Attachment preview: ${attachment.fileName}`}
      className={cn(
        'flex flex-col overflow-hidden bg-white dark:bg-[#0F172A]',
        embedded
          ? 'h-full min-h-0 flex-1'
          : 'h-[75vh] min-h-[480px] max-h-[820px] rounded-2xl border border-slate-200 shadow-soft dark:border-slate-800',
      )}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-3.5 py-3 dark:border-slate-800 dark:bg-[#0B1120]">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
              isPdf
                ? 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400'
                : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
            )}
          >
            {isPdf ? (
              <FileText className="h-4 w-4" />
            ) : (
              <FileSpreadsheet className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <p
              className="truncate text-xs font-bold text-navy-900 dark:text-slate-100"
              title={attachment.fileName}
            >
              {attachment.fileName}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
              <Badge
                variant={isPdf ? 'red' : 'green'}
                className="px-1.5 py-0 text-[9px] uppercase"
              >
                {isPdf ? 'PDF' : 'XLSX'}
              </Badge>
              <span>{formatBytes(attachment.sizeBytes)}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onClose}
            title="Close preview"
            aria-label="Close attachment preview"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-red-500/15 dark:hover:text-red-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Quick switcher when 2 files are attached */}
      {attachments.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-[#0F172A]">
          {attachments.map((item) => {
            const active = item.id === attachment.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item)}
                className={cn(
                  'inline-flex max-w-[200px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition',
                  active
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500/60 dark:bg-blue-500/15 dark:text-blue-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                )}
              >
                {item.fileType === 'pdf' ? (
                  <FileText className="h-3 w-3 shrink-0" />
                ) : (
                  <FileSpreadsheet className="h-3 w-3 shrink-0" />
                )}
                <span className="truncate">{item.fileName}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-hidden bg-slate-100/70 dark:bg-[#060A14]">
        {isPdf ? (
          <iframe
            key={attachment.id}
            src={getDownloadUrl(attachment, true)}
            title={attachment.fileName}
            className="h-full w-full border-0 bg-white"
          />
        ) : xlsxLoading ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Loading spreadsheet preview...</span>
          </div>
        ) : xlsxError ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertCircle className="h-6 w-6 text-red-500" />
            <div>
              <p className="text-sm font-semibold text-navy-900 dark:text-slate-100">
                Could not preview spreadsheet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{xlsxError}</p>
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-[#0F172A]">
              {sheets.length > 1 && (
                <div className="flex items-center gap-1 overflow-x-auto">
                  {sheets.map((sheet, idx) => (
                    <button
                      key={`${sheet.name}-${idx}`}
                      type="button"
                      onClick={() => setActiveSheetIdx(idx)}
                      className={cn(
                        'shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold transition',
                        idx === activeSheetIdx
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
                      )}
                    >
                      {sheet.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="relative flex-1 min-w-[160px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={rowFilter}
                  onChange={(e) => setRowFilter(e.target.value)}
                  placeholder="Filter problems or topics..."
                  className="h-7 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {!activeSheet || activeSheet.rows.length === 0 ? (
              <div className="flex h-full items-center justify-center p-6 text-xs text-slate-500 dark:text-slate-400">
                This sheet is empty.
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto bg-white dark:bg-[#0B1120]">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                    <tr>
                      <th className="sticky left-0 z-20 w-10 border-b border-r border-slate-200 bg-slate-100 px-2 py-1.5 text-center font-mono text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                        #
                      </th>
                      {visibleColIndices.map((colIdx) => (
                        <th
                          key={colIdx}
                          className="border-b border-r border-slate-200 px-3 py-1.5 text-left font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                        >
                          {columnIndexToLetters(colIdx)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map(({ row, rowNumber }) => (
                      <tr
                        key={rowNumber}
                        className="odd:bg-white even:bg-slate-50/60 dark:odd:bg-[#0B1120] dark:even:bg-slate-900/50"
                      >
                        <td className="sticky left-0 z-10 border-b border-r border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono text-[10px] text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500">
                          {rowNumber}
                        </td>
                        {visibleColIndices.map((colIdx) => {
                          const cell = row[colIdx] ?? { value: '' };
                          return (
                            <td
                              key={colIdx}
                              className="max-w-[260px] truncate border-b border-r border-slate-200 px-3 py-1.5 text-slate-700 dark:border-slate-800 dark:text-slate-200"
                              title={cell.href || cell.value}
                            >
                              {renderCellContent(cell, onOpenYouTube)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {activeSheet.truncated && (
                  <p className="border-t border-slate-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-slate-800 dark:bg-amber-950/40 dark:text-amber-300">
                    Preview truncated to the first 500 rows and 50 columns.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
