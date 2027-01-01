/**
 * 格上と G1 に挑んだ負けは、引退の数（6着以下の2回続き・4着以下の3回続き）に入らない（決まりの版35。D458。持ち主の「はい、挑んだ大敗は数えない形で作って」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { bigLossRun } from '../src/core/duckdare.ts';
import { planCards } from '../src/core/duckplan.ts';
import { advance, newCareer, pastPeak, retireNote, retireRisk, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { DARE_RULES, FIELD_RULES, rulesFrom } from '../src/core/duckrules.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { tipsFor } from '../src/web/duck/ads.ts';
import { howRetire } from '../src/web/duck/how-rules.ts';
import { retireRuleText } from '../src/web/duck/retire-view.ts';
import { daredText, outLines, riskLine } from '../src/web/duck/status.ts';

const DAY = rulesFrom(DARE_RULES);
/** 前の決まりの日（疲れも、挑める回数もない日。引退の数え方は版34までと同じ）。 */
const OLD_DAY = rulesFrom(FIELD_RULES);

/** 1戦の記録（G3 は 'junkessho'・G1 は 'kessho'）。 */
const ran = (stage: RaceRecord['stage'], place: number, plan: RaceRecord['plan'] = 'win'): RaceRecord => ({ stage, place, plan, training: 'rest', splits: [] });
/** 記録の並びを、順に走らせる。 */
function runAll(c: Career, ...races: RaceRecord[]): Career {
  let out = c;
  for (const race of races) out = advance(out, race, false);
  return out;
}
/** L に上がったばかりのカモ。 */
const inL = (day = DAY): Career => runAll(newCareer(day, 'dare-key'), ran('maiden', 1));
/** G1 のクラスに上がったばかりのカモ。 */
const inG1 = (day = DAY): Career => runAll(inL(day), ran('yosen', 1), ran('junkessho', 1));
/** L のカモが、格上の G3 に挑んだ1戦。 */
const upG3 = (place: number): RaceRecord => ran('junkessho', place, 'up');
/** G1 に挑んだ1戦。 */
const upG1 = (place: number): RaceRecord => ran('kessho', place, 'up');

describe('挑んだ負けは、引退の数に入らない（D458）', () => {
  it('格上に挑んだ大敗が続いても、引退しない', () => {
    expect(runAll(inL(), upG3(6), upG3(6)).stage).toBe('yosen');
    expect(runAll(inG1(), upG1(10), upG1(8)).stage).toBe('kessho');
    expect(runAll(inL(OLD_DAY), upG3(6), upG3(6)).stage).toBe('retired');
  });

  it('挑んだ大敗をはさんでも、勝ちにいった大敗の続きは切れない。わけも、これまでどおり', () => {
    const c = runAll(inG1(), ran('junkessho', 6), upG1(8));
    expect([c.stage, bigLossRun(c)]).toEqual(['kessho', 1]);
    const out = runAll(c, ran('junkessho', 7));
    expect(out.stage).toBe('retired');
    expect(retireNote(out)).toBe('6着以下が2回続いたので、このレースで引退です');
  });

  it('挑んで5着以内なら、6着以下の続きは切れる', () => {
    expect(bigLossRun(runAll(inG1(), ran('junkessho', 6), upG1(5)))).toBe(0);
  });

  it('強い時期を過ぎてからの「4着以下の3回続き」にも、足さないし、切らない', () => {
    let c = inL();
    while (!pastPeak(c, c.races.length)) c = runAll(c, ran('yosen', 3));
    c = runAll(c, ran('yosen', 4), upG3(5), upG3(8));
    expect([c.stage, c.outRun]).toEqual(['yosen', 1]);
    expect(runAll(c, upG3(2)).outRun).toBe(0);
    expect(runAll(c, ran('yosen', 4), ran('yosen', 5)).stage).toBe('retired');
  });

  it('きたえて負けた分は、これまでどおり数える', () => {
    expect(runAll(inG1(), ran('g2', 6, 'drill'), ran('g2', 9, 'drill')).stage).toBe('retired');
  });
});

