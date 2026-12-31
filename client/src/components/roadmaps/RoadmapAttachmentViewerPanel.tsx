import type { RoadmapAttachmentItem } from '@roadcode/shared';
import {
  AlertCircle,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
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
          className="inline-flex items-center gap-1 rounded-full border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--rc-danger-text)] transition hover:opacity-90"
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
        className="inline-flex items-center gap-1 rounded-full border border-[var(--rc-border)] bg-[var(--rc-wash)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--rc-primary)] transition hover:border-[var(--rc-primary)]"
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
            className="inline-flex items-center gap-1 text-[var(--rc-danger-text)] underline underline-offset-2 hover:opacity-80"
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
            className="inline-flex items-center gap-1 rounded-full border border-[var(--rc-border)] bg-[var(--rc-wash)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--rc-primary)] transition hover:border-[var(--rc-primary)]"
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
  isMaximized = false,
  onToggleMaximize,
  showCloseButton = true,
  headerActions,
}: {
  attachment: RoadmapAttachmentItem;
  attachments: RoadmapAttachmentItem[];
  getDownloadUrl: (att: RoadmapAttachmentItem, inline?: boolean) => string;
  onSelect: (att: RoadmapAttachmentItem) => void;
  onClose: () => void;
  onOpenYouTube?: (url: string, title?: string) => void;
  embedded?: boolean;
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
  showCloseButton?: boolean;
  headerActions?: React.ReactNode;
}) {
  const { user } = useAuth();
  const isPdf = attachment.fileType === 'pdf';
  const [sheets, setSheets] = useState<ParsedXlsxSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [xlsxLoading, setXlsxLoading] = useState(false);
  const [xlsxError, setXlsxError] = useState<string | null>(null);
  const [rowFilter, setRowFilter] = useState('');
  const [zoomPct, setZoomPct] = useState(100);

  useEffect(() => {
    setRowFilter('');
  }, [attachment.id]);

  const adjustZoom = (delta: number) => {
    setZoomPct((prev) => Math.min(160, Math.max(70, prev + delta)));
  };

  const pdfInlineUrl = useMemo(() => {
    const base = getDownloadUrl(attachment, true);
    if (!isPdf || zoomPct === 100) return base;
    return base.includes('#') ? base : `${base}#zoom=${zoomPct}`;
  }, [attachment, getDownloadUrl, isPdf, zoomPct]);

  useEffect(() => {
    if (!user || isPdf) {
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
    let isCrossOrigin = true;
    try {
      isCrossOrigin = new URL(downloadUrl, window.location.href).origin !== window.location.origin;
    } catch {
      // Invalid URLs must not receive credentials.
    }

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
  }, [attachment, getDownloadUrl, isPdf, user]);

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
        'flex flex-col overflow-hidden bg-[var(--rc-surface)]',
        embedded
          ? 'h-full min-h-0 flex-1'
          : 'h-[75vh] min-h-[480px] max-h-[820px] rounded-xl border border-[var(--rc-border)] shadow-soft',
      )}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
              isPdf
                ? 'bg-[var(--rc-danger-bg)] text-[var(--rc-danger-text)]'
                : 'bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]',
            )}
          >
            {isPdf ? (
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p
              className="truncate text-xs font-semibold text-[var(--rc-text)]"
              title={attachment.fileName}
            >
              {attachment.fileName}
            </p>
            <div className="flex items-center gap-1.5 text-[10px] text-[var(--rc-text-secondary)]">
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
          {user && (
            <div
              role="group"
              aria-label="Document zoom controls"
              className="hidden items-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] p-0.5 sm:flex"
            >
              <button
                type="button"
                onClick={() => adjustZoom(-15)}
                disabled={zoomPct <= 70}
                aria-label="Zoom out"
                title="Zoom out"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--rc-text-secondary)] transition hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] disabled:opacity-35"
              >
                <ZoomOut className="h-3 w-3" aria-hidden="true" />
              </button>
              <span className="min-w-[2.5rem] text-center font-mono text-[10px] font-medium tabular-nums text-[var(--rc-text)]">
                {zoomPct}%
              </span>
              <button
                type="button"
                onClick={() => adjustZoom(15)}
                disabled={zoomPct >= 160}
                aria-label="Zoom in"
                title="Zoom in"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--rc-text-secondary)] transition hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] disabled:opacity-35"
              >
                <ZoomIn className="h-3 w-3" aria-hidden="true" />
              </button>
              {zoomPct !== 100 && (
                <button
                  type="button"
                  onClick={() => setZoomPct(100)}
                  aria-label="Reset zoom"
                  title="Reset zoom"
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-[var(--rc-text-secondary)] transition hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          {user && isPdf && (
            <a
              href={getDownloadUrl(attachment, true)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open PDF in new tab"
              title="Open PDF in new tab"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] transition hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
          {headerActions}
          {onToggleMaximize && (
            <button
              type="button"
              onClick={onToggleMaximize}
              title={isMaximized ? 'Exit full view' : 'Expand document viewer'}
              aria-label={isMaximized ? 'Restore document viewer' : 'Maximize document viewer'}
              aria-pressed={isMaximized}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2 text-[11px] font-medium text-[var(--rc-text)] transition hover:bg-[var(--rc-wash)]"
            >
              {isMaximized ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Restore</span>
                </>
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              title="Close preview"
              aria-label="Close attachment preview"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)] transition hover:border-[var(--rc-danger-border)] hover:bg-[var(--rc-danger-bg)] hover:text-[var(--rc-danger-text)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Quick switcher when 2 files are attached */}
      {attachments.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-2">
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
                    ? 'border-[var(--rc-primary)] bg-[var(--rc-wash)] text-[var(--rc-primary)]'
                    : 'border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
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
      <div className="min-h-0 flex-1 overflow-hidden bg-[var(--rc-bg-secondary)]">
        {!user ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--rc-border)] bg-[var(--rc-wash)] text-[var(--rc-primary)]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-[var(--rc-text)]">
                Sign in to view or download this resource
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--rc-text-secondary)]">
                Create a free RoadCode account or sign in to open attached PDFs and Excel sheets.
              </p>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--rc-button)] px-4 py-2 text-xs font-semibold text-[var(--rc-button-text)] transition hover:bg-[var(--rc-button-hover)]"
            >
              <Lock className="h-3.5 w-3.5" />
              Sign in to Continue
            </Link>
          </div>
        ) : isPdf ? (
          <iframe
            key={`${attachment.id}-${zoomPct}`}
            src={pdfInlineUrl}
            title={attachment.fileName}
            className="h-full w-full border-0 bg-[#fffdf8]"
          />
        ) : xlsxLoading ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-[var(--rc-text-secondary)]">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--rc-primary)]" />
            <span>Loading spreadsheet preview...</span>
          </div>
        ) : xlsxError ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertCircle className="h-6 w-6 text-[var(--rc-error)]" />
            <div>
              <p className="text-sm font-semibold text-[var(--rc-text)]">
                Could not preview spreadsheet
              </p>
              <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">{xlsxError}</p>
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 py-2">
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
                          ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                          : 'text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                      )}
                    >
                      {sheet.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="relative flex-1 min-w-[160px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--rc-text-secondary)]" />
                <input
                  type="search"
                  value={rowFilter}
                  onChange={(e) => setRowFilter(e.target.value)}
                  placeholder="Filter problems or topics..."
                  className="h-7 w-full rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] pl-8 pr-2.5 text-xs text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] outline-none focus:border-[var(--rc-primary)] focus:bg-[var(--rc-surface)]"
                />
              </div>
            </div>

            {!activeSheet || activeSheet.rows.length === 0 ? (
              <div className="flex h-full items-center justify-center p-6 text-xs text-[var(--rc-text-secondary)]">
                This sheet is empty.
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto overscroll-contain bg-[var(--rc-surface)]">
                {!isMaximized && onToggleMaximize && visibleColIndices.length > 3 && (
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--rc-border)] bg-[var(--rc-wash)] px-3 py-1.5 text-[11px] text-[var(--rc-primary)]">
                    <span className="truncate">Scroll sideways to see all columns</span>
                    <button
                      type="button"
                      onClick={onToggleMaximize}
                      className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-80"
                    >
                      Expand table
                    </button>
                  </div>
                )}
                <table
                  style={{ fontSize: `${(12 * zoomPct) / 100}px` }}
                  className="w-max min-w-full border-collapse leading-snug"
                >
                  <thead className="sticky top-0 z-10 bg-[var(--rc-bg-secondary)]">
                    <tr>
                      <th className="sticky left-0 z-20 w-9 border-b border-r border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2 py-1.5 text-center font-mono text-[10px] font-semibold text-[var(--rc-text-secondary)]">
                        #
                      </th>
                      {visibleColIndices.map((colIdx) => (
                        <th
                          key={colIdx}
                          className="border-b border-r border-[var(--rc-border)] px-3 py-1.5 text-left font-mono text-[10px] font-semibold text-[var(--rc-text-secondary)]"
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
                        className="odd:bg-[var(--rc-surface)] even:bg-[var(--rc-bg-secondary)]"
                      >
                        <td className="sticky left-0 z-10 border-b border-r border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2 py-1.5 text-center font-mono text-[10px] text-[var(--rc-text-secondary)]">
                          {rowNumber}
                        </td>
                        {visibleColIndices.map((colIdx) => {
                          const cell = row[colIdx] ?? { value: '' };
                          return (
                            <td
                              key={colIdx}
                              className={cn(
                                'border-b border-r border-[var(--rc-border)] px-3 py-2 text-[var(--rc-text)] align-top',
                                isMaximized ? 'max-w-[360px] whitespace-normal break-words' : 'max-w-[240px] whitespace-normal break-words min-w-[110px]',
                              )}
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
                  <p className="border-t border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] px-3 py-2 text-[11px] text-[var(--rc-warning-text)]">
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
