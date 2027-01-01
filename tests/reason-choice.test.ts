/**
 * 負けたわけの2行目を、自分の選び方（札と走るところ）の採点にする（D450。辛口レビューの7組全員の「次に何を変えればいいか分からない」）。3枚の札の日だけ。
 */
import { describe, expect, it } from 'vitest';
import { coursesFor, type Course, type Entrant, type RaceResult, type Tactic } from '../src/core/duckrace.ts';
import type { Quirk } from '../src/core/duckquirk.ts';
import { placeReason, type PlaceReason, type ReasonMore } from '../src/core/duckreason.ts';
import { CAUSE, CHOICE, FACT, REASON_WORDS, STRONG_HEAD, TIP } from '../src/core/duckreasonwords.ts';
import { rulesFrom, TIRED_RULES } from '../src/core/duckrules.ts';
import { paceBy, paceLine } from '../src/core/duckside.ts';
import { isFront } from '../src/core/ducktactic.ts';
import { placeSummaryHtml } from '../src/web/duck/reason-view.ts';
import { behindText, nextRiskText } from '../src/web/duck/status.ts';
import { EN } from '../src/web/duck/strings-en.ts';

/** 2つの区間を 120m 走るコース。 */
const COURSE = coursesFor(rulesFrom(TIRED_RULES)).find((c) => c.segments.length === 2 && c.segments.at(-1)!.kind === 'swim')!;
/** 前が合う・後ろが合う・どちらでもない性格。 */
const FRONT: Quirk = 'medachi';
const BACK: Quirk = 'oikomi';
const EITHER: Quirk = 'majime';

/** 力 power のカモ。 */
const duck = (power: number, quirk: Quirk, tactic: Tactic, cond = 0, swing = 0): Entrant => ({
  name: 'd',
  lane: 1,
  look: 0,
  ability: { run: power, swim: power, fly: power, stamina: 5, quirk, weather: 'kaze' },
  cond,
  swing,
  tactic,
});
/** 相手の力と、今日の調子（まんなかの出来なら、ふつう）。 */
const RIVALS = [
  [3, -0.02],
  [4, -0.01],
  [5, 0],
  [6, 0.01],
  [7, 0.02],
] as const;
/** ペースの運が、ちょうどまんなか（ずれない日）。 */
const NO_SLIP = 0.5;
/** 走らせる条件（書かなければ、いちばん力のあるカモが「勝ちにいく」で4着。前へ行く相手は2羽）。 */
interface Run {
  quirk: Quirk;
  tactic: Tactic;
  place?: number;
  power?: number;
  /** 前へ行く相手の数。 */
  fronts?: number;
  swing?: number;
  course?: Course;
  over?: Partial<RaceResult>;
  more?: ReasonMore;
}
/** そのカモの、着順のわけ。 */
function why({ quirk, tactic, place = 4, power = 8, fronts = 2, swing = 0, course = COURSE, over, more }: Run): PlaceReason {
  const rivals = RIVALS.map(([rival, cond], i) => duck(rival, EITHER, i < fronts ? 'senko' : 'jizai', cond));
  const field = [duck(power, quirk, tactic, more?.tired ?? 0, swing), ...rivals];
  const order = [1, 2, 3, 4, 5].toSpliced(place - 1, 0, 0);
  const ahead = field.filter((x) => isFront(x.tactic)).length;
  const pace = paceBy(ahead, NO_SLIP, paceLine(TIRED_RULES, field.length));
  const result = { order, pace, effects: [], events: [], ...over };
  return placeReason(field, result, 0, course, 'hare', null, { rules: TIRED_RULES, plan: 'win', leanKnown: true, ...more });
}
/** 前が壁になって、力が残ったまま負けた。 */
const WALLED: Partial<RaceResult> = { walled: [9, 0, 0, 0, 0, 0], staminaLeft: [0.5, 0, 0, 0, 0, 0] };

/** 2着のカモより gap 秒速く勝ったときの、区間のタイム。 */
const table = (gap: number): number[][] => [[10, 10, 0], ...[1, 2, 3, 4, 5].map((k) => [10, 10 + gap * k, 0])];
/** 1着が first 秒、ほかのみんなは 0.3秒おくれたときの、区間のタイム。 */
const tie = (first: number): number[][] => [[first, 0, 0], ...RIVALS.map(() => [first + 0.3, 0, 0])];

