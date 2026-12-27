import crc32 from 'crc-32';
import yauzl, { type Entry, type ZipFile } from 'yauzl';
import type { Readable } from 'node:stream';
import { AppError } from './errors.js';

const MAX_EXPANDED_BYTES = 24 * 1024 * 1024;
const MAX_ENTRIES = 512;

export async function validateOfficeArchive(buffer: Buffer, requiredEntries: string[]) {
  type StreamingZip = ZipFile & {
    eachEntry(): AsyncIterable<Entry>;
    openReadStreamPromise(entry: Entry): Promise<Readable>;
  };
  const archive = await new Promise<StreamingZip>((resolve, reject) => {
    yauzl.fromBuffer(
      buffer,
      { lazyEntries: true, strictFileNames: true, validateEntrySizes: true },
      (error, file) => {
        if (error) reject(error);
        else resolve(file as StreamingZip);
      },
    );
  });
  const seen = new Set<string>();
  let totalBytes = 0;
  const deadline = AbortSignal.timeout(10_000);

  try {
    if (archive.entryCount > MAX_ENTRIES) throw new Error('Too many archive entries');
    for await (const entry of archive.eachEntry()) {
      deadline.throwIfAborted();
      if (seen.has(entry.fileName)) throw new Error('Duplicate archive entry');
      seen.add(entry.fileName);
      if (totalBytes + entry.uncompressedSize > MAX_EXPANDED_BYTES) {
        throw new AppError(
          'The expanded Office document is too large.',
          413,
          'DOCUMENT_TOO_LARGE_FOR_PROCESSING',
        );
      }
      if (entry.fileName.endsWith('/')) {
        if (entry.uncompressedSize !== 0) throw new Error('Invalid directory entry');
        continue;
      }
      const stream = await archive.openReadStreamPromise(entry);
      const abort = () => stream.destroy(new Error('Office document validation timed out'));
      deadline.addEventListener('abort', abort, { once: true });
      let length = 0;
      let checksum = 0;
      try {
        deadline.throwIfAborted();
        for await (const chunk of stream) {
          const bytes = chunk as Buffer;
          length += bytes.byteLength;
          totalBytes += bytes.byteLength;
          if (totalBytes > MAX_EXPANDED_BYTES || length > entry.uncompressedSize) {
            throw new AppError(
              'The expanded Office document is too large.',
              413,
              'DOCUMENT_TOO_LARGE_FOR_PROCESSING',
            );
          }
          checksum = crc32.buf(bytes, checksum);
        }
      } finally {
        deadline.removeEventListener('abort', abort);
        stream.destroy();
      }
      if (length !== entry.uncompressedSize || checksum >>> 0 !== entry.crc32) {
        throw new Error('Archive entry integrity check failed');
      }
    }
    if (requiredEntries.some((entry) => !seen.has(entry)))
      throw new Error('Missing Office document entries');
  } finally {
    archive.close();
  }
}
