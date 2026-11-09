/** シェアカードを PNG に書き出して確かめる（開発用）。 使い方: tsx scripts/preview-card.ts <出力先フォルダ> */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { renderCard, type CardData } from '../src/pixel/card.ts';
import { encodePng } from '../src/pixel/raster.ts';
import { PALETTES, SPRITES } from '../src/generated/art.ts';

const dir = process.argv[2] ?? '.';
const colors = PALETTES.yoru!.colors;
const base: CardData = {
  odaiNo: 128, title: 'パン屋のモチ子は、何を焦がした？', kind: 'masaka', humanCount: 312, hitCount: 41,
  scene: { scene: 'bakery', resident: 'mochiko', icon: 'melonpan', burnt: true, fx: 'smoke', fuse: true },
  url: 'masaka-mura.example',
};
const cases: Array<[string, CardData]> = [
  ['card-masaka-fuse', base],
  ['card-masaka-open', { ...base, scene: { ...base.scene, fuse: false }, extra: ['三丁目の大穴師 ／ 上位 9%'] }],
  ['card-hitori-road', { ...base, kind: 'hitori', title: '郵便屋のハトポンは、何回転んだ？', hitCount: 1, scene: { scene: 'road', resident: 'hatopon', icon: 'hoshi3', fx: 'stars' } }],
  ['card-atari-pond', { ...base, kind: 'atari', title: '釣り好きのゲン爺は、何を釣り上げた？', hitCount: 140, scene: { scene: 'pond', resident: 'genji', icon: 'nagagutsu', fx: 'drip' } }],
  ['card-zenmetsu-village', { ...base, kind: 'zenmetsu', title: '村長のミケ蔵は、どこで昼寝した？', hitCount: 0, scene: { scene: 'village', resident: 'mikezo', icon: 'fune', fx: 'zzz' } }],
  ['card-special', { ...base, kind: 'atari', title: '日曜の正午、アメダス「東京」の気温の小数点以下は？', author: 'パン屋の裏の旅人', answerText: '4〜6', scene: { scene: 'special', resident: null, icon: null } }],
];
for (const [name, d] of cases) {
  const t = performance.now();
  const png = await encodePng(renderCard(d, SPRITES), colors, async (raw) => new Uint8Array(deflateSync(raw)));
  writeFileSync(`${dir}/${name}.png`, png);
  process.stdout.write(`${name}: ${png.length} バイト, ${(performance.now() - t).toFixed(0)} ms\n`);
}
