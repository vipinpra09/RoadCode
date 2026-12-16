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

const argon2Async = promisify(
  (crypto as unknown as {
    argon2: (
      algorithm: 'argon2d' | 'argon2i' | 'argon2id',
      parameters: Argon2Params,
      callback: (err: Error | null, derivedKey: Buffer) => void,
    ) => void;
  }).argon2,
);

const ARGON_MEMORY = 65536; // 64 MiB
const ARGON_PASSES = 3;
const ARGON_PARALLELISM = 1;
const ARGON_TAG_LENGTH = 32;

/**
 * Asynchronously hash a secret (password or recovery code) using Argon2id
 * via Node's OpenSSL crypto.argon2 so the event loop is never blocked.
 * Encoded in standard PHC string format: $argon2id$v=19$m=65536,t=3,p=1$<saltB64>$<hashB64>
 */
export async function hashSecretArgon2id(secret: string): Promise<string> {
  const salt = crypto.randomBytes(16);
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

/**
 * Asynchronously verify a secret against a PHC-formatted Argon2id hash using constant-time comparison.
 */
export async function verifySecretArgon2id(
  secret: string,
  storedHash: string,
): Promise<boolean> {
  try {
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[1] !== 'argon2id') {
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
 * Generates a readable one-time recovery code like ZUNO-XXXX-XXXX-XXXX-XXXX.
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
  return `ZUNO-${groups.join('-')}`;
}
