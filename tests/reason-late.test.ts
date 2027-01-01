/**
 * 結果とお別れの画面で、本当でないことを言わない（D456）: 出遅れた最初の区間で差がついた日だけ、出遅れのせいにする。
 * 性格に合わないところを走った日と、寝ぼけた日は「これは運」と言わない。1着との差は、結果の画面と同じ。格上に挑んだだけのクラスを「かけ上がった」と言わない。
 */
import { describe, expect, it } from 'vitest';
import { careerMemories } from '../src/core/duckending.ts';
import { advance, coursesFor, newCareer, type Entrant, type RaceRecord, type RaceResult, type Stage, type Tactic } from '../src/core/duckrace.ts';
import { clockGap, clockTotal } from '../src/core/duckclock.ts';
import type { Quirk } from '../src/core/duckquirk.ts';
import { placeReason, type PlaceReason, type ReasonMore } from '../src/core/duckreason.ts';
import { CAUSE, PLAN_TIPS, TIP } from '../src/core/duckreasonwords.ts';
import { rulesFrom, TRIES_RULES } from '../src/core/duckrules.ts';
import { planCards } from '../src/core/duckplan.ts';
import { careerHead, playTurn } from '../src/core/duckturn.ts';

/** 陸 → 水のコース。 */
const COURSE = coursesFor(rulesFrom(TRIES_RULES)).find((x) => x.segments.map((g) => g.kind).join('-') === 'run-swim')!;
/** 相手の速さ。 */
const RIVALS = [5, 5, 4, 4, 3];
/** 速さ power・性格 quirk・作戦 tactic のカモ。 */
const duck = (power: number, quirk: Quirk, tactic: Tactic): Entrant => ({
  name: `d${String(power)}`,
  lane: 1,
  look: 0,
  ability: { run: power, swim: power, fly: power, stamina: 5, quirk, weather: 'kaze' },
  cond: 0,
  tactic,
});
/** 出遅れたレース: 1着とは、陸で run 秒・水で swim 秒の差。 */
interface Late {
  run: number;
  swim: number;
  quirk?: Quirk;
  tactic?: Tactic;
  slept?: boolean;
  over?: Partial<RaceResult>;
  more?: ReasonMore;
}
/** 出遅れて3着だったわけ。 */
function late({ run, swim, quirk = 'majime', tactic = 'jizai', slept = false, over, more }: Late): PlaceReason {
  const field = [duck(6, quirk, tactic), ...RIVALS.map((x, k) => duck(x, 'majime', k < 2 ? 'senko' : 'jizai'))];
  // ほかの相手は、陸でも水でも、1着のすぐあと
  const table = [[10 + run, 10 + swim, 0], ...RIVALS.map((_, k) => [10 + 0.1 * k, 10 + 0.1 * k, 0])];
  const effects: RaceResult['effects'] = slept ? [{ i: 0, kind: 'zzz', from: 0, to: 9 }] : [];
  const events = [{ tick: 3, who: 'kitsune' as const, text: '1番 d6、出遅れた！', i: 0 }];
  const result = { order: [1, 2, 0, 3, 4, 5], pace: 'mid' as const, effects, events, table, splits: table, ...over };
  return placeReason(field, result, 0, COURSE, 'hare', null, { rules: TRIES_RULES, plan: 'win', leanKnown: true, ...more });
}

describe('出遅れて負けたわけ', () => {
  it('差のほとんどが、出遅れたあとの区間でついた日は、出遅れのせいにしない', () => {
    expect(late({ run: 0.8, swim: 2.6 }).fact).not.toContain(CAUSE.late);
    expect(late({ run: 1.6, swim: 0.4 }).fact).toContain(CAUSE.late);
  });
  it('性格に合わないところを走っていたら、「選び方のせいではない」と言わず、合うほうを言う', () => {
    expect(late({ run: 1.6, swim: 0.4 }).tip).toEqual({ text: TIP.accident });
    expect(late({ run: 1.6, swim: 0.4, quirk: 'oikomi', tactic: 'senko' }).tip).toEqual({ text: TIP.suitBack });
    expect(late({ run: 1.6, swim: 0.4, quirk: 'medachi', tactic: 'sashi' }).tip).toEqual({ text: TIP.suitFront });
  });
  it('作戦を忘れて、性格に合わないところを走った日は、自分で選んだところをすすめ直さない', () => {
    const over = { forgot: [0], forgotAs: ['oikomi' as const] };
    expect(late({ run: 1.6, swim: 0.4, quirk: 'medachi', tactic: 'senko', over }).tip).toEqual({ text: TIP.forgot });
  });
  it('寝ぼけて出遅れた日は、運ではなく、性格の手がかりを言う（何戦も走ったカモでも）', () => {
    const slept = late({ run: 1.6, swim: 0.4, slept: true });
    expect(slept.fact).toContain(CAUSE.slept);
    expect(slept.tip).toEqual({ text: TIP.slept });
    expect(PLAN_TIPS[TIP.accident]).toContain('運');
    expect(late({ run: 1.6, swim: 0.4, slept: true, more: { seasoned: true } }).tip).toEqual({ text: TIP.slept });
  });
});

