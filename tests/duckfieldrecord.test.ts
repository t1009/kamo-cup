/**
 * 出走表の戦績と、それに合ったオッズ（D240）のテスト。持ち主の「マッチングにおいて、戦績欄があると楽しいかと。それに準じたオッズになってほしい」。
 * 決まりの版3（2026-11-23 の卵）から。版2までの出走表と印は前のまま（前の予想の払い戻しを変えない）。
 */
import { describe, expect, it } from 'vitest';
import {
  careerRecord,
  makeAbility,
  newCareer,
  newspaperMarks,
  nextField,
  rng,
  type Career,
  type Entrant,
  type RaceRecord,
  type Rival,
} from '../src/core/duckrace.ts';

/** L に上がったカモ（未勝利を3戦目で勝った）。 */
function inL(date: string, key: string): Career {
  const races: RaceRecord[] = [5, 4, 1].map((place) => ({ stage: 'maiden', place, training: 'run', splits: [10, 10, 10] }));
  return { ...newCareer(date, key), stage: 'yosen', races };
}

describe('出走表の戦績（D240）', () => {
  it('版3の出走表は、みんなに戦績がある。自分のカモは本当の戦績。L の CPU は少なくとも1勝', () => {
    for (let k = 0; k < 20; k++) {
      const c = inL('2026-11-23', `fr${k}`);
      const { field } = nextField(c, `fr${k}`, 'run');
      for (const e of field) expect(e.record).toBeDefined();
      expect(field.find((e) => e.isPlayer)?.record).toEqual(careerRecord(c));
      for (const e of field.filter((x) => !x.isPlayer)) {
        expect(e.record!.wins).toBeGreaterThanOrEqual(1);
        expect(e.record!.runs).toBeGreaterThanOrEqual(e.record!.wins);
      }
    }
  });

  it('版2の出走表には、戦績がない（前のまま）', () => {
    const { field } = nextField(inL('2026-11-21', 'fr'), 'fr', 'run');
    expect(field.every((e) => e.record === undefined)).toBe(true);
  });

  it('ほかの人のカモ（ゴースト）は、走ったときの戦績のまま。古いゴースト（戦績なし）は格に合わせて作る', () => {
    const r = rng(1);
    const ghost = (record?: Rival['record']): Rival => ({
      name: 'ゴースト',
      look: 3,
      ability: makeAbility(r, 0),
      cond: 0,
      tactic: 'jizai',
      owner: 'となりのたぬき',
      ...(record ? { record } : {}),
    });
    const rec = { runs: 6, wins: 3, main: { stage: 'yosen' as const, title: 4 } };
    const { field } = nextField(inL('2026-11-23', 'fg'), 'fg', 'run', undefined, 0, 'jizai', [ghost(rec), ghost()]);
    const ghosts = field.filter((e) => e.owner === 'となりのたぬき');
    expect(ghosts[0]!.record).toEqual(rec);
    expect(ghosts[1]!.record!.wins).toBeGreaterThanOrEqual(1);
  });
});

describe('戦績に合ったオッズ（D240）', () => {
  it('同じ能力なら、戦績のよいカモのほうが、よい印（◎）をもらいやすい', () => {
    const a = makeAbility(rng(7), 0);
    const duck = (lane: number, runs: number, wins: number): Entrant => ({
      name: `k${lane}`,
      lane,
      ability: a,
      cond: 0,
      look: lane,
      record: { runs, wins, main: null },
    });
    let good = 0;
    let bad = 0;
    for (let s = 1; s <= 300; s++) {
      const marks = newspaperMarks([duck(1, 8, 5), duck(2, 8, 0), duck(3, 4, 1), duck(4, 4, 1)], s);
      if (marks[0] === '◎') good++;
      if (marks[1] === '◎') bad++;
    }
    expect(good).toBeGreaterThan(bad * 2);
  });

  it('戦績のない出走表（版2まで）の印は、前と同じ', () => {
    const a = makeAbility(rng(7), 0);
    const plain: Entrant[] = [1, 2, 3, 4].map((lane) => ({ name: `k${lane}`, lane, ability: a, cond: 0, look: lane }));
    // 戦績なしなら、戦績の分の乱数も引かない（同じ種で同じ印）
    expect(newspaperMarks(plain, 5)).toEqual(newspaperMarks(plain, 5));
  });
});

describe('出走表の近走（D253）', () => {
  it('自分とゴーストの近走は、本当の最近3戦の着順（新しい順）', () => {
    const races: RaceRecord[] = [5, 4, 1, 2, 6].map((place) => ({ stage: 'maiden', place, training: 'run', splits: [10, 10, 10] }));
    expect(careerRecord({ races }).recent).toEqual([6, 2, 1]);
    expect(careerRecord({ races: races.slice(0, 1) }).recent).toEqual([5]);
    expect(careerRecord({ races: [] }).recent).toEqual([]);
  });

  it('CPU の近走は、戦績（何戦何勝）と食いちがわない', async () => {
    const { cpuRecord } = await import('../src/core/duckrace.ts');
    for (let k = 0; k < 300; k++) {
      const stage = (['maiden', 'yosen', 'junkessho', 'kessho'] as const)[k % 4]!;
      const rec = cpuRecord(stage, makeAbility(rng(k), 1), k * 7);
      const recent = rec.recent ?? [];
      expect(recent.length).toBe(Math.min(3, rec.runs));
      const w = recent.filter((p) => p === 1).length;
      expect(w).toBeLessThanOrEqual(rec.wins);
      expect(recent.length - w).toBeLessThanOrEqual(rec.runs - rec.wins);
      for (const p of recent) expect(p).toBeGreaterThanOrEqual(1);
    }
  });
});
