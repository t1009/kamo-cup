/**
 * 出走前の3枚の札（決まりの版19。D397。持ち主の「覚えることを少なくしてゲーム性を上げてほしい」「報酬が見えるように」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { cardGain, fieldStage, planCards, tacticChoices, type PlanCard } from '../src/core/duckplan.ts';
import { weakest } from '../src/core/ducknest.ts';
import { PLAN_EFFECT } from '../src/core/duckplanrules.ts';
import { trustOf } from '../src/core/duckmemo.ts';
import { advance, newCareer, raceOptions, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { dayBeforeRules, PLAN_RULES, rulesFrom } from '../src/core/duckrules.ts';
import { planCardsHtml } from '../src/web/duck/plan-view.ts';
import { pageHtml } from '../src/web/duck/pages.ts';
import { replayTurns } from '../src/server/kamo.ts';
import { playTurn, prepareTurn, validChoice, type TurnChoice } from '../src/core/duckturn.ts';

const DAY = rulesFrom(19);
const KEY = 'plan-key';
/** 試す鍵の数。 */
const KEYS = 40;

/** 1戦の記録。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({
  stage,
  place,
  training: 'run',
  splits: [1, 1, 1],
  plan: 'win',
  ...more,
});
/** 1戦走って、そのクラスにいるカモ。 */
const at = (stage: Stage, more: Partial<Career> = {}): Career => ({ ...newCareer(DAY, KEY), stage, races: [rec('maiden', 3)], ...more });
/** 札の手順。 */
const choice = (d: PlanCard): TurnChoice => ({ plan: d.plan, option: d.option, training: d.training, food: d.food });
/** その札だけを選びつづけて引退したカモが、同じエサをいちばん長く続けた数。 */
function foodStreak(plan: PlanCard['plan'], key: string): number {
  let c = newCareer(DAY, key);
  while (c.stage !== 'retired') {
    const cards = planCards(c, key);
    c = playTurn(c, key, choice(cards.find((d) => d.plan === plan) ?? cards[0]!)).career;
  }
  const foods = c.races.map((r) => r.food);
  return Math.max(...foods.map((f, k) => foods.slice(k).findIndex((x) => x !== f)).map((n, k) => (n === -1 ? foods.length - k : n)));
}
/** その札で200羽が1戦走ったとき、大きく伸びた知らせが出る数。 */
const news = (plan: 'win' | 'drill'): number =>
  Array.from({ length: 200 }, (_, k) => advance({ ...at('yosen'), look: k }, rec('yosen', 3, { plan })).races.at(-1)!).filter((r) => r.boost ?? r.practice)
    .length;
/** その札。 */
function card(c: Career, plan: PlanCard['plan'], key = KEY): PlanCard {
  const d = planCards(c, key).find((x) => x.plan === plan);
  if (!d) throw new Error(`${plan} の札がない`);
  return d;
}

/** そのクラスのカモが札を選んだとき、人のカモの相手をさがすクラス。 */
const stage = (at19: Stage, plan: PlanCard['plan']): Stage => fieldStage(at(at19), card(at(at19), plan).race);

