/**
 * 疲れ（D447）の見せ方のテスト: 絵の上の札・ふきだし・札のひとこと。元気なうちは、何も出さない。
 */
import { describe, expect, it } from 'vitest';
import type { Plan } from '../src/core/duckplanrules.ts';
import { TIRED_MAX } from '../src/core/ducktired.ts';
import { howPlan } from '../src/web/duck/how-plan.ts';
import { EN } from '../src/web/duck/strings-en.ts';
import { restNeed, tiredNote, tiredSay, tiredTagHtml } from '../src/web/duck/tired-view.ts';
import { newCareer, raceOptions, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { FIELD_RULES, rulesFrom, TIRED_RULES } from '../src/core/duckrules.ts';

/** ついている目盛りの数。 */
const lit = (level: number): number => tiredTagHtml(level).split('class="on"').length - 1;

describe('疲れの見せ方（D447）', () => {
  it('元気なうちは、札もふきだしも、札のひとことも出さない', () => {
    expect(tiredTagHtml(0)).toBe('');
    expect(tiredSay(0)).toBe('');
    for (const plan of ['win', 'drill', 'up'] as const) expect(tiredNote(plan, 0)).toBe('');
  });

  it('疲れの数だけ目盛りがつき、半分までは疲れぎみ、その先はくたくた', () => {
    expect([1, 2, 3, TIRED_MAX].map((level) => lit(level))).toEqual([1, 2, 3, TIRED_MAX]);
    expect([1, 2, 3, TIRED_MAX].map((level) => (tiredTagHtml(level).includes('くたくた') ? 'くたくた' : '疲れぎみ'))).toEqual([
      '疲れぎみ',
      '疲れぎみ',
      'くたくた',
      'くたくた',
    ]);
  });

  it('疲れている日は、どの札で抜けるかを、札に書く。「きたえる」では、もっと疲れる（D454）', () => {
    const notes = (['win', 'up', 'drill'] as Plan[]).map((plan) => tiredNote(plan, 2));
    expect(notes).toEqual(['疲れが全部抜ける', '疲れが少し抜ける', 'もっと疲れる']);
    for (const text of [...notes, tiredSay(1), tiredSay(TIRED_MAX)]) if (text) expect(EN[text], text).toBeTruthy();
  });

  it('疲れていても、やる気があれば、やる気のことも言う（疲れた言葉と大きな火が食いちがわない。D449）', () => {
    expect(([-2, 0, 1, 2] as const).map((mood) => tiredSay(2, mood))).toEqual([
      'ちょっと、疲れたな',
      'ちょっと、疲れたな',
      '疲れたけど、走る！',
      '疲れたけど、走る！',
    ]);
    expect(tiredSay(TIRED_MAX, 2)).toBe('くたくたでも、走る！');
    expect(tiredSay(0, 2)).toBe('');
    for (const text of [tiredSay(1, 1), tiredSay(TIRED_MAX, 1)]) expect(EN[text], text).toBeTruthy();
  });

  it('走ったら引退する1戦では、疲れが抜けるとは言わない', () => {
    const race: RaceRecord = { stage: 'yosen', place: 1, training: 'run', splits: [], plan: 'drill' };
    /** L のクラスで、races 戦きたえたカモ。 */
    const drilled = (races: number): Career => ({
      ...newCareer(rulesFrom(TIRED_RULES), 'last'),
      stage: 'yosen',
      races: Array.from({ length: races }, () => race),
    });
    const option = raceOptions(drilled(5), 'last')[0]!;
    expect(restNeed(drilled(5), option)).toBe(TIRED_MAX);
    expect(restNeed(drilled(19), option)).toBe(0);
    expect(restNeed(drilled(5), { ...option, cup: 0 })).toBe(0);
  });

  it('遊び方には、始まる日から、疲れの説明が入る', () => {
    for (const english of [false, true]) {
      expect(howPlan(english, TIRED_RULES)).toMatch(english ? /tired/i : /疲れ.*全部抜け/s);
      expect(howPlan(english, FIELD_RULES)).not.toMatch(/全部抜け|wears off/);
      expect(howPlan(english, TIRED_RULES)).not.toContain('@');
    }
  });
});
