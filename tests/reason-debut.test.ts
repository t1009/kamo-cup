/**
 * 1戦目に負けたわけ（D454。はじめて来た人のレビューの「3着のわけが『力は負けていない。次こそ』で、わけになっていない」）。
 * 1戦目は走るところを選ばないので、「前へ」「後ろから」の話をしない。どの区間で離されたかと、次の画面の札で伸ばせる区間を言う。
 */
import { describe, expect, it } from 'vitest';
import { coursesFor, type Entrant } from '../src/core/duckrace.ts';
import { placeReason, type PlaceReason, type ReasonMore } from '../src/core/duckreason.ts';
import { STORY, TIP } from '../src/core/duckreasonwords.ts';
import { rulesFrom, TIRED_RULES } from '../src/core/duckrules.ts';
import { placeSummaryHtml } from '../src/web/duck/reason-view.ts';

/** 陸 → 水のコース。 */
const COURSE = coursesFor(rulesFrom(TIRED_RULES)).find((x) => x.segments.map((g) => g.kind).join('-') === 'run-swim')!;
/** 相手の速さ。 */
const RIVALS = [5, 5, 4, 4, 3];
/** 性格に合うところが、まんなかではないカモ（前の採点なら「前へか後ろからを走らせると」と言う）。 */
const duck = (power: number, k: number): Entrant => ({
  name: `d${String(k)}`,
  lane: k + 1,
  look: 0,
  ability: { run: power, swim: power, fly: power, stamina: 5, quirk: 'nonbiri', weather: 'kaze' },
  cond: 0,
  tactic: k === 1 || k === 2 ? 'senko' : 'jizai',
});
/** 力 power・運 swing のカモが、陸と水を run・swim 秒で走って3着だったわけ。 */
function why(more: ReasonMore, power: number, { run, swim }: { run: number; swim: number }, swing: number): PlaceReason {
  const field = [{ ...duck(power, 0), swing }, ...RIVALS.map((x, k) => duck(x, k + 1))];
  const table = [[run, swim, 0], ...RIVALS.map((_, k) => [10 + 0.1 * k, 10 + 0.1 * k, 0])];
  const result = { order: [1, 2, 0, 3, 4, 5], pace: 'mid' as const, effects: [], events: [], table, splits: table.map(([a = 0, b = 0]) => [a, a + b]) };
  return placeReason(field, result, 0, COURSE, 'hare', null, { rules: TIRED_RULES, plan: 'win', ...more });
}
/** 種を変えて、何度も負けたわけ。 */
const many = (more: ReasonMore, power: number, times: { run: number; swim: number }, swing = 0): PlaceReason[] =>
  Array.from({ length: 30 }, (_, seed) => why({ ...more, seed }, power, times, swing));
/** 画面の1枠の文。 */
const shown = (r: PlaceReason): string => placeSummaryHtml(r, { place: '3着', retired: false, planned: true });
/** 水で 1.4秒おくれた。 */
const SLOW_SWIM = { run: 10.1, swim: 11.4 };

/** 転んで負けたわけ。 */
const tripped = (more: ReasonMore): PlaceReason => {
  const field = [duck(5, 0), ...RIVALS.map((x, k) => duck(x, k + 1))];
  const table = field.map((_, k) => [10 + 0.1 * k, 10, 0]);
  const effects = [{ i: 0, kind: 'trip' as const, tick: 1 }] as unknown as Parameters<typeof placeReason>[1]['effects'];
  const result = { order: [1, 2, 0, 3, 4, 5], pace: 'mid' as const, effects, events: [], table, splits: table.map(([a = 0, b = 0]) => [a, a + b]) };
  return placeReason(field, result, 0, COURSE, 'hare', null, { rules: TIRED_RULES, plan: 'win', ...more });
};

describe('これは運、のくり返し', () => {
  it('はじめのうちは「選び方のせいではない」と言い、何戦も走ったカモには、くり返さない（D454）', () => {
    expect(tripped({}).tip?.text).toBe(TIP.accident);
    expect(tripped({ seasoned: true }).fact).toMatch(/転んだ/);
    expect(tripped({ seasoned: true }).tip).toBeUndefined();
  });
});

describe('1戦目に負けたわけ', () => {
  it.each([3, 4.5, 7])('力 %d: まだ見ていない「前へ」「後ろから」の話をしない', (power) => {
    for (const r of many({ debut: true }, power, SLOW_SWIM)) expect(shown(r)).not.toMatch(/前へ|後ろから|走るところ/);
  });
  it('力が上でも、レースで起きたことを言い、遅かった区間を「きたえる」と言う', () => {
    for (const r of many({ debut: true }, 7, SLOW_SWIM)) {
      expect(Object.values(STORY)).toContain(r.fact);
      expect(r.tip).toMatchObject({ section: 'swim' });
      expect(shown(r)).toMatch(/「きたえる」で、水を/);
    }
  });
  it('わけで、もう区間を名ざしした日は、同じことをくり返さない', () => {
    const gap = many({ debut: true }, 7, SLOW_SWIM).find((r) => r.fact === STORY.gap)!;
    expect(gap.tip?.text).toBe(TIP.drillOnly);
  });
  it('運が悪かった日も、次の画面で選べることを言う', () => {
    const [r] = many({ debut: true, motivation: 1 }, 7, SLOW_SWIM, -0.3);
    expect(r?.fact).toMatch(/運/);
    expect(r?.tip).toMatchObject({ text: TIP.drill, section: 'swim' });
  });
  it('2戦目からは、前のまま（走るところの採点をする）', () => {
    expect(many({}, 7, SLOW_SWIM).some((r) => /前へ|後ろから/.test(shown(r)))).toBe(true);
  });
});