describe('出走前の3枚の札（版19。D397）', () => {
  it('1戦目は「勝ちにいく」の1枚、2戦目からは3枚。前の日までの卵には札がない', () => {
    expect(planCards(newCareer(DAY, KEY), KEY).map((d) => d.plan)).toEqual(['win']);
    expect(planCards(at('maiden'), KEY).map((d) => d.plan)).toEqual(['win', 'drill', 'up']);
    expect(planCards({ ...at('maiden'), date: dayBeforeRules(19) }, KEY)).toEqual([]);
  });

  it('「格上に挑む」は、ひとつ上のクラスのレース。G1 のクラスには上がない', () => {
    expect(card(at('maiden'), 'up').race.grade).toBe('yosen');
    expect(card(at('yosen'), 'up').race.grade).toBe('junkessho');
    expect(card(at('junkessho'), 'up').race.grade).toBe('kessho'); // 8戦目まで（D402。9戦目からの G2 は tests/young22.test.ts）
    expect(planCards(at('kessho'), KEY).map((d) => d.plan)).toEqual(['win', 'drill']);
    expect(card(at('kessho'), 'win').race.grade).toBe('kessho');
    expect(card(at('kessho'), 'drill').race.grade).toBe('junkessho');
  });

  it('「きたえる」は、いちばん弱い区間の調教。3枚は、ちがうレース', () => {
    for (let k = 0; k < KEYS; k++) {
      const key = `plan-${String(k)}`;
      const c: Career = { ...newCareer(DAY, key), races: [rec('maiden', 3)] };
      expect(card(c, 'drill', key).training).toBe(weakest(c.ability));
      expect(new Set(planCards(c, key).map((d) => d.option)).size).toBe(3);
    }
  });

  it('「きたえる」は、いつもの何倍も伸びて、そのレースは少し遅い', () => {
    const c = at('yosen');
    const s = weakest(c.ability);
    const grown = (plan: PlanCard['plan']): number => advance(c, rec('yosen', 3, { plan, training: s })).ability[s] - c.ability[s];
    expect(grown('drill')).toBeGreaterThan(grown('win') * 2);
    expect(PLAN_EFFECT.drill.cond).toBeLessThan(0);
  });

  it('「きたえる」のカモは、出走のときの調子が低い（出走表をつくる計算に入っている）', () => {
    const c = at('yosen');
    const cond = (plan: PlanCard['plan']): number => prepareTurn(c, KEY, { ...choice(card(c, 'drill')), plan }).field.find((entrant) => entrant.isPlayer)!.cond;
    expect(cond('drill') - cond('win')).toBeCloseTo(PLAN_EFFECT.drill.cond);
  });

  it('同じ札を続けても、同じエサは2回まで（3回目からはすねる。エサは人が選べない）', () => {
    for (const plan of ['win', 'drill', 'up'] as const)
      for (let k = 0; k < KEYS; k++) expect(foodStreak(plan, `food-${String(k)}`), `${plan} ${String(k)}`).toBeLessThanOrEqual(2);
  });

  it('人のカモの相手は、いまのクラスではなく、札のレースのクラスから探す', () => {
    expect(stage('maiden', 'win')).toBe('maiden');
    expect(stage('maiden', 'up')).toBe('yosen');
    expect(stage('junkessho', 'up')).toBe('kessho');
    expect(stage('kessho', 'drill')).toBe('junkessho');
  });

  it('未勝利のカモが格上の L を勝つと、L をとばして重賞へ', () => {
    const c = at('maiden');
    expect(advance(c, rec('yosen', 1, { plan: 'up' })).stage).toBe('junkessho');
    expect(advance(c, rec('maiden', 1)).stage).toBe('yosen');
    expect(advance(c, rec('yosen', 2, { plan: 'up' })).stage).toBe('maiden');
  });

  it('同じ調教が続いても、あきない', () => {
    const c = at('yosen');
    const d = card(c, 'win');
    const tired = { ...c, races: [rec('maiden', 3, { training: d.training })] };
    expect(playTurn(tired, KEY, choice(card(tired, 'win'))).prep.motivationNotes.join('')).not.toContain('あきて');
  });

  it('信頼は、2戦走るごとに1上がる（前の日までの卵は、ふれあうの数のまま）', () => {
    expect([1, 2, 4, 6, 9].map((n) => trustOf(Array.from({ length: n }, () => rec('maiden', 3))))).toEqual([0, 1, 2, 3, 3]);
    expect(trustOf([{ training: 'fureai' }, { training: 'run' }])).toBe(1);
  });

  it('サーバーは、札と中身がちがう手順を受け付けない', () => {
    const c = at('maiden');
    for (const d of planCards(c, KEY)) expect(validChoice(c, KEY, choice(d))).toBe(true);
    const d = choice(card(c, 'drill'));
    expect(validChoice(c, KEY, { ...d, plan: 'win' })).toBe(false);
    expect(validChoice(c, KEY, { ...d, training: 'rest' })).toBe(false);
    expect(validChoice(c, KEY, { option: d.option, training: d.training, food: d.food })).toBe(false);
  });
});

describe('札のごほうび（D397。持ち主の「報酬が見えるようにはしてほしい」）', () => {
  it('勝ったら上がるクラス', () => {
    expect(cardGain(at('maiden'), card(at('maiden'), 'win')).to).toBe('yosen');
    expect(cardGain(at('maiden'), card(at('maiden'), 'up')).to).toBe('junkessho');
    expect(cardGain(at('junkessho'), card(at('junkessho'), 'up')).to).toBe('kessho');
  });

  it('重賞を1つ勝っても G1 に届かないときは、あといくつか', () => {
    const c = at('junkessho');
    expect(cardGain(c, card(c, 'win'))).toMatchObject({ to: null, left: 1 });
    expect(cardGain({ ...c, earn: 1 }, card({ ...c, earn: 1 }, 'win'))).toMatchObject({ to: 'kessho' });
  });

  it('はじめて重賞・G1 を勝つと、卵の星が増える。もう取った星は出さない', () => {
    const c = at('junkessho');
    expect(cardGain(c, card(c, 'win')).star).toBe(1);
    const again = at('junkessho', { races: [rec('maiden', 1), rec('junkessho', 1)] });
    expect(cardGain(again, card(again, 'win')).star).toBeNull();
    expect(cardGain(at('kessho'), card(at('kessho'), 'win'))).toMatchObject({ star: 2, ticket: 'KAMO DERBY' });
    expect(cardGain(at('maiden'), card(at('maiden'), 'win')).star).toBeNull();
  });
});