describe('走るところの採点', () => {
  it('まんなかを走って負けたら、性格に合うほうを名ざしする', () => {
    expect(why({ quirk: FRONT, tactic: 'jizai', fronts: 1 }).tip).toEqual({ text: CHOICE.suitFront });
    expect(why({ quirk: BACK, tactic: 'jizai' }).tip).toEqual({ text: CHOICE.suitBack });
  });
  it('性格の向きがまだ分からないうちは、答えを言わず、読み方を言う（次の出走前の「まだ分からない」と食いちがわない）', () => {
    const more = { leanKnown: false };
    expect(why({ quirk: FRONT, tactic: 'jizai', fronts: 1, more }).tip).toEqual({ text: CHOICE.probe });
    expect(why({ quirk: BACK, tactic: 'jizai', more }).tip).toEqual({ text: CHOICE.probe });
    // 前か後ろを走ったレースでは、「くわしく」で分かる
    expect(why({ quirk: BACK, tactic: 'senko', fronts: 1, more }).tip).toEqual({ text: TIP.suitBack });
  });
  it('自分が前へ動いたあとのペースでくらべる（相手が1羽いれば、前の得は小さくなる）', () => {
    expect(why({ quirk: EITHER, tactic: 'jizai', fronts: 0 }).tip).toEqual({ text: CHOICE.slowFront });
    const one = why({ quirk: EITHER, tactic: 'jizai', fronts: 1 }).tip?.text;
    expect([CHOICE.slowFront, CHOICE.right, CHOICE.rightLuck, CHOICE.rightWeak]).not.toContain(one);
  });
  it('ペースが、前へ行くカモの数とずれて負けた日は、運と言う', () => {
    expect(why({ quirk: EITHER, tactic: 'jizai', over: { pace: 'high' } }).tip).toEqual({ text: CHOICE.slip });
  });
  it('少しだけ損なところ（2mより小さい差）を走った日は、「これでいい」とは言わない', () => {
    const rights: (string | undefined)[] = [CHOICE.right, CHOICE.rightLuck, CHOICE.rightWeak];
    expect(rights).not.toContain(why({ quirk: BACK, tactic: 'jizai', fronts: 1 }).tip?.text);
  });
  it('作戦を忘れた日は、走るところの採点をしない', () => {
    const over = { forgot: [0], forgotAs: ['jizai' as const] };
    expect(why({ quirk: FRONT, tactic: 'senko', fronts: 0, over }).tip).toEqual({ text: TIP.forgot });
    expect(why({ quirk: EITHER, tactic: 'senko', over: { ...over, ...WALLED } }).tip).toEqual({ text: TIP.forgot });
  });
  it('忘れても、走るところが同じなら（後ろから → 後ろから）、忘れたとは言わない（D454）', () => {
    const over = { forgot: [0], forgotAs: ['oikomi' as const] };
    const same = why({ quirk: FRONT, tactic: 'sashi', over });
    expect(same.forgot).toBe(false);
    expect(same.tip).not.toEqual({ text: TIP.forgot });
    expect(`${same.fact}${placeSummaryHtml(same, { place: '4着', retired: false, planned: true })}`).not.toContain('忘れ');
    expect(why({ quirk: FRONT, tactic: 'senko', over }).forgot).toBe(true);
  });
  it('大差で負けた日に「届いたかも」と言わない。その日の並びでの、選び方だけを言う（D454）', () => {
    for (const text of [CHOICE.slowFront, CHOICE.highBack]) expect(text).not.toMatch(/かも$/);
  });
  it('性格がどちらでもなければ、前へ行くカモの数から言う', () => {
    expect(why({ quirk: EITHER, tactic: 'jizai', fronts: 0 }).tip).toEqual({ text: CHOICE.slowFront });
    expect(why({ quirk: EITHER, tactic: 'jizai', fronts: 3 }).tip).toEqual({ text: CHOICE.highBack });
    expect(why({ quirk: EITHER, tactic: 'senko', fronts: 3 }).tip).toEqual({ text: CHOICE.highBack });
  });
  it('前が壁になったら、「この調子で」と言わず、前へ行くことをすすめる。前へ行くと損な日は、運と言う', () => {
    const lost = why({ quirk: EITHER, tactic: 'jizai', fronts: 1, over: WALLED });
    expect(lost.fact).toContain(CAUSE.walled);
    expect(lost.tip).toEqual({ text: CHOICE.wall });
    expect(why({ quirk: BACK, tactic: 'sashi', fronts: 3, over: WALLED }).tip).toEqual({ text: CHOICE.wallLuck });
    expect(why({ quirk: BACK, tactic: 'jizai', fronts: 1, over: WALLED }).tip).toEqual({ text: CHOICE.wallLuck });
    expect(why({ quirk: EITHER, tactic: 'sashi', fronts: 3, over: WALLED }).tip).toEqual({ text: CHOICE.wallLuck });
    // わけがほかのこと（運など）のときは、前がふさがったことから言う
    const other = why({ quirk: EITHER, tactic: 'jizai', fronts: 1, over: { walled: WALLED.walled } });
    expect(other.fact).not.toContain(CAUSE.walled);
    expect(other.tip).toEqual({ text: CHOICE.wallSeen });
  });
  it('わけで言っていないのに、「前がふさがったのは、運」と言わない（D457）', () => {
    const untold = why({ quirk: EITHER, tactic: 'sashi', fronts: 3, over: { walled: WALLED.walled } });
    expect(untold.fact).not.toContain(CAUSE.walled);
    expect(untold.tip).toEqual({ text: CHOICE.right });
  });
});

