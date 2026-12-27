/**
 * 「競走ガモに生まれたら」（D430）のサーバーと数えのテスト: ページ（/umaretara）・リンクの一生の OGP・カードの絵・人数の数え。
 */
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { liveOut } from '../src/core/life.ts';
import { lifeImagePath, lifePath } from '../src/core/lifelink.ts';
import { sentenceOf, storyOf } from '../src/core/lifestory.ts';
import { createApp } from '../src/server/app.ts';
import { countEvent, countReport } from '../src/server/kamocount.ts';
import { makeCtx as makeContext } from './helpers.ts';

/** テスト用のサーバー。 */
function setup() {
  const { ctx } = makeContext('2026-12-28T10:00:00+09:00');
  return createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    lifeHtml: () => Promise.resolve('<!doctype html><html><head><title>競走ガモに生まれたら</title><!--OGP--></head><body>名前を入れる</body></html>'),
    getIp: () => '203.0.113.5',
  });
}
/** ページの HTML を読む（閉じ方の「 />」は「>」にそろえる）。 */
const page = async (path: string): Promise<string> => {
  const response = await setup().request(path);
  expect(response.status, path).toBe(200);
  return (await response.text()).replaceAll(' />', '>');
};

describe('「競走ガモに生まれたら」のページ', () => {
  it('ページに、題と説明・絵・正式なアドレスが入る', async () => {
    const html = await page('/umaretara');
    expect(html).toContain('名前を入れる');
    expect(html).toContain('<meta property="og:title" content="競走ガモに生まれたら｜KAMO CUP">');
    expect(html).toContain('<link rel="canonical" href="https://kamo.example/umaretara">');
    expect(html).toMatch(/<meta property="og:image" content="https:\/\/kamo\.example\/og\/u\/[^"]+\.png\?v=\d+">/);
    expect(html).not.toContain('<!--OGP-->');
  });

  it('一生のリンクなら、その一生の文と絵になる', async () => {
    const html = await page(lifePath('だんご', 3));
    const sentence = sentenceOf('だんご', storyOf(liveOut('だんご', 3)));
    expect(html).toContain(`<meta property="og:title" content="${sentence}｜競走ガモに生まれたら">`);
    expect(html).toContain(`content="https://kamo.example${lifeImagePath('だんご', 3)}"`);
    expect(html).toContain('羽に1羽');
  });

  it('使えない名前のリンクは、ふつうのページになる（名前を書き出さない）', async () => {
    for (const bad of ['?n=ばか', '?n=%3Cscript%3E', '?n=だんご&r=5000']) {
      const html = await page(`/umaretara${bad}`);
      expect(html, bad).toContain('content="競走ガモに生まれたら｜KAMO CUP"');
      expect(html, bad).not.toContain('<script>');
      expect(html, bad).not.toContain('ばか');
    }
  });

  it('カードの絵（PNG）を返す。使えない名前・回は 404', async () => {
    const app = setup();
    const response = await app.request(lifeImagePath('だんご', 0));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('cache-control')).toContain('max-age=');
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(1, 4))).toBe('PNG');
    for (const bad of [lifeImagePath('ばか', 0), lifeImagePath('だんご', 1000), '/og/u/だんご/x.png']) expect((await app.request(bad)).status, bad).toBe(404);
  });

  it('組み立てたままの life.html を開いたら、正式なアドレスへ送る。どちらも、本番で Worker を通る', async () => {
    const response = await setup().request('/life.html');
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('/umaretara');
    const first = /run_worker_first = \[(.+)\]/.exec(readFileSync('wrangler.toml', 'utf8'))?.[1] ?? '';
    for (const path of ['"/umaretara"', '"/life.html"', '"/og/*"']) expect(first).toContain(path);
  });

  it('ページの一覧（sitemap）と、読みもののページの案内に入る', async () => {
    expect(await page('/sitemap.xml')).toContain('<loc>https://kamo.example/umaretara</loc>');
    expect(await page('/guide')).toContain('href="/umaretara"');
  });
});

describe('人数の数え', () => {
  it('開いた・流しはじめた・カードまで見た・シェアした、を数える（ゲームを開いた人数には足さない）', async () => {
    const { ctx } = makeContext('2026-12-28T10:00:00+09:00');
    for (const name of ['life_open', 'life_open', 'life_play', 'life_end', 'life_share', 'via_umaretara'])
      await countEvent(ctx, 'a'.repeat(32), '2026-12-28', { name });
    const [today] = await countReport(ctx, '2026-12-28', 1);
    expect(today!.counts).toMatchObject({ open: 0, life_open: 1, life_play: 1, life_end: 1, life_share: 1 });
    expect(today!.bySource.via_umaretara?.open).toBe(1);
  });
});
