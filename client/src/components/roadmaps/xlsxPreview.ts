import crc32 from 'crc-32';
import { getSafeUrl } from '../../lib/utils';

export interface ParsedXlsxCell {
  value: string;
  href?: string;
}

export interface ParsedXlsxSheet {
  name: string;
  rows: ParsedXlsxCell[][];
  colCount: number;
  truncated: boolean;
}

interface ZipEntry {
  compressionMethod: number;
  compressedSize: number;
  checksum: number;
  directoryOffset: number;
  name: string;
  uncompressedSize: number;
  localHeaderOffset: number;
}

const EOCD_SIG = 0x06054b50;
const CD_HEADER_SIG = 0x02014b50;
const LOCAL_HEADER_SIG = 0x04034b50;
const MAX_ENTRY_BYTES = 5 * 1024 * 1024; // zip-bomb protection
const MAX_PREVIEW_ROWS = 500;
const MAX_PREVIEW_COLS = 50;
const HYPERLINK_FORMULA_RE = /^\s*HYPERLINK\s*\(\s*"([^"]+)"(?:\s*[,;]\s*"([^"]*)")?\s*\)\s*$/i;
const OOXML_REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const textDecoder = new TextDecoder('utf-8');

function findZipEntries(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minEocdOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;

  for (let i = bytes.length - 22; i >= minEocdOffset; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIG && i + 22 + view.getUint16(i + 20, true) === bytes.length) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Invalid XLSX archive (missing ZIP directory).');
  }

  const cdCount = view.getUint16(eocdOffset + 10, true);
  const directoryOffset = view.getUint32(eocdOffset + 16, true);
  const directorySize = view.getUint32(eocdOffset + 12, true);
  if (directoryOffset + directorySize !== eocdOffset || cdCount > 512 ||
      view.getUint16(eocdOffset + 4, true) || view.getUint16(eocdOffset + 6, true) ||
      cdCount !== view.getUint16(eocdOffset + 8, true)) {
    throw new Error('Invalid or unsupported XLSX archive directory.');
  }
  let offset = directoryOffset;
  const entries = new Map<string, ZipEntry>();

  for (let i = 0; i < cdCount; i += 1) {
    if (offset + 46 > eocdOffset || view.getUint32(offset, true) !== CD_HEADER_SIG) {
      throw new Error('Truncated XLSX archive directory.');
    }
    const compressionMethod = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const fileNameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);

    const nextOffset = offset + 46 + fileNameLength + extraLength + commentLength;
    if (nextOffset > eocdOffset || (view.getUint16(offset + 8, true) & 1)) {
      throw new Error('Invalid or encrypted XLSX entry.');
    }
    const nameBytes = bytes.subarray(offset + 46, offset + 46 + fileNameLength);
    const name = textDecoder.decode(nameBytes).replace(/^\/+/, '');
    if (entries.has(name)) throw new Error('Duplicate XLSX entry.');
    entries.set(name, {
      name,
      directoryOffset,
      checksum: view.getUint32(offset + 16, true),
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });

    offset = nextOffset;
  }

  if (offset !== eocdOffset) throw new Error('Invalid XLSX directory size.');
  return entries;
}

