/**
 * 順位は1羽目で・2羽目からの賞金の pt は3分の1（D221）の core のテスト。
 * 持ち主が選んだ案（docs/balance-2026-11-21.md の案A・案D）: 卵を割るほど順位が上がり、pt が入りすぎるのを直す。
 * 2026-11-22 の卵から。それより前の日は、前のまま（その日いちばんよいカモで順位・賞金はそのまま pt）。
 */
import { describe, expect, it } from 'vitest';
import { ANY_EGG_RANK_FROM, FIRST_EGG_RANK_FROM, countsForRank, newCareer, prizePt, type Career } from '../src/core/duckrace.ts';
import { sgQualified } from '../src/core/duckcup.ts';

/** G1 を勝ったカモ（KAMO CUP（SG）に出られるかを見る）。 */
function g1Winner(date: string, eggNo: number): Career {
  const c = newCareer(date, 'fe', eggNo);
  return { ...c, stage: 'kessho', races: [{ stage: 'kessho', place: 1, training: 'run', splits: [1, 1, 1] }] };
}

describe('順位は1羽目で（D221）', () => {
  it(`${FIRST_EGG_RANK_FROM} からは、順位に入るのは1羽目だけ。前の日は何羽目でも`, () => {
    expect(countsForRank(FIRST_EGG_RANK_FROM, 0)).toBe(true);
    expect(countsForRank(FIRST_EGG_RANK_FROM, 1)).toBe(false);
    expect(countsForRank('2026-11-21', 0)).toBe(true);
    expect(countsForRank('2026-11-21', 2)).toBe(true);
  });

  it('KAMO CUP（SG）に出られるのも、1羽目の G1 を勝ったカモだけ（前の日は何羽目でも）', () => {
    expect(sgQualified(g1Winner('2026-11-23', 0))).toBe(true);
    expect(sgQualified(g1Winner('2026-11-23', 1))).toBe(false);
    expect(sgQualified(g1Winner('2026-11-21', 1))).toBe(true);
  });
});

describe('どの卵でも順位に入る（D413。持ち主の「1日で何度もユーザーにリピートしていただきたい」）', () => {
  it('2026-12-27 の卵からは、何羽目でも順位に入り、賞金もそのまま pt に入る。前の日は1羽目だけ', () => {
    expect(ANY_EGG_RANK_FROM).toBe('2026-12-27');
    expect(countsForRank(ANY_EGG_RANK_FROM, 5)).toBe(true);
    expect(prizePt(ANY_EGG_RANK_FROM, 5, 1000)).toBe(1000);
    expect(countsForRank('2026-12-26', 1)).toBe(false);
    expect(prizePt('2026-12-26', 1, 1000)).toBe(333);
  });
});

describe('2羽目からの賞金の pt は3分の1（D221）', () => {
  it('1羽目はそのまま。2羽目からは3分の1（切り捨て）。前の日は何羽目でもそのまま', () => {
    expect(prizePt('2026-11-23', 0, 1000)).toBe(1000);
    expect(prizePt('2026-11-23', 1, 1000)).toBe(333);
    expect(prizePt('2026-11-23', 3, 100)).toBe(33);
    expect(prizePt('2026-11-21', 1, 1000)).toBe(1000);
  });

  it('1戦ごとに足していっても、合計は一生の賞金の3分の1と同じ（端数がたまらない）', () => {
    const steps = [100, 30, 15, 150, 50, 250, 90, 400];
    let total = 0;
    let prize = 0;
    for (const s of steps) {
      total += prizePt('2026-11-23', 1, prize + s) - prizePt('2026-11-23', 1, prize);
      prize += s;
    }
    expect(total).toBe(prizePt('2026-11-23', 1, prize));
  });
});
