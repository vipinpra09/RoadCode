import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { env } from '../config/env.js';

type Argon2Params = {
  message: string | Buffer;
  nonce: Buffer;
  parallelism: number;
  memory: number;
  passes: number;
  tagLength: number;
};

type Argon2Fn = (
  algorithm: 'argon2d' | 'argon2i' | 'argon2id',
  parameters: Argon2Params,
  callback: (err: Error | null, derivedKey: Buffer) => void,
) => void;

const rawArgon2 = (crypto as unknown as { argon2?: Argon2Fn }).argon2;
const argon2Async = typeof rawArgon2 === 'function' ? promisify(rawArgon2) : null;
const pbkdf2Async = promisify(crypto.pbkdf2);

const ARGON_MEMORY = 65536; // 64 MiB
const ARGON_PASSES = 3;
const ARGON_PARALLELISM = 1;
const ARGON_TAG_LENGTH = 32;
// Cloudflare Workers WebCrypto PBKDF2 caps iterations at 100,000.
const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_KEY_LENGTH = 32;

/**
 * Asynchronously hash a secret (password or recovery code).
 * Uses Argon2id via Node's OpenSSL crypto.argon2 when available,
 * and falls back to PBKDF2-SHA256 in runtimes without crypto.argon2 (e.g. Cloudflare Workers).
 */
export async function hashSecretArgon2id(secret: string): Promise<string> {
  const salt = crypto.randomBytes(16);

  if (argon2Async) {
    const derived = await argon2Async('argon2id', {
      message: secret,
      nonce: salt,
      parallelism: ARGON_PARALLELISM,
      memory: ARGON_MEMORY,
      passes: ARGON_PASSES,
      tagLength: ARGON_TAG_LENGTH,
    });

    const saltB64 = salt.toString('base64url');
    const hashB64 = derived.toString('base64url');
    return `$argon2id$v=19$m=${ARGON_MEMORY},t=${ARGON_PASSES},p=${ARGON_PARALLELISM}$${saltB64}$${hashB64}`;
  }

  const derived = await pbkdf2Async(
    secret,
    salt,
    PBKDF2_ITERATIONS,
    PBKDF2_KEY_LENGTH,
    'sha256',
  );
  const saltB64 = salt.toString('base64url');
  const hashB64 = derived.toString('base64url');
  return `$pbkdf2-sha256$i=${PBKDF2_ITERATIONS}$${saltB64}$${hashB64}`;
}

/**
 * Asynchronously verify a secret against a stored Argon2id or PBKDF2-SHA256 hash using constant-time comparison.
 */
export function needsSecretRehash(storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 5 || parts[1] !== 'pbkdf2-sha256') return false;

  const iterations = Number(parts[2].replace(/^i=/, ''));
  return !Number.isFinite(iterations) || iterations < PBKDF2_ITERATIONS;
}

export async function verifySecretArgon2id(
  secret: string,
  storedHash: string,
): Promise<boolean> {
  try {
    const parts = storedHash.split('$');
    if (parts.length === 5 && parts[1] === 'pbkdf2-sha256') {
      const iterPart = parts[2];
      const iterations = Number(iterPart.replace(/^i=/, '')) || PBKDF2_ITERATIONS;
      const salt = Buffer.from(parts[3], 'base64url');
      const expected = Buffer.from(parts[4], 'base64url');
      const actual = await pbkdf2Async(secret, salt, iterations, expected.length, 'sha256');
      if (actual.length !== expected.length) {
        return false;
      }
      return crypto.timingSafeEqual(actual, expected);
    }

    if (parts.length !== 6 || parts[1] !== 'argon2id' || !argon2Async) {
      return false;
    }

    const paramsPart = parts[3];
    const saltB64 = parts[4];
    const hashB64 = parts[5];

    const params = Object.fromEntries(
      paramsPart.split(',').map((kv) => {
        const [k, v] = kv.split('=');
        return [k, Number(v)];
      }),
    );

    const memory = params.m || ARGON_MEMORY;
    const passes = params.t || ARGON_PASSES;
    const parallelism = params.p || ARGON_PARALLELISM;
    const salt = Buffer.from(saltB64, 'base64url');
    const expected = Buffer.from(hashB64, 'base64url');

    const actual = await argon2Async('argon2id', {
      message: secret,
      nonce: salt,
      parallelism,
      memory,
      passes,
      tagLength: expected.length,
    });

    if (actual.length !== expected.length) {
      return false;
    }
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex');
}

/**
 * Generates a readable one-time recovery code like ROADCODE-XXXX-XXXX-XXXX-XXXX.
 */
export function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let chunk = '';
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      chunk += alphabet[bytes[i] % alphabet.length];
    }
    groups.push(chunk);
  }
  return `ROADCODE-${groups.join('-')}`;
}
