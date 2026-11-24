/**
 * 読みもののページを、それぞれの URL で開けるようにする（D312。AdSense の審査と検索のため）のテスト。
 * 遊び方・配信の決まり・利用規約・プライバシーはゲームの中の小窓にしかなく、審査する人や検索の巡回から見つけにくかった。
 * 運営者情報とお問い合わせのページ（/about）と、ページの一覧（/sitemap.xml）も足す。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';

/** テスト用のサーバー（運営者と問い合わせ先あり）。 */
function setup() {
  const { ctx } = makeCtx('2026-11-24T10:00:00+09:00');
  return createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: () => '203.0.113.5',
    kamoOperator: 'カモ<運営>',
    kamoContact: 'hello@kamo.example',
  });
}

const PAGES = [
  ['/guide', '遊び方', '卵をタップ'],
  ['/stream', '配信・動画OK', '申し込みなしで配信'],
  ['/terms', '利用規約', '広告'],
  ['/privacy', 'プライバシー', 'Google の広告設定'],
  ['/about', '運営者情報', 'お問い合わせ'],
] as const;

describe('読みもののページ（D312）', () => {
  it('どのページも、それぞれの URL で開け、タイトル・本文・ほかのページとゲームへのリンクがある', async () => {
    const app = setup();
    for (const [path, title, body] of PAGES) {
      const res = await app.request(path);
      expect(res.status, path).toBe(200);
      const html = await res.text();
      expect(html, path).toContain(`<title>${title}｜KAMO CUP`);
      expect(html, path).toContain(body);
      expect(html, path).toContain('<link rel="canonical" href="https://kamo.example' + path + '">');
      for (const [other] of PAGES) if (other !== path) expect(html, `${path} → ${other}`).toContain(`href="${other}"`);
      expect(html, path).toContain('href="/"');
    }
  });

  it('運営者情報のページに、運営者・問い合わせ先・料金（無料・お金を賭けない）を書く（運営者の名前は文字参照にする）', async () => {
    const html = await (await setup().request('/about')).text();
    expect(html).toContain('カモ&lt;運営&gt;');
    expect(html).toContain('hello@kamo.example');
    expect(html).toContain('無料');
    expect(html).not.toContain('馬');
  });

  it('/sitemap.xml に、トップ・読みもののページ・プレスキットが入る', async () => {
    const res = await setup().request('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('xml');
    const xml = await res.text();
    for (const p of ['/', '/guide', '/stream', '/terms', '/privacy', '/about', '/press']) expect(xml).toContain(`<loc>https://kamo.example${p}</loc>`);
  });
});
