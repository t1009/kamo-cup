/**
 * G1 のクラスで負けたわけと、いちばん強い日に負けたわけ（D453。辛口レビュー10組の「G1 は1日中同じコースなのに『ちがうコースへ』と言われる」）。
 * G1 のクラスでは、遅かった区間が今日の G1 に出るなら、「きたえる」（仕上げにもなる）と名ざしする。読みメモの「得意」と食いちがうことは言わない。
 */
import { describe, expect, it } from 'vitest';
import { coursesFor, type Entrant, type Section } from '../src/core/duckrace.ts';
import { placeReason, type PlaceReason, type ReasonMore } from '../src/core/duckreason.ts';
import { FACT, REASON_WORDS, STORY, TIP } from '../src/core/duckreasonwords.ts';
import { rulesFrom, TIRED_RULES } from '../src/core/duckrules.ts';
import { placeSummaryHtml } from '../src/web/duck/reason-view.ts';

/** 陸 → 水のコース。 */
const COURSE = coursesFor(rulesFrom(TIRED_RULES)).find((x) => x.segments.map((g) => g.kind).join('-') === 'run-swim')!;
/** 相手の速さ（1羽だけ、ずっと速い）。 */
const RIVALS = [9, 6, 5, 4, 3];
/** 前へ行く相手の数（前にも後ろにも、得がない流れ）。 */
const FRONTS = 2;
/** 力 power・調子 cond の、k 番目のカモ（0 が自分。性格は、前も後ろも得がない）。 */
const duck = (power: number, k: number, cond = 0): Entrant => ({
  name: `d${String(k)}`,
  lane: k + 1,
  look: 0,
  ability: { run: power, swim: power, fly: power, stamina: 5, quirk: 'majime', weather: 'kaze' },
  cond,
  tactic: k > 0 && k <= FRONTS ? 'senko' : 'jizai',
});
/** 陸と水のタイム（秒）で、自分がいちばん遅い区間を決める。 */
interface Times {
  run: number;
  swim: number;
}
/** 陸で 1.7秒、水で 0.2秒おくれた。 */
const SLOW_RUN: Times = { run: 11.7, swim: 10.2 };
/** 力が下のほうのカモが、5着で負けたわけ。 */
function why(more: ReasonMore, { run, swim }: Times = SLOW_RUN, power = 3.5): PlaceReason {
  const field = [duck(power, 0, more.tired ?? 0), ...RIVALS.map((x, k) => duck(x, k + 1))];
  const table = [[run, swim, 0], ...RIVALS.map((_, k) => [10 + 0.1 * k, 10 + 0.1 * k, 0])];
  const result = {
    order: [1, 2, 3, 4, 0, 5],
    pace: 'mid' as const,
    effects: [],
    events: [],
    table,
    splits: table.map(([a = 0, b = 0]) => [a, a + b]),
  };
  return placeReason(field, result, 0, COURSE, 'hare', null, { rules: TIRED_RULES, plan: 'win', leanKnown: true, ...more });
}
/** 種を変えて、何度も負けたわけ。 */
const many = (more: ReasonMore, times?: Times): PlaceReason[] => Array.from({ length: 30 }, (_, seed) => why({ ...more, seed }, times));
/** まだ仕上げの途中の、G1 のクラス。 */
const G1: NonNullable<ReasonMore['g1']> = { polish: ['run', 'swim'] };
/** 次の一手の文。 */
const tips = (list: readonly PlaceReason[]): (string | undefined)[] => list.map((r) => r.tip?.text);
/** 画面の1枠の文。 */
const shown = (r: PlaceReason): string => placeSummaryHtml(r, { place: '5着', retired: false, planned: true });

