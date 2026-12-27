/**
 * 短い距離のハイペース（決まりの版28。D425）と、KAMO CUP・KAMO DERBY の賞金（D426）のテスト。
 * 持ち主の「短距離は多少のハイペースでも前が残っていいかと」「KAMOCUPとKAMODERBYの賞金」。
 */
import { describe, expect, it } from 'vitest';
import { paceBurn, paceEnd, paceHint, paceReview, spurtCap, sprintHold } from '../src/core/duckpace.ts';
import { courseById, courseLength, coursesFor } from '../src/core/duckcourse.ts';
import type { PlanCard } from '../src/core/duckplan.ts';
import { placePrize } from '../src/core/duckprize.ts';
import { paceOffset, type Entrant } from '../src/core/duckrace.ts';
import { placeReason } from '../src/core/duckreason.ts';
import { rulesFor, SPRINT_RULES } from '../src/core/duckrules.ts';
import { DERBY_CUP } from '../src/core/duckyoung.ts';
import { howPlan } from '../src/web/duck/how-plan.ts';
import { gainText } from '../src/web/duck/plan-view.ts';
import { placeRowsHtml } from '../src/web/duck/reason-view.ts';
import { prizeHtml, type PrizeRun } from '../src/web/duck/retired-view.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

/** 1つ前の版。 */
const BEFORE = SPRINT_RULES - 1;

describe('短い距離のハイペース（版28）', () => {
  it('2026-12-28 の卵から', () => {
    expect(rulesFor('2026-12-27')).toBeLessThan(SPRINT_RULES);
    expect(rulesFor('2026-12-28')).toBeGreaterThanOrEqual(SPRINT_RULES);
  });
  it('前が残る割合は、60m で全部・120m で半分・180m からは0。版27までは、どの距離も0', () => {
    expect([60, 120, 180, 240].map((lengthM) => sprintHold(SPRINT_RULES, lengthM))).toEqual([1, 0.5, 0, 0]);
    expect([60, 120, 180, 240].map((lengthM) => sprintHold(BEFORE, lengthM))).toEqual([0, 0, 0, 0]);
  });
  it('60m のハイペースは、前の残り方・スタミナの減り・末脚の上限が、平均ペースと同じ', () => {
    for (const front of [true, false]) expect(paceEnd('high', front, 1)).toBeCloseTo(paceEnd('mid', front, 0));
    expect(paceBurn('high', 1)).toBeCloseTo(paceBurn('mid', 0));
    expect(spurtCap('high', 1)).toBeCloseTo(spurtCap('mid', 0));
    for (const stamina of [3, 5.5, 8])
      expect(paceOffset('nige', 1, 60, 'high', stamina, 'swim', 1)).toBeCloseTo(paceOffset('nige', 1, 60, 'mid', stamina, 'swim', 1));
  });
  it('スローと平均は、どの距離でも変わらない', () => {
    for (const pace of ['slow', 'mid'] as const) {
      expect(paceEnd(pace, true, 1)).toBe(paceEnd(pace, true, 0));
      expect(paceBurn(pace, 1)).toBe(paceBurn(pace, 0));
      expect(spurtCap(pace, 1)).toBe(spurtCap(pace, 0));
    }
  });
  it('出走前と、走ったあとの言葉も、短い距離では「前がばてて」と言わない。英語もある', () => {
    expect(paceHint('high', 0)).toBe('前がばてて、後ろが届きやすい');
    for (const hold of [0.5, 1]) {
      expect(paceHint('high', hold)).toMatch(/短い/);
      expect(paceReview('high', hold)).toMatch(/短い/);
      for (const text of [paceHint('high', hold), paceReview('high', hold)]) expect(toEnglish(text), text).not.toBe(text);
    }
    expect(paceHint('slow', 1)).toBe(paceHint('slow', 0));
  });
});

/** 前へ・後ろからの作戦で、ハイペースの courseId を走って4着だったときの、作戦の見立てと、作戦の行。 */
function highPace(courseId: string, tactic: 'nige' | 'oikomi', rules: number): { level: string; row: string } {
  const course = courseById(courseId)!;
  const ability = { run: 5, swim: 5, fly: 5, stamina: 5, smart: 5, spirit: 5 };
  const field = Array.from({ length: 6 }, (_, i) => ({
    name: `カモ${String(i)}`,
    look: i,
    ability,
    cond: 0,
    tactic: i === 0 ? tactic : 'jizai',
  })) as unknown as Entrant[];
  const result = { order: [1, 2, 3, 0, 4, 5], pace: 'high', effects: [], events: [] } as unknown as Parameters<typeof placeReason>[1];
  const reason = placeReason(field, result, 0, course, 'hare', null, { rules });
  return { level: reason.tactic, row: placeRowsHtml(reason, course) };
}

