/**
 * KAMO DERBY と格上の G1（版22。D402）の、サーバーの再現・今日の順位の点・見出しのテスト（別の目のレビューで見つかったもの）。
 */
import { describe, expect, it } from 'vitest';
import { planCards } from '../src/core/duckplan.ts';
import { advance, careerScore, newCareer, type Career, type RaceRecord, type Rival } from '../src/core/duckrace.ts';
import { rulesFrom, YOUNG_RULES } from '../src/core/duckrules.ts';
import { careerHead, playTurn, type TurnChoice } from '../src/core/duckturn.ts';
import { DERBY_CUP } from '../src/core/duckyoung.ts';
import { replayTurns } from '../src/server/kamo.ts';

const DAY = rulesFrom(YOUNG_RULES);
/** 強敵1羽と人のカモ3羽が届いたときの、対戦の番号。 */
const MATCH = 7;

/** KAMO DERBY の札が出るところまで走ったカモと、その手順。 */
function toDerby(): { key: string; c: Career; turns: TurnChoice[] } {
  for (let k = 0; ; k++) {
    const key = `derby${String(k)}`;
    let c: Career = { ...newCareer(DAY, key), name: 'テスト' };
    const turns: TurnChoice[] = [];
    while (c.stage !== 'retired') {
      const cards = planCards(c, key, true);
      const { plan, option, training, food, race } = cards.at(-1)!;
      if (race.cup === DERBY_CUP) return { key, c, turns };
      const turn: TurnChoice = { plan, option, training, food, ...(c.races.length > 0 ? { tactic: 'jizai' } : {}) };
      turns.push(turn);
      c = playTurn(c, key, turn).career;
    }
  }
}

/** 記録のとおりに走ったカモ。 */
function ran(races: readonly [RaceRecord['stage'], number][]): Career {
  let c = newCareer(DAY, 'score');
  for (const [stage, place] of races) c = advance(c, { stage, place, training: 'rest', splits: [] }, false);
  return c;
}

describe('KAMO DERBY に人のカモが出たとき', () => {
  it('サーバーの再現で、人のカモの着順がそのカモの記録に入る（今日の強敵の席は数えない）', () => {
    const { key, c, turns } = toDerby();
    const me = c.ability;
    const ghost = (name: string, gid: number, run: number): Rival => ({ name, look: 1, ability: { ...me, run }, cond: 0, tactic: 'jizai', owner: name, gid });
    const rivals: Rival[] = [{ ...ghost('強敵', 1, 9), favorite: true }, ghost('い', 2, 9), ghost('ろ', 3, 5), ghost('は', 4, 1)];
    const { plan, option, training, food } = planCards(c, key, true)[0]!;
    const last: TurnChoice = { plan, option, training, food, tactic: 'jizai', match: MATCH };
    const out = playTurn(c, key, last, false, rivals);
    const places = ['い', 'ろ', 'は'].map((name) => out.result.order.findIndex((i) => out.prep.field[i]!.name === name) + 1);
    const { faced } = replayTurns(
      key,
      { date: DAY, eggNo: 0, name: 'テスト', turns: [...turns, last] },
      [],
      new Map([[MATCH, { raceNo: turns.length, rivals }]]),
    );
    expect(faced.map((x) => [x.gid, x.ghostPlace])).toEqual([2, 3, 4].map((gid, k) => [gid, places[k]]));
  });

  it('KAMO DERBY の強い CPU は「今日の強敵」ではないので、先着の数を残さない', () => {
    const { key, c } = toDerby();
    const { plan, option, training, food } = planCards(c, key, true)[0]!;
    expect(playTurn(c, key, { plan, option, training, food, tactic: 'jizai' }).career.races.at(-1)!.honmei).toBeUndefined();
  });
});

describe('格上の G1 と、今日の順位の点', () => {
  it('格上の G1 で大きく負けても、重賞を勝ったカモより上にはならない', () => {
    const tried = ran([
      ['maiden', 1],
      ['yosen', 1],
      ['kessho', 8],
    ]);
    const won = ran([
      ['maiden', 1],
      ['yosen', 1],
      ['g2', 1],
    ]);
    const close = ran([
      ['maiden', 1],
      ['yosen', 1],
      ['junkessho', 2],
    ]);
    expect(careerScore(won)).toBeGreaterThan(careerScore(tried));
    expect(careerScore(close)).toBeGreaterThan(careerScore(tried));
    // 格上の G1 を勝てば、G1 のクラスに上がった分と優勝の分がつく
    expect(
      careerScore(
        ran([
          ['maiden', 1],
          ['yosen', 1],
          ['kessho', 1],
        ]),
      ),
    ).toBeGreaterThan(careerScore(won));
  });

  it('見出しは、格上の G1 の着順より、重賞の勝ちを先に', () => {
    const base = ran([
      ['maiden', 1],
      ['yosen', 1],
      ['junkessho', 1],
      ['kessho', 8],
    ]);
    expect(careerHead({ ...base, stage: 'retired', endReason: 'haitai' })).toBe('G3 勝ち');
    const tried = ran([
      ['maiden', 1],
      ['yosen', 1],
      ['kessho', 2],
    ]);
    expect(careerHead({ ...tried, stage: 'retired', endReason: 'haitai' })).toBe('G1 2着');
  });
});
