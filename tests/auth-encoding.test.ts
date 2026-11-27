/**
 * ログインの文字の変換をライブラリ（@oslojs/encoding・hono/jwt）に置きかえても、前と同じ値になることを確かめる（D337）。
 * 正しい値は Node の crypto（SHA-256 と base64url）で計算して比べる。
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { codeChallenge, randomToken } from '../src/server/auth.ts';

describe('ログインの文字の変換（D337）', () => {
  it('PKCE の code_challenge は、verifier の SHA-256 を base64url（= なし）にしたもの', async () => {
    for (const v of ['dBjftJeZ4CVP-mJ92K9qhDATjNRmzAAkxN2nCwoOrBhH', randomToken(), randomToken(64)]) {
      expect(await codeChallenge(v)).toBe(createHash('sha256').update(v).digest('base64url'));
    }
  });

  it('でたらめな文字は URL に使える base64（= なし）で、32バイトなら43字', () => {
    expect(randomToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