describe('1着との差', () => {
  it('走ったレースの記録には、結果の画面で見せた差が残る（勝ちなら、2着との差。D460）', () => {
    const seen = new Set<string>();
    for (let k = 0; k < 12; k++) {
      const key = `gap${String(k)}`;
      let c = newCareer(rulesFrom(TRIES_RULES), key);
      while (c.stage !== 'retired') {
        const cards = planCards(c, key);
        const card = cards[c.stage === 'kessho' ? cards.length - 1 : 0]!;
        const out = playTurn(c, key, { plan: card.plan, option: card.option, training: card.training, food: card.food });
        c = out.career;
        const { place, gap } = c.races.at(-1)!;
        const isWon = place === 1;
        seen.add(String(isWon));
        const [first, second] = out.result.order.map((i) => clockTotal(out.result.table[i]!));
        const mine = clockTotal(out.result.table[out.me]!);
        expect(gap).toBeCloseTo(isWon ? second! - first! : mine - first!);
      }
    }
    expect(seen.size).toBe(2);
  });
  it('記録に、結果の画面の差があれば、それを使う（引退のふりかえりで、0.5秒が 0.4秒にならない）', () => {
    const lost: Pick<RaceRecord, 'gap' | 'margin'> = { margin: 0.07, gap: 0.5 };
    expect(clockGap(lost)).toBeCloseTo(0.5);
    expect(clockGap({ margin: 0.07 })).toBeCloseTo(0.4);
    expect(clockGap({})).toBeUndefined();
  });
});

/** その格の1戦。 */
const ran = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'rest', splits: [] });
/** その並びを走ったカモの、上がったクラスの思い出。 */
const climbed = (...races: RaceRecord[]) =>
  careerMemories({ ...newCareer(rulesFrom(TRIES_RULES), 'climb'), races }).filter((m) => m.key === 'reach' || m.key === 'climb');

describe('かけ上がったクラス', () => {
  it('格上に挑んで負けただけのクラスは、入れない', () => {
    expect(climbed(ran('maiden', 1), ran('yosen', 4), ran('junkessho', 2), ran('yosen', 5))).toEqual([{ key: 'reach', n: 2, label: 'L' }]);
    expect(climbed(ran('maiden', 3), ran('yosen', 2))).toEqual([]);
  });
  it('勝って上がったクラスは、そのクラスで走る前に引退しても入れる。走っていない G1 だけは入れない（D459）', () => {
    const top = climbed(ran('maiden', 1), ran('yosen', 1), ran('junkessho', 1));
    expect(top).toEqual([{ key: 'climb', n: 2, labels: ['L', '重賞'] }]);
    expect(climbed(ran('maiden', 1), ran('yosen', 1))).toEqual(top);
  });
});

describe('お別れの見せ場', () => {
  it('同じレースのことを、2行で言わない', () => {
    const race = { ...ran('junkessho', 1), firstRank: 6, margin: 0.01 };
    const shown = careerMemories({ ...newCareer(rulesFrom(TRIES_RULES), 'same'), races: [ran('maiden', 1), race, ran('junkessho', 5)] });
    expect(shown.filter((m) => m.key === 'comeback' || m.key === 'photoWin')).toHaveLength(1);
  });
});

describe('引退の見出し', () => {
  it('重賞に挑んだだけの L のカモは「重賞まで」と言わない', () => {
    let c = newCareer(rulesFrom(TRIES_RULES), 'head');
    for (const race of [ran('maiden', 1), ran('junkessho', 5), ran('yosen', 4)]) c = advance(c, race, false);
    expect(careerHead({ ...c, stage: 'retired', endReason: 'haitai' })).toBe('Lまで');
  });
});
