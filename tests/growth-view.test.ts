/**
 * 成長の型（早熟・ふつう・晩成）を、読めたあとはいつも見せる（D400。持ち主の「成長タイプが1回しか出ない」）。
 * 3戦目のあとに読めて、いちばん強い1戦まであと何戦かと、戦い方を言う（D452）のテスト。
 */
import { describe, expect, it } from 'vitest';
import type { GrowthType } from '../src/core/duckgrowth.ts';
import { growthOf, newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { g1CourseOf } from '../src/core/duckgoal.ts';
import { rulesFrom, TIRED_RULES } from '../src/core/duckrules.ts';
import { growthLine, growthNewsHtml, growthSay, growthText, maidenRule } from '../src/web/duck/growth-view.ts';
import { pageHtml } from '../src/web/duck/pages.ts';
import { EN } from '../src/web/duck/strings-en.ts';

const DAY = rulesFrom(19);
/** n 戦走ったカモ。 */
const raced = (n: number, key = 'g', stage: Stage = 'yosen'): Career => ({
  ...newCareer(DAY, key),
  stage,
  races: Array.from({ length: n }, (): RaceRecord => ({ stage: 'maiden', place: 2, training: 'run', splits: [], plan: 'win' })),
});
/** その成長の型のカモの鍵。 */
const keyOf = (type: GrowthType, day = DAY): string =>
  Array.from({ length: 50 }, (_, k) => `g${String(k)}`).find((key) => growthOf(newCareer(day, key)) === type)!;
const [EARLY, USUAL, LATE] = [keyOf('soujuku'), keyOf('futsu'), keyOf('bansei')];
/** 疲れの決まり（版33）の日。 */
const NEW_DAY = rulesFrom(TIRED_RULES);
/** 1戦目のあとは、今日の G1 の区間をきたえつづけて、n 戦走ったカモ。 */
const drilled = (n: number, key: string): Career => ({
  ...newCareer(NEW_DAY, key),
  stage: 'yosen',
  races: raced(n, key).races.map((race, k) => ({ ...race, training: g1CourseOf(NEW_DAY).segments[0]!.kind, plan: k > 0 ? 'drill' : 'win' })),
});

describe('成長の型の見せ方（D400・D452）', () => {
  it('3戦走るまでは出さない。そのあとは、いつも出す', () => {
    for (const n of [0, 1, 2]) expect(growthLine(raced(n))).toBe('');
    for (const n of [3, 4, 7, 12]) expect(growthLine(raced(n))).toContain('data-growth');
  });

  it('いちばん強い戦目と、そこまであと何戦かを言う', () => {
    expect(growthText(raced(3, EARLY))).toBe('早熟（いちばん強いのは6戦目。あと3戦）');
    expect(growthText(raced(4, USUAL))).toBe('ふつう（いちばん強いのは10戦目。あと6戦）');
    expect(growthText(raced(12, LATE))).toBe('晩成（いちばん強いのは14戦目。あと2戦）');
  });

  it('いちばん強い1戦の前と、過ぎたあとは、そう言う', () => {
    expect(growthText(raced(5, EARLY))).toBe('早熟（次が、いちばん強い1戦）');
    expect(growthText(raced(6, EARLY))).toBe('早熟（いちばん強い時期は過ぎた）');
    expect(growthText(raced(15, LATE))).toBe('晩成（いちばん強い時期は過ぎた）');
  });

  it('未勝利のまま引退する戦数が先に来る型は、そこまでに勝つことを言う（強い時期の話だけにしない）', () => {
    expect(growthText(raced(3, LATE, 'maiden'))).toBe('晩成（いちばん強いのは14戦目。その前に、9戦目までに1勝）');
    expect(growthText(raced(3, USUAL, 'maiden'))).toBe('ふつう（いちばん強いのは10戦目。その前に、8戦目までに1勝）');
    expect(growthText(raced(3, EARLY, 'maiden'))).toBe('早熟（いちばん強いのは6戦目。あと3戦）');
  });

  it('引退したカモは、何戦でも出す（残りの数は言わない）', () => {
    expect(growthLine({ ...raced(2), stage: 'retired' })).toContain('data-growth');
    expect(growthText(raced(7, LATE, 'retired'))).toBe('晩成（いちばん強いのは14戦目ごろ）');
  });

  it('3戦目の結果で1回だけ知らせ、型ごとの戦い方をそえる', () => {
    const news = [EARLY, USUAL, LATE].map((key) => growthNewsHtml(raced(2, key), raced(3, key)));
    for (const html of news) expect(html).toContain('成長の型が読めた');
    expect(news[0]).toContain('仕上げが2つになったら、強いうちに G1 へ');
    expect(news[1]).toContain('仕上げを2〜3つにしてから G1 へ');
    expect(news[2]).toContain('はじめは負けやすい。仕上げを3つにしてから G1 へ');
    expect(growthNewsHtml(raced(1), raced(2))).toBe('');
    expect(growthNewsHtml(raced(3), raced(4))).toBe('');
    // そのレースで引退したら、知らせない（答え合わせの画面に出る）
    expect(growthNewsHtml(raced(2), { ...raced(3), stage: 'retired' })).toBe('');
  });

  it('もう仕上げが2つあるカモには、これからきたえる話ではなく、足りていると言う', () => {
    for (const type of ['soujuku', 'futsu', 'bansei'] as const) {
      const key = keyOf(type, NEW_DAY);
      const news = growthNewsHtml(drilled(2, key), drilled(3, key));
      expect(news, type).toContain('仕上げは、もう2つ');
    }
  });

  it('未勝利戦の決まりの文は、型が読めるまで戦数をぼかし、読めたらそのカモの数を言う', () => {
    expect(maidenRule(raced(2, EARLY, 'maiden'))).toContain('7〜9戦（成長の型で変わる）');
    expect(maidenRule(raced(3, EARLY, 'maiden'))).toBe('未勝利戦は1着で L へ。7戦で勝てなければ引退（あと4戦）。');
    expect(maidenRule(raced(3, LATE, 'maiden'))).toBe('未勝利戦は1着で L へ。9戦で勝てなければ引退（あと6戦）。');
  });

  it('いちばん強い1戦の前だけ、カモが自分で言う', () => {
    expect(growthSay(raced(5, EARLY))).toBe('いま、最高に強い！');
    expect(growthSay(raced(9, USUAL))).toBe('いま、最高に強い！');
    for (const n of [2, 4, 6]) expect(growthSay(raced(n, EARLY))).toBe('');
    expect(EN['いま、最高に強い！']).toBeTruthy();
  });

  it('遊び方にも、3戦走ると分かると書く', () => {
    expect(pageHtml('how', '', '', false, DAY)).toContain('3戦走ると分かります');
  });
});
