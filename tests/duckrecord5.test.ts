/**
 * ライバルの戦績をクラスに合わせる（D292。版5の卵から）のテスト。持ち主の声（2026-11-23）:
 * 「未勝利だったら未勝利のまま引退したカモ、L だったら1勝か2勝したカモ、重賞なら L 勝ったカモ・重賞勝ち負けくらい、G1 なら重賞ウィナー、KAMOCUP は全部 G1 勝ち」。
 */
import { describe, expect, it } from 'vitest';
import { cpuRecord, makeAbility, rng, type Stage } from '../src/core/duckrace.ts';
import { fillMain } from '../src/server/kamocup.ts';
import { makeCtx } from './helpers.ts';

/** その格の CPU の戦績を、能力を変えて n 羽ぶん。 */
const records = (stage: Stage, rules: number, n = 300) =>
  Array.from({ length: n }, (_, k) => cpuRecord(stage, makeAbility(rng(k + 7), (k % 5) * 0.6), 1000 + k, rules));

describe('CPU のライバルの戦績（D292・版5）', () => {
  it('未勝利戦は0勝・L は1〜2勝・重賞は2〜3勝（主な勝ちは L か重賞）・G1 は3〜5勝（主な勝ちは重賞）', () => {
    expect(records('maiden', 5).every((r) => r.wins === 0)).toBe(true);
    expect(records('yosen', 5).every((r) => r.wins >= 1 && r.wins <= 2 && r.main?.stage === 'maiden')).toBe(true);
    expect(records('junkessho', 5).every((r) => r.wins >= 2 && r.wins <= 3 && r.main?.stage === 'yosen')).toBe(true);
    // G2 は、L か G3（重賞）を勝ったカモ
    expect(records('g2', 5).every((r) => r.wins >= 2 && r.wins <= 3 && (r.main?.stage === 'yosen' || r.main?.stage === 'junkessho'))).toBe(true);
    expect(records('kessho', 5).every((r) => r.wins >= 3 && r.wins <= 5 && r.main?.stage === 'junkessho')).toBe(true);
  });

  it('重賞の近走は、勝ち負け（4着まで）', () => {
    for (const r of records('junkessho', 5)) expect((r.recent ?? []).every((p) => p <= 4)).toBe(true);
  });

  it('版4までは前のまま', () => {
    expect(records('yosen', 4).some((r) => r.wins > 2)).toBe(true);
  });
});

describe('KAMO CUP の人が足りない枠（D292・版5）', () => {
  it('ほかの人のカモは、G1 を勝ったカモだけ（版4の日は前のまま、G1・G2 を走ったカモ）', async () => {
    const { ctx } = makeCtx('2026-11-25T10:00:00+09:00');
    const add = (owner: string, name: string, main: Stage | null) =>
      ctx.db.run(
        'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
        '2026-11-22',
        'kessho',
        owner,
        JSON.stringify({
          name,
          look: 1,
          ability: makeAbility(rng(1), 2),
          cond: 0,
          tactic: 'jizai',
          owner: 'たぬき',
          record: { runs: 6, wins: 3, main: main ? { stage: main } : null },
        }),
        '2026-11-22T03:00:00.000Z',
      );
    await add('a', 'ジーワン', 'kessho');
    await add('b', 'ジュウショウ', 'junkessho');
    const v5 = (await fillMain(ctx, '2026-11-25', [], 4, 1)).map((e) => e.name);
    expect(v5).toContain('ジーワン');
    expect(v5).not.toContain('ジュウショウ');
    const v4 = (await fillMain(ctx, '2026-11-23', [], 4, 1)).map((e) => e.name);
    expect(v4).toContain('ジュウショウ');
  });
});
