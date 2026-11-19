/**
 * プレスキット（P6・D181）のテスト: 説明の文の長さと、/press のページ（運営者・問い合わせ先・素材の一覧）。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import { PRESS_FILES, PRESS_TEXT, PRESS_ZIP } from '../src/server/presskit.ts';

/** テスト用のサーバー（運営者と問い合わせ先を入れたものと、入れていないもの）。 */
function setup(withContact: boolean) {
  const { ctx } = makeCtx('2026-11-20T10:00:00+09:00');
  return createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: () => '203.0.113.5',
    ...(withContact ? { kamoOperator: 'カモ運営', kamoContact: 'press@kamo.example' } : {}),
  });
}

describe('プレスキット（D181）', () => {
  it('説明の文は 30字・100字・400字に収まり、お金を賭けないことを書く（「馬」の字は使わない）', () => {
    expect(PRESS_TEXT.short.length).toBeLessThanOrEqual(30);
    expect(PRESS_TEXT.middle.length).toBeLessThanOrEqual(100);
    expect(PRESS_TEXT.long.length).toBeLessThanOrEqual(400);
    for (const t of [PRESS_TEXT.short, PRESS_TEXT.middle, PRESS_TEXT.long]) {
      expect(t).toContain('お金');
      expect(t).not.toContain('馬');
    }
    expect(PRESS_TEXT.en).toContain('no money');
  });

  it('/press: 説明の文・運営者と問い合わせ先・すべての素材と zip へのリンク', async () => {
    const res = await setup(true).request('/press');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain(PRESS_TEXT.middle);
    expect(html).toContain('カモ運営');
    expect(html).toContain('press@kamo.example');
    expect(html).toContain('https://kamo.example');
    for (const f of PRESS_FILES) expect(html).toContain(`/press/${f.file}`);
    expect(html).toContain(`/press/${PRESS_ZIP}`);
  });

  it('/press: 運営者と問い合わせ先が決まる前は「準備中」', async () => {
    const html = await (await setup(false).request('/press')).text();
    expect(html.match(/準備中/g)?.length).toBe(2);
  });

  it('素材の名前は重ならず、置ける種類（PNG・GIF・MP4）だけ', () => {
    const names = PRESS_FILES.map((f) => f.file);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^[a-z0-9-]+\.(png|gif|mp4)$/);
  });
});
