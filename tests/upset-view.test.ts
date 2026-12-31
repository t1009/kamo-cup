/**
 * 人気薄で G1 を勝ったことを言う・今日の G1 に合わない卵を知らせる（D453。辛口レビューの「16.0倍で勝ったのに、結果もカードも触れない」）。
 */
import { describe, expect, it } from 'vitest';
import type { NestEgg } from '../src/core/ducknest.ts';
import { SECTIONS, type Course, type Section } from '../src/core/duckrace.ts';
import { coursesFor } from '../src/core/duckcourse.ts';
import { rulesFrom, TIRED_RULES } from '../src/core/duckrules.ts';
import { eggLine } from '../src/web/duck/nest-view.ts';
import { keepUpset, parseUpset, upsetHead, upsetOf, upsetText, upsetWhen } from '../src/web/duck/upset-view.ts';

/** 得意な区間が section の、巣の卵。 */
const egg = (section: Section): NestEgg => ({ id: 1, name: 'ソラマメ', look: 0, section, stars: 0 });
/** 選んだ卵の文。 */
const said = (section: Section | null, course: Course): string => eggLine(section && egg(section), course);

describe('人気薄で G1 を勝った', () => {
  it('10倍からを人気薄と言う。G1 と、最後の1戦だけ。負けたら言わない', () => {
    const win = { stage: 'kessho', place: 1 } as const;
    expect(upsetOf(win, 16, null)).toEqual({ odds: 16, race: 'G1' });
    expect(upsetOf(win, 9.9, null)).toBeNull();
    expect(upsetOf(win, null, null)).toBeNull();
    expect(upsetOf({ stage: 'kessho', place: 2 }, 16, null)).toBeNull();
    expect(upsetOf({ stage: 'junkessho', place: 1 }, 16, null)).toBeNull();
    expect(upsetOf(win, 19.2, 'KAMO CUP')).toEqual({ odds: 19.2, race: 'KAMO CUP' });
  });
  it('倍率と、レースを言う', () => {
    expect(upsetText({ odds: 16, race: 'G1' })).toBe('16.0倍の人気薄で G1 を勝った！');
  });
  it('引退カードの成績の札には、そのレースの優勝が成績のときだけ、倍率をつける', () => {
    expect(upsetHead({ odds: 16, race: 'G1' }, 'G1 優勝')).toBe('16.0倍で G1 優勝');
    expect(upsetHead({ odds: 16, race: 'G1' }, 'KAMO CUP 2着')).toBeNull();
    expect(upsetHead({ odds: 16, race: 'KAMO CUP' }, 'KAMO CUP 優勝')).toBe('16.0倍で KAMO CUP 優勝');
    expect(upsetHead(null, 'G1 優勝')).toBeNull();
  });
  it('引退の思い出の「G1 で1着」は、G1 を人気薄で勝ったときだけ言いかえる（最後の1戦の話にはしない）', () => {
    expect(upsetWhen({ odds: 16, race: 'G1' }, 'G1')).toBe('16.0倍の人気薄で G1 を勝った！');
    expect(upsetWhen({ odds: 16, race: 'KAMO CUP' }, 'G1')).toBeNull();
    expect(upsetWhen({ odds: 16, race: 'KAMO CUP' })).toBe('16.0倍の人気薄で KAMO CUP を勝った！');
    expect(upsetWhen(null)).toBeNull();
  });
  it('そのカモの記録だけを読む。こわれた記録は、なかったことにする', () => {
    const duck = { date: '2027-01-02', eggNo: 1 };
    const saved = keepUpset(duck, { odds: 16, race: 'G1' }, null);
    expect(parseUpset(saved, duck)).toEqual({ odds: 16, race: 'G1' });
    expect(parseUpset(saved, { ...duck, eggNo: 2 })).toBeNull();
    for (const broken of [null, '', '{', '{"duck":"2027-01-02:1"}', '[]', '{"duck":"2027-01-02:1","odds":"<b>","race":"G1"}'])
      expect(parseUpset(broken, duck)).toBeNull();
  });
  it('2回あれば、最後の1戦の勝ち、同じなら倍率の高いほうを残す', () => {
    const duck = { date: '2027-01-02', eggNo: 1 };
    const first = keepUpset(duck, { odds: 16, race: 'G1' }, null);
    expect(parseUpset(keepUpset(duck, { odds: 12, race: 'G1' }, first), duck)?.odds).toBe(16);
    expect(parseUpset(keepUpset(duck, { odds: 12, race: 'KAMO CUP' }, first), duck)?.race).toBe('KAMO CUP');
    expect(parseUpset(keepUpset({ ...duck, eggNo: 2 }, { odds: 12, race: 'G1' }, first), { ...duck, eggNo: 2 })?.odds).toBe(12);
  });
});

describe('次の日の卵の1行', () => {
  it('どのカモが残した卵かを、いちばん上で言う（D454）', () => {
    expect(said('run', coursesFor(rulesFrom(TIRED_RULES))[0]!)).toMatch(/^ソラマメが残した陸の卵：陸がいちばん得意/);
    expect(said(null, coursesFor(rulesFrom(TIRED_RULES))[0]!)).toMatch(/ふつうの卵/);
  });
});

describe('今日の G1 に合わない卵', () => {
  const pool = coursesFor(rulesFrom(TIRED_RULES), 'kessho');
  /** 陸のない G1 のコース。 */
  const noRun = pool.find((x) => x.segments.every((g) => g.kind !== 'run'))!;
  it('卵の得意な区間が、今日の G1 に出なければ、そう言う', () => {
    expect(said('run', noRun)).toMatch(/が残した陸の卵：陸がいちばん得意.*今日の G1 に、陸はない/s);
  });
  it('出る区間の卵と、ふつうの卵には言わない', () => {
    for (const s of SECTIONS.filter((x) => noRun.segments.some((g) => g.kind === x))) expect(said(s, noRun)).not.toMatch(/G1/);
    expect(said(null, noRun)).not.toMatch(/G1/);
  });
});
