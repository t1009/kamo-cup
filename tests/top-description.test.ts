/**
 * トップページの説明（検索や SNS に出る description・og:description）のテスト（D383）。
 * 予想レースはしまってある（D349）ので、説明に書かない。
 */
import { describe, expect, it } from 'vitest';
import { setup } from './kamo-kit.ts';

describe('トップページの説明（D383）', () => {
  it('description と og:description に、予想レースを書かない', async () => {
    const html = await (await setup().app.request('/')).text();
    expect(html).toMatch(/<meta name="description" content="ドット絵のカモを育てて、レースに出すブラウザゲーム。/);
    expect(html).not.toMatch(/<meta name="description" content="[^"]*予想/);
    expect(html).not.toMatch(/og:description" content="[^"]*予想/);
  });

  it('リンクの絵は、新しい住所（前の絵を覚えている SNS に、新しい絵を取りにきてもらう。D438）', async () => {
    const { app } = setup();
    const pages = await Promise.all(['/', '/c/nashi', '/h/nashi', '/about', '/press'].map(async (path) => (await app.request(path)).text()));
    for (const html of pages) expect(html).toMatch(/og:image" content="[^"]*\/kamo-cup-og\.png\?v=2"/);
  });
});
