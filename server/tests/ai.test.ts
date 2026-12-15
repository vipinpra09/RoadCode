import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({ prisma: mockPrisma }));

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;
let envObj: (typeof import('../src/config/env.js'))['env'];
const originalFetch = globalThis.fetch;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const envMod = await import('../src/config/env.js');
  envObj = envMod.env;
  const appMod = await import('../src/app.js');
  app = appMod.createApp();
});

beforeEach(() => {
  mockPrisma.reset();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  envObj.geminiApiKey = '';
});

async function registerUser(username: string) {
  const res = await request(app).post('/api/v1/auth/register').send({
    username,
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!',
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
    expect(quiz.questions).toHaveLength(2);

    const submitRes = await request(app)
      .post(`/api/v1/ai/quizzes/${quiz.id}/submit`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        answers: [
          { questionId: quiz.questions[0].id, answer: 'B-Tree' },
          { questionId: quiz.questions[1].id, answer: 'True' },
        ],
      });

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.attempt.score).toBe(1);
    expect(submitRes.body.data.attempt.percentage).toBe(50);
    expect(submitRes.body.data.weakAreas).toEqual(['Write Overhead']);
  });
});
