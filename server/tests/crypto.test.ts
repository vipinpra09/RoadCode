import { describe, expect, it } from 'vitest';
import { needsSecretRehash } from '../src/utils/crypto.js';

describe('password hash upgrades', () => {
  it('upgrades PBKDF2 hashes below the current work factor', () => {
    expect(needsSecretRehash('$pbkdf2-sha256$i=100000$c2FsdA$aGFzaA')).toBe(true);
  });

  it('keeps hashes at the current work factor and Argon2id hashes', () => {
    expect(needsSecretRehash('$pbkdf2-sha256$i=600000$c2FsdA$aGFzaA')).toBe(false);
    expect(needsSecretRehash('$argon2id$v=19$m=65536,t=3,p=1$c2FsdA$aGFzaA')).toBe(false);
  });
});
