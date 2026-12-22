/**
 * 引退したあとに「明日、このカモの子の卵が届く」と伝える欄（D387）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { newCareer } from '../src/core/duckrace.ts';
import { tomorrowHtml, tomorrowOf } from '../src/web/duck/tomorrow-view.ts';

const DATE = '2026-12-22';
/** 生まれつきは水がいちばん得意で、調教で陸のほうが高くなったカモ。 */
const born = newCareer(DATE, 'tomorrow-test');
const career = {
  ...born,
  name: 'ガー子',
  egg: { ...born.egg, run: 4, swim: 7, fly: 4 },
  ability: { ...born.ability, run: 9, swim: 7, fly: 4 },
};
const pictures = { duckSvg: '<svg data-duck></svg>', eggSvg: '<svg data-egg-pic></svg>' };

describe('明日の卵に出すもの（D387）', () => {
  it('子が受け継ぎやすいのは、育ったあとではなく、生まれつきの得意', () => {
    expect(tomorrowOf(career, { date: DATE, days: [DATE], dayTurned: false })?.best).toBe('swim');
  });

  it('連続の日数は、今日と明日を数える（端末の図鑑に今日がまだなくても）', () => {
    expect(tomorrowOf(career, { date: DATE, days: [DATE], dayTurned: false })?.nextStreak).toBe(2);
    expect(tomorrowOf(career, { date: DATE, days: ['2026-12-21'], dayTurned: false })?.nextStreak).toBe(3);
  });

  it('前の日のカモと、開いたまま0時をまたいだときは出さない（子の卵は、もう届いている）', () => {
    expect(tomorrowOf(career, { date: '2026-12-23', days: [DATE], dayTurned: false })).toBeNull();
    expect(tomorrowOf(career, { date: DATE, days: [DATE], dayTurned: true })).toBeNull();
  });
});

describe('明日の卵の欄（D387）', () => {
  const base = { name: 'ガー子', best: 'swim', nextStreak: 2 } as const;

  it('だれの子の卵が、いつ届くか・受け継ぎやすい得意・明日で連続何日かが分かる', () => {
    const html = tomorrowHtml(base, pictures);
    expect(html).toContain('明日の0時、ガー子の子の卵が届きます');
    expect(html).toContain('生まれつきの得意「水」');
    expect(html).toContain('連続2日');
    expect(html).toContain('data-duck');
    expect(html).toContain('data-egg-pic');
  });

  it('カモの名前は、HTML として読まれない', () => {
    expect(tomorrowHtml({ ...base, name: '<b>' }, pictures)).toContain('&lt;b&gt;の子の卵');
  });
});