async function readZipEntryText(bytes: Uint8Array, entry: ZipEntry): Promise<string> {
  if (entry.uncompressedSize > MAX_ENTRY_BYTES) {
    throw new Error('Worksheet XML is too large to preview safely.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const localOffset = entry.localHeaderOffset;
  if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== LOCAL_HEADER_SIG) {
    throw new Error('Corrupted XLSX entry header.');
  }

  const fileNameLen = view.getUint16(localOffset + 26, true);
  const extraLen = view.getUint16(localOffset + 28, true);
  const dataStart = localOffset + 30 + fileNameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > entry.directoryOffset ||
      view.getUint16(localOffset + 8, true) !== entry.compressionMethod ||
      textDecoder.decode(bytes.subarray(localOffset + 30, localOffset + 30 + fileNameLen)) !== entry.name) {
    throw new Error('Truncated XLSX entry data.');
  }

  const compressedSlice = bytes.subarray(dataStart, dataEnd);

  if (entry.compressionMethod !== 0 && entry.compressionMethod !== 8) {
    throw new Error(`Unsupported compression method (${entry.compressionMethod}) in XLSX file.`);
  }

  const output = new Uint8Array(entry.uncompressedSize);
  let size = 0;
  const append = (chunk: Uint8Array) => {
    if (size + chunk.length > output.length) throw new Error('Decompressed worksheet exceeds its allowed size.');
    output.set(chunk, size);
    size += chunk.length;
  };

  if (entry.compressionMethod === 0) {
    append(compressedSlice);
  } else {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Your browser does not support inline XLSX decompression.');
    }
    const reader = new Blob([compressedSlice.slice().buffer]).stream()
      .pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        append(value);
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  }

  if (size !== entry.uncompressedSize || (crc32.buf(output) >>> 0) !== entry.checksum) {
    throw new Error('XLSX entry failed its integrity check.');
  }
  return textDecoder.decode(output);
}

function parseXml(xmlText: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Could not parse worksheet XML.');
  }
  return doc;
}

function columnLettersToIndex(letters: string): number {
  let col = 0;
  for (let i = 0; i < letters.length; i += 1) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

export function columnIndexToLetters(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const match = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref.trim());
  if (!match) return null;
  const col = columnLettersToIndex(match[1].toUpperCase());
  const row = Number(match[2]) - 1;
  if (row < 0 || col < 0) return null;
  return { row, col };
}

function getElementsByLocalName(parent: Document | Element, localName: string): Element[] {
  const all = parent.getElementsByTagName('*');
  const matches: Element[] = [];
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i];
    if (el.localName === localName) {
      matches.push(el);
    }
  }
  return matches;
}

function getDirectChildText(parent: Element, localName: string): string {
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i];
    if (child.localName === localName) {
      return child.textContent ?? '';
    }
  }
  return '';
}

function getRelationshipId(el: Element): string {
  return el.getAttribute('r:id') || el.getAttributeNS(OOXML_REL_NS, 'id') || '';
}

function getSheetRelsPath(sheetPath: string): string {
  const slashIdx = sheetPath.lastIndexOf('/');
  if (slashIdx === -1) return `_rels/${sheetPath}.rels`;
  const dir = sheetPath.slice(0, slashIdx);
  const file = sheetPath.slice(slashIdx + 1);
  return `${dir}/_rels/${file}.rels`;
}

function parseSharedStrings(xmlText: string): string[] {
  const doc = parseXml(xmlText);
  return getElementsByLocalName(doc, 'si').map((si) => {
    const texts = getElementsByLocalName(si, 't');
    return texts.map((t) => t.textContent ?? '').join('');
  });
}

function parseHyperlinkRels(xmlText: string): Map<string, string> {
  const doc = parseXml(xmlText);
  const map = new Map<string, string>();
  for (const rel of getElementsByLocalName(doc, 'Relationship')) {
    const id = rel.getAttribute('Id');
    const target = rel.getAttribute('Target');
    if (!id || !target) continue;
    const safe = getSafeUrl(target, false);
    if (safe) {
      map.set(id, safe);
    }
  }
  return map;
}

function normalizeTargetPath(rawTarget: string): string {
  const cleaned = rawTarget.replace(/\\/g, '/').replace(/^\/+/, '');
  if (cleaned.startsWith('xl/')) return cleaned;
  return `xl/${cleaned}`;
}

