/**
 * 版11の、区間の得意がどこでも同じ重みで効く決まり（D374）のテスト。
 * 版8（D327）から、直線（最後の35%）だけ速さの差を縮めるのをゆるめたので、最後の区間の得意が約2倍効き、はじめの区間の得意はほとんど効かなかった
 * （渡り鳥コース＝空160m→陸140m では、空が得意なカモより陸が得意なカモが勝つ。出走表の「合いそう」は区間の長さで見るので、読みと結果が食いちがう）。
 * 版11は、得意の差を1mあたりどこでも同じ重みにする。直線の前は見える開きを今のまま小さくし（D287・D305）、残りを「ためた脚」として直線で出す。
 * 作戦の伸び（差しの末脚など）は直線で今のまま効くので、作戦ごとの勝ちやすさは版10と変わらない。
 */
import { describe, expect, it } from 'vitest';
import {
  ALL_TACTICS,
  VARIED_COURSES,
  courseLength,
  coursesFor,
  cpuTactic,
  makeAbility,
  rng,
  simulateRace,
  type Course,
  type Entrant,
  type Tactic,
} from '../src/core/duckrace.ts';
import { rulesFrom } from '../src/core/duckrules.ts';

/** 版11の始まる日。 */
const V11 = rulesFrom(11);
/** 版11のコースを元の番号で引く（渡り鳥＝空160m → 陸140m、川べり＝陸150m → 水150m、はす田＝水120m → 陸120m）。 */
const courseOf = (id: string): Course => coursesFor(V11).find((c) => c.id.startsWith(`${id}-`))!;

/**
 * 2区間のコースで、はじめの区間が得意なカモ（0番。得意 8・苦手 4）と、あとの区間が得意なカモ（1番。その逆）を、ふつうのカモ4羽とまぜて走らせ、
 * はじめの区間が得意なカモが前にゴールした割合。
 */
function firstAhead(course: Course, rules: number, n: number): number {
  const [first, second] = course.segments.map((g) => g.kind);
  let ahead = 0;
  for (let k = 0; k < n; k++) {
    const field: Entrant[] = Array.from({ length: 6 }, (_, i) => ({
      name: `d${String(i)}`,
      lane: i + 1,
      ability: { ...makeAbility(rng(k * 97 + i * 13 + 1), 0), stamina: 5, quirk: 'majime' },
      cond: 0,
      look: i,
      tactic: 'jizai',
    }));
    field[0]!.ability = { ...field[0]!.ability, run: 5, swim: 5, fly: 5, [first!]: 8, [second!]: 4 };
    field[1]!.ability = { ...field[1]!.ability, run: 5, swim: 5, fly: 5, [first!]: 4, [second!]: 8 };
    const result = simulateRace(field, 700 + k, course, 'hare', false, 'ryo', rules);
    if (result.order.indexOf(0) < result.order.indexOf(1)) ahead++;
  }
  return ahead / n;
}

/** ふつうの出走表（8羽・CPU と同じ作戦の配り方）で、作戦ごとに、公平な取り分（出た数 ÷ 8）の何倍勝ったか。 */
function tacticShare(rules: number, n: number): Record<Tactic, number> {
  const wins: Partial<Record<Tactic, number>> = {};
  const runs: Partial<Record<Tactic, number>> = {};
  const pool = coursesFor(V11);
  for (let k = 0; k < n; k++) {
    const r = rng(k * 7919 + 13);
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${String(i)}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
      cond: 0,
      look: i,
      tactic: cpuTactic(rules, r()),
    }));
    const result = simulateRace(field, 5000 + k, pool[k % pool.length]!, (['hare', 'ame', 'kaze'] as const)[k % 3]!, false, 'ryo', rules);
    const w = field[result.order[0]!]!.tactic!;
    wins[w] = (wins[w] ?? 0) + 1;
    for (const entrant of field) runs[entrant.tactic!] = (runs[entrant.tactic!] ?? 0) + 1;
  }
  return Object.fromEntries(ALL_TACTICS.map((t) => [t, (wins[t] ?? 0) / Math.max(1, (runs[t] ?? 0) / 8)])) as Record<Tactic, number>;
}

/**
 * 賢さ（いちばん上）。作戦を忘れにくくし（それでも 5% は忘れる）、作戦を忘れたカモの走り方（D375）より、ためた脚（D374）の開きを見る。
 * いちばん低い賢さは、忘れたカモがいちばん多い出走表（いちばん開く）。
 */
const SMART = 2;
const DULL = -2;