/** 1着から gap 秒おくれて負けたわけ。 */
function behind(gap: number, more: ReasonMore = {}, over: Partial<RaceResult> = {}): PlaceReason {
  const table = [[10, 10 + gap, 0], ...RIVALS.map(() => [10, 10, 0])];
  return why({ quirk: EITHER, tactic: 'jizai', place: 3, over: { table, splits: table, ...over }, more });
}
describe('力は上のほうだった負け（D457）', () => {
  it('1.5秒より離されたら、「あと一歩」と言わない', () => {
    expect(FACT.lackLuck).toContain('あと一歩');
    expect(behind(1.5).fact).toBe(FACT.lackLuck);
    expect(behind(1.6).fact).toBe(FACT.lackFar);
    expect(behind(1.6).tip?.text).toBe(TIP.train);
  });
  it('いちばん遅かった区間でも、上のほうの順位なら「遅かった」と言わない（「遅かったのは水（2位）」。D460）', () => {
    const table = [[10, 11.6, 0], [10, 10, 0], ...RIVALS.slice(1).map(() => [11, 12, 0])];
    expect(behind(1.6, {}, { table, splits: table }).tip?.text).not.toBe(TIP.train);
  });
  it('大きく離された日に、名ざしする区間がなくても、「この調子で」「次は勝てるかも」と言わない', () => {
    // 読みメモに「得意」とある区間は、遅かったと言わない
    expect(behind(1.6, { good: ['swim'] }).fact).toBe(FACT.lackFar);
    expect(behind(1.6, { good: ['swim'] }).tip).toBeUndefined();
    expect(behind(1.6, { good: ['swim'], plan: undefined }).tip).toBeUndefined();
    expect(behind(1.5, { good: ['swim'] }).tip).toBeDefined();
  });
  it('覚醒しても、1.5秒より離されたら「あと少し」と言わない', () => {
    const awake: Partial<RaceResult> = { effects: [{ i: 0, kind: 'awake', from: 50, to: 2000 }] };
    expect(behind(1.5, {}, awake).fact).toBe(FACT.upAwake);
    expect(behind(1.6, {}, awake).fact).toBe(FACT.farAwake);
    expect(behind(1.6, {}, awake).tip).toBeUndefined();
  });
});

