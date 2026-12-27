import path from 'node:path';
import { validateOfficeArchive } from '../utils/officeArchive.js';
import { AppError } from '../utils/errors.js';

export type SupportedDocumentType = 'pdf' | 'docx';

export interface ExtractedDocument {
  fileType: SupportedDocumentType;
  normalizedText: string;
  pageCount?: number;
  extractedCharCount: number;
  warnings: string[];
}

export const CHUNK_CHAR_LIMIT = 20_000;
export const MAX_CHUNKS = 6;
export const MAX_EXTRACTED_CHARS = CHUNK_CHAR_LIMIT * MAX_CHUNKS;
const MAX_PDF_PAGES = 100;

const PDF_MAGIC = Buffer.from('%PDF-');
const ZIP_LOCAL_HEADER = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export function detectValidatedDocumentType(
  buffer: Buffer,
  originalFilename: string,
): SupportedDocumentType {
  if (!buffer || buffer.length === 0) {
    throw new AppError('The uploaded file is empty.', 400, 'DOCUMENT_EMPTY');
  }

  const ext = path.extname(originalFilename || '').toLowerCase();
  const headerSlice = buffer.subarray(0, Math.min(buffer.length, 1024));

  const hasPdfMagic = headerSlice.indexOf(PDF_MAGIC) !== -1;
  const hasZipMagic = buffer.length >= 4 && buffer.subarray(0, 4).equals(ZIP_LOCAL_HEADER);

  if (ext === '.pdf') {
    if (!hasPdfMagic) {
      throw new AppError(
        'The uploaded .pdf file does not have a valid PDF signature or is corrupted.',
        400,
        'UNSUPPORTED_OR_CORRUPTED_FILE',
      );
    }
    return 'pdf';
  }

  if (ext === '.docx') {
    if (!hasZipMagic) {
      throw new AppError(
        'The uploaded .docx file does not have a valid Word document signature or is corrupted.',
        400,
        'UNSUPPORTED_OR_CORRUPTED_FILE',
      );
    }
    return 'docx';
  }

  throw new AppError(
    'Unsupported file format. Please upload a .pdf or .docx file.',
    400,
    'UNSUPPORTED_FILE_TYPE',
  );
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function convertDocxHtmlToStructuredText(html: string): string {
  if (!html || !html.trim()) return '';

  let working = html.replace(/\r\n/g, '\n');

  // Convert tables into readable pipe-delimited rows
  working = working.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_m, tableInner: string) => {
    const rows: string[] = [];
    const trMatches = tableInner.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
    for (const tr of trMatches) {
      const cells: string[] = [];
      const cellMatches = tr[1].matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi);
      for (const cell of cellMatches) {
        const text = stripTags(cell[1]);
        if (text) cells.push(text);
      }
      if (cells.length > 0) {
        rows.push(`| ${cells.join(' | ')} |`);
      }
    }
    return rows.length > 0 ? `\n${rows.join('\n')}\n` : '\n';
  });

  // Convert headings <h1>..<h6> to Markdown headings
  working = working.replace(
    /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi,
    (_m, level: string, inner: string) => {
      const text = stripTags(inner);
      return text ? `\n${'#'.repeat(Number(level))} ${text}\n` : '\n';
    },
  );

  // Preserve nested list depth while converting <ul>/<ol>/<li>
  const listStack: Array<{ ordered: boolean; count: number }> = [];
  working = working.replace(
    /<(\/?)(ul|ol|li)(?:\s[^>]*)?>/gi,
    (_m, closing: string, rawTag: string) => {
      const tag = rawTag.toLowerCase();
      if (tag === 'ul' || tag === 'ol') {
        if (closing) {
          listStack.pop();
          return '\n';
        }
        listStack.push({ ordered: tag === 'ol', count: 0 });
        return '\n';
      }
      // <li>
      if (closing) return '\n';
      const depth = Math.max(0, listStack.length - 1);
      const indent = '  '.repeat(depth);
      const current = listStack[listStack.length - 1];
      if (current && current.ordered) {
        current.count += 1;
        return `\n${indent}${current.count}. `;
      }
      return `\n${indent}- `;
    },
  );

  // Paragraphs and breaks
  working = working
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(working)
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractDocumentContent(
  buffer: Buffer,
  originalFilename: string,
): Promise<ExtractedDocument> {
  const fileType = detectValidatedDocumentType(buffer, originalFilename);
  const warnings: string[] = [];

  if (fileType === 'pdf') {
    let text: string;
    let pageCount: number;
    try {
      const { getDocumentProxy } = await import('unpdf');
      const deadline = AbortSignal.timeout(15_000);
      const pdf = await getDocumentProxy(new Uint8Array(buffer), {
        stopAtErrors: true,
        maxImageSize: 4_000_000,
      });
      try {
        pageCount = pdf.numPages;
        if (pageCount > MAX_PDF_PAGES) {
          throw new AppError(`PDF imports support up to ${MAX_PDF_PAGES} pages.`, 413, 'DOCUMENT_TOO_LARGE_FOR_PROCESSING');
        }
        const parts: string[] = [];
        let characters = 0;
        for (let i = 1; i <= pageCount; i++) {
          deadline.throwIfAborted();
          const page = await pdf.getPage(i);
          const reader = page.streamTextContent().getReader();
          const cancel = () => { void reader.cancel().catch(() => undefined); };
          deadline.addEventListener('abort', cancel, { once: true });
          try {
            for (;;) {
              deadline.throwIfAborted();
              const { value, done } = await reader.read();
              if (done) break;
              for (const item of value.items) {
                if (!('str' in item)) continue;
                const part = item.str + (item.hasEOL ? '\n' : ' ');
                characters += part.length;
                if (characters > MAX_EXTRACTED_CHARS) {
                  throw new AppError('The extracted PDF text exceeds the import limit.', 413, 'DOCUMENT_TOO_LARGE_FOR_PROCESSING');
                }
                parts.push(part);
              }
            }
            deadline.throwIfAborted();
            parts.push('\n');
            characters++;
          } finally {
            deadline.removeEventListener('abort', cancel);
            await reader.cancel().catch(() => undefined);
            reader.releaseLock();
            page.cleanup();
          }
        }
        text = parts.join('');
      } finally {
        await pdf.loadingTask.destroy();
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      if (err instanceof DOMException && err.name === 'TimeoutError') {
        throw new AppError('PDF extraction took too long. Split it into smaller documents.', 422, 'DOCUMENT_TIMEOUT');
      }
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('password') || msg.includes('encrypted')) {
        throw new AppError(
          'This PDF is password-protected or encrypted. Please upload an unlocked PDF.',
          400,
          'DOCUMENT_PASSWORD_PROTECTED',
        );
      }
      throw new AppError(
        'Could not read this PDF file. It may be corrupted or use an unsupported PDF encoding.',
        400,
        'DOCUMENT_CORRUPTED',
      );
    }

    const normalized = normalizeExtractedText(text);

    if (
      normalized.length === 0 ||
      (pageCount > 0 && normalized.length < Math.max(30, pageCount * 15))
    ) {
      throw new AppError(
        'This PDF appears to be scanned or image-based without selectable text. Roadcode cannot run OCR on scanned images yet—please convert it with OCR first or upload a text-based PDF/DOCX.',
        422,
        'DOCUMENT_NEEDS_OCR',
      );
    }

    if (normalized.length > MAX_EXTRACTED_CHARS) {
      throw new AppError(
        `This PDF contains ${normalized.length.toLocaleString()} characters, which exceeds the ${MAX_EXTRACTED_CHARS.toLocaleString()}-character import limit. Please split it into smaller roadmap documents.`,
        413,
        'DOCUMENT_TOO_LARGE_FOR_PROCESSING',
      );
    }

    return {
      fileType: 'pdf',
      normalizedText: normalized,
      pageCount,
      extractedCharCount: normalized.length,
      warnings,
    };
  }

  // DOCX extraction via mammoth HTML -> structured text
  const mammoth = await import('mammoth');
  let htmlResult: { value: string; messages: Array<{ type: string; message: string }> };
  try {
    await validateOfficeArchive(buffer, ['[Content_Types].xml', 'word/document.xml']);
    htmlResult = await mammoth.convertToHtml({ buffer }, {
      convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('password') || msg.includes('encrypted')) {
      throw new AppError(
        'This Word document is password-protected. Please remove the password and re-upload.',
        400,
        'DOCUMENT_PASSWORD_PROTECTED',
      );
    }
    throw new AppError(
      'Could not read this DOCX file. It may be corrupted or not a valid Word (.docx) document.',
      400,
      'DOCUMENT_CORRUPTED',
    );
  }

  const structuredText = convertDocxHtmlToStructuredText(htmlResult.value || '');
  const normalized = normalizeExtractedText(structuredText);

  if (normalized.length < 10) {
    throw new AppError(
      'The uploaded DOCX document is empty or contains no readable roadmap text.',
      400,
      'DOCUMENT_EMPTY',
    );
  }

  if (normalized.length > MAX_EXTRACTED_CHARS) {
    throw new AppError(
      `This DOCX document contains ${normalized.length.toLocaleString()} characters, which exceeds the ${MAX_EXTRACTED_CHARS.toLocaleString()}-character import limit. Please split it into smaller roadmap documents.`,
      413,
      'DOCUMENT_TOO_LARGE_FOR_PROCESSING',
    );
  }

  return {
    fileType: 'docx',
    normalizedText: normalized,
    extractedCharCount: normalized.length,
    warnings,
  };
}

export function chunkExtractedDocument(text: string, maxChars = CHUNK_CHAR_LIMIT): string[] {
  if (!Number.isSafeInteger(maxChars) || maxChars < 2) throw new RangeError('Invalid chunk size');
  if (text.length > maxChars * MAX_CHUNKS) {
    throw new AppError(
      `This document exceeds the maximum of ${MAX_CHUNKS} AI processing chunks. Split it into smaller documents.`,
      413,
      'DOCUMENT_TOO_LARGE_FOR_PROCESSING',
    );
  }

  const chunks: string[] = [];
  let offset = 0;
  while (text.length - offset > maxChars) {
    const hardEnd = offset + maxChars;
    const remainingChunks = MAX_CHUNKS - chunks.length - 1;
    const earliestEnd = Math.max(offset + Math.floor(maxChars * 0.75), text.length - remainingChunks * maxChars);
    const lineEnd = text.lastIndexOf('\n', hardEnd - 1) + 1;
    let end = lineEnd >= earliestEnd ? lineEnd : hardEnd;
    if (/^[\uDC00-\uDFFF]$/.test(text[end])) end--;
    chunks.push(text.slice(offset, end));
    offset = end;
  }
  chunks.push(text.slice(offset));
  if (chunks.length > MAX_CHUNKS) {
    throw new AppError('The document exceeds the import chunk limit.', 413, 'DOCUMENT_TOO_LARGE_FOR_PROCESSING');
  }
  return chunks;
}