describe('作戦の3つのボタン（D397）', () => {
  const course = raceOptions(newCareer(DAY, KEY), KEY)[0]!.course;
  it('前へ・まんなか・後ろから。前へは、前に行くカモがいなければ逃げ、いれば先行', () => {
    expect(tacticChoices([], course, PLAN_RULES).slice(0, 3)).toEqual([
      { side: 'front', tactic: 'nige' },
      { side: 'middle', tactic: 'jizai' },
      { side: 'back', tactic: 'sashi' },
    ]);
    expect(tacticChoices(['nige'], course, PLAN_RULES)[0]!.tactic).toBe('senko');
    expect(tacticChoices(['nige', 'senko', 'oonige'], course, PLAN_RULES).at(-1)).toEqual({ side: 'back', tactic: 'oikomi' });
  });

  it('大逃げは、残る条件が3つともそろったときだけ出る', () => {
    const long = planCards(at('yosen'), KEY)[0]!.race.course;
    const water = {
      ...long,
      id: 'x',
      segments: [
        { kind: 'run' as const, len: 90 },
        { kind: 'swim' as const, len: 90 },
      ],
    };
    expect(tacticChoices(['sashi'], water, PLAN_RULES).map((t) => t.tactic)).toContain('oonige');
    expect(tacticChoices(['nige'], water, PLAN_RULES).map((t) => t.tactic)).not.toContain('oonige');
    expect(tacticChoices(['sashi'], { ...water, segments: water.segments.toReversed() }, PLAN_RULES).map((t) => t.tactic)).not.toContain('oonige');
  });

  it('サーバーの再現は、画面と同じ伸び方になる（選んだ札を落とさない）', () => {
    let c: Career = { ...newCareer(DAY, KEY), name: 'テスト' };
    const turns: TurnChoice[] = [];
    while (turns.length < 4 && c.stage !== 'retired') {
      const turn = choice(card(c, turns.length === 0 ? 'win' : 'drill'));
      turns.push(turn);
      c = playTurn(c, KEY, turn).career;
    }
    expect(replayTurns(KEY, { date: DAY, eggNo: 0, name: 'テスト', turns }, []).career).toEqual(c);
  });

  it('「会心の調教」と「チャンスで伸びた」の知らせは、きたえるの日だけ（ほかの札は、ふつうに伸びるだけ）', () => {
    expect(news('drill')).toBeGreaterThan(0);
    expect(news('win')).toBe(0);
  });

  it('札のない前の日の卵には、札を送れない（伸びを増やせない）', () => {
    const c = { ...newCareer(dayBeforeRules(19), KEY), races: [rec('maiden', 3, { plan: undefined })] };
    const plain: TurnChoice = { option: 0, training: 'run', food: 'pan' };
    expect(validChoice(c, KEY, plain)).toBe(true);
    expect(validChoice(c, KEY, { ...plain, plan: 'drill' })).toBe(false);
  });

  it('遊び方は、札と巣の卵の説明になり、なくなった選び方と血統の話をしない（前の日までは前のまま）', () => {
    for (const en of [false, true]) {
      const gone = en ? /Bloodline|Reveal|Bond/ : /血統|読める|ふれあう|おまかせ/;
      const page = (date: string): string => pageHtml('how', '', '', en, date);
      expect(page(DAY)).toMatch(en ? /Go for the win.*Eggs in the nest/s : /勝ちにいく.*巣の卵/s);
      expect(page(DAY)).not.toMatch(gone);
      expect(page(dayBeforeRules(19))).toMatch(gone);
    }
  });
});

describe('札に出す、引きかえ（D400）', () => {
  it('きたえるの札は、チャンスの日も「疲れて負けやすい」を出す', () => {
    const c = at('maiden');
    const cards = planCards(c, KEY).map((card) => ({ card, gain: cardGain(c, card), head: '', course: '', fit: '', favorite: '', risk: '' }));
    const usual = planCardsHtml(cards, null, null);
    const chance = planCardsHtml(cards, { kind: 'kotsu', section: 'run' }, null);
    for (const html of [usual, chance]) expect(html).toContain('疲れて、勝つ見こみは半分くらい');
    expect(chance).toContain('のコツをつかみそう！');
  });
});
