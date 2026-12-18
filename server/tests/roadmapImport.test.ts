import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chunkExtractedDocument,
  convertDocxHtmlToStructuredText,
  detectValidatedDocumentType,
  extractDocumentContent,
} from '../src/services/documentExtractor.service.js';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({
  prisma: mockPrisma,
  ensureRemediationSchema: async () => undefined,
}));

// Build a minimal valid single-page PDF with selectable text
function buildMinimalPdfBuffer(lines: string[]): Buffer {
  const escaped = lines
    .map((line, idx) => `BT /F1 12 Tf 50 ${750 - idx * 18} Td (${line.replace(/[()\\]/g, '')}) Tj ET`)
    .join('\n');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${Buffer.byteLength(escaped, 'utf8')} >> stream\n${escaped}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;
let envObj: { geminiApiKey: string };
const originalFetch = globalThis.fetch;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const envMod = await import('../src/config/env.js');
  envObj = envMod.env as { geminiApiKey: string };
  envObj.geminiApiKey = 'test-gemini-key';
  const mod = await import('../src/app.js');
  app = mod.createApp();
});

beforeEach(() => {
  mockPrisma.reset();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function registerUser(username: string) {
  const reg = await request(app).post('/api/v1/auth/register').send({
    name: `${username} Name`,
    username,
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!',
    consentAccepted: true,
    isAdultConfirmed: true,
    aiConsent: true,
  });
  return {
    userId: reg.body.data.user.id as string,
    cookies: reg.headers['set-cookie'] as unknown as string[],
    csrf: reg.body.data.csrfToken as string,
  };
}

describe('Document Extractor & Import Roadmap Pipeline', () => {
  it('validates file extensions and magic bytes strictly', () => {
    expect(() => detectValidatedDocumentType(Buffer.alloc(0), 'empty.pdf')).toThrow(/empty/i);
    expect(() =>
      detectValidatedDocumentType(Buffer.from('hello world'), 'notes.txt'),
    ).toThrow(/Unsupported file format/i);
    expect(() =>
      detectValidatedDocumentType(Buffer.from('not really a pdf'), 'fake.pdf'),
    ).toThrow(/valid PDF signature/i);
    expect(() =>
      detectValidatedDocumentType(Buffer.from('not really a docx'), 'fake.docx'),
    ).toThrow(/valid Word document signature/i);

    expect(detectValidatedDocumentType(Buffer.from('%PDF-1.4\n...'), 'roadmap.pdf')).toBe('pdf');
    expect(
      detectValidatedDocumentType(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]), 'roadmap.docx'),
    ).toBe('docx');
  });

  it('converts DOCX HTML headings, nested lists, and tables while preserving order', () => {
    const html = `
      <h1>Machine Learning Roadmap</h1>
      <h2>Phase 1: Mathematics</h2>
      <ul>
        <li>Linear Algebra
          <ul>
            <li>Vectors</li>
            <li>Matrices</li>
          </ul>
        </li>
        <li>Statistics</li>
      </ul>
      <table>
        <tr><th>Topic</th><th>Hours</th></tr>
        <tr><td>Probability</td><td>10</td></tr>
      </table>
    `;
    const out = convertDocxHtmlToStructuredText(html);
    expect(out).toContain('# Machine Learning Roadmap');
    expect(out).toContain('## Phase 1: Mathematics');
    expect(out).toContain('- Linear Algebra');
    expect(out).toContain('  - Vectors');
    expect(out).toContain('  - Matrices');
    expect(out).toContain('| Topic | Hours |');
    expect(out).toContain('| Probability | 10 |');
    expect(out.indexOf('Linear Algebra')).toBeLessThan(out.indexOf('Statistics'));
  });

  it('detects scanned/image-only PDFs and corrupted documents', async () => {
    const scannedPdf = buildMinimalPdfBuffer(['']);
    await expect(extractDocumentContent(scannedPdf, 'scanned.pdf')).rejects.toThrow(/OCR/i);

    const corruptedPdf = Buffer.from('%PDF-1.4\ncorrupted-garbage-bytes', 'utf8');
    await expect(extractDocumentContent(corruptedPdf, 'broken.pdf')).rejects.toThrow(/corrupted/i);

    const corruptedDocx = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x01, 0x02]);
    await expect(extractDocumentContent(corruptedDocx, 'broken.docx')).rejects.toThrow(/corrupted/i);
  });

  it('chunks large documents along heading boundaries without dropping content', () => {
    const sec1 = `## Phase 1\n${'Topic A\n'.repeat(200)}`;
    const sec2 = `## Phase 2\n${'Topic B\n'.repeat(200)}`;
    const chunks = chunkExtractedDocument(`${sec1}\n${sec2}`, 2000);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]).toContain('## Phase 1');
    expect(chunks.join('\n')).toContain('## Phase 2');
  });

  it('requires auth, rejects invalid uploads, previews PDF without auto-saving, and saves on confirm', async () => {
    const unauth = await request(app).post('/api/v1/roadmaps/import/preview');
    expect(unauth.status).toBe(401);

    const user = await registerUser('import_tester');

    // Unsupported file type
    const badExt = await request(app)
      .post('/api/v1/roadmaps/import/preview')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .attach('file', Buffer.from('plain text'), 'roadmap.txt');
    expect(badExt.status).toBe(400);

    // Spoofed PDF
    const spoofed = await request(app)
      .post('/api/v1/roadmaps/import/preview')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .attach('file', Buffer.from('not a pdf'), 'spoofed.pdf');
    expect(spoofed.status).toBe(400);

    // Valid PDF + mocked Gemini structured response
    const validPdf = buildMinimalPdfBuffer([
      'Machine Learning Roadmap',
      'Phase 1: Mathematics',
      '- Linear Algebra: Vectors, Matrices',
      '- Statistics: Mean, Variance',
      'Phase 2: Python',
      '- NumPy and Pandas',
    ]);

    const aiPayload = {
      roadmap: {
        title: 'Machine Learning Roadmap',
        description: 'Imported from PDF',
        category: 'Machine Learning',
        difficulty: 'BEGINNER',
        targetDurationDays: 60,
        dailyStudyMinutes: 90,
        sections: [
          {
            title: 'Mathematics',
            phaseLabel: 'Phase 1',
            description: '',
            topics: [
              {
                title: 'Linear Algebra',
                description: '',
                difficulty: 'BEGINNER',
                priority: 'HIGH',
                estimatedMinutes: 60,
                prerequisites: [],
                learningObjectives: [],
                subtopics: ['Vectors', 'Matrices'],
                recommendedResources: [],
              },
              {
                title: 'Statistics',
                description: '',
                difficulty: 'BEGINNER',
                priority: 'MEDIUM',
                estimatedMinutes: 60,
                prerequisites: [],
                learningObjectives: [],
                subtopics: ['Mean', 'Variance'],
                recommendedResources: [],
              },
            ],
          },
          {
            title: 'Python',
            phaseLabel: 'Phase 2',
            description: '',
            topics: [
              {
                title: 'NumPy and Pandas',
                description: '',
                difficulty: 'BEGINNER',
                priority: 'MEDIUM',
                estimatedMinutes: 60,
                prerequisites: [],
                learningObjectives: [],
                subtopics: [],
                recommendedResources: [],
              },
            ],
          },
        ],
      },
      warnings: [],
    };

    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify(aiPayload) }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const previewRes = await request(app)
      .post('/api/v1/roadmaps/import/preview')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .attach('file', validPdf, 'ml-roadmap.pdf');

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.roadmap.title).toBe('Machine Learning Roadmap');
    expect(previewRes.body.data.metadata.fileType).toBe('pdf');
    expect(previewRes.body.data.metadata.sectionsDetected).toBe(2);
    expect(previewRes.body.data.metadata.topicsDetected).toBe(3);

    // Must NOT auto-save before confirmation
    const beforeConfirm = await request(app)
      .get('/api/v1/roadmaps?scope=mine')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf);
    expect(beforeConfirm.body.data.items.length).toBe(0);

    // Confirm with user edit
    const editedDraft = {
      ...previewRes.body.data.roadmap,
      title: 'Machine Learning Roadmap (Edited)',
    };
    const confirmRes = await request(app)
      .post('/api/v1/roadmaps/import/confirm')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send(editedDraft);

    expect(confirmRes.status).toBe(201);
    expect(confirmRes.body.data.title).toBe('Machine Learning Roadmap (Edited)');

    // Verify temp directory has no leftover files
    const tmpDir = path.join(os.tmpdir(), 'roadcode-roadmap-imports');
    const leftover = await fs.readdir(tmpDir).catch(() => []);
    expect(leftover.length).toBe(0);
  });

  it('enforces the 5-per-month roadmap import limit and reports monthly status', async () => {
    const user = await registerUser('import_quota_user');
    const validPdf = buildMinimalPdfBuffer([
      'Systems Roadmap',
      'Phase 1: Basics',
      '- Processes and Threads',
      '- Memory Management',
    ]);

    const aiPayload = {
      roadmap: {
        title: 'Systems Roadmap',
        description: '',
        category: 'Systems',
        difficulty: 'BEGINNER',
        targetDurationDays: 30,
        dailyStudyMinutes: 60,
        sections: [
          {
            title: 'Basics',
            phaseLabel: 'Phase 1',
            description: '',
            topics: [{ title: 'Processes and Threads', subtopics: [] }],
          },
        ],
      },
      warnings: [],
    };

    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(aiPayload) }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/api/v1/roadmaps/import/preview')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .attach('file', validPdf, `roadmap-${i}.pdf`);
      expect(res.status).toBe(200);
    }

    const statusRes = await request(app)
      .get('/api/v1/roadmaps/import/status')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data).toEqual({
      used: 5,
      limit: 5,
      remaining: 0,
      unlimited: false,
    });

    const sixth = await request(app)
      .post('/api/v1/roadmaps/import/preview')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .attach('file', validPdf, 'roadmap-6.pdf');
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('IMPORT_MONTHLY_LIMIT_REACHED');
  });
});
