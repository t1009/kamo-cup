/**
 * 出走表の「成績表」（近走）。カモごとに、本当の能力で走らせた過去3走（コース・天気・着順・区間ごとの順位）を作る（D101）。
 * 予想する人は、区間の順位から得意を読み、今日のコースと天気に合うカモを探す（自分のカモを読むのと同じ遊び）。
 * 日付・名前・見た目から決まるので、だれが見ても同じ。答え（能力の数字）は出さない。
 */
import { COURSES, hashSeed, makeAbility, rng, simulateRace, OPPONENT_LEVEL, SECTIONS, WEATHERS, type Entrant, type Section, type Weather } from './duckrace.ts';

export interface PastRun {
  courseId: string;
  weather: Weather;
  place: number;
  /** その区間の速さの順位（そのレースの頭数の中で。コースにない区間はない）。 */
  ranks: Partial<Record<Section, number>>;
}

/** 近走の数。 */
export const FORM_RUNS = 3;
/** 近走のレースの種（コースと天気を決めた種と、レースの乱数をずらすために混ぜる値）。 */
const RACE_SEED_SALT = 0x5bd1e995;

/** コースの短い名前（成績表用）。 */
export const COURSE_SHORT: Record<string, string> = { ike: '池', yosui: '用水路', kawa: '川下り', okujo: '屋上', saka: '坂の町' };

/**
 * カモの近走を作る。相手は決勝の少し手前の強さのカモ5羽（毎回ちがう）。
 * @param key 日付など（同じ key・同じカモなら同じ近走）
 */
export function pastRuns(e: Entrant, key: string): PastRun[] {
  const out: PastRun[] = [];
  for (let k = 0; k < FORM_RUNS; k++) {
    const seed = hashSeed(`past:${key}:${e.name}:${e.look}:${k}`);
    const r = rng(seed);
    const course = COURSES[Math.floor(r() * COURSES.length)]!;
    const weather = WEATHERS[Math.floor(r() * WEATHERS.length)]!;
    const field: Entrant[] = [
      { ...e, isPlayer: true, cond: 0, lane: 1 },
      ...Array.from({ length: 5 }, (_, i) => ({
        name: `相手${i}`,
        lane: i + 2,
        ability: makeAbility(r, OPPONENT_LEVEL.junkessho),
        cond: 0,
        look: i,
        isPlayer: false,
        tactic: e.tactic,
      })),
    ];
    const res = simulateRace(field, seed ^ RACE_SEED_SALT, course, weather);
    const ranks: Partial<Record<Section, number>> = {};
    SECTIONS.forEach((s, si) => {
      if (!course.segments.some((g) => g.kind === s)) return;
      const mine = res.splits[0]![si]!;
      ranks[s] = 1 + res.splits.filter((x, j) => j !== 0 && x[si]! < mine).length;
    });
    out.push({ courseId: course.id, weather, place: res.order.indexOf(0) + 1, ranks });
  }
  return out;
}

/** 近走から読んだ、区間ごとの平均の順位（小さいほど得意。走っていない区間は null）。 */
export function formRead(runs: readonly PastRun[]): Record<Section, number | null> {
  const out = { run: null, swim: null, fly: null } as Record<Section, number | null>;
  for (const s of SECTIONS) {
    const xs = runs.map((p) => p.ranks[s]).filter((x): x is number => x !== undefined);
    out[s] = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  }
  return out;
}
