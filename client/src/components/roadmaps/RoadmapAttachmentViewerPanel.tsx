import type { RoadmapAttachmentItem } from '@roadcode/shared';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  X,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';
import { cn, getSafeUrl } from '../../lib/utils';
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

function renderCellContent(cell: ParsedXlsxCell) {
  const safeHref = getSafeUrl(cell.href, false);
  if (safeHref) {
    return (
      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        title={safeHref}
        className="inline-flex max-w-full items-center gap-1 text-blue-600 underline decoration-blue-400/70 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
      >
        <span className="truncate">{cell.value || safeHref}</span>
        <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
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
      parts.push(
        <a
          key={`${start}-${safeUrl}`}
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={safeUrl}
          className="inline-flex items-center gap-1 text-blue-600 underline decoration-blue-400/70 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
        >
          <span>{url}</span>
          <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
        </a>,
      );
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
}: {
  attachment: RoadmapAttachmentItem;
  attachments: RoadmapAttachmentItem[];
  getDownloadUrl: (att: RoadmapAttachmentItem, inline?: boolean) => string;
  onSelect: (att: RoadmapAttachmentItem) => void;
  onClose: () => void;
}) {
  const isPdf = attachment.fileType === 'pdf';
  const [sheets, setSheets] = useState<ParsedXlsxSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [xlsxLoading, setXlsxLoading] = useState(false);
  const [xlsxError, setXlsxError] = useState<string | null>(null);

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

    fetch(getDownloadUrl(attachment, false), { credentials: 'include' })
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

  return (
    <aside
      aria-label={`Attachment preview: ${attachment.fileName}`}
      className="flex h-[75vh] min-h-[480px] max-h-[820px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]"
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
          {isPdf && (
            <a
              href={getDownloadUrl(attachment, true)}
              target="_blank"
              rel="noopener noreferrer"
              title="Open in new tab"
              aria-label="Open PDF in new tab"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-navy-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <a
            href={getDownloadUrl(attachment, false)}
            download={attachment.fileName}
            title="Download file"
            aria-label={`Download ${attachment.fileName}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-navy-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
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
            <a
              href={getDownloadUrl(attachment, false)}
              download={attachment.fileName}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download XLSX</span>
            </a>
          </div>
        ) : (
          <div className="flex h-full flex-col">
            {sheets.length > 1 && (
              <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-[#0F172A]">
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

            {!activeSheet || activeSheet.rows.length === 0 ? (
              <div className="flex h-full items-center justify-center p-6 text-xs text-slate-500 dark:text-slate-400">
                This sheet is empty.
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto bg-white dark:bg-[#0B1120]">
                <table className="w-max min-w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                    <tr>
                      <th className="sticky left-0 z-20 w-10 border-b border-r border-slate-200 bg-slate-100 px-2 py-1.5 text-center font-mono text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                        #
                      </th>
                      {Array.from({ length: activeSheet.colCount }).map((_, colIdx) => (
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
                    {activeSheet.rows.map((row, rowIdx) => (
                      <tr
                        key={rowIdx}
                        className="odd:bg-white even:bg-slate-50/60 dark:odd:bg-[#0B1120] dark:even:bg-slate-900/50"
                      >
                        <td className="sticky left-0 z-10 border-b border-r border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono text-[10px] text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500">
                          {rowIdx + 1}
                        </td>
                        {row.map((cell, colIdx) => (
                          <td
                            key={colIdx}
                            className="max-w-[260px] truncate border-b border-r border-slate-200 px-3 py-1.5 text-slate-700 dark:border-slate-800 dark:text-slate-200"
                            title={cell.href || cell.value}
                          >
                            {renderCellContent(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {activeSheet.truncated && (
                  <p className="border-t border-slate-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-slate-800 dark:bg-amber-950/40 dark:text-amber-300">
                    Preview truncated to the first 500 rows and 50 columns. Download to view all data.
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
