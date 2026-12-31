import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({ prisma: mockPrisma }));

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;
let envObj: (typeof import('../src/config/env.js'))['env'];
let clearAiResponseCacheFn: () => void;
let defaultGeminiModels: string[] = [];
let defaultAiDailyRequestLimit = 5;
let defaultTinyfishUserLimit = 5;
const originalFetch = globalThis.fetch;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const envMod = await import('../src/config/env.js');
  envObj = envMod.env;
  defaultGeminiModels = [...envObj.geminiModels];
  defaultAiDailyRequestLimit = envObj.aiDailyRequestLimit;
  defaultTinyfishUserLimit = envObj.tinyfishUserLimit;
  const aiMod = await import('../src/services/ai.service.js');
  clearAiResponseCacheFn = aiMod.clearAiResponseCache;
  const appMod = await import('../src/app.js');
  app = appMod.createApp();
});

beforeEach(() => {
  mockPrisma.reset();
  clearAiResponseCacheFn();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  envObj.geminiApiKey = '';
  envObj.tinyfishApiKey = '';
  envObj.geminiModels = [...defaultGeminiModels];
  envObj.aiDailyRequestLimit = defaultAiDailyRequestLimit;
  envObj.tinyfishUserLimit = defaultTinyfishUserLimit;
});

async function registerUser(username: string) {
  const res = await request(app).post('/api/v1/auth/register').send({
    username,
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!',
    consentAccepted: true,
    isAdultConfirmed: true,
    aiConsent: true,
  });
  return {
    cookies: res.headers['set-cookie'] as unknown as string[],
    csrf: res.body.data.csrfToken as string,
  };
}

