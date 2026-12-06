/**
 * カードの見本をまとめて描く（開発用。D168 からのカードの見た目の見直しに使う）。サーバーを立てずに、決まった中身で描く。
 * 引退カード（横・縦）・的中カード（単勝・2連単・ワイド・ひとりだけ・英語）・挑戦状カード・サイトのカード・毎日の予告カードを PNG にする。
 * 使い方: tsx scripts/card-samples.ts <出力のフォルダ>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { renderKamoCard, renderKamoCardTall, type KamoCardData } from '../src/pixel/kamo-card.ts';
import { renderHitCard, type HitCardData } from '../src/pixel/hit-card.ts';
import { renderDuelCard } from '../src/pixel/duel-card.ts';
import { renderSiteCard } from '../src/pixel/site-card.ts';
import { renderDailyCard } from '../src/pixel/daily-card.ts';
import { EVENTS } from '../src/core/duckevent.ts';
import { encodePng, type Raster } from '../src/pixel/raster.ts';
import { rarityTitle } from '../src/core/duckrace.ts';
import { PALETTES } from '../src/generated/art.ts';
import { log } from '../src/server/log.ts';

const out = process.argv[2] ?? 'card-samples';
mkdirSync(out, { recursive: true });
const colors = PALETTES.jikkyo!.colors;
/** 絵を PNG にして、見本の置き場に名前をつけて書き出す。 */
const save = async (name: string, r: Raster) =>
  writeFileSync(join(out, `${name}.png`), await encodePng(r, colors, (raw) => Promise.resolve(new Uint8Array(deflateSync(raw)))));

const retire: KamoCardData = {
  name: 'ソラマメ',
  look: 530,
  lookName: '',
  dayLabel: '11月18日の卵',
  head: 'G1 優勝',
  tag: '最終戦で G1 へ',
  tone: 'win',
  races: [
    { stage: 'maiden', place: 2 },
    { stage: 'maiden', place: 1 },
    { stage: 'yosen', place: 1 },
    { stage: 'junkessho', place: 3 },
    { stage: 'junkessho', place: 1 },
    { stage: 'g2', place: 1 },
    { stage: 'kessho', place: 1 },
  ],
  topPercent: 1,
  trials: 500,
  rankReal: true,
  title: rarityTitle(1),
  readHits: 3,
  readOf: 3,
  losers: 12,
  // わざの段（D372）: めったに出ないわざは黄、まぼろしのわざは橙
  waza: ['スタートダッシュ', 'くちばし一閃', '金のくちばし', '風よみ'],
  wazaRank: ['common', 'rare', 'legend', 'common'],
  // 隠れていた答え（D355。性格が2つで長いとき、横のカードは1つ目だけ）
  answer: { strong: '水・空・雨', nature: '目立ちたがり・負けずぎらい' },
};
const lose: KamoCardData = {
  ...retire,
  name: 'ポチャ丸',
  look: 210,
  head: '未勝利のまま引退',
  tag: null,
  tone: 'bad',
  races: retire.races.slice(0, 5).map((x, k) => ({ stage: 'maiden', place: [6, 5, 4, 6, 3][k]! })),
  topPercent: 62,
  title: rarityTitle(62),
  readHits: 1,
  losers: null,
  waza: [],
};
const hitWin: HitCardData = {
  dayLabel: '11月18日の夜',
  raceName: 'KAMO CUP 本戦',
  lane: 6,
  name: 'アオバ',
  look: 64,
  odds: 18.4,
  total: 312,
  winners: 9,
  title: '大穴師',
};
const hitEx: HitCardData = { ...hitWin, kind: 'exacta', second: { lane: 3, name: 'ドテ', look: 120 }, odds: 48.2, winners: 2 };
const hitWide: HitCardData = { ...hitWin, kind: 'wide', second: { lane: 1, name: 'キララ', look: 310 }, odds: 6.1, winners: 41 };
const hitSolo: HitCardData = { ...hitWin, total: 1, winners: 1, title: null };
const hitEn: HitCardData = { ...hitEx, en: true, dayLabel: 'Nov 18 night', raceName: 'KAMO CUP main race', title: 'Longshot Hunter' };

await save('retire-win', renderKamoCard(retire));
await save('retire-lose', renderKamoCard(lose));
await save('retire-tall', renderKamoCardTall(retire));
// 本物のプレイヤーが30人に届かない日の「〇人中 △位」（D342）
const few: KamoCardData = { ...retire, rankReal: false, topPercent: 40, trials: 300, place: { n: 2, of: 7 } };
await save('retire-place', renderKamoCard(few));
await save('retire-place-tall', renderKamoCardTall(few));
await save('retire-place-en', renderKamoCard({ ...few, en: true, answer: { strong: 'Water, Sky, Rain', nature: 'Attention seeker, Lost-in-the-sky' } }));
await save('hit-win', renderHitCard(hitWin));
await save('hit-exacta', renderHitCard(hitEx));
await save('hit-wide', renderHitCard(hitWide));
await save('hit-solo', renderHitCard(hitSolo));
await save('hit-en', renderHitCard(hitEn));
await save(
  'duel',
  renderDuelCard({
    owner: 'しずかなカモ使い',
    name: 'ソラマメ',
    look: 530,
    stage: 'G1 優勝',
    stable: true,
    courseName: '田んぼの用水路コース',
    weather: 'hare',
    weatherLabel: '晴れ',
  }),
);
await save(
  'duel-rain',
  renderDuelCard({
    owner: 'あおいカモ使い',
    name: 'ポチャ丸',
    look: 210,
    stage: '未勝利',
    stable: false,
    courseName: '屋上から飛び立つコース',
    weather: 'ame',
    weatherLabel: '雨',
  }),
);
await save(
  'duel-wind',
  renderDuelCard({
    owner: 'カモ使い',
    name: 'キララ',
    look: 310,
    stage: '重賞',
    stable: false,
    courseName: '坂の町コース',
    weather: 'kaze',
    weatherLabel: '風',
  }),
);
await save('site', renderSiteCard());
await save(
  'daily',
  renderDailyCard({
    date: '2026-11-20',
    event: EVENTS[5]!,
    going: 'omo',
    yesterday: { date: '2026-11-19', players: 312, mabo: 3, race: { name: 'KAMO CUP 本戦', bets: 83, hits: 4, winner: 'アオバ' } },
  }),
);
await save('daily-quiet', renderDailyCard({ date: '2026-11-20', event: EVENTS[0]!, going: 'ryo', yesterday: null }));
log.info(`カードの見本を ${out} に描きました`);
