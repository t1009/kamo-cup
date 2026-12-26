/**
 * 「おまかせで出走」のレースとエサの選び方（src/core/duckauto.ts。D137・D365）のテスト。
 * 画面（src/web/duck/main.ts の autoPick）と、動画のカモを探す道具（scripts/story-plan.ts）が同じものを使う。
 */
import { describe, expect, it } from 'vitest';
import { autoFood, autoOption, autoOptionFor, foodKnowledge, runsTrained } from '../src/core/duckauto.ts';
import { BASE_FOODS, FOOD_SECTION, newCareer, raceOptions, type BaseFood, type RaceOption, type RaceRecord, type Section } from '../src/core/duckrace.ts';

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
const ran = (food?: RaceRecord['food'], clues: RaceRecord['clues'] = {}): Pick<RaceRecord, 'food' | 'clues'> => ({ food, clues });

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

/** kinds の区間があるコースの札（コースのほかは同じ）。 */
const card = (kinds: readonly Section[], grade?: RaceOption['grade']): RaceOption => ({
  ...option(),
  course: { ...option().course, segments: kinds.map((kind) => ({ kind, len: 60 })) },
  ...(grade ? { grade } : {}),
});

describe('チャンスで鍛えた区間があるコース（D393）', () => {
  const CARDS = [card(['fly', 'swim']), card(['run', 'swim']), card(['fly', 'run'])];

  it('鍛えた区間がないコースなら、その区間があるコースの中で、合いそうの印が強い札にする', () => {
    expect(autoOptionFor(CARDS, [null, null, null], 'run')).toBe(1);
    expect(autoOptionFor(CARDS, ['○', '△', '◎'], 'run')).toBe(2);
  });

  it('いつもの札にその区間があるとき・鍛えていないとき・どの札にもないときは、いつもの札', () => {
    expect(autoOptionFor(CARDS, [null, null, null], 'swim')).toBe(0);
    expect(autoOptionFor(CARDS, [null, null, null], null)).toBe(0);
    expect(autoOptionFor([CARDS[0]!, card(['swim'])], [null, null], 'run')).toBe(0);
  });

  it('同じ格の札を先に選ぶ（区間のために、格上のレースに出さない）', () => {
    expect(autoOptionFor([card(['fly'], 'junkessho'), card(['run'], 'g2'), card(['run'], 'junkessho')], ['◎', '○', null], 'run')).toBe(2);
  });

  it('その区間が、格上のレースにしかなければ、いつもの札のまま。格下にあれば、そちらにする', () => {
    expect(autoOptionFor([card(['fly']), card(['run'], 'junkessho')], [null, null], 'run')).toBe(0);
    expect(autoOptionFor([card(['fly'], 'g2'), card(['run'], 'kessho'), card(['run'], 'junkessho')], ['◎', '◎', null], 'run')).toBe(2);
    expect(autoOptionFor([card(['fly'], 'junkessho'), card(['run'])], ['◎', null], 'run')).toBe(1);
  });

  it('おまかせで走るコースに、鍛えた区間があるか（格上にしかなければ、ない）', () => {
    expect(runsTrained(CARDS, [null, null, null], 'run')).toBe(true);
    expect(runsTrained([CARDS[0]!], [null], 'run')).toBe(false);
    expect(runsTrained([card(['fly']), card(['run'], 'junkessho')], [null, null], 'run')).toBe(false);
  });
});

describe('おまかせのエサ（D137）', () => {
  it('好物が分からなければ、いちばん長い区間に合うエサ', () => {
    const o = option();
    const f = autoFood([], o);
    expect(FOOD_SECTION[f as BaseFood]).toBe(longestOf(o));
  });

  it('版12からは、勝ったあとはお祝いケーキ。続けて勝っても、2回続けてケーキにはしない（D388）', () => {
    const o = option();
    const won = { ...ran('aona'), place: 1 };
    expect(autoFood([won], o, 12)).toBe('cake');
    expect(autoFood([won], o, 11)).not.toBe('cake');
    expect(autoFood([won, { ...ran('cake'), place: 1 }], o, 12)).not.toBe('cake');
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

  it('きらいと分かったエサは、前の回に使っていなくても選ばない（3つ目の候補でも。6回目のレビュー）', () => {
    const o = option();
    const usual = autoFood([], o);
    for (const other of BASE_FOODS.filter((f) => f !== usual)) expect(autoFood([ran(usual, { liked: 'dislike' }), ran(other)], o)).not.toBe(usual);
  });
});

describe('エサの分かったこと（D366 の6回目のレビュー。画面とおまかせが同じものを使う）', () => {
  it('使ったエサの順・好物・きらい', () => {
    const k = foodKnowledge([ran('aona', { liked: 'love' }), ran(), ran('pan', { liked: 'dislike' }), ran('sakana', { loveSection: 'swim' })]);
    expect(k.history).toEqual(['aona', 'pan', 'sakana']);
    expect([...k.loved]).toEqual(['aona', 'sakana']);
    expect([...k.disliked]).toEqual(['pan']);
  });
});
