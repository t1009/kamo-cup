/**
 * 「競走ガモに生まれたら」（D430）のページ（/umaretara）とカードの絵（/og/u/名前/回.png）。
 * 一生は名前と回から毎回走らせ直すので、サーバーには何も残さない。名前は、カモの名前と同じ決まりで確かめてから使う（src/core/duckname.ts）。
 */
import { html } from 'hono/html';
import type { Hono } from 'hono';
import { liveOut, type LifeSeed } from '../core/life.ts';
import { LIFE_IMAGE_PATH, LIFE_PATH, lifeImagePath, lifePath, readLifeLink } from '../core/lifelink.ts';
import { sentenceOf, storyOf } from '../core/lifestory.ts';
import { PALETTES } from '../generated/art.ts';
import { LIFE_CARD_H, LIFE_CARD_W, renderLifeCard } from '../pixel/life-card.ts';
import { LIFE_TITLE } from '../pixel/life-film.ts';
import { encodePng, type Deflate } from '../pixel/raster.ts';
import { missingChars } from '../pixel/text.ts';
import { HTTP } from './http.ts';

/** このページに要るもの。 */
interface LifePageDeps {
  publicOrigin: string;
  /** NGワードの一覧。 */
  ng: readonly string[];
  deflate: Deflate;
  /** 画面（life.html）の中身。 */
  lifeHtml: () => Promise<string>;
}

/** リンクに一生がないとき（ページそのものを貼ったとき）に、見本として絵に出す一生。 */
const SAMPLE: LifeSeed = { name: 'だんご', round: 0 };
/** 恒久的な移動。 */
const MOVED_PERMANENTLY = 301;
/** 一生のついていないページの説明。 */
const PAGE_DESC = '名前を入れると、30秒でカモの一生が流れます。あなたのカモは、約何羽に1羽の一生？ 登録なし・無料。';

/** ページの頭に差し込む、題・説明・絵（seed があれば、その一生のもの）。 */
async function metaOf(origin: string, seed: LifeSeed | null): Promise<{ title: string; tags: string }> {
  let title = `${LIFE_TITLE}｜KAMO CUP`;
  let desc = PAGE_DESC;
  if (seed) {
    const story = storyOf(liveOut(seed.name, seed.round));
    title = `${sentenceOf(seed.name, story)}｜${LIFE_TITLE}`;
    desc = `約${story.oneIn.toLocaleString('ja-JP')}羽に1羽の一生でした。名前を入れると、30秒でカモの一生が流れます。登録なし・無料。`;
  }
  const shown = seed ?? SAMPLE;
  const tags = await html`
    <link rel="canonical" href="${origin}${LIFE_PATH}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:image" content="${origin}${lifeImagePath(shown.name, shown.round)}" />
    <meta property="og:image:width" content="${LIFE_CARD_W}" />
    <meta property="og:image:height" content="${LIFE_CARD_H}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${origin}${seed ? lifePath(seed.name, seed.round) : LIFE_PATH}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="description" content="${desc}" />
  `;
  return { title, tags: tags.toString() };
}

/** ページと絵の道筋を、アプリに足す。 */
export function addLifePage(app: Hono, deps: LifePageDeps): void {
  app.get(LIFE_PATH, async (c) => {
    const seed = readLifeLink(c.req.query('n') ?? null, c.req.query('r') ?? null, deps.ng, missingChars);
    const { title, tags } = await metaOf(deps.publicOrigin, seed);
    const shownTitle = (await html`<title>${title}</title>`).toString();
    const body = (await deps.lifeHtml()).replace('<!--OGP-->', () => tags).replace(/<title>[^<]*<\/title>/, () => shownTitle);
    return c.html(body);
  });
  /** 組み立てたままのファイルを開いた人は、正式なアドレスへ。 */
  app.get('/life.html', (c) => c.redirect(LIFE_PATH, MOVED_PERMANENTLY));
  /** カードの絵。同じ名前と回なら、いつも同じ絵なので、長くしまってよい（絵を変えたら、アドレスの v が変わる）。 */
  app.get(`${LIFE_IMAGE_PATH}/:name/:file`, async (c) => {
    const round = c.req.param('file').replace(/\.png$/, '');
    const seed = readLifeLink(c.req.param('name'), round, deps.ng, missingChars);
    // GameError にすると、断った名前がアドレスごとログに残るので、ここで返す
    if (!seed) return c.text('画像が見つかりません', HTTP.notFound);
    const life = liveOut(seed.name, seed.round);
    const png = await encodePng(renderLifeCard(life, storyOf(life), LIFE_TITLE), PALETTES.jikkyo!.colors, deps.deflate);
    return new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800, immutable' } });
  });
}
