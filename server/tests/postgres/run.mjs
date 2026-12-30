import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import process from 'node:process';
import { URL } from 'node:url';
import pg from 'pg';

// Use a test-only loopback server and a fresh database for each invocation.
const baseUrl = new URL(process.env.ROADCODE_TEST_DATABASE_URL ?? 'invalid:');
if (
  !['postgres:', 'postgresql:'].includes(baseUrl.protocol) ||
  !['127.0.0.1', '[::1]'].includes(baseUrl.hostname) ||
  baseUrl.pathname !== '/roadcode_test' ||
  baseUrl.search ||
  baseUrl.hash
) {
  throw new Error('Set ROADCODE_TEST_DATABASE_URL to a loopback PostgreSQL URL for roadcode_test');
}

const database = `roadcode_integration_${randomBytes(8).toString('hex')}`;
const testUrl = new URL(baseUrl);
testUrl.pathname = `/${database}`;
const env = {
  ...process.env,
  DATABASE_URL: testUrl.href,
  NODE_ENV: 'test',
  CLIENT_URL: 'http://localhost:5173',
  ALLOWED_ORIGINS: '',
  CLERK_AUTH_ENABLED: 'false',
  UPLOADTHING_TOKEN: '',
};
const admin = new pg.Client({ connectionString: baseUrl.href });
await admin.connect();
try {
  await admin.query(`CREATE DATABASE "${database}"`);
  try {
    for (const args of [
      ['run', 'build:shared'],
      ['run', 'prisma:generate'],
      ['run', 'prisma:migrate'],
      [
        'exec',
        '--workspace=server',
        '--',
        'vitest',
        'run',
        '--config',
        'tests/postgres/vitest.config.ts',
      ],
    ]) {
      const { status, error } = spawnSync('npm', args, { env, stdio: 'inherit' });
      if (error) throw error;
      if (status !== 0) {
        process.exitCode = status ?? 1;
        break;
      }
    }
  } finally {
    await admin.query(`DROP DATABASE "${database}" WITH (FORCE)`);
  }
} finally {
  await admin.end();
}
