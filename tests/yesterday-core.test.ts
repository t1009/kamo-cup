/**
 * 昨日のカモ（D466）のゲームの計算のテスト: 出走表に入る・最後の大一番には入らない・走った記録に、先着したことが残る。
 */
import { describe, expect, it } from 'vitest';
import { fillFavorites, seatRivals } from '../src/core/duckfavorite.ts';
import { careerRecord, newCareer, type Rival } from '../src/core/duckrace.ts';
import { rulesFrom } from '../src/core/duckrules.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { planPick } from './e2e/picks.ts';

const DAY = rulesFrom(36);
/** 昨日のカモの、引退の記録の番号と、その印（未勝利戦のクラス）。 */
const RUN_ID = 7;
const MARK = { run: RUN_ID, level: 0 };
/** 昨日のカモ（power は、陸・水・空とスタミナの能力）。 */
function yesterday(power: number): Rival {
  const duck = newCareer(DAY, 'きのう');
  const ability = { ...duck.ability, run: power, swim: power, fly: power, stamina: power };
  return { name: 'ゴマ丸', look: 3, ability, cond: 0, tactic: 'senko', owner: 'わたし', own: true, yesterday: MARK, record: careerRecord(duck) };
}
/** 昨日のカモではない、いつもの相手。 */
function usual(name: string, owner: string): Rival {
  const { look, ability, cond, tactic } = yesterday(5);
  return { name, look, ability, cond, tactic, owner };
}
/** 1戦走る。 */
function race(power: number): ReturnType<typeof playTurn> {
  const career = { ...newCareer(DAY, 'きょう'), name: 'ユズ丸' };
  return playTurn(career, 'きょう', planPick(career, 'きょう'), false, [yesterday(power)]);
}

describe('昨日のカモが、相手に出る（D466）', () => {
  it('出走表に、印のついたまま1羽だけ入る。ほかの人のカモには数えない', () => {
    const { prep, career } = race(1);
    const seated = prep.field.filter((x) => x.yesterday?.run === RUN_ID);
    expect(seated.map((x) => [x.name, x.own, x.owner])).toEqual([['ゴマ丸', true, undefined]]);
    expect(career.races[0]!.beat).toBe(0);
  });

  it('先着したら、そのカモの記録の番号が残る。とどかなければ残らない', () => {
    expect(race(0).career.races[0]!.passed).toBe(RUN_ID);
    expect(race(10).career.races[0]!.passed).toBeUndefined();
  });

  it('席に入るのは、そのカモのクラスのレースだけ。ほかのクラスと、最後の大一番（KAMO DERBY・KAMO CUP）には入らない', () => {
    const other = usual('ターボ', 'となり');
    const list = [yesterday(5), other];
    expect(seatRivals(list, { g1: false, level: 0 })).toEqual(list);
    expect(seatRivals(list, { g1: false, level: 1 })).toEqual([other]);
    expect(seatRivals(list, { g1: false, level: null })).toEqual([other]);
  });

  it('同じ名前の前のカモが今日の強敵でも、昨日のカモは外さない', () => {
    const list = [
      { ...usual('ゴマ丸', 'わたし'), favorite: true },
      { ...yesterday(5), yesterday: { run: RUN_ID, level: 3 } },
    ];
    expect(seatRivals(list, { g1: true, level: 3 })).toEqual(list);
  });

  it('今日の強敵が足りないときに、昨日のカモを強敵に作りかえない', () => {
    const runner = { ...yesterday(9), lane: 1, owner: undefined };
    const cpu = { ...yesterday(3), lane: 2, owner: undefined, own: false };
    expect(fillFavorites([runner, cpu], 1, (x) => x).map((x) => x.favorite ?? false)).toEqual([false, true]);
  });
});
