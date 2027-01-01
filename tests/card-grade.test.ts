/**
 * 引退カードの、勝ちの大きさの見せ方（D459 の6周目。src/pixel/card-grade.ts）のテスト。
 * 辛口レビューの「7枚並べると同じカードの色ちがい」「いちばん偉いカモの見出しがいちばん小さい」。
 */
import { describe, expect, it } from 'vitest';
import { gradeOf, titleLay, type CardGrade } from '../src/pixel/card-grade.ts';
import { KAMO_CARD_H, KAMO_CARD_W, renderKamoCard, renderKamoCardTall, type KamoCardData } from '../src/pixel/kamo-card.ts';
import type { Raster } from '../src/pixel/raster.ts';
import type { Stage } from '../src/core/duckrace.ts';

/** 1戦だけの記録。 */
const ran = (stage: Stage, place: number, cup?: number): KamoCardData['races'][number] => ({ stage, place, ...(cup === undefined ? {} : { cup }) });
/** 見本のカード（成績の札の色まで同じにして、舞台だけをくらべる）。 */
const card = (races: KamoCardData['races'], more: Partial<KamoCardData> = {}): KamoCardData => ({
  name: 'シンジュ',
  look: 110,
  lookName: '',
  dayLabel: '1月2日',
  head: 'L まで',
  tone: 'good',
  races,
  topPercent: 40,
  trials: 5,
  title: '気の強い 会心のカモ',
  readHits: 0,
  readOf: 3,
  losers: null,
  ...more,
});
/** 板の、ある四角の中の画素。 */
const area = (r: Raster, x: number, y: number, w: number, h: number): string =>
  Array.from({ length: h }, (_, k) => r.data.subarray((y + k) * r.w + x, (y + k) * r.w + x + w).join('')).join('/');
/** 舞台の空の左のはし（カモと観客席にかからないところ）。 */
const sky = (data: KamoCardData): string => area(renderKamoCard(data), 52, 230, 60, 120);

/** 勝ちの大きさごとの記録。 */
const RUNS = {
  top: [ran('maiden', 1), ran('kessho', 1)],
  graded: [ran('maiden', 1), ran('junkessho', 1)],
  won: [ran('maiden', 1), ran('yosen', 5)],
  none: [ran('maiden', 3), ran('maiden', 4)],
};

describe('勝ちの大きさ', () => {
  it('G1 か最後の大舞台を勝った・重賞を勝った・1勝はした・勝っていない、の4つ', () => {
    expect(Object.values(RUNS).map((races) => gradeOf(races))).toEqual(['top', 'graded', 'won', 'none']);
    expect(gradeOf([ran('maiden', 1), ran('kessho', 1, 2)])).toBe('top');
    expect(gradeOf([ran('maiden', 1), ran('kessho', 2)])).toBe('won');
  });

  it('舞台の空が、4つともちがう', () => {
    expect(new Set(Object.values(RUNS).map((races) => sky(card(races)))).size).toBe(4);
  });

  it('買った舞台の背景があれば、勝ちの大きさで変えない', () => {
    const skies = Object.values(RUNS).map((races) => sky(card(races, { stage: 'stage-umi' })));
    expect(new Set(skies).size).toBe(1);
  });

  it('枠の色は、勝ちの大きさで変えない（買った枠の意味がなくなる。D170）', () => {
    const frames = Object.values(RUNS).map((races) => area(renderKamoCard(card(races)), 12, 12, KAMO_CARD_W - 24, 20));
    expect(new Set(frames).size).toBe(1);
  });

  it('縦のカードも、4つともちがう', () => {
    const skies = Object.values(RUNS).map((races) => area(renderKamoCardTall(card(races)), 84, 340, 60, 200));
    expect(new Set(skies).size).toBe(4);
  });
});

/** 右の列の、肩書きを書ける幅。 */
const WIDTH = KAMO_CARD_W - 56 - 488 - 8;
/** 肩書きの、いちばん大きい字の倍率。 */
const biggest = (title: string, grade: CardGrade): number => Math.max(...titleLay(title, WIDTH, grade).map((part) => part.scale));

describe('肩書きの大きさ', () => {
  const LONG = 'シルクハットの 強敵を倒したカモ';

  it('長い肩書きは、前の言葉だけを小さくして、うしろの言葉（何をしたカモか）を小さくしない', () => {
    const parts = titleLay(LONG, WIDTH, 'top');
    expect(parts.map((part) => part.text)).toEqual(['シルクハットの', '強敵を倒したカモ']);
    expect(parts.map((part) => part.scale)).toEqual([2, 3]);
  });

  it('勝っていないカモの肩書きを、G1 を勝ったカモより大きく書かない', () => {
    expect(biggest('気の強い 会心のカモ', 'none')).toBeLessThanOrEqual(biggest(LONG, 'top'));
    expect(biggest('気の強い 会心のカモ', 'top')).toBe(4);
  });

  it('カードの高さは変わらない', () => {
    expect(renderKamoCard(card(RUNS.top, { title: LONG })).h).toBe(KAMO_CARD_H);
  });
});
