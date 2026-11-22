/**
 * 正式なアドレスへの案内（D249）のテスト。持ち主が kamocup.app を買った（AdSense に出すため）。
 * 古いアドレス（play.kamocup.workers.dev）でページを開いた人は、kamocup.app の同じページへ案内する。
 * API・ログインの戻り先・OGP の画像は案内しない（古いアドレスで開いたままの画面や、前にシェアした画像が動くように）。
 */
import { describe, expect, it } from 'vitest';
import { canonicalRedirect } from '../src/server/canonical.ts';

const ORIGIN = 'https://kamocup.app';

describe('正式なアドレスへの案内（D249）', () => {
  it('古いアドレスのページは、正式なアドレスの同じページ（? のあとも）へ 301 で案内する', () => {
    const r = canonicalRedirect(new URL('https://play.kamocup.workers.dev/duck.html?join=ABC123'), 'GET', ORIGIN);
    expect(r).toEqual({ status: 301, location: 'https://kamocup.app/duck.html?join=ABC123' });
    expect(canonicalRedirect(new URL('https://play.kamocup.workers.dev/k/12'), 'GET', ORIGIN)?.location).toBe('https://kamocup.app/k/12');
    expect(canonicalRedirect(new URL('https://play.kamocup.workers.dev/'), 'GET', ORIGIN)?.location).toBe('https://kamocup.app/');
  });

  it('API・ログイン・OGP の画像・作ったファイル（/assets）と、GET 以外は案内しない', () => {
    for (const p of ['/api/kamo/season', '/auth/google/callback', '/og/k/12.png', '/assets/duck-x.js', '/sw.js'])
      expect(canonicalRedirect(new URL(`https://play.kamocup.workers.dev${p}`), 'GET', ORIGIN)).toBeNull();
    expect(canonicalRedirect(new URL('https://play.kamocup.workers.dev/duck.html'), 'POST', ORIGIN)).toBeNull();
  });

  it('正式なアドレス・自分のパソコン（localhost）では案内しない', () => {
    expect(canonicalRedirect(new URL('https://kamocup.app/duck.html'), 'GET', ORIGIN)).toBeNull();
    expect(canonicalRedirect(new URL('http://localhost:8787/duck.html'), 'GET', ORIGIN)).toBeNull();
  });
});
