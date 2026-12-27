import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Request, Response } from 'express';
import { isUploadThingUrl } from '@roadcode/shared';
import { logger } from '../config/logger.js';
import { getPrivateUploadThingUrl } from '../services/uploadthing.service.js';
import { AppError } from './errors.js';

export async function streamStoredDownload(
  req: Request,
  res: Response,
  file: { fileKey: string; fileName: string; mimeType: string; sizeBytes: number },
  onDownload?: () => Promise<unknown>,
) {
  const url = await getPrivateUploadThingUrl(file.fileKey);
  if (!isUploadThingUrl(url)) {
    throw new AppError('Download URL is not permitted.', 502, 'INVALID_DOWNLOAD_URL');
  }
  if (req.method === 'HEAD') {
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', file.sizeBytes);
    res.end();
    return;
  }

  const abort = new AbortController();
  res.once('close', () => abort.abort());
  const upstream = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.any([abort.signal, AbortSignal.timeout(60_000)]),
  });
  if (!upstream.ok || !upstream.body) {
    throw new AppError('Could not retrieve the file from storage.', 502, 'DOWNLOAD_FAILED');
  }

  const inline = req.query.inline === 'true' && file.mimeType === 'application/pdf';
  if (!inline) res.attachment(file.fileName);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Cache-Control', 'private, no-store');
  const reader = upstream.body.getReader();
  async function* chunks() {
    let transferred = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        transferred += value.byteLength;
        if (transferred > file.sizeBytes) throw new Error('Storage sent more bytes than expected.');
        yield value;
      }
      if (transferred !== file.sizeBytes) throw new Error('Storage sent an incomplete file.');
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  }
  await pipeline(Readable.from(chunks()), res, { end: false, signal: abort.signal });
  if (!inline && onDownload && !res.destroyed) {
    await onDownload().catch((error) =>
      logger.warn({ error }, 'Could not record completed download'),
    );
  }
  res.end();
}
