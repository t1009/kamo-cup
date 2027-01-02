/**
 * 血統（D128。いまは巣の卵の中で使う。D396）のテスト。親の得意を受け継ぎやすく、強さの合計は同じ。引退の記録に、生まれつきの得意が残る。
 */
import { describe, expect, it, vi } from 'vitest';
import { bestSection, careerV2, genOf, GROWTH, growthOf, newCareer, type Lineage } from '../src/core/duckrace.ts';
import { browser, season, setup } from './kamo-kit.ts';

vi.setConfig({ testTimeout: 60_000 });

const W1 = '2026-11-09';
const W2 = '2026-11-10';
/** その週の初めから k 日目の日付。 */
const day = (week: string, k: number) => new Date(Date.parse(`${week}T00:00:00Z`) + k * 86_400e3).toISOString().slice(0, 10);

describe('血統（D128）', () => {
  it('親の得意に寄る（親1羽で半分ほど、両親とも同じなら4分の3ほど）。天気も3割は親と同じ。強さの合計は同じ', () => {
    const P = (best: 'swim' | 'run', weather: 'ame' | 'kaze') => ({ id: 1, name: 'x', look: 0, best, weather, gen: 1 });
    const rate = (lin?: Lineage) => {
      let swim = 0;
      let ame = 0;
      for (let i = 0; i < 3000; i++) {
        const c = newCareer(day(W1, 7 * (i % 4)), `k${i}`, 0, lin);
        const e = c.egg;
        if (e.swim === Math.max(e.run, e.swim, e.fly)) swim++;
        if (c.ability.weather === 'ame') ame++;
        // 版2（D204）の今日の卵は、成長の型の分だけ生まれつきの強さが変わる
        expect(e.run + e.swim + e.fly).toBeGreaterThanOrEqual(15 + (careerV2(c) ? 3 * GROWTH[growthOf(c)].born : 0) - 1e-9);
      }
      return [swim / 3000, ame / 3000];
    };
    const [none, noneWx] = rate();
    const [one, oneWx] = rate({ dam: P('swim', 'ame') });
    const [two] = rate({ sire: P('swim', 'kaze'), dam: P('swim', 'ame') });
    expect(one).toBeGreaterThan(none! + 0.1);
    expect(two).toBeGreaterThan(one! + 0.1);
    expect(two).toBeLessThan(0.9);
    expect(oneWx).toBeGreaterThan(noneWx! + 0.1);
    // 代
    expect(genOf()).toBe(1);
    expect(genOf({ sire: { ...P('run', 'kaze'), gen: 3 }, dam: P('swim', 'ame') })).toBe(4);
    // 親がいても、強さの合計は親なしと同じ（くせの分をのぞく）
    const a = newCareer(W2, 'same', 0);
    const b = newCareer(W2, 'same', 0, { dam: P('swim', 'ame') });
    expect(a.egg.run + a.egg.swim + a.egg.fly - (a.kuse ?? []).length).toBe(b.egg.run + b.egg.swim + b.egg.fly - (b.kuse ?? []).length);
  });

  it('引退の記録に、生まれつきの得意が残る（公開の記録には出ない）', async () => {
    const s = setup();
    const b = browser(s.app);
    const played = await season(s, b);
    const { id } = (await (await played.run()).json()) as { id: number };
    const row = await s.ctx.db.get<{ best: string; gen: number }>('SELECT best, gen FROM kamo_run WHERE id = ?', id);
    expect(row).toEqual({ best: bestSection(played.c.egg), gen: 1 });
    const shown = (await (await b(`/api/kamo/run/${String(id)}`)).json()) as Record<string, unknown>;
    expect(shown.best).toBeUndefined();
    expect(shown.weather).toBeUndefined();
  });
});
