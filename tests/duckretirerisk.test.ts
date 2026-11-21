/**
 * 引退の予告（D238）のテスト。持ち主の「引退イベントが急だよね」。
 * 次のレースで引退になるかを、勝ったとき・負けたときを前もって試して決める（引退の決まりと同じ計算なので、予告と実際がずれない）。
 */
import { describe, expect, it } from 'vitest';
import { GROWTH, growthOf, maidenLimit, newCareer, retireRisk, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';

const DATE = '2026-11-23';

/** 着順の並びから、その段の記録を作る。 */
const recs = (stage: Stage, places: number[]): RaceRecord[] => places.map((place) => ({ stage, place, training: 'run', splits: [10, 10, 10] }));

/** 成長の型が soujuku のカモ（衰えの戦数を確かめるため）。 */
function soujuku(): Career {
  for (let k = 0; k < 500; k++) {
    const c = newCareer(DATE, `r${k}`);
    if (growthOf(c) === 'soujuku') return c;
  }
  throw new Error('見つからない');
}

describe('引退の予告（D238）', () => {
  it('はじめのうちは、引退の心配はない', () => {
    const c = newCareer(DATE, 'r1');
    expect(retireRisk({ ...c, races: recs('maiden', [5]) })).toBeNull();
  });

  it('未勝利戦の最後の1戦は「勝てなければ引退」（2着以下で引退）', () => {
    const c = newCareer(DATE, 'r1');
    const races = recs(
      'maiden',
      Array.from({ length: maidenLimit(c) - 1 }, () => 5),
    );
    expect(retireRisk({ ...c, races })).toEqual({ kind: 'lose', from: 2 });
  });

  it('L で4着以下が2回続いていたら「4着以下なら引退」', () => {
    const c = newCareer(DATE, 'r1');
    // 未勝利は3戦目で勝った（1・2戦目で勝つと、早く重賞に上がる試しの戦になり、4着以下が続いても引退しない。D224）
    const races = [...recs('maiden', [5, 5, 1]), ...recs('yosen', [2, 5, 6])];
    expect(retireRisk({ ...c, stage: 'yosen', races })).toEqual({ kind: 'lose', from: 4 });
  });

  it('衰えきる戦数の1つ前なら、勝っても負けても最後のレース', () => {
    const c = soujuku();
    const life = GROWTH.soujuku.life;
    const races = [
      ...recs('maiden', [1]),
      ...recs(
        'yosen',
        Array.from({ length: life - 2 }, (_, k) => (k % 2 ? 2 : 3)),
      ),
    ];
    expect(retireRisk({ ...c, stage: 'yosen', races })).toEqual({ kind: 'last' });
  });

  it('引退したカモには、予告はない', () => {
    const c = newCareer(DATE, 'r1');
    expect(retireRisk({ ...c, stage: 'retired', races: recs('maiden', [5]) })).toBeNull();
  });
});
