/**
 * 字を大きくした引退カード（D401。スマホのタイムラインで読める大きさに）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { renderKamoCard, renderKamoCardTall, KAMO_CARD_H, KAMO_CARD_W, type KamoCardData } from '../src/pixel/kamo-card.ts';
import type { Raster } from '../src/pixel/raster.ts';
import { textWidth } from '../src/pixel/text.ts';
import { EN } from '../src/web/duck/strings-en.ts';
import { recordParts } from '../src/core/duckrace.ts';
import { WAZA_NAME } from '../src/core/duckwaza.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

const CARD: KamoCardData = {
  name: 'ターボ二世',
  look: 110,
  lookName: '',
  dayLabel: '12月27日の卵',
  head: 'G1 2着',
  tone: 'good',
  races: Array.from({ length: 12 }, (_, k) => ({ stage: 'kessho' as const, place: (k % 7) + 1 })),
  topPercent: 40,
  trials: 5,
  title: '方向音痴の 挑戦者',
  readHits: 3,
  readOf: 3,
  losers: null,
  waza: ['スタートダッシュ', 'くちばし一閃', '風よみ'],
  wazaRank: ['common', 'rare', 'common'],
  record: '12戦3勝',
  answer: { strong: '水・雨', nature: 'のんびり屋・まいご', growth: '晩成' },
};
/** 板の、ある四角の中の画素。 */
const area = (r: Raster, x: number, y: number, w: number, h: number): string =>
  Array.from({ length: h }, (_, k) => r.data.subarray((y + k) * r.w + x, (y + k) * r.w + x + w).join('')).join('/');
/** 右の列の左はし。 */
const RIGHT = 488;
/** 右の列の右どなり（内がわの枠まで）。 */
const side = (r: Raster): string => area(r, KAMO_CARD_W - 54, 130, 20, 440);
/** 右の列の右どなり（内がわの枠まで）と、答えの行の下（同じく）。はみ出した字がないかを見る。 */
const margins = (r: Raster): string[] => [side(r), area(r, RIGHT, 576, KAMO_CARD_W - 56 - RIGHT, 20)];

