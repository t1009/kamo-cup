/**
 * プレスキットの素材を集める（P6・D181。npm run build の中で、vite build のあとに実行）。
 * ロゴ・キービジュアル・アイコンは src/web/public から、画面と GIF と動画は docs/sample から写し、カードはその場で描く。
 * 全部を zip（まとめてダウンロード用）にもする。置き場所は dist/press（git には入れない。Service Worker もしまわない）。
 * 使い方: tsx scripts/build-press.ts [出力のフォルダ（既定 dist/press）]
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { PRESS_FILES, PRESS_ZIP } from '../src/server/presskit.ts';
import { renderKamoCard, type KamoCardData } from '../src/pixel/kamo-card.ts';
import { renderHitCard } from '../src/pixel/hit-card.ts';
import { renderDuelCard } from '../src/pixel/duel-card.ts';
import { renderDailyCard } from '../src/pixel/daily-card.ts';
import { encodePng, type Raster } from '../src/pixel/raster.ts';
import { rarityTitle } from '../src/core/duckrace.ts';
import { EVENTS } from '../src/core/duckevent.ts';
import { PALETTES } from '../src/generated/art.ts';
import { log } from '../src/server/log.ts';

const out = process.argv[2] ?? 'dist/press';
mkdirSync(out, { recursive: true });
const colors = PALETTES.jikkyo!.colors;
/** zip の中のファイルの日付（1980年1月1日。0 のままだと、日付がおかしいと言う道具がある）。 */
const DOS_DATE = (0 << 9) | (1 << 5) | 1;

/** 描いたカードを PNG で書く。 */
const png = (r: Raster): Promise<Uint8Array> => encodePng(r, colors, (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))));

/** 見本の引退カード（G1 優勝・上位1%）。 */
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
  title: rarityTitle(1),
  readHits: 3,
  readOf: 3,
  losers: 12,
  waza: ['スタートダッシュ', '風よみ'],
};

/** 素材の名前ごとの作り方（写す元のファイルか、描く関数）。 */
const sources: Record<string, string | (() => Promise<Uint8Array>)> = {
  'kamo-cup-key-visual.png': 'src/web/public/kamo-cup-og.png',
  'kamo-cup-logo.png': 'src/web/public/kamo-cup-title.png',
  'kamo-cup-logo-small.png': 'src/web/public/kamo-cup-header.png',
  'kamo-cup-icon.png': 'src/web/public/kamo-icon-512.png',
  'card-retire.png': () => png(renderKamoCard(retire)),
  'card-hit.png': () =>
    png(
      renderHitCard({
        dayLabel: '11月18日の夜',
        raceName: 'KAMO CUP 本戦',
        kind: 'exacta',
        lane: 6,
        name: 'アオバ',
        look: 64,
        second: { lane: 3, name: 'ドテ', look: 120 },
        odds: 48.2,
        total: 312,
        winners: 2,
        title: '大穴師',
      }),
    ),
  'card-duel.png': () =>
    png(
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
    ),
  'card-daily.png': () =>
    png(
      renderDailyCard({
        date: '2026-11-20',
        event: EVENTS[5]!,
        going: 'omo',
        yesterday: { date: '2026-11-19', players: 312, mabo: 3, race: { name: 'KAMO CUP 本戦', bets: 83, hits: 4, winner: 'アオバ' } },
      }),
    ),
  'screen-egg.png': 'docs/sample/duck/d01-egg.png',
  'screen-paddock.png': 'docs/sample/duck/d03-race-pick.png',
  'screen-race.png': 'docs/sample/duck/d06-race-b.png',
  'screen-result.png': 'docs/sample/duck/d10-result.png',
  'screen-retire.png': 'docs/sample/duck/d12-retire.png',
  'card-retire.gif': 'docs/sample/duck/card-win.gif',
  'kamo-cup-teaser-15s.mp4': 'docs/sample/video/kamo-cup-teaser-15s.mp4',
};

/** 画面・GIF・動画の元を置く場所（docs/ は公開リポジトリに入れないので、クローンしただけのときはない。D378）。 */
const SAMPLE_DIR = 'docs/sample';
const hasSamples = existsSync(SAMPLE_DIR);
if (!hasSamples) log.warn(`${SAMPLE_DIR} がないので、画面・GIF・動画の素材は入れずにプレスキットを作ります`);

const zipped: { name: string; data: Uint8Array }[] = [];
for (const f of PRESS_FILES) {
  const src = sources[f.file];
  if (src === undefined) throw new Error(`作り方のない素材: ${f.file}`);
  let data: Uint8Array;
  if (typeof src === 'string') {
    if (!hasSamples && src.startsWith(`${SAMPLE_DIR}/`)) continue;
    if (!existsSync(src)) throw new Error(`素材の元がない: ${src}（npm run build・npm run video・scripts/duck-shots.ts で作る）`);
    copyFileSync(src, join(out, f.file));
    data = new Uint8Array(readFileSync(src));
  } else {
    data = await src();
    writeFileSync(join(out, f.file), data);
  }
  zipped.push({ name: f.file, data });
}
writeFileSync(join(out, PRESS_ZIP), zipStore(zipped));
process.stdout.write(`プレスキット: ${out}（素材 ${String(zipped.length)}・${PRESS_ZIP}）\n`);
log.info('プレスキットの素材を集めました');

/** CRC-32（zip の中身の確かめ用）。 */
function crc32(b: Uint8Array): number {
  let c = ~0;
  for (const byte of b) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

/**
 * 圧縮しない zip（画像と動画はもう縮んでいるので、まとめるだけ）。ファイル名は UTF-8 の印をつける。
 * 中身・各ファイルの見出し・目次・終わりの順に並べる（zip の決まりの最小限）。
 */
function zipStore(files: readonly { name: string; data: Uint8Array }[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.name);
    const crc = crc32(f.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(12, DOS_DATE, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, f.data.length, true);
    local.setUint32(22, f.data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, f.data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint16(14, DOS_DATE, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, f.data.length, true);
    cen.setUint32(24, f.data.length, true);
    cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + f.data.length;
  }
  const cenSize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const buf = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0;
  for (const a of all) {
    buf.set(a, p);
    p += a.length;
  }
  return buf;
}
