/**
 * KAMO CUP の引退カードの見本を3枚描き出す（開発用。持ち主が見て判断するための見本）。
 * docs/sample/duck/card-win.png / card-good.png / card-bad.png と、縦長の card-tall-win.png / card-tall-bad.png
 * 使い方: tsx scripts/duck-card.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { encodePng } from '../src/pixel/raster.ts';
import { renderKamoCard, renderKamoCardTall, type KamoCardData } from '../src/pixel/kamo-card.ts';
import { kamoCardGif } from '../src/pixel/kamo-card-gif.ts';
import { PALETTES } from '../src/generated/art.ts';
import { rarityTitle } from '../src/core/duckrace.ts';
import { lookName } from '../src/web/duck/look.ts';

const colors = PALETTES.jikkyo!.colors;
/** PNG に書くための圧縮（node:zlib の deflate を、encodePng が受け取る形にする）。 */
const deflate = (raw: Uint8Array<ArrayBuffer>) => Promise.resolve(new Uint8Array(deflateSync(raw)));
const base = { trials: 500, readOf: 3 };
const cards: [string, KamoCardData][] = [
  [
    'win',
    {
      ...base,
      name: 'ポチャ丸',
      look: 505,
      lookName: lookName(505),
      dayLabel: '12月27日の卵',
      head: 'KAMO CUP 優勝',
      tone: 'win',
      races: [
        { stage: 'maiden', place: 2 },
        { stage: 'maiden', place: 1 },
        { stage: 'yosen', place: 1 },
        { stage: 'junkessho', place: 2 },
        { stage: 'junkessho', place: 1 },
        { stage: 'kessho', place: 1 },
      ],
      topPercent: 1,
      title: rarityTitle(1),
      readHits: 3,
      losers: null,
      waza: ['雨巧者', 'ラストスパート', '大舞台'],
      record: '6戦4勝',
      answer: { strong: '水・雨', nature: 'のんびり屋・まいご', growth: '早熟' },
      nohint: true,
      frame: 'frame-kin',
      stage: 'stage-hoshi',
    },
  ],
  [
    'good',
    {
      ...base,
      name: 'ガー子',
      look: 110,
      lookName: lookName(110),
      dayLabel: '12月27日の卵',
      head: 'G1 3着',
      tone: 'good',
      races: [
        { stage: 'maiden', place: 1 },
        { stage: 'yosen', place: 2 },
        { stage: 'yosen', place: 1 },
        { stage: 'junkessho', place: 3 },
        { stage: 'junkessho', place: 1 },
        { stage: 'kessho', place: 4 },
        { stage: 'kessho', place: 3 },
      ],
      topPercent: 12,
      title: rarityTitle(12),
      readHits: 2,
      losers: 41,
      waza: ['スタートダッシュ'],
      record: '7戦3勝',
      answer: { strong: '空・風', nature: '負けずぎらい', growth: 'ふつう' },
    },
  ],
  [
    'bad',
    {
      ...base,
      name: 'もちお',
      look: 37,
      lookName: lookName(37),
      dayLabel: '12月27日の卵',
      head: '未勝利のまま引退',
      tone: 'bad',
      races: [
        { stage: 'maiden', place: 5 },
        { stage: 'maiden', place: 3 },
        { stage: 'maiden', place: 2 },
        { stage: 'maiden', place: 4 },
        { stage: 'maiden', place: 2 },
        { stage: 'maiden', place: 6 },
        { stage: 'maiden', place: 2 },
      ],
      topPercent: 58,
      title: rarityTitle(58),
      readHits: 1,
      losers: null,
      record: '7戦0勝',
      answer: { strong: '陸・晴れ', nature: '目立ちたがり', growth: '晩成' },
      frame: 'frame-sakura',
      stage: 'stage-yuki',
    },
  ],
];
mkdirSync('docs/sample/duck', { recursive: true });
for (const [name, d] of cards) writeFileSync(`docs/sample/duck/card-${name}.png`, await encodePng(renderKamoCard(d), colors, deflate));
for (const [name, d] of cards.filter(([n]) => n !== 'good'))
  writeFileSync(`docs/sample/duck/card-tall-${name}.png`, await encodePng(renderKamoCardTall(d), colors, deflate));
process.stdout.write(`引退カード: ${cards.map(([n]) => `docs/sample/duck/card-${n}.png`).join(' ')}\n`);
// 動くカード（GIF。D104）
for (const [name, d] of cards.filter(([n]) => n !== 'good')) {
  const t = Date.now();
  const g = kamoCardGif(d, colors);
  writeFileSync(`docs/sample/duck/card-${name}.gif`, g);
  const t2 = Date.now();
  const gt = kamoCardGif(d, colors, true);
  writeFileSync(`docs/sample/duck/card-tall-${name}.gif`, gt);
  process.stdout.write(`動くカード ${name}: 横 ${Math.round(g.length / 1024)}KB（${t2 - t}ms） 縦 ${Math.round(gt.length / 1024)}KB（${Date.now() - t2}ms）
`);
}