function expandCellRefRange(ref: string): Array<{ row: number; col: number }> {
  const parts = ref.split(':');
  if (parts.length === 1) {
    const single = parseCellRef(parts[0]);
    return single ? [single] : [];
  }
  if (parts.length === 2) {
    const start = parseCellRef(parts[0]);
    const end = parseCellRef(parts[1]);
    if (!start || !end) return [];
    const rMin = Math.min(start.row, end.row);
    const rMax = Math.min(Math.max(start.row, end.row), MAX_PREVIEW_ROWS - 1);
    const cMin = Math.min(start.col, end.col);
    const cMax = Math.min(Math.max(start.col, end.col), MAX_PREVIEW_COLS - 1);
    const coords: Array<{ row: number; col: number }> = [];
    for (let r = rMin; r <= rMax; r += 1) {
      for (let c = cMin; c <= cMax; c += 1) {
        coords.push({ row: r, col: c });
      }
    }
    return coords;
  }
  return [];
}

function parseWorksheet(
  xmlText: string,
  sharedStrings: string[],
  sheetRels: Map<string, string>,
  name: string,
): ParsedXlsxSheet {
  const doc = parseXml(xmlText);
  const rowElements = getElementsByLocalName(doc, 'row');

  const cellsMap = new Map<number, Map<number, ParsedXlsxCell>>();
  let maxRow = -1;
  let maxCol = -1;
  let truncated = false;

  const setCell = (row: number, col: number, patch: Partial<ParsedXlsxCell>) => {
    let rowCells = cellsMap.get(row);
    if (!rowCells) {
      rowCells = new Map<number, ParsedXlsxCell>();
      cellsMap.set(row, rowCells);
    }
    const existing = rowCells.get(col) ?? { value: '' };
    rowCells.set(col, {
      value: patch.value !== undefined && patch.value !== '' ? patch.value : existing.value,
      href: patch.href ?? existing.href,
    });
    if (row > maxRow) maxRow = row;
    if (col > maxCol) maxCol = col;
  };

  for (let rIdx = 0; rIdx < rowElements.length; rIdx += 1) {
    const rowEl = rowElements[rIdx];
    const rowAttr = Number(rowEl.getAttribute('r'));
    const logicalRow = Number.isInteger(rowAttr) && rowAttr > 0 ? rowAttr - 1 : rIdx;

    if (logicalRow >= MAX_PREVIEW_ROWS) {
      truncated = true;
      continue;
    }

    const cells = getElementsByLocalName(rowEl, 'c');
    for (let cIdx = 0; cIdx < cells.length; cIdx += 1) {
      const cellEl = cells[cIdx];
      const ref = cellEl.getAttribute('r') || '';
      const parsedRef = parseCellRef(ref);
      const col = parsedRef ? parsedRef.col : cIdx;

      if (col >= MAX_PREVIEW_COLS) {
        truncated = true;
        continue;
      }

      const type = cellEl.getAttribute('t') || '';
      let value: string;
      if (type === 's') {
        const idx = Number(getDirectChildText(cellEl, 'v'));
        value =
          Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
      } else if (type === 'inlineStr') {
        value = getElementsByLocalName(cellEl, 't')
          .map((t) => t.textContent ?? '')
          .join('');
      } else if (type === 'b') {
        value = getDirectChildText(cellEl, 'v') === '1' ? 'TRUE' : 'FALSE';
      } else {
        value = getDirectChildText(cellEl, 'v');
      }

      let formulaHref: string | undefined;
      let formulaLabel: string | undefined;
      const formula = getDirectChildText(cellEl, 'f');
      if (formula) {
        const match = HYPERLINK_FORMULA_RE.exec(formula);
        if (match) {
          const safe = getSafeUrl(match[1], false);
          if (safe) {
            formulaHref = safe;
            formulaLabel = match[2] || safe;
          }
        }
      }

      const finalValue = value || formulaLabel || '';
      if (finalValue !== '' || formulaHref) {
        setCell(logicalRow, col, { value: finalValue, href: formulaHref });
      }
    }
  }

  // Merge Excel <hyperlinks> metadata linked via xl/worksheets/_rels/sheet*.xml.rels
  for (const linkEl of getElementsByLocalName(doc, 'hyperlink')) {
    const ref = linkEl.getAttribute('ref') || '';
    const rId = getRelationshipId(linkEl);
    const href = rId ? sheetRels.get(rId) : undefined;
    if (!ref || !href) continue;

    const display = linkEl.getAttribute('display') || '';
    for (const coord of expandCellRefRange(ref)) {
      if (coord.row >= MAX_PREVIEW_ROWS || coord.col >= MAX_PREVIEW_COLS) {
        truncated = true;
        continue;
      }
      const existingValue = cellsMap.get(coord.row)?.get(coord.col)?.value;
      setCell(coord.row, coord.col, {
        value: existingValue || display || href,
        href,
      });
    }
  }

  if (maxRow < 0 || maxCol < 0) {
    return { name, rows: [], colCount: 0, truncated };
  }

  const colCount = maxCol + 1;
  const rows: ParsedXlsxCell[][] = [];
  for (let r = 0; r <= maxRow; r += 1) {
    const rowCells = cellsMap.get(r);
    const out: ParsedXlsxCell[] = [];
    for (let c = 0; c < colCount; c += 1) {
      out.push(rowCells?.get(c) ?? { value: '' });
    }
    rows.push(out);
  }

  return { name, rows, colCount, truncated };
}