describe('G1 のクラスで負けたわけ', () => {
  it('コースを変えることはすすめず、遅かった区間を「きたえる」と言う', () => {
    for (const r of many({ g1: G1 })) {
      expect([TIP.drill, TIP.drillOnly]).toContain(r.tip?.text);
      expect(r.tip?.section).toBe('run');
      expect(shown(r)).toMatch(/「きたえる」で、陸を/);
      expect(shown(r)).not.toMatch(/コースへ/);
    }
  });
  it('わけで、もう区間を名ざしした日は、同じことをくり返さない', () => {
    const gap = many({ g1: G1 }).find((r) => r.fact === STORY.gap)!;
    expect(gap.tip).toEqual({ text: TIP.drillOnly, section: 'run', rank: 6 });
  });
  it('仕上げが3つそろったら「きたえる」をすすめない。きたえた日なら「勝ちにいく」と言う', () => {
    const full = { polish: [] };
    expect(tips(many({ g1: full }))).not.toContain(TIP.drill);
    expect(new Set(tips(many({ g1: full, plan: 'drill' })))).toEqual(new Set([TIP.ready]));
  });
  it('次で引退になりうる日は、遅くなる「きたえる」をすすめない', () => {
    expect(new Set(tips(many({ g1: G1, risk: 'lose' })))).toEqual(new Set([TIP.risky]));
    // ほかのクラスでも、G1 に挑んで負けた日でも
    expect(new Set(tips(many({ risk: 'lose' })))).toEqual(new Set([TIP.risky]));
    for (const power of [3.5, 5.5]) expect(why({ g1: G1, risk: 'lose', plan: 'up' }, undefined, power).tip?.text).not.toMatch(/きたえる/);
    expect(why({ g1: G1, risk: 'lose', plan: 'up' }).tip?.text).toBe(TIP.risky);
  });
  it('次がかならず最後のレースなら、札の話も「力をつけるだけ」も言わない', () => {
    for (const plan of ['win', 'drill', 'up'] as const) expect(new Set(tips(many({ g1: G1, risk: 'last', plan })))).toEqual(new Set([undefined]));
  });
  it('遅かった区間が、今日の G1 に出ないなら、その区間ではなく、仕上げをすすめる', () => {
    expect(new Set(tips(many({ g1: { polish: ['swim', 'fly'] } })))).toEqual(new Set([TIP.polish]));
  });
  it('ほかのクラスでは、前のまま', () => {
    expect(new Set(tips(many({})))).toEqual(new Set([TIP.train]));
  });
});

describe('読みメモの「得意」と食いちがわない', () => {
  const good: Section[] = ['run'];
  it('「得意」と書いてある区間を、遅かった・きたえようと言わない', () => {
    for (const r of [...many({ good }), ...many({ good, g1: G1 })]) expect(r.tip?.section).toBeUndefined();
  });
  it('G1 のクラスなら、仕上げをすすめる', () => {
    expect(new Set(tips(many({ good, g1: G1 })))).toEqual(new Set([TIP.polish]));
  });
});

describe('いちばん強い日に負けたわけ', () => {
  it('いちばん強い日だったことと、どこで離されたかを言う', () => {
    for (const r of many({ peak: true })) {
      expect(r.fact).toBe(FACT.peakGap);
      expect(r.words).toMatchObject({ s: '陸', n: '1.7' });
    }
  });
  it('わずかな差・離されていない負けでは、それに合う言い方をする', () => {
    expect(why({ peak: true }, { run: 10.1, swim: 10.1 }).fact).toBe(FACT.peakClose);
    expect(why({ peak: true }, { run: 10.3, swim: 10.3 }).fact).toBe(FACT.peakLost);
  });
  it('きたえた疲れで遅かった日は、疲れのほうを言う', () => {
    const tired = -0.2;
    const r = why({ peak: true, tired, stillTired: true, plan: 'drill' }, undefined, 7);
    expect(r.fact).toBe(FACT.tired);
  });
});

it('「気にせず」とは、どの文でも言わない（引退が近い日にも出る）', () => {
  expect(REASON_WORDS.filter((x) => /気にせず|気にしなくて/.test(x))).toEqual([]);
});
