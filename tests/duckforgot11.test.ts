/**
 * 版11の、作戦を忘れたカモの走り方（D375。持ち主の「作戦通りじゃない場合、自在に固定するのではなくて、性格に偏るようにしてください」）のテスト。
 * 版10までは、作戦を忘れたカモはいつも自在で走った。版11は、自在・差し・追い込みのうち、性格（くせ）に合う作戦へ寄って走る
 * （決めた作戦にはもどらず、前に行く作戦にもならない。前に行くカモが出走表に見えるより増えると、ペースが上がって前に行く作戦が大きく損をした）。
 */
import { describe, expect, it } from 'vitest';
import { raceReview } from '../src/core/duckmemo.ts';
import {
  ALL_TACTICS,
  FRONT_TACTICS,
  TACTIC_LABEL,
  VARIED_COURSES,
  courseLength,
  forgotTactic,
  makeAbility,
  rng,
  simulateRace,
  type Ability,
  type Course,
  type Entrant,
  type Tactic,
} from '../src/core/duckrace.ts';

/** 前に行きたがるカモ（お調子者・目立ちたがり）。 */
const FORWARD: Ability = { ...makeAbility(rng(1), 0), quirk: 'ochoshi', quirk2: 'medachi' };
/** 後ろで待ちたがるカモ（のんびり屋・ねぼすけ）。 */
const PATIENT: Ability = { ...makeAbility(rng(2), 0), quirk: 'nonbiri', quirk2: 'nebosuke' };
/** 後ろから行く作戦。 */
const BACK: readonly Tactic[] = ['sashi', 'oikomi'];
/** くじ（0〜1）を細かく刻んだ数と、刻みの真ん中。 */
const STEPS = 1000;
const RAND_HALF = 0.5;
/** 前半の位置を見るところ（レースの進み具合）。 */
const EARLY = 0.3;

/** 作戦を忘れたときに、その作戦の組で走る割合（くじを 0〜1 で細かく刻んで数える）。 */
function shareOf(a: Ability, plan: Tactic, group: readonly Tactic[]): number {
  let hit = 0;
  for (let k = 0; k < STEPS; k++) if (group.includes(forgotTactic(a, plan, (k + RAND_HALF) / STEPS))) hit++;
  return hit / STEPS;
}

/** 先頭がレースの EARLY まで進んだ tick。 */
function earlyTick(track: readonly number[][], course: Course): number {
  return track.findIndex((row) => Math.max(...row) >= courseLength(course) * EARLY);
}

/** 賢さの低いカモ（作戦を忘れやすい）の8羽。0番は自分のカモ。 */
function field(k: number): Entrant[] {
  return Array.from({ length: 8 }, (_, i) => ({
    name: `d${String(i)}`,
    lane: i + 1,
    ability: { ...makeAbility(rng(k * 53 + i * 7 + 5), 0), wits: -2 },
    cond: 0,
    look: i,
    tactic: ALL_TACTICS[(k + i) % ALL_TACTICS.length]!,
    isPlayer: i === 0,
  }));
}

describe('版11: 作戦を忘れたカモは、性格に合う作戦へ寄って走る（D375）', () => {
  it('忘れたときの作戦は、決めた作戦にも、前に行く作戦にもならない', () => {
    for (const a of [FORWARD, PATIENT])
      for (const plan of ALL_TACTICS.filter((t) => t !== 'jizai'))
        for (let k = 0; k < STEPS; k++) {
          const ran = forgotTactic(a, plan, k / STEPS);
          expect(ran).not.toBe(plan);
          expect(FRONT_TACTICS).not.toContain(ran);
        }
  });

  it('前に行きたがるカモは自在（流れに乗る）へ、後ろで待ちたがるカモは差し・追い込みへ、半分より多く寄る', () => {
    expect(shareOf(FORWARD, 'sashi', ['jizai'])).toBeGreaterThan(RAND_HALF);
    expect(shareOf(PATIENT, 'senko', BACK)).toBeGreaterThan(RAND_HALF);
    expect(shareOf(PATIENT, 'senko', BACK)).toBeGreaterThan(shareOf(FORWARD, 'senko', BACK));
  });

  it('版10は前のまま（忘れたカモは自在。forgotAs はない）。版11は忘れるカモが版10と同じで、走った作戦が残る', () => {
    let seen = 0;
    for (let k = 0; k < 40; k++) {
      const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
      const v10 = simulateRace(field(k), 900 + k, course, 'hare', false, 'ryo', 10);
      const v11 = simulateRace(field(k), 900 + k, course, 'hare', false, 'ryo', 11);
      expect(v10.forgotAs).toBeUndefined();
      expect(v11.forgot).toEqual(v10.forgot);
      expect(v11.forgotAs).toHaveLength(v11.forgot!.length);
      for (const [j, i] of v11.forgot!.entries()) {
        expect(v11.forgotAs![j]).not.toBe(field(k)[i]!.tactic);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('忘れて追い込みで走ったカモは、同じレースを自在で走った版10より、前半で後ろにいる（記録だけでなく、走りも変わる）', () => {
    let v10Gap = 0;
    let v11Gap = 0;
    let n = 0;
    for (let k = 0; k < 120; k++) {
      const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
      const v10 = simulateRace(field(k), 900 + k, course, 'hare', true, 'ryo', 10);
      const v11 = simulateRace(field(k), 900 + k, course, 'hare', true, 'ryo', 11);
      for (const [j, i] of v11.forgot!.entries()) {
        if (v11.forgotAs![j] !== 'oikomi') continue;
        const a = v10.track[earlyTick(v10.track, course)]!;
        const b = v11.track[earlyTick(v11.track, course)]!;
        v10Gap += Math.max(...a) - a[i]!;
        v11Gap += Math.max(...b) - b[i]!;
        n++;
      }
    }
    expect(n).toBeGreaterThan(0);
    expect(v11Gap / n).toBeGreaterThan(v10Gap / n);
  });

  it('版11は、実況とふりかえりに、忘れて何で走ったかが出る（性格の手がかり）', () => {
    for (let k = 0; k < 40; k++) {
      const f = field(k);
      const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
      const result = simulateRace(f, 900 + k, course, 'hare', false, 'ryo', 11);
      const j = result.forgot!.indexOf(0);
      if (j === -1) continue;
      const ran = TACTIC_LABEL[result.forgotAs![j]!];
      expect(result.events.some((event) => event.text.endsWith(`を忘れて、${ran}で走っている`))).toBe(true);
      expect(raceReview(f, result, 0, course, 'hare', null).some((l) => l.includes(`を忘れて、${ran}で走った（賢さと性格の手がかり）`))).toBe(true);
      return;
    }
    throw new Error('自分のカモが作戦を忘れるレースがなかった');
  });
});
