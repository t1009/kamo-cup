/** シェアカードを PNG に書き出して確かめる（開発用）。 使い方: tsx scripts/preview-card.ts <出力先フォルダ> */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { renderCard, type CardData } from '../src/pixel/card.ts';
import { encodePng } from '../src/pixel/raster.ts';
import { PALETTES, SPRITES } from '../src/generated/art.ts';

const dir = process.argv[2] ?? '.';
const colors = PALETTES.jikkyo!.colors;
const base: CardData = {
  odaiNo: 128, category: '第一声', title: '日本シリーズ第3戦のヒーローインタビュー、最初のひとことは？', kind: 'masaka', humanCount: 312, hitCount: 41,
  scene: { kind: 'interview', fuse: true }, answerText: 'それ以外',
  url: 'masaka-chukei.example',
};
const cases: Array<[string, CardData]> = [
  ['card-masaka-fuse', base],
  ['card-masaka-open', { ...base, scene: { kind: 'interview' }, extra: ['三丁目の大穴師 ／ 上位 9%'] }],
  ['card-hitori-kaiken', { ...base, kind: 'hitori', category: '秒数', title: '就任会見、最初のひとことまで何秒？', hitCount: 1, scene: { kind: 'kaiken' }, answerText: '10秒以上' }],
  ['card-atari-ekiden', { ...base, kind: 'atari', category: '秒数', title: '箱根駅伝の往路、区間新はいくつ？', hitCount: 140, scene: { kind: 'ekiden' }, answerText: '0' }],
  ['card-zenmetsu-board', { ...base, kind: 'zenmetsu', category: '数字の端', title: 'あしたの日経平均の終値、下2けたは？', hitCount: 0, scene: { kind: 'board' }, answerText: '00〜24' }],
  ['card-invite-tenki', { ...base, kind: 'invite', category: '天気', title: '11月12日 正午の東京の気温、小数点以下は？', author: '三丁目のたぬき', closeText: '締切 11/11 23:59', scene: { kind: 'tenki', fuse: true } }],
];
for (const [name, d] of cases) {
  const t = performance.now();
  const png = await encodePng(renderCard(d, SPRITES), colors, async (raw) => new Uint8Array(deflateSync(raw)));
  writeFileSync(`${dir}/${name}.png`, png);
  process.stdout.write(`${name}: ${png.length} バイト, ${(performance.now() - t).toFixed(0)} ms\n`);
}
