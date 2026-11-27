/**
 * 決まりの版4（D273。持ち主の「同じクラスなはずなのに実力差が大きすぎませんか」「この出走表はみていて面白くない」）のテスト。
 * 2026-11-24 の卵から: CPU の区間の能力の幅と割り振りの片寄りをおさえ（同じクラスの強さをそろえる）、その日の調子のぶれを大きくする
 * （能力の差がそのまま着順になりすぎていた。いちばん人気の勝率 68%、7割以上勝つカモがいるレースが約半分）。前の日の卵の出走表は前のまま。
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { newCareer, nextField, raceOptions, rulesFor, type Career, type Stage } from '../src/core/duckrace.ts';

const STAGES: Stage[] = ['maiden', 'yosen', 'junkessho', 'kessho'];

/** その日の卵の、i 番目のカモ（クラスを順に替える。未勝利戦より上は1戦勝ったことにする）。 */
function duck(date: string, i: number): { c: Career; key: string } {
  const key = `fp-${i}`;
  const c = {
    ...newCareer(date, key),
    stage: STAGES[i % STAGES.length]!,
    races: i % STAGES.length ? [{ stage: 'maiden' as const, place: 1, training: 'rest' as const, splits: [1, 1, 1] }] : [],
  };
  return { c, key };
}

describe('決まりの版4（D273）', () => {
  it('2026-11-24 の卵から版4の中身（版5を同じ日から始めたので、版は5。D300）', () => {
    expect(rulesFor('2026-11-23')).toBe(3);
    expect(rulesFor('2026-11-24')).toBe(5);
  });

  it('版3の日の出走表は前のまま（走った記録を同じに再現するため）', () => {
    const h = createHash('sha256');
    for (let i = 0; i < 40; i++) {
      const { c, key } = duck('2026-11-23', i);
      for (const opt of raceOptions(c, key)) h.update(JSON.stringify(nextField(c, key, 'run', opt).field));
    }
    expect(h.digest('hex').slice(0, 16)).toBe('bc01070462669915');
  });

  it('版4の G1 の CPU は、区間の能力の合計が せまい幅にそろう（版3は 17〜28 と開いていた）', () => {
    const sums: number[] = [];
    for (let i = 0; i < 200; i++) {
      const key = `b4-${i}`;
      const c: Career = { ...newCareer('2026-11-24', key), stage: 'kessho', races: [{ stage: 'maiden', place: 1, training: 'rest', splits: [1, 1, 1] }] };
      for (const e of nextField(c, key, 'run', raceOptions(c, key)[0]).field) if (!e.isPlayer) sums.push(e.ability.run + e.ability.swim + e.ability.fly);
    }
    expect(Math.max(...sums) - Math.min(...sums)).toBeLessThanOrEqual(5);
  });

  it('版4は、その日の調子のぶれが大きい（CPU の調子の幅が版3より広い）', () => {
    const spread = (date: string) => {
      const conds: number[] = [];
      for (let i = 0; i < 60; i++) {
        const key = `j-${i}`;
        const c: Career = { ...newCareer(date, key), stage: 'yosen', races: [{ stage: 'maiden', place: 1, training: 'rest', splits: [1, 1, 1] }] };
        for (const e of nextField(c, key, 'run', raceOptions(c, key)[0]).field) if (!e.isPlayer) conds.push(e.cond + (e.swing ?? 0));
      }
      return Math.max(...conds) - Math.min(...conds);
    };
    expect(spread('2026-11-24')).toBeGreaterThan(spread('2026-11-23') * 2);
  });
});

describe('版4の CPU の作戦（D274）', () => {
  it('前に行く作戦（大逃げ・逃げ・先行）を選ぶ CPU は、版3の約29%から約23%に（持ち主の「追い込みが有利なようにみえる」）', async () => {
    const { cpuTactic, isFront } = await import('../src/core/duckrace.ts');
    const share = (rules: number) => {
      let front = 0;
      const n = 10_000;
      for (let k = 0; k < n; k++) if (isFront(cpuTactic(rules, (k + 0.5) / n))) front++;
      return front / n;
    };
    expect(share(3)).toBeCloseTo(5 / 17, 2);
    expect(share(4)).toBeGreaterThan(0.21);
    expect(share(4)).toBeLessThan(0.25);
  });
});

describe('版4のぶれは記録に残さない・休んでも相手は同じ（D275）', () => {
  it('その日の調子のぶれは cond に混ぜず swing に持つ（ゴーストに残すのは cond だけ）。版3は swing なし', async () => {
    const { simulateRace } = await import('../src/core/duckrace.ts');
    const at = (date: string) => {
      const key = 'sw-1';
      const c: Career = { ...newCareer(date, key), stage: 'yosen', races: [{ stage: 'maiden', place: 1, training: 'rest', splits: [1, 1, 1] }] };
      const opt = raceOptions(c, key)[0]!;
      return { field: nextField(c, key, 'run', opt).field, opt };
    };
    const v4 = at('2026-11-24');
    expect(v4.field.some((e) => (e.swing ?? 0) !== 0)).toBe(true);
    for (const e of v4.field) if (!e.isPlayer) expect(Math.abs(e.cond)).toBeLessThanOrEqual(0.05 + 1e-9);
    expect(at('2026-11-23').field.every((e) => e.swing === undefined)).toBe(true);
    // ぶれはレースの計算に効く（ぶれをなくすと結果が変わる）
    const r1 = simulateRace(v4.field, v4.opt.seed, v4.opt.course, v4.opt.weather, false, 'ryo', 4).finish;
    const flat = v4.field.map((e) => ({ ...e, swing: 0 }));
    expect(simulateRace(flat, v4.opt.seed, v4.opt.course, v4.opt.weather, false, 'ryo', 4).finish).not.toEqual(r1);
  });

  it('版4は、調教を休ませても走らせても、相手の CPU は同じ（休むときだけ乱数を引かず、相手が入れかわっていた）', () => {
    const key = 'rest-1';
    const c: Career = { ...newCareer('2026-11-24', key), stage: 'kessho', races: [{ stage: 'maiden', place: 1, training: 'rest', splits: [1, 1, 1] }] };
    const opt = raceOptions(c, key)[0]!;
    const others = (t: 'rest' | 'run') => nextField(c, key, t, opt).field.filter((e) => !e.isPlayer);
    expect(others('rest')).toEqual(others('run'));
  });
});