describe('着順のわけ（版28）', () => {
  const [m60, m120, m180] = [60, 120, 180].map(
    (lengthM) => coursesFor('2026-12-28', lengthM === 60 ? 'maiden' : 'kessho').find((x) => courseLength(x) === lengthM)!.id,
  ) as [string, string, string];
  it('短い距離のハイペースでは、前へ行ったのを悪かったと言わない。60m では、後ろからも得をしない', () => {
    expect([m60, m120, m180].map((id) => highPace(id, 'nige', SPRINT_RULES).level)).toEqual(['mid', 'mid', 'bad']);
    expect([m60, m120, m180].map((id) => highPace(id, 'oikomi', SPRINT_RULES).level)).toEqual(['mid', 'good', 'good']);
    expect([m60, m120, m180].map((id) => highPace(id, 'nige', BEFORE).level)).toEqual(['bad', 'bad', 'bad']);
  });
  it('作戦の行も「前のカモがばてて、後ろが届いた」と言わない', () => {
    expect(highPace(m60, 'nige', SPRINT_RULES).row).toContain(paceReview('high', 1));
    expect(highPace(m60, 'nige', BEFORE).row).toContain(paceReview('high', 0));
  });
});

/** 最後の1戦の札に出る、勝ったときの1行。 */
const last = (cup: number, prize: number): string =>
  gainText({
    card: { race: { cup } } as PlanCard,
    gain: { to: null, left: null, within: null, run: null, ticket: null, star: null, prize, stamina: false, tired: 'half' },
  });

describe('賞金の見せ方（版28）', () => {
  it('最後の1戦の札に、賞金が出る', () => {
    expect(last(0, 3000)).toBe('勝つと優勝！ 賞金 3,000 pt');
    expect(last(DERBY_CUP, 2000)).toBe('勝つと優勝！ 賞金 2,000 pt');
  });
  it('賞金ランキングの行: 順位・名前・賞金。名前は文字のまま出す。自分のカモには印', () => {
    const run: PrizeRun = { id: 5, rank: 1, name: '<b>', look: 1, head: 'G1 優勝', owner: '三丁目のたぬき', prize: 3250, mine: false };
    const html = prizeHtml(run);
    for (const text of ['href="/k/5"', '&lt;b&gt;', '3,250 pt', '三丁目のたぬき', 'r1']) expect(html).toContain(text);
    expect(html).not.toContain('あなたのカモ');
    expect(prizeHtml({ ...run, mine: true })).toContain('あなたのカモ');
  });
  it('遊び方にも、短い距離のことが書いてある（版28から。日本語と英語）', () => {
    for (const en of [false, true]) {
      const word = en ? '60 m' : '60m';
      expect(howPlan(en, SPRINT_RULES)).toContain(word);
      expect(howPlan(en, BEFORE)).not.toContain(word);
      expect(howPlan(en, SPRINT_RULES)).not.toContain('@');
    }
  });
});

describe('最後の1戦の賞金（版28）', () => {
  it('KAMO CUP は 3,000・1,200・600、KAMO DERBY は 2,000・800・400', () => {
    expect([1, 2, 3, 4].map((place) => placePrize(SPRINT_RULES, { grade: 'kessho', place, cup: 0 }))).toEqual([3000, 1200, 600, 0]);
    expect([1, 2, 3, 4].map((place) => placePrize(SPRINT_RULES, { grade: 'kessho', place, cup: DERBY_CUP }))).toEqual([2000, 800, 400, 0]);
  });
  it('版27までと、ほかのレースは前のまま', () => {
    expect(placePrize(BEFORE, { grade: 'kessho', place: 1, cup: 0 })).toBe(1000);
    expect(placePrize(SPRINT_RULES, { grade: 'kessho', place: 1, cup: null })).toBe(1000);
    expect(placePrize(SPRINT_RULES, { grade: 'g2', place: 2, cup: null })).toBe(150);
  });
});