/** とても強いカモ（0番。大逃げ）ととても弱いカモ（7番。追い込み）を入れた8羽（tests/duckgapcap.test.ts の極端な出走表と同じ考え）。wits を渡すと、みんなその賢さ。 */
function extremeField(k: number, wits?: number): Entrant[] {
  /** 端のカモ（0番と7番）の、能力の強さ・区間の能力・作戦。 */
  const EDGE: Partial<Record<number, { level: number; apt: number; tactic: Tactic }>> = {
    0: { level: 6, apt: 9, tactic: 'oonige' },
    7: { level: -6, apt: 0.5, tactic: 'oikomi' },
  };
  return Array.from({ length: 8 }, (_, i) => {
    const edge = EDGE[i];
    const a = makeAbility(rng(k * 31 + i), edge?.level ?? 0);
    const apt = edge?.apt ?? a.run;
    const tactic: Tactic = edge?.tactic ?? ALL_TACTICS[(k + i) % ALL_TACTICS.length]!;
    return {
      name: `k${String(i)}`,
      lane: i + 1,
      ability: { ...a, run: apt, swim: apt, fly: apt, ...(wits === undefined ? {} : { wits }) },
      cond: 0,
      look: i,
      tactic,
    };
  });
}

/** 五分に近いとみる割合の幅。 */
const EVEN_BAND = { min: 0.4, max: 0.6 } as const;
/** 版10の開きに対する、版11の開きのゆとり（倍）と、出てほしくない開き（m。D305）。 */
const SPREAD_SLACK = 1.04;
const SPREAD_LIMIT = 100;
/** 作戦を忘れたカモが性格に合う作戦で走る分（D375）もふくめた、版10の開きに対する版11の開きのゆとり（倍。いまは 1.07 倍）。 */
const FORGOT_SPREAD_SLACK = 1.1;

/** 極端な出走表で、走っている途中の先頭から最後方までの開きの、いちばん大きいところ（m）。 */
function maxSpread(rules: number, wits?: number): number {
  let most = 0;
  for (let k = 0; k < 60; k++) {
    const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
    const result = simulateRace(extremeField(k, wits), 500 + k, course, (['hare', 'ame', 'kaze'] as const)[k % 3]!, true, 'ryo', rules);
    for (const row of result.track) {
      if (Math.max(...row) >= courseLength(course)) break;
      most = Math.max(most, Math.max(...row) - Math.min(...row));
    }
  }
  return most;
}

describe('版11: 区間の得意が、どこでも同じ重みで効く（D374）', () => {
  it('ためた脚も頭打ちにするので、極端な出走表でも、版11の開きは版10とほぼ同じ（D305 の「100m 差は出てほしくない」から遠ざからない）', () => {
    // ためた脚に頭打ちがないと、版10の 1.07 倍まで伸びた（いまは 1.03 倍）
    expect(maxSpread(11, SMART)).toBeLessThanOrEqual(maxSpread(10, SMART) * SPREAD_SLACK);
  });

  it('作戦を忘れたカモが性格に合う作戦で走っても（D375）、極端な出走表の開きは版10の 1.1 倍まで。賢さが低く忘れるカモばかりでも 100m に届かない（D305）', () => {
    // 忘れたカモが自在にならないので、ふつうの賢さでは版10の 87m から 93m、賢さがいちばん低いと 95m から 99m になる
    expect(maxSpread(11)).toBeLessThanOrEqual(maxSpread(10) * FORGOT_SPREAD_SLACK);
    expect(maxSpread(11, DULL)).toBeLessThan(SPREAD_LIMIT);
  });

  it('渡り鳥コース（空160m → 陸140m）で、版11は空が得意なカモのほうが前にゴールしやすい（版10は最後の陸が得意なカモ）', () => {
    expect(firstAhead(courseOf('watari'), 10, 600)).toBeLessThan(0.5);
    expect(firstAhead(courseOf('watari'), 11, 600)).toBeGreaterThan(0.5);
  });

  it('同じ長さの2区間のコース（川べり・はす田）では、版11は、はじめの区間の得意とあとの区間の得意が五分に近い', () => {
    for (const id of ['kawabe', 'hasuda']) {
      expect(firstAhead(courseOf(id), 11, 600), id).toBeGreaterThan(EVEN_BAND.min);
      expect(firstAhead(courseOf(id), 11, 600), id).toBeLessThan(EVEN_BAND.max);
    }
  });

  it('作戦ごとの勝ちやすさは、版10とほぼ同じ', () => {
    const v10 = tacticShare(10, 1500);
    const v11 = tacticShare(11, 1500);
    for (const t of ALL_TACTICS) expect(Math.abs(v11[t] - v10[t]), t).toBeLessThan(0.12);
  });
});
