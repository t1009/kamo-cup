/**
 * 引退カードの着順の帯（D419。持ち主の「カードの見た目が悪いね」。20戦走ると、数字がマスにぎゅうぎゅうで読めなかった）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { rng } from '../src/core/duckrace.ts';
import { WIDE_STRIP, TALL_STRIP } from '../src/pixel/kamo-card.ts';
import { fitStrip, groupRaces, layStrip, type StripRace } from '../src/pixel/race-strip.ts';

/** 横のカードと縦のカードの、帯の幅。 */
const WIDE = 656;
const TALL = 960;
/** 「未:2 G3:1」の形から、帯に渡す戦の並びを作る。 */
const races = (text: string): StripRace[] =>
  text.split(' ').map((x) => {
    const [label = '', place = ''] = x.split(':');
    return { label, place: Number(place) };
  });
/** 持ち主の画面にあった、20戦のカモ。 */
const TWENTY = races('未:2 未:2 未:4 未:2 未:2 未:1 L:1 G3:3 G3:2 G3:2 G3:1 G3:1 G1:2 G1:2 G3:7 G1:2 G1:2 G3:4 G1:5 G1:5');
/** クラスが毎戦かわる20戦と、21戦目の KAMO CUP（いちばん場所をとる並び。版30。D432）。 */
const ZIGZAG: StripRace[] = [...Array.from({ length: 20 }, (_, k) => ({ label: k % 2 ? 'G1' : 'G3', place: 10 })), { label: 'SG', place: 10 }];

describe('着順の帯（D419）', () => {
  it('続けて走った同じクラスを、1つのかたまりにする', () => {
    expect(groupRaces(races('未:2 未:1 L:1 G3:3 G1:2 G3:1'))).toEqual([
      { label: '未', places: [2, 1] },
      { label: 'L', places: [1] },
      { label: 'G3', places: [3] },
      { label: 'G1', places: [2] },
      { label: 'G3', places: [1] },
    ]);
  });

  it('何戦走っても、全部の着順が、2段までで幅に入る', () => {
    for (const [width, sizes] of [[WIDE, WIDE_STRIP] as const, [TALL, TALL_STRIP] as const])
      for (const list of [races('未:1'), TWENTY, ZIGZAG]) {
        const { cells, rows } = layStrip(list, width, fitStrip(list, width, sizes));
        expect(rows).toBeLessThanOrEqual(2);
        expect(cells.filter((cell) => !cell.chip).map((cell) => Number(cell.text))).toEqual(list.map((race) => race.place));
        for (const cell of cells) expect(cell.x + cell.width).toBeLessThanOrEqual(width);
      }
  });

  it('クラスがどんな順でも、2段までに入る（横も縦も）', () => {
    const random = rng(419);
    const labels = ['未', 'L', 'G3', 'G2', 'G1'];
    for (let k = 0; k < 4000; k++) {
      const list = Array.from({ length: 1 + Math.floor(random() * 21) }, () => ({ label: labels[Math.floor(random() * labels.length)]!, place: 10 }));
      expect(layStrip(list, WIDE, fitStrip(list, WIDE, WIDE_STRIP)).rows).toBeLessThanOrEqual(2);
      expect(layStrip(list, TALL, fitStrip(list, TALL, TALL_STRIP)).rows).toBeLessThanOrEqual(2);
    }
  });

  it('20戦でも、数字は3倍の大きさのまま', () => {
    expect(fitStrip(TWENTY, WIDE, WIDE_STRIP).scale).toBe(3);
  });

  it('段が変わったら、続きのかたまりにもクラスの札をつける', () => {
    const list = races(Array.from({ length: 20 }, () => 'G3:4').join(' '));
    const { cells, rows } = layStrip(list, WIDE, fitStrip(list, WIDE, WIDE_STRIP));
    expect(cells.filter((cell) => cell.chip)).toHaveLength(rows);
  });
});