describe('引退カード（D401）', () => {
  it('いちばん長いレースの名前でも、英語でも、倍率つきの成績の札の字が、札からはみ出さない（D453）', () => {
    for (const plaque of [EN['{n}倍で {r} 優勝']!, '{n}倍で {r} 優勝'].map((x) => x.replace('{n}', '19.2').replace('{r}', 'KAMO DERBY')))
      expect(textWidth(plaque) * 2, plaque).toBeLessThanOrEqual(384);
  });
  it('人気薄で勝った倍率を成績の札に書いても、右の列とまわりは変わらない（D453）', () => {
    const [usual, upset] = [renderKamoCard({ ...CARD, head: 'G1 優勝' }), renderKamoCard({ ...CARD, head: 'G1 優勝', plaque: '16.0倍で G1 優勝' })];
    expect(area(upset, 52, 492, 400, 80)).not.toBe(area(usual, 52, 492, 400, 80));
    expect(area(upset, 452, 120, KAMO_CARD_W - 452, 480)).toBe(area(usual, 452, 120, KAMO_CARD_W - 452, 480));
    expect(area(upset, 32, 120, 20, 480)).toBe(area(usual, 32, 120, 20, 480));
  });
  it('成長の型が、横にも縦にも載る', () => {
    const other = { ...CARD, answer: { ...CARD.answer!, growth: '早熟' } };
    expect(area(renderKamoCard(other), RIGHT, 470, 656, 110)).not.toBe(area(renderKamoCard(CARD), RIGHT, 470, 656, 110));
    expect(renderKamoCardTall(other).data).not.toEqual(renderKamoCardTall(CARD).data);
  });

  it('わざは、いちばんめずらしい1つだけ', () => {
    const one = renderKamoCard({ ...CARD, waza: ['くちばし一閃'], wazaRank: ['rare'] });
    expect(one.data).toEqual(renderKamoCard(CARD).data);
  });

  it('長い言葉でも、枠と、答えの下の余白にはみ出さない（日本語も英語も）', () => {
    const clean = margins(renderKamoCard({ ...CARD, name: '', title: '', record: '', races: [], head: '', answer: null, readHits: 0 }));
    const long: KamoCardData[] = [
      {
        ...CARD,
        name: 'ながいなまえのか',
        head: '未勝利のまま引退',
        answer: { strong: '陸・水・空・晴れ', nature: '目立ちたがり・負けずぎらい', growth: 'ふつう' },
      },
      { ...CARD, races: Array.from({ length: 20 }, () => ({ stage: 'junkessho' as const, place: 6 })), title: 'こわいもの知らずの シルバーコレクター' },
      {
        ...CARD,
        en: true,
        answer: { strong: 'Land, Water, Sky, Sunny', nature: 'Attention seeker, Lost-in-the-sky', growth: 'Early bloomer' },
        record: '12 races, 3 wins',
      },
      { ...CARD, rankReal: true, topPercent: 1, trials: 1200 },
      { ...CARD, place: { n: 2, of: 7 } },
      { ...CARD, answer: null, losers: 12 },
    ];
    // 本当に出る見出しと戦績（日本語・英語）の、すべての組
    const heads = ['未勝利のまま引退', '重賞まで', 'Lまで', 'G2 勝ち', 'G1 優勝', 'G1 3着', 'G1 出走', 'KAMO CUP 優勝', 'KAMO CUP 出走', 'KAMO DERBY 出走'];
    for (const head of heads)
      for (const runs of [9, 14])
        for (const en of [false, true]) {
          const races = Array.from({ length: runs }, () => ({ stage: 'maiden' as const, place: 2 }));
          long.push({ ...CARD, en, head: en ? toEnglish(head) : head, races, record: recordParts({ races }, en).head });
        }
    for (const [k, d] of long.entries()) expect(margins(renderKamoCard(d)), String(k)).toEqual(clean);
  });

  it('どのわざの英語の名前も、2けたの戦績のとなりで、枠にはみ出さない', () => {
    const clean = side(renderKamoCard({ ...CARD, name: '', title: '', record: '', races: [], head: '', answer: null, readHits: 0 }));
    const over = Object.values(WAZA_NAME).filter((name) => {
      const card = { ...CARD, en: true, races: [], title: '', answer: null, record: '20 starts, 10 wins', waza: [toEnglish(name)] };
      return side(renderKamoCard(card)) !== clean;
    });
    expect(over).toEqual([]);
  });

  it('珍しいカモ（上位20%まで）は、戦績のとなりに、わざのかわりに「上位〇%」を載せる（D460）', () => {
    const top = (topPercent: number, waza = CARD.waza): string => area(renderKamoCard({ ...CARD, topPercent, ...(waza && { waza }) }), RIGHT, 210, 656, 60);
    expect(top(4)).not.toBe(top(40));
    expect(top(4)).not.toBe(top(5));
    expect(top(4, ['風よみ'])).toBe(top(4));
    expect(side(renderKamoCard({ ...CARD, en: true, topPercent: 4, record: '20 starts, 10 wins' }))).toBe(side(renderKamoCard({ ...CARD, en: true })));
  });

  it('同じめずらしさのわざなら、あとから覚えたほう（KAMO CUP で覚える「金のくちばし」がカードに残る）', () => {
    const two = renderKamoCard({ ...CARD, waza: ['ながれ星', '金のくちばし'], wazaRank: ['legend', 'legend'] });
    expect(two.data).toEqual(renderKamoCard({ ...CARD, waza: ['金のくちばし'], wazaRank: ['legend'] }).data);
  });

  it('長い性格の組も、2つとも載る', () => {
    const nature = '目立ちたがり・負けずぎらい';
    const both = renderKamoCard({ ...CARD, answer: { ...CARD.answer!, nature } });
    expect(both.data).not.toEqual(renderKamoCard({ ...CARD, answer: { ...CARD.answer!, nature: '目立ちたがり' } }).data);
  });

  it('KAMO CUP の着順の見出しにも、英語がある', () => {
    expect(toEnglish('KAMO CUP 6着')).toBe('KAMO CUP, 6th');
  });

  it('大きさは 1200×630 のまま', () => {
    const r = renderKamoCard(CARD);
    expect([r.w, r.h]).toEqual([KAMO_CARD_W, KAMO_CARD_H]);
  });
});