export async function parseXlsxWorkbook(arrayBuffer: ArrayBuffer): Promise<ParsedXlsxSheet[]> {
  const bytes = new Uint8Array(arrayBuffer);
  const entries = findZipEntries(bytes);

  const sharedStringsEntry = entries.get('xl/sharedStrings.xml');
  const sharedStrings = sharedStringsEntry
    ? parseSharedStrings(await readZipEntryText(bytes, sharedStringsEntry))
    : [];

  const relsMap = new Map<string, string>();
  const relsEntry = entries.get('xl/_rels/workbook.xml.rels');
  if (relsEntry) {
    const relsDoc = parseXml(await readZipEntryText(bytes, relsEntry));
    for (const rel of getElementsByLocalName(relsDoc, 'Relationship')) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) {
        relsMap.set(id, normalizeTargetPath(target));
      }
    }
  }

  const sheetsToLoad: Array<{ name: string; path: string }> = [];
  const workbookEntry = entries.get('xl/workbook.xml');
  if (workbookEntry) {
    const wbDoc = parseXml(await readZipEntryText(bytes, workbookEntry));
    for (const sheet of getElementsByLocalName(wbDoc, 'sheet')) {
      const name = sheet.getAttribute('name') || `Sheet ${sheetsToLoad.length + 1}`;
      const rId = getRelationshipId(sheet);
      const path = relsMap.get(rId);
      if (path && entries.has(path)) {
        sheetsToLoad.push({ name, path });
      }
    }
  }

  if (sheetsToLoad.length === 0) {
    const fallbackPaths = Array.from(entries.keys())
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort();
    fallbackPaths.forEach((path, idx) => {
      sheetsToLoad.push({ name: `Sheet ${idx + 1}`, path });
    });
  }

  if (sheetsToLoad.length === 0) {
    throw new Error('No worksheets found inside this Excel file.');
  }

  const results: ParsedXlsxSheet[] = [];
  for (const sheet of sheetsToLoad) {
    const entry = entries.get(sheet.path);
    if (!entry) continue;
    const sheetRelsEntry = entries.get(getSheetRelsPath(sheet.path));
    const sheetRels = sheetRelsEntry
      ? parseHyperlinkRels(await readZipEntryText(bytes, sheetRelsEntry))
      : new Map<string, string>();
    const xml = await readZipEntryText(bytes, entry);
    results.push(parseWorksheet(xml, sharedStrings, sheetRels, sheet.name));
  }
  return results;
}