describe('引退の予告（D458）', () => {
  it('6着以下のあと、G1 と格上の札には予告を出さない。ほかの札と今日のカモの画面には出す', () => {
    const top = runAll(inG1(), ran('junkessho', 6));
    expect([retireRisk(top, 'junkessho'), retireRisk(top, 'g2'), retireRisk(top, 'kessho')]).toEqual([
      { kind: 'lose', from: 6 },
      { kind: 'lose', from: 6 },
      null,
    ]);
    expect(riskLine(top)).toContain('6着以下なら');
    const low = runAll(inL(), ran('yosen', 6));
    expect([retireRisk(low), retireRisk(low, 'junkessho')]).toEqual([{ kind: 'lose', from: 6 }, null]);
  });

  it('予告が言うとおりに引退する（札から走らせて、どの着順でもくいちがわない）', () => {
    for (let n = 0; n < 40; n++) {
      const key = `dare-${String(n)}`;
      let c: Career = { ...newCareer(DAY, key), name: 'モナカ' };
      while (c.stage !== 'retired') {
        const cards = planCards(c, key);
        for (const { plan, race } of cards) {
          const grade = race.grade ?? c.stage;
          const risk = retireRisk(c, grade);
          const out = [2, 4, 6].filter(
            (place) => advance(c, { ...ran(grade, place, plan), ...(race.cup === undefined ? {} : { cup: race.cup }) }, false).stage === 'retired',
          );
          const told = [2, 4, 6].filter((place) => risk?.kind === 'last' || (risk?.kind === 'lose' && place >= risk.from));
          expect(out).toEqual(race.cup === undefined ? told : [2, 4, 6]);
        }
        const card = cards[(n + c.races.length) % cards.length]!;
        c = playTurn(c, key, { plan: card.plan, option: card.option, training: card.training, food: card.food, tactic: 'jizai' }).career;
      }
    }
  });
});

describe('画面の文（D458）', () => {
  it('挑んで大敗した日は、引退の数に入らないと言う。引退した・大敗でない・挑んでいない・未勝利・前の決まりの日は、言わない', () => {
    const c = inG1();
    expect(daredText(c, runAll(c, upG1(8)))).toBe('挑んだ負けは、6着以下の続きに数えない');
    const last = runAll(c, upG1(8), upG1(8));
    for (const [before, after] of [
      [c, runAll(c, upG1(5))],
      [c, runAll(c, ran('junkessho', 6))],
      [last, runAll(last, upG1(8))],
      [inG1(OLD_DAY), runAll(inG1(OLD_DAY), upG1(8))],
    ] as const)
      expect(daredText(before, after)).toBe('');
    const maiden = newCareer(DAY, 'dare-key');
    expect(daredText(maiden, runAll(maiden, ran('yosen', 6, 'up')))).toBe('');
  });

  it('数えていない負けのあとに、数えたように言わない（レビューの指摘）', () => {
    let c = inL();
    while (!pastPeak(c, c.races.length)) c = runAll(c, ran('yosen', 3));
    /** race を走ったあとの、結果の画面の行。 */
    const lines = (before: Career, race: RaceRecord): string[] => {
      const after = runAll(before, race);
      return outLines(before, after, retireRisk(after)).filter(Boolean);
    };
    const fourth = runAll(c, ran('yosen', 4));
    expect(lines(c, ran('yosen', 4))).toEqual(['4着以下が、あと2回続くと引退']);
    expect(lines(fourth, upG3(8))).toEqual(['挑んだ負けは、6着以下の続きに数えない']);
    expect(lines(fourth, upG3(5))).toEqual([]);
    const sixth = runAll(inL(), ran('yosen', 6));
    expect(lines(sixth, upG3(8))).toEqual(['挑んだ負けは、6着以下の続きに数えない', '次に6着以下なら、引退']);
    expect(lines(inL(), ran('yosen', 6))).toEqual(['次も6着以下なら、引退']);
  });

  it('19戦を走って、G1 があと1回のカモも、次の G1 を勝てば最後の1戦がある', () => {
    let c = runAll(inG1(), upG1(3), upG1(3));
    while (c.races.length < 19) c = runAll(c, ran('junkessho', 3));
    expect(retireRisk(c)).toEqual({ kind: 'lose', from: 2 });
  });

  it('今日のカモの画面・遊び方・レース前のコツに、数えないことを書く。前の決まりの日には書かない', () => {
    expect(retireRuleText(runAll(inG1(), upG1(8)))).toMatch(/いま0回.*挑んだ負けは、負けの続きに数えません/);
    expect(retireRuleText(inG1(OLD_DAY))).not.toContain('挑んだ負け');
    expect(howRetire(false, DARE_RULES)).toContain('挑んだ負けは、どちらにも数えません');
    expect(howRetire(true, DARE_RULES)).toMatch(/do not count/);
    for (const en of [false, true]) expect(howRetire(en, FIELD_RULES)).not.toMatch(/数えません|do not count|@/);
    expect(tipsFor(DAY).join('')).toContain('挑んだ負けは、6着以下の続きに数えない');
    expect(tipsFor(OLD_DAY).join('')).not.toContain('挑んだ負け');
  });
});