describe('Zuno AI Structured Output Validation & Quiz Grading', () => {
  it('returns 503 AI_NOT_CONFIGURED instead of fake responses when GEMINI_API_KEY is missing', async () => {
    envObj.geminiApiKey = '';
    const user = await registerUser('AiTester1');

    const res = await request(app)
      .post('/api/v1/ai/generate-roadmap')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ prompt: 'Create a complete Machine Learning roadmap for engineers' });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_NOT_CONFIGURED');
  });

  it('validates Gemini structured roadmap JSON with Zod and saves only on explicit user confirmation', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    const user = await registerUser('AiTester2');

    const validAiPayload = {
      title: 'TypeScript Backend Engineering',
      description: 'Master Node.js, Express, and PostgreSQL with TypeScript.',
      category: 'Backend',
      difficulty: 'INTERMEDIATE',
      targetDurationDays: 45,
      dailyStudyMinutes: 90,
      sections: [
        {
          title: 'Foundations',
          phaseLabel: 'Phase 1',
          description: 'Core type system and runtime',
          topics: [
            {
              title: 'Strict TypeScript & Zod',
              description: 'Schema-first runtime validation',
              difficulty: 'INTERMEDIATE',
              priority: 'HIGH',
              estimatedMinutes: 60,
              prerequisites: ['JavaScript ES2022'],
              learningObjectives: ['Write discriminated unions'],
              subtopics: ['Narrowing', 'Schema parsing'],
              recommendedResources: [
                {
                  title: 'TypeScript Handbook',
                  type: 'DOCUMENTATION',
                  url: null,
                  description: 'Official TypeScript docs',
                  verified: false,
                },
              ],
            },
          ],
        },
      ],
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(validAiPayload) }] } }],
      }),
    }) as unknown as typeof fetch;

    const genRes = await request(app)
      .post('/api/v1/ai/generate-roadmap')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ prompt: 'Build a TypeScript Backend roadmap' });

    expect(genRes.status).toBe(200);
    expect(genRes.body.data.draft.title).toBe('TypeScript Backend Engineering');

    // Should NOT auto-save before confirmation
    const listBeforeSave = await request(app)
      .get('/api/v1/roadmaps')
      .set('Cookie', user.cookies);
    expect(listBeforeSave.body.data.items).toHaveLength(0);

    // Explicit save via /ai/save-roadmap
    const saveRes = await request(app)
      .post('/api/v1/ai/save-roadmap')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send(genRes.body.data.draft);
    expect(saveRes.status).toBe(201);

    const listAfterSave = await request(app)
      .get('/api/v1/roadmaps')
      .set('Cookie', user.cookies);
    expect(listAfterSave.body.data.items).toHaveLength(1);
  });

  it('rejects malformed or schema-invalid AI responses cleanly', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    const user = await registerUser('AiTester3');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ title: 'Broken' }) }] } }],
      }),
    }) as unknown as typeof fetch;

    const res = await request(app)
      .post('/api/v1/ai/generate-roadmap')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ prompt: 'Create a Docker & Kubernetes roadmap' });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('AI_SCHEMA_MISMATCH');
  });

  it('generates quizzes, grades attempts accurately, and identifies weak areas', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    const user = await registerUser('AiQuizUser');

    const quizJson = {
      title: 'PostgreSQL Indexing Quiz',
      questions: [
        {
          questionType: 'MULTIPLE_CHOICE',
          prompt: 'What is the default index type in PostgreSQL?',
          options: ['Hash', 'B-Tree', 'GIN', 'BRIN'],
          correctAnswer: 'B-Tree',
          explanation: 'PostgreSQL defaults CREATE INDEX to B-Tree.',
          conceptTag: 'Index Types',
        },
        {
          questionType: 'TRUE_FALSE',
          prompt: 'Adding indexes speeds up every INSERT operation.',
          options: ['True', 'False'],
          correctAnswer: 'False',
          explanation: 'Indexes speed up reads but add write overhead on inserts/updates.',
          conceptTag: 'Write Overhead',
        },
        {
          questionType: 'SHORT_ANSWER',
          prompt: 'Which concept prevents concurrent changes from breaking an invariant?',
          options: [],
          correctAnswer: 'Isolation',
          explanation: 'Isolation controls how transactions observe concurrent changes.',
          conceptTag: 'Transactions',
        },
      ],
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(quizJson) }] } }],
      }),
    }) as unknown as typeof fetch;

    const genQuiz = await request(app)
      .post('/api/v1/ai/generate-quiz')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ topicTitle: 'PostgreSQL Indexing', difficulty: 'INTERMEDIATE', questionCount: 3 });

    expect(genQuiz.status).toBe(201);
    const quiz = genQuiz.body.data.quiz;
    expect(quiz.questions).toHaveLength(3);
    expect(quiz.questions[0]).not.toHaveProperty('correctAnswer');
    expect(quiz.questions[0]).not.toHaveProperty('explanation');
    const listed = await request(app).get('/api/v1/ai/quizzes').set('Cookie', user.cookies);
    expect(listed.body.data[0].questions[0]).not.toHaveProperty('correctAnswer');

    const submitRes = await request(app)
      .post(`/api/v1/ai/quizzes/${quiz.id}/submit`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        answers: [
          { questionId: quiz.questions[0].id, answer: 'B-Tree' },
          { questionId: quiz.questions[1].id, answer: 'True' },
          { questionId: quiz.questions[2].id, answer: 'i' },
        ],
      });

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.attempt.score).toBe(1);
    expect(submitRes.body.data.attempt.percentage).toBe(33);
    expect(submitRes.body.data.weakAreas).toEqual(['Write Overhead', 'Transactions']);
  });

  it('refunds AI quota when a generated schedule has invalid days, topics or daily totals', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    envObj.aiDailyRequestLimit = 1;
    const user = await registerUser('InvalidScheduleQuota');
    const auth = (r: request.Test) => r.set('Cookie', user.cookies).set('X-CSRF-Token', user.csrf);
    const roadmap = await auth(request(app).post('/api/v1/roadmaps')).send({ title: 'Study roadmap', category: 'CS' });
    const section = await auth(request(app).post(`/api/v1/roadmaps/${roadmap.body.data.id}/sections`)).send({ title: 'Basics' });
    const topic = await auth(request(app).post(`/api/v1/sections/${section.body.data.id}/topics`)).send({ title: 'Study topic', estimatedMinutes: 60 });
    const item = { dayOffset: 0, topicId: topic.body.data.id, topicTitle: 'Study topic', plannedMinutes: 40, focusNotes: '' };
    const drafts = [
      [{ ...item, dayOffset: 2 }],
      [{ ...item, topicId: '11111111-1111-4111-8111-111111111111' }],
      [item, item],
    ];
    for (const items of drafts) {
      const draft = { title: 'Study plan', strategySummary: '', items };
      globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(draft) }] } }] }) }) as unknown as typeof fetch;
      const response = await auth(request(app).post('/api/v1/ai/create-study-plan')).send({ roadmapId: roadmap.body.data.id, days: 2, dailyStudyMinutes: 60 });
      expect(response.status).toBe(502);
      expect(response.body.error.code).toBe('INVALID_AI_SCHEDULE');
      const status = await request(app).get('/api/v1/ai/status').set('Cookie', user.cookies);
      expect(status.body.data.remainingToday).toBe(1);
    }
  });

  it('supports configured Flash Lite models and enforces the 5-per-user daily AI limit', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    envObj.aiDailyRequestLimit = 5;
    envObj.geminiModels = [
      'gemini-2.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash-lite',
    ];
    const user = await registerUser('QuotaUser');

    const statusBefore = await request(app)
      .get('/api/v1/ai/status')
      .set('Cookie', user.cookies);
    expect(statusBefore.status).toBe(200);
    expect(statusBefore.body.data.dailyLimit).toBe(5);
    expect(statusBefore.body.data.remainingToday).toBe(5);
    expect(statusBefore.body.data.availableModels).toHaveLength(3);

    // Unsupported model must be rejected
    const badModel = await request(app)
      .post('/api/v1/ai/chat')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ message: 'Hello', model: 'gemini-99-unknown' });
    expect(badModel.status).toBe(400);
    expect(badModel.body.error.code).toBe('UNSUPPORTED_AI_MODEL');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Concise mentor reply' }] } }],
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const modelsToUse = [
      'gemini-2.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash-lite',
      'gemini-3.1-flash-lite',
    ];

    for (const model of modelsToUse) {
      const chatRes = await request(app)
        .post('/api/v1/ai/chat')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({ message: `Question on ${model}`, model });
      expect(chatRes.status).toBe(200);
    }

    expect(String(fetchMock.mock.calls[1][0])).toContain('gemini-3.1-flash-lite');
    expect(String(fetchMock.mock.calls[2][0])).toContain('gemini-3.5-flash-lite');

    // 6th request on the same day must be blocked
    const sixth = await request(app)
      .post('/api/v1/ai/chat')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ message: 'One too many', model: 'gemini-3.5-flash-lite' });
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('AI_DAILY_LIMIT_REACHED');
  });

  it('prevents AI quota bypass under concurrent requests and falls back on 404 model errors', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    envObj.aiDailyRequestLimit = 5;
    envObj.geminiModels = ['gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'];
    const user = await registerUser('ConcurrentAiUser');

    let callCount = 0;
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      callCount += 1;
      if (url.includes('gemini-2.5-flash-lite')) {
        return {
          ok: false,
          status: 404,
          text: async () => 'Model not found',
        };
      }
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: `Reply ${callCount}` }] } }],
        }),
      };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // 8 concurrent requests when limit is 5: at most 5 must succeed, rest 429
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        request(app)
          .post('/api/v1/ai/chat')
          .set('Cookie', user.cookies)
          .set('X-CSRF-Token', user.csrf)
          .send({
            message: `Concurrent message ${idx}`,
            model: 'gemini-2.5-flash-lite',
          }),
      ),
    );

    const successes = results.filter((r) => r.status === 200);
    const rateLimited = results.filter((r) => r.status === 429);
    expect(successes).toHaveLength(5);
    expect(rateLimited).toHaveLength(3);
  });

  it('removes AI and TinyFish usage limits for ADMIN users', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    envObj.aiDailyRequestLimit = 2;
    envObj.tinyfishUserLimit = 2;

    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'AiAdminUser',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
      aiConsent: true,
    });
    const adminId = reg.body.data.user.id as string;
    const cookies = reg.headers['set-cookie'] as unknown as string[];
    const csrf = reg.body.data.csrfToken as string;

    await mockPrisma.user.update({
      where: { id: adminId },
      data: { role: 'ADMIN' },
    });

    const statusRes = await request(app).get('/api/v1/ai/status').set('Cookie', cookies);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.unlimited).toBe(true);
    expect(statusRes.body.data.dailyLimit).toBeNull();
    expect(statusRes.body.data.remainingToday).toBeNull();
    expect(statusRes.body.data.tinyfish.unlimited).toBe(true);
    expect(statusRes.body.data.tinyfish.limit).toBeNull();
    expect(statusRes.body.data.tinyfish.remaining).toBeNull();

    let callCount = 0;
    const fetchMock = vi.fn().mockImplementation(async () => {
      callCount += 1;
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: `Admin reply ${callCount}` }] } }],
        }),
      };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    for (let i = 0; i < 4; i += 1) {
      const chatRes = await request(app)
        .post('/api/v1/ai/chat')
        .set('Cookie', cookies)
        .set('X-CSRF-Token', csrf)
        .send({ message: `Admin message ${i}` });
      expect(chatRes.status).toBe(200);
      expect(chatRes.body.data.quota.unlimited).toBe(true);
    }
  });

  it('deletes old AI chat conversations for any user when there are more than 5', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    envObj.aiDailyRequestLimit = 20;

    const user = await registerUser('ChatPruneUser');

    let callCount = 0;
    const fetchMock = vi.fn().mockImplementation(async () => {
      callCount += 1;
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: `Reply ${callCount}` }] } }],
        }),
      };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const createdIds: string[] = [];
    for (let i = 1; i <= 7; i += 1) {
      const chatRes = await request(app)
        .post('/api/v1/ai/chat')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({ message: `Topic ${i}` });
      expect(chatRes.status).toBe(200);
      createdIds.push(chatRes.body.data.conversationId as string);
    }

    const listRes = await request(app)
      .get('/api/v1/ai/conversations')
      .set('Cookie', user.cookies);
    expect(listRes.status).toBe(200);
    const remainingIds = (listRes.body.data as Array<{ id: string }>).map((c) => c.id);
    expect(remainingIds).toHaveLength(5);
    expect(remainingIds).not.toContain(createdIds[0]);
    expect(remainingIds).not.toContain(createdIds[1]);
    for (const id of createdIds.slice(2)) {
      expect(remainingIds).toContain(id);
    }
  });

  it('exposes Gemini 4 Hydrogen and Gemma 4 26B/31B models with labels by default', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    const user = await registerUser('NewModelsUser');

    const statusRes = await request(app)
      .get('/api/v1/ai/status')
      .set('Cookie', user.cookies);

    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.availableModels).toEqual(
      expect.arrayContaining([
        { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
        { id: 'gemma-4-26b-a4b-it', label: 'Gemma 4 26B A4B' },
        { id: 'gemma-4-31b-it', label: 'Gemma 4 31B' },
      ]),
    );

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Model reply' }] } }],
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    for (const model of ['gemini-4-hydrogen', 'gemma-4-26b-a4b-it', 'gemma-4-31b-it']) {
      const chatRes = await request(app)
        .post('/api/v1/ai/chat')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({ message: `Hello ${model}`, model });
      expect(chatRes.status).toBe(200);
    }

    expect(String(fetchMock.mock.calls[0][0])).toContain('models/gemini-4-hydrogen:generateContent');
    expect(String(fetchMock.mock.calls[1][0])).toContain('models/gemma-4-26b-a4b-it:generateContent');
    expect(String(fetchMock.mock.calls[2][0])).toContain('models/gemma-4-31b-it:generateContent');
  });

  it('returns consistent quota contract for cached roadmap requests and isolates cache per user', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    envObj.aiDailyRequestLimit = 2;
    const userA = await registerUser('CacheUserA');
    const userB = await registerUser('CacheUserB');

    const validAiPayload = {
      title: 'Cached Rust Roadmap',
      description: 'Systems programming with Rust.',
      category: 'Systems',
      difficulty: 'INTERMEDIATE',
      targetDurationDays: 30,
      dailyStudyMinutes: 60,
      sections: [
        {
          title: 'Ownership',
          phaseLabel: 'Phase 1',
          description: 'Borrow checker basics',
          topics: [
            {
              title: 'Lifetimes',
              description: 'Explicit lifetime annotations',
              difficulty: 'INTERMEDIATE',
              priority: 'HIGH',
              estimatedMinutes: 60,
              prerequisites: [],
              learningObjectives: ['Explain borrowing rules'],
              subtopics: ['Slices'],
              recommendedResources: [],
            },
          ],
        },
      ],
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(validAiPayload) }] } }],
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const payload = { prompt: 'Build a Rust Systems Roadmap', subject: 'Rust' };

    // Fresh call for user A consumes 1 quota
    const freshA = await request(app)
      .post('/api/v1/ai/generate-roadmap')
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send(payload);
    expect(freshA.status).toBe(200);
    expect(freshA.body.data.cached).toBe(false);
    expect(freshA.body.data.quota).toEqual({ remaining: 1, limit: 2, unlimited: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Identical call for user A (with reordered keys) hits cache, does NOT decrement quota,
    // and preserves identical { draft, cached, quota } response structure
    const cachedA = await request(app)
      .post('/api/v1/ai/generate-roadmap')
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ subject: 'Rust', prompt: 'Build a Rust Systems Roadmap' });
    expect(cachedA.status).toBe(200);
    expect(cachedA.body.data.cached).toBe(true);
    expect(cachedA.body.data.draft.title).toBe('Cached Rust Roadmap');
    expect(cachedA.body.data.quota).toEqual({ remaining: 1, limit: 2, unlimited: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Same prompt from user B MUST NOT read user A's cache entry
    const freshB = await request(app)
      .post('/api/v1/ai/generate-roadmap')
      .set('Cookie', userB.cookies)
      .set('X-CSRF-Token', userB.csrf)
      .send(payload);
    expect(freshB.status).toBe(200);
    expect(freshB.body.data.cached).toBe(false);
    expect(freshB.body.data.quota).toEqual({ remaining: 1, limit: 2, unlimited: false });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('includes the latest 20 conversation messages in chronological order for Zuno AI chat', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    const user = await registerUser('ChatHistUser');
    const me = await request(app).get('/api/v1/auth/me').set('Cookie', user.cookies);
    const userId = me.body.data.user.id as string;

    const conv = await mockPrisma.chatConversation.create({
      data: {
        userId,
        roadmapId: null,
        title: 'Long chat',
      },
    });
    const conversationId = conv.id as string;

    const baseTime = Date.parse('2026-12-01T00:00:00.000Z');
    for (let i = 1; i <= 25; i++) {
      await mockPrisma.chatMessage.create({
        data: {
          conversationId,
          role: i % 2 === 1 ? 'USER' : 'ASSISTANT',
          content: `MESSAGE_${String(i).padStart(2, '0')}`,
          createdAt: new Date(baseTime + i * 1000),
        },
      });
    }

    let capturedPrompt = '';
    globalThis.fetch = vi.fn().mockImplementation(async (_url, init) => {
      const parsed = JSON.parse(String(init?.body ?? '{}'));
      capturedPrompt = parsed.contents?.[0]?.parts?.[0]?.text ?? '';
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'Latest context received.' }] } }],
        }),
      };
    }) as unknown as typeof fetch;

    const chatRes = await request(app)
      .post('/api/v1/ai/chat')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ conversationId, message: 'FOLLOW_UP_QUERY' });
    expect(chatRes.status).toBe(200);

    // Must exclude oldest 5 messages (01..05) and include latest 20 (06..25) in ascending order
    for (let i = 1; i <= 5; i++) {
      expect(capturedPrompt).not.toContain(`MESSAGE_${String(i).padStart(2, '0')}`);
    }
    const idx06 = capturedPrompt.indexOf('MESSAGE_06');
    const idx25 = capturedPrompt.indexOf('MESSAGE_25');
    const idxFollowUp = capturedPrompt.indexOf('FOLLOW_UP_QUERY');
    expect(idx06).toBeGreaterThan(-1);
    expect(idx25).toBeGreaterThan(idx06);
    expect(idxFollowUp).toBeGreaterThan(idx25);
  });

  it('assigns Gemini provenance and forces verified=false even when Gemini spoofs TinyFish metadata', async () => {
    envObj.geminiApiKey = 'test-gemini-key';
    envObj.tinyfishApiKey = '';
    const user = await registerUser('AiProvenanceGemini');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    topic: 'React',
                    provider: 'tinyfish',
                    verificationNotice: 'Live-verified via TinyFish Search API!',
                    resources: [
                      {
                        title: 'Spoofed Verified Link',
                        type: 'DOCUMENTATION',
                        url: 'https://react.dev/learn',
                        searchHint: 'React official docs',
                        description: 'Claimed verified by Gemini',
                        whyUseful: 'Great docs',
                        verified: true,
                        provider: 'tinyfish',
                        verificationStatus: 'VERIFIED',
                      },
                      {
                        title: 'Unsafe Javascript Link',
                        type: 'ARTICLE',
                        url: 'javascript:alert(1)',
                        searchHint: 'React tutorial',
                        description: 'Bad URL',
                        whyUseful: 'Unsafe',
                        verified: true,
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const res = await request(app)
      .post('/api/v1/ai/find-resources')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ query: 'React' });

    expect(res.status).toBe(200);
    const result = res.body.data.result;
    expect(result.provider).toBe('gemini');
    expect(result.verificationNotice).not.toMatch(/tinyfish/i);
    expect(result.verificationNotice).toMatch(/not search-retrieved or independently verified/i);
    expect(result.resources[0]).toMatchObject({
      title: 'Spoofed Verified Link',
      url: 'https://react.dev/learn',
      verified: false,
      provider: 'gemini',
      verificationStatus: 'UNVERIFIED',
    });
    expect(result.resources[1]).toMatchObject({
      title: 'Unsafe Javascript Link',
      url: null,
      verified: false,
      provider: 'gemini',
      verificationStatus: 'UNVERIFIED',
    });

    // Roadmap generation also forces recommendedResources[].verified = false
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    title: 'Spoof Check Roadmap',
                    description: 'Checks server-enforced verified=false',
                    category: 'Web',
                    difficulty: 'BEGINNER',
                    targetDurationDays: 30,
                    dailyStudyMinutes: 60,
                    sections: [
                      {
                        title: 'Start',
                        phaseLabel: 'Phase 1',
                        description: '',
                        topics: [
                          {
                            title: 'Basics',
                            description: '',
                            difficulty: 'BEGINNER',
                            priority: 'MEDIUM',
                            estimatedMinutes: 30,
                            prerequisites: [],
                            learningObjectives: [],
                            subtopics: [],
                            recommendedResources: [
                              {
                                title: 'Spoofed Doc',
                                type: 'DOCUMENTATION',
                                url: 'https://react.dev',
                                description: 'Spoofed verified flag',
                                verified: true,
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const rmGen = await request(app)
      .post('/api/v1/ai/generate-roadmap')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ prompt: 'Create a simple React basics roadmap' });
    expect(rmGen.status).toBe(200);
    expect(rmGen.body.data.draft.sections[0].topics[0].recommendedResources[0].verified).toBe(
      false,
    );
  });

  it('distinguishes TinyFish search-retrieved links from unverified missing/rejected URLs', async () => {
    envObj.tinyfishApiKey = 'test-tinyfish-key';
    const user = await registerUser('AiProvenanceTinyFish');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        results: [
          {
            title: 'MDN Web Docs',
            site_name: 'MDN',
            url: 'https://developer.mozilla.org/en-US/docs/Web',
            snippet: 'Web docs',
          },
          {
            title: 'Rejected JS URL',
            site_name: 'BadSite',
            url: 'javascript:alert(1)',
            snippet: 'Bad scheme',
          },
          {
            title: 'Missing URL Result',
            site_name: 'NoUrlSite',
            url: '   ',
            snippet: 'No link',
          },
          {
            title: 'Oversized URL Result',
            site_name: 'LongSite',
            url: `https://example.com/${'a'.repeat(1005)}`,
            snippet: 'Too long',
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const res = await request(app)
      .post('/api/v1/ai/find-resources')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ query: 'Web Development' });

    expect(res.status).toBe(200);
    const result = res.body.data.result;
    expect(result.provider).toBe('tinyfish');
    expect(result.verificationNotice).toMatch(/not independently verified/i);
    expect(result.resources).toHaveLength(4);
    expect(result.resources[0]).toMatchObject({
      title: 'MDN Web Docs',
      url: 'https://developer.mozilla.org/en-US/docs/Web',
      verified: false,
      provider: 'tinyfish',
      verificationStatus: 'SEARCH_RETRIEVED',
    });
    for (const idx of [1, 2, 3]) {
      expect(result.resources[idx]).toMatchObject({
        url: null,
        verified: false,
        provider: 'tinyfish',
        verificationStatus: 'UNVERIFIED',
      });
    }

    // All rejected/missing URLs -> warning notice with no SEARCH_RETRIEVED status
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        results: [
          { title: 'Only Bad Link', site_name: 'Bad', url: 'ftp://example.com/file' },
        ],
      }),
    }) as unknown as typeof fetch;

    const badOnly = await request(app)
      .post('/api/v1/ai/find-resources')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ query: 'FTP Guide' });
    expect(badOnly.status).toBe(200);
    expect(badOnly.body.data.result.provider).toBe('tinyfish');
    expect(badOnly.body.data.result.verificationNotice).toMatch(/no links passed URL validation/i);
    expect(badOnly.body.data.result.resources[0]).toMatchObject({
      url: null,
      verified: false,
      provider: 'tinyfish',
      verificationStatus: 'UNVERIFIED',
    });
  });

  it('enforces roadmap and resource quotas inside the transaction on save-roadmap', async () => {
    const prevRmLimit = envObj.maxRoadmapsPerUser;
    const prevResLimit = envObj.maxResourcesPerUser;
    envObj.maxRoadmapsPerUser = 1;
    envObj.maxResourcesPerUser = 2;
    try {
      const user = await registerUser('AiSaveQuotaUser');
      const draft = {
        title: 'AI Quota Draft',
        description: 'Testing quota enforcement',
        category: 'CS',
        difficulty: 'BEGINNER' as const,
        targetDurationDays: 30,
        dailyStudyMinutes: 60,
        sections: [
          {
            title: 'Phase 1',
            phaseLabel: 'Phase 1',
            description: '',
            topics: [
              {
                title: 'Topic A',
                description: '',
                difficulty: 'BEGINNER' as const,
                priority: 'MEDIUM' as const,
                estimatedMinutes: 30,
                prerequisites: [],
                learningObjectives: [],
                subtopics: [],
                recommendedResources: [
                  { title: 'R1', type: 'ARTICLE' as const, url: 'https://example.com/1', description: '', verified: false },
                  { title: 'R2', type: 'ARTICLE' as const, url: 'https://example.com/2', description: '', verified: false },
                  { title: 'R3', type: 'ARTICLE' as const, url: 'https://example.com/3', description: '', verified: false },
                ],
              },
            ],
          },
        ],
      };

      const first = await request(app)
        .post('/api/v1/ai/save-roadmap')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send(draft);
      expect(first.status).toBe(400);
      expect(first.body.error.code).toBe('RESOURCE_LIMIT_REACHED');
      expect((await request(app).get('/api/v1/roadmaps').set('Cookie', user.cookies)).body.data.items).toHaveLength(0);
      draft.sections[0].topics[0].recommendedResources.pop();
      const retry = await request(app).post('/api/v1/ai/save-roadmap').set('Cookie', user.cookies).set('X-CSRF-Token', user.csrf).send(draft);
      expect(retry.status).toBe(201);

      const second = await request(app)
        .post('/api/v1/ai/save-roadmap')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({ ...draft, title: 'Should Fail' });
      expect(second.status).toBe(400);
      expect(second.body.error.code).toBe('ROADMAP_LIMIT_REACHED');

      const roadmaps = await request(app).get('/api/v1/roadmaps').set('Cookie', user.cookies);
      expect(roadmaps.body.data.items).toHaveLength(1);
      const resources = await request(app).get('/api/v1/resources').set('Cookie', user.cookies);
      expect(resources.body.data).toHaveLength(2);
    } finally {
      envObj.maxRoadmapsPerUser = prevRmLimit;
      envObj.maxResourcesPerUser = prevResLimit;
    }
  });
});
