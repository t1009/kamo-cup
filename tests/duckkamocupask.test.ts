/**
 * KAMO CUP に出るかを選べる（D257）のテスト。持ち主の声（2026-11-22）:
 * 「G1に勝ったらKAMOCUPに出場しますか？というダイアログを出せばいいんだよね」→「まだ出ない」は「走りつづけて、あとで出られる」。
 * 出走権を持ったまま G1・G2・G3 を走りつづけられ、出走前にいつでも KAMO CUP を選べる。出る前に衰えきって引退すると、出られずに終わる。
 */
import { describe, expect, it } from 'vitest';
import {
  GROWTH,
  advance,
  growthOf,
  hasKamoCupTicket,
  newCareer,
  raceOptions,
  retireRisk,
  type Career,
  type RaceRecord,
  type Stage,
} from '../src/core/duckrace.ts';

const V3 = '2026-11-22';

/** そのクラスの1戦の記録。 */
const rec = (stage: Stage, place: number, extra: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1], ...extra });

/** G1 を勝ったカモ（未勝利 → 重賞 → G1 を勝つ）。 */
function g1Winner(key: string): Career {
  const c: Career = { ...newCareer(V3, key), name: 'テスト' };
  return { ...c, stage: 'kessho', peak: 3, races: [rec('maiden', 1), rec('junkessho', 1), rec('kessho', 1)] };
}

describe('KAMO CUP に出るかを選べる（D257）', () => {
  it('出走権のあるカモの札は、1つ目が KAMO CUP、そのあとにいつもの G1・G2・G3', () => {
    const opts = raceOptions(g1Winner('a1'), 'a1');
    expect(opts[0]!.cup).toBe(0);
    const rest = opts.slice(1);
    expect(rest.length).toBeGreaterThan(1);
    for (const o of rest) expect(o.cup).toBeUndefined();
    expect(new Set(rest.map((o) => o.grade))).toEqual(new Set(['kessho', 'g2', 'junkessho']));
  });

  it('KAMO CUP に出ないで走っても、出走権は残り、引退しない', () => {
    const c = advance(g1Winner('a2'), rec('g2', 5));
    expect(c.stage).toBe('kessho');
    expect(hasKamoCupTicket(c)).toBe(true);
    expect(raceOptions(c, 'a2')[0]!.cup).toBe(0);
  });

  it('出る前に衰えきると、KAMO CUP に出られずに引退（G1 は勝っているので優勝の引退）', () => {
    let c = g1Winner('a3');
    const life = GROWTH[growthOf(c)].life;
    while (c.stage !== 'retired') c = advance(c, rec('kessho', 2));
    expect(c.races).toHaveLength(life);
    expect(c.races.some((r) => r.cup !== undefined)).toBe(false);
    expect(c.endReason).toBe('kanso');
    expect(hasKamoCupTicket(c)).toBe(false);
  });

  it('衰えきる前の1戦では、引退の予告が出る（KAMO CUP に出るなら、いまのうち）', () => {
    let c = g1Winner('a4');
    const life = GROWTH[growthOf(c)].life;
    while (c.races.length < life - 1) c = advance(c, rec('kessho', 2));
    expect(hasKamoCupTicket(c)).toBe(true);
    expect(retireRisk(c)).toEqual({ kind: 'last' });
  });
});
