/**
 * 「おまかせで出走」のレースとエサの選び方（src/core/duckauto.ts。D137・D365）のテスト。
 * 画面（src/web/duck/main.ts の autoPick）と、動画のカモを探す道具（scripts/story-plan.ts）が同じものを使う。
 */
import { describe, expect, it } from 'vitest';
import { autoFood, autoOption } from '../src/core/duckauto.ts';
import { FOOD_SECTION, newCareer, raceOptions, type RaceOption, type RaceRecord } from '../src/core/duckrace.ts';

const DAY = '2026-12-06';
const KEY = 'auto-0';
/** 試すカモの、はじめのレースの札。 */
const option = (): RaceOption => raceOptions(newCareer(DAY, KEY), KEY)[0]!;
/** いちばん長い区間の種類（同じ長さなら前の区間）。 */
function longestOf(o: RaceOption): string {
  let top = o.course.segments[0]!;
  for (const g of o.course.segments) if (g.len > top.len) top = g;
  return top.kind;
}
/** エサだけを決めた、走ったレースの記録（エサの選び方に要るところだけ）。 */
const ran = (food: RaceRecord['food'], clues: RaceRecord['clues'] = {}): Pick<RaceRecord, 'food' | 'clues'> => ({ food, clues });

describe('おまかせのレース（D137）', () => {
  it('印がない（1戦目・まだ分からない）ならはじめの札', () => {
    expect(autoOption([null, null, null])).toBe(0);
  });

  it('合いそうの印がいちばん強い札。同じなら前の札。合わなさそうは、まだ分からないより後', () => {
    expect(autoOption(['○', '◎', '◎'])).toBe(1);
    expect(autoOption(['△', '？', '○'])).toBe(2);
    expect(autoOption(['△', '？'])).toBe(1);
  });
});

describe('おまかせのエサ（D137）', () => {
  it('好物が分からなければ、いちばん長い区間に合うエサ', () => {
    const o = option();
    const f = autoFood([], o);
    expect(FOOD_SECTION[f]).toBe(longestOf(o));
  });

  it('好物と分かったエサがあれば、それ。ただし2回続いたら、ほかのエサ（すねる）', () => {
    const o = option();
    expect(autoFood([ran('aona', { liked: 'love' })], o)).toBe('aona');
    expect(autoFood([ran('aona', { liked: 'love' }), ran('aona')], o)).not.toBe('aona');
  });

  it('きらいと分かったエサは選ばない', () => {
    const o = option();
    const usual = autoFood([], o);
    expect(autoFood([ran(usual, { liked: 'dislike' })], o)).not.toBe(usual);
  });
});