describe('札の採点', () => {
  it('きたえた疲れで少し遅かった日と、格上に負けた日は、「勝ちにいく」を言う', () => {
    expect(why({ quirk: EITHER, tactic: 'jizai', power: 5.5, more: { plan: 'up', higher: true } }).tip).toEqual({ text: CHOICE.up });
    expect(why({ quirk: EITHER, tactic: 'jizai', more: { plan: 'drill', tired: -0.0001 } }).tip).toEqual({ text: CHOICE.drill });
  });
  it('G1 のクラスのカモが G1 で負けたら、格上とは言わず、仕上げをすすめる（仕上げてあれば言わない）', () => {
    const run = { quirk: EITHER, tactic: 'jizai', power: 5.5 } as const;
    expect(why({ ...run, more: { plan: 'up', higher: false } }).tip).toEqual({ text: CHOICE.g1 });
    expect([CHOICE.up, CHOICE.g1]).not.toContain(why({ ...run, more: { plan: 'up', higher: false, polish: 0.02 } }).tip?.text);
  });
  it('疲れが大きい日は、走るところより先に、疲れのことを言う', () => {
    const run = { quirk: BACK, tactic: 'jizai' } as const;
    // 出来は悪くない（いい日の運が、疲れをうめている）
    expect(why({ ...run, swing: 0.1, more: { plan: 'drill', tired: -0.1 } }).tip).toEqual({ text: CHOICE.drill });
    expect(why({ ...run, more: { plan: 'drill', tired: -0.001 } }).tip).toEqual({ text: CHOICE.suitBack });
  });
  it('選び方がよくて負けたら、そう言う。運のせいにするのは、運が悪かった日だけ', () => {
    expect(why({ quirk: EITHER, tactic: 'jizai' }).tip).toEqual({ text: CHOICE.right });
    expect(why({ quirk: EITHER, tactic: 'jizai', swing: -0.2 }).tip).toEqual({ text: CHOICE.rightLuck });
    expect(why({ quirk: EITHER, tactic: 'jizai', power: 5.5 }).tip).toEqual({ text: CHOICE.rightWeak });
  });
  it('転んだ日は、運と言う（選び方のせいにしない）', () => {
    const effects: RaceResult['effects'] = [{ i: 0, kind: 'trip', from: 1, to: 2 }];
    expect(why({ quirk: FRONT, tactic: 'jizai', over: { effects } }).tip).toEqual({ text: TIP.accident });
  });
  it('3枚の札より前の卵では、前のまま', () => {
    expect(why({ quirk: FRONT, tactic: 'jizai', more: { plan: undefined } }).tip).toEqual({ text: TIP.keep });
  });
});

describe('結果の画面', () => {
  const wallLost = why({ quirk: EITHER, tactic: 'jizai', fronts: 1, over: WALLED });
  it('1着と同じタイムの負けを、「あと 0.0秒」と言わない', () => {
    expect(behindText(0.04)).toBe('1着と同じタイム');
    expect(behindText(0.3)).toBe('1着まで あと0.3秒');
  });
  it('次で引退になりうるときは、わけの下で先に言う', () => {
    expect(nextRiskText({ kind: 'lose', from: 6 })).toBe('次も6着以下なら、引退');
    expect(nextRiskText({ kind: 'lose', from: 2 })).toBe('次に勝てなければ、引退');
    expect(nextRiskText({ kind: 'last' })).toBe('次が、最後のレース');
    expect(nextRiskText(null)).toBe('');
    const view = { place: '4着', retired: false, planned: true };
    expect(placeSummaryHtml(wallLost, { ...view, risk: '次も6着以下なら、引退' })).toContain('data-next-risk');
    expect(placeSummaryHtml(wallLost, view)).not.toContain('data-next-risk');
  });
  it('引退のレースでも、次の卵で使えることだけは言う', () => {
    const view = { place: '8着', retired: true, planned: true };
    expect(placeSummaryHtml(wallLost, view)).toContain('data-why-tip');
    expect(placeSummaryHtml(why({ quirk: EITHER, tactic: 'jizai' }), view)).not.toContain('data-why-tip');
    expect(placeSummaryHtml(why({ quirk: FRONT, tactic: 'jizai', fronts: 1 }), view)).not.toContain('data-why-tip');
  });
});

describe('言いすぎない', () => {
  it('わずかの差の勝ちを、文句なしの勝ちと言わない', () => {
    expect(why({ quirk: EITHER, tactic: 'jizai', place: 1, over: { table: table(0.1) } }).fact).toBe(FACT.winClose);
    expect(why({ quirk: EITHER, tactic: 'jizai', place: 1, over: { table: table(1.5) } }).fact).toBe(FACT.winPower);
  });
  it('0.3秒ちょうどの差は、何秒台のレースでも同じに見る', () => {
    for (const first of [50, 54.3]) expect(why({ quirk: EITHER, tactic: 'jizai', place: 1, over: { table: tie(first) } }).fact).toBe(FACT.winClose);
  });
  it('「力はあった」は、転んだ・壁になったなど、力のほかのわけが分かるときだけ', () => {
    for (let seed = 0; seed < 6; seed++) {
      const lost = why({ quirk: EITHER, tactic: 'jizai', over: { table: table(-0.5) }, more: { seed } });
      expect(lost.fact.startsWith(STRONG_HEAD)).toBe(false);
    }
  });
  it('どの文にも、英語がある', () => {
    for (const text of Object.values(CHOICE)) expect(REASON_WORDS).toContain(text);
    for (const text of REASON_WORDS) expect(EN[text], text).toBeTruthy();
  });
});
