export interface ParsedXlsxSheet {
  name: string;
  rows: string[][];
  colCount: number;
  truncated: boolean;
}

interface ZipEntry {
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

const EOCD_SIG = 0x06054b50;
const CD_HEADER_SIG = 0x02014b50;
const LOCAL_HEADER_SIG = 0x04034b50;
const MAX_ENTRY_BYTES = 5 * 1024 * 1024; // zip-bomb protection
const MAX_PREVIEW_ROWS = 500;
const MAX_PREVIEW_COLS = 50;

const textDecoder = new TextDecoder('utf-8');

function findZipEntries(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minEocdOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;

  for (let i = bytes.length - 22; i >= minEocdOffset; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Invalid XLSX archive (missing ZIP directory).');
  }

  const cdCount = view.getUint16(eocdOffset + 10, true);
  let offset = view.getUint32(eocdOffset + 16, true);
  const entries = new Map<string, ZipEntry>();

  for (let i = 0; i < cdCount; i += 1) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== CD_HEADER_SIG) {
      break;
    }
    const compressionMethod = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const fileNameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);

    const nameBytes = bytes.subarray(offset + 46, offset + 46 + fileNameLength);
    const name = textDecoder.decode(nameBytes).replace(/^\/+/, '');
    entries.set(name, {
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });

    offset += 46 + fileNameLength + extraLength + commentLength;
  }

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
  if (dataEnd > bytes.length) {
    throw new Error('Truncated XLSX entry data.');
  }

  const compressedSlice = bytes.subarray(dataStart, dataEnd);

  if (entry.compressionMethod === 0) {
    return textDecoder.decode(compressedSlice);
  }

  if (entry.compressionMethod !== 8) {
    throw new Error(`Unsupported compression method (${entry.compressionMethod}) in XLSX file.`);
  }

  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Your browser does not support inline XLSX decompression. Please download the file instead.');
  }

  const copyBuffer = compressedSlice.slice().buffer;
  const stream = new Blob([copyBuffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const decompressed = new Uint8Array(await new Response(stream).arrayBuffer());
  if (decompressed.byteLength > MAX_ENTRY_BYTES) {
    throw new Error('Decompressed worksheet exceeds preview safety limit.');
  }
  return textDecoder.decode(decompressed);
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

function parseSharedStrings(xmlText: string): string[] {
  const doc = parseXml(xmlText);
  return getElementsByLocalName(doc, 'si').map((si) => {
    const texts = getElementsByLocalName(si, 't');
    return texts.map((t) => t.textContent ?? '').join('');
  });
}

function normalizeTargetPath(rawTarget: string): string {
  const cleaned = rawTarget.replace(/\\/g, '/').replace(/^\/+/, '');
  if (cleaned.startsWith('xl/')) return cleaned;
  return `xl/${cleaned}`;
}

function parseWorksheet(xmlText: string, sharedStrings: string[], name: string): ParsedXlsxSheet {
  const doc = parseXml(xmlText);
  const rowElements = getElementsByLocalName(doc, 'row');

  const rowsMap = new Map<number, Map<number, string>>();
  let maxRow = -1;
  let maxCol = -1;
  let truncated = false;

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
      const refMatch = /^([A-Za-z]+)(\d+)$/.exec(ref);
      const col = refMatch ? columnLettersToIndex(refMatch[1].toUpperCase()) : cIdx;

      if (col >= MAX_PREVIEW_COLS) {
        truncated = true;
        continue;
      }

      const type = cellEl.getAttribute('t') || '';
      let value: string;
      if (type === 's') {
        const idx = Number(getDirectChildText(cellEl, 'v'));
        value = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
      } else if (type === 'inlineStr') {
        value = getElementsByLocalName(cellEl, 't')
          .map((t) => t.textContent ?? '')
          .join('');
      } else if (type === 'b') {
        value = getDirectChildText(cellEl, 'v') === '1' ? 'TRUE' : 'FALSE';
      } else {
        value = getDirectChildText(cellEl, 'v');
      }

      if (value !== '') {
        let rowCells = rowsMap.get(logicalRow);
        if (!rowCells) {
          rowCells = new Map<number, string>();
          rowsMap.set(logicalRow, rowCells);
        }
        rowCells.set(col, value);
        if (logicalRow > maxRow) maxRow = logicalRow;
        if (col > maxCol) maxCol = col;
      }
    }
  }

  if (maxRow < 0 || maxCol < 0) {
    return { name, rows: [], colCount: 0, truncated };
  }

  const colCount = maxCol + 1;
  const rows: string[][] = [];
  for (let r = 0; r <= maxRow; r += 1) {
    const rowCells = rowsMap.get(r);
    const out: string[] = [];
    for (let c = 0; c < colCount; c += 1) {
      out.push(rowCells?.get(c) ?? '');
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
      const rId =
        sheet.getAttribute('r:id') ||
        sheet.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'id',
        ) ||
        '';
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
    const xml = await readZipEntryText(bytes, entry);
    results.push(parseWorksheet(xml, sharedStrings, sheet.name));
  }
  return results;
}
