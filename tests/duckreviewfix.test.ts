/**
 * 見直しで見つかった直し（D245）のテスト。
 * 1. 版1の計算で走らせるレース（毎時の予想レース・昼の KAMO CUP の組・前の夜の決勝）と、版2までのレースに、版3の作戦（大逃げ・逃げ・追い込み）が入らない（入るなら前の作戦に読みかえる）。
 * 2. 引退の予告は、選んだレースの格で試す（格上のレースでは、4着以下の続きに数えない）。
 * 3. 共有リンクのカードの「主な勝ち」は、レース名の番号が残っている記録だけで出す。
 */
import { describe, expect, it } from 'vitest';
import { hourlyField } from '../src/core/duckcup.ts';
import { legacyTactic, makeAbility, newCareer, nextField, retireRisk, rng, TACTICS, type RaceRecord, type Rival } from '../src/core/duckrace.ts';
import { cardRecordOf } from '../src/server/kamo.ts';

describe('版1・版2で走るレースに、版3の作戦を入れない（D245）', () => {
  it('前の作戦への読みかえ: 大逃げ・逃げは先行、追い込みは差し。ほかはそのまま', () => {
    expect(legacyTactic('oonige')).toBe('senko');
    expect(legacyTactic('nige')).toBe('senko');
    expect(legacyTactic('oikomi')).toBe('sashi');
    expect(legacyTactic('jizai')).toBe('jizai');
  });

  it('版3の日の毎時の予想レース（版1の計算）の CPU は、前の3つの作戦だけ', () => {
    for (let h = 8; h < 20; h++) for (const e of hourlyField('2026-11-24', h, [])) expect(TACTICS).toContain(e.tactic);
  });

  it('版2のレースに入った版3のゴースト（日をまたいだとき）は、前の作戦で走る', () => {
    const rv: Rival = { name: 'オイコミ', look: 1, ability: makeAbility(rng(2), 0), cond: 0, tactic: 'oikomi', owner: 'となりのたぬき' };
    const c = { ...newCareer('2026-11-22', 'rv'), stage: 'yosen' as const };
    const e = nextField(c, 'rv', 'run', undefined, 0, 'jizai', [rv]).field.find((x) => x.owner === 'となりのたぬき');
    expect(e?.tactic).toBe('sashi');
  });
});

describe('引退の予告は、選んだレースの格で（D245）', () => {
  it('L で4着以下が2回続いていても、格上の G3（重賞）を選んだら、引退の予告は出ない', () => {
    const races: RaceRecord[] = [
      ...[5, 5, 1].map((place) => ({ stage: 'maiden' as const, place, training: 'run' as const, splits: [10] })),
      ...[2, 5, 6].map((place) => ({ stage: 'yosen' as const, place, training: 'run' as const, splits: [10] })),
    ];
    const c = { ...newCareer('2026-11-23', 'r1'), stage: 'yosen' as const, races };
    expect(retireRisk(c)).toEqual({ kind: 'lose', from: 4 });
    expect(retireRisk(c, 'junkessho')).toBeNull();
  });
});

describe('共有リンクのカードの戦績（D245）', () => {
  it('レース名の番号が残っている記録は、主な勝ちのレース名を出す', () => {
    const r = cardRecordOf([
      { stage: 'maiden', place: 1 },
      { stage: 'kessho', place: 1, title: 3 },
    ]);
    expect(r.record).toBe('2戦2勝');
    expect(r.mainWin).toMatch(/^主な勝ち /);
    expect(r.mainWin).not.toContain('KAMO CUP');
  });

  it('レース名の番号を残していなかった前の記録は、主な勝ちを出さない（G1 を KAMO CUP とまちがえないように）。未勝利戦だけなら出す', () => {
    expect(
      cardRecordOf([
        { stage: 'maiden', place: 1 },
        { stage: 'kessho', place: 1 },
      ]).mainWin,
    ).toBeNull();
    expect(cardRecordOf([{ stage: 'maiden', place: 1 }]).mainWin).toBe('主な勝ち 未勝利戦');
  });
});
