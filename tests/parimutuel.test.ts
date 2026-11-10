import { describe, expect, it } from 'vitest';
import {
  displayOdds,
  humanShares,
  optionTotals,
  settle,
  validateStake,
  type PoolConfig,
  type Wager,
} from '../src/core/parimutuel.ts';
import {
  classifyResult,
  countStreakHolders,
  isLeastPopular,
  summarize,
  topPercent,
  updateStreaks,
} from '../src/core/rarity.ts';
import { applySybilFilter, findSuspiciousPlayers } from '../src/core/sybil.ts';
import { createRng, pickWeighted } from '../src/core/rng.ts';

const noSeed: PoolConfig = { optionCount: 3, seedPerOption: 0, seedPaysOut: true, npcInPool: false };
const h = (playerId: string, option: number, stake: number): Wager => ({ playerId, option, stake, kind: 'human' });

describe('パリミュチュエルの精算', () => {
  it('当たった人で山全体を賭けた量に応じて分ける', () => {
    const wagers = [h('a', 0, 100), h('b', 0, 50), h('c', 1, 100), h('d', 2, 50)];
    const s = settle(noSeed, wagers, 0);
    // 山 300、当たりの山 150 → 2倍
    expect(s.multiplier).toBe(2);
    expect(s.results.find((r) => r.playerId === 'a')?.payout).toBe(200);
    expect(s.results.find((r) => r.playerId === 'b')?.payout).toBe(100);
    expect(s.results.find((r) => r.playerId === 'c')?.net).toBe(-100);
    expect(s.hitCount).toBe(2);
    expect(s.humanCount).toBe(4);
  });

  it('当てた人が少ないほど倍率が高い', () => {
    const wagers = [h('a', 0, 100), h('b', 0, 100), h('c', 0, 100), h('d', 1, 100)];
    expect(settle(noSeed, wagers, 1).multiplier).toBe(4);
    expect(settle(noSeed, wagers, 0).multiplier).toBeCloseTo(4 / 3);
  });

  it('誰も当てていなければ誰にも払わない', () => {
    const wagers = [h('a', 0, 100), h('b', 1, 100)];
    const s = settle(noSeed, wagers, 2);
    expect(s.multiplier).toBe(0);
    expect(s.hitCount).toBe(0);
    expect(s.results.every((r) => r.payout === 0)).toBe(true);
  });

  it('当たった人の配当は賭けた量を下回らない（呼び水あり）', () => {
    const cfg: PoolConfig = { optionCount: 3, seedPerOption: 100, seedPaysOut: true, npcInPool: false };
    const wagers = [h('a', 0, 100), h('b', 0, 100), h('c', 0, 100)];
    const s = settle(cfg, wagers, 0);
    // 山 300+300=600、当たりの山 300+100=400 → 1.5倍
    expect(s.multiplier).toBeCloseTo(1.5);
    for (const r of s.results) expect(r.payout).toBeGreaterThanOrEqual(r.stake);
  });

  it('呼び水を配当に含めない設定では、参加者の札だけで分ける', () => {
    const cfg: PoolConfig = { optionCount: 3, seedPerOption: 100, seedPaysOut: false, npcInPool: false };
    const wagers = [h('a', 0, 100), h('b', 1, 100)];
    expect(settle(cfg, wagers, 0).multiplier).toBe(2);
    // 表示は呼び水込み: 山 500、選択肢0 は 200 → 2.5倍
    expect(displayOdds(cfg, wagers)[0]).toBeCloseTo(2.5);
  });

  it('NPC の札は人数に数えず、npcInPool が false なら山にも入らない', () => {
    const npc: Wager = { playerId: 'mochi', option: 1, stake: 100, kind: 'npc' };
    const wagers = [h('a', 0, 100), h('b', 1, 100), npc];
    const s = settle(noSeed, wagers, 1);
    expect(s.humanCount).toBe(2);
    expect(s.hitCount).toBe(1);
    expect(s.npcHitCount).toBe(1);
    expect(s.multiplier).toBe(2);
    expect(s.results.find((r) => r.playerId === 'mochi')?.net).toBe(0);
    expect(optionTotals(noSeed, wagers)).toEqual([100, 100, 0]);
  });

  it('npcInPool が true なら NPC の札も山に入る', () => {
    const cfg: PoolConfig = { ...noSeed, npcInPool: true };
    const npc: Wager = { playerId: 'mochi', option: 1, stake: 100, kind: 'npc' };
    const s = settle(cfg, [h('a', 0, 100), h('b', 1, 100), npc], 0);
    expect(s.multiplier).toBe(3);
  });

  it('数えない札（複数アカウントの疑い）も配当は受け取るが、人数には入らない', () => {
    const wagers: Wager[] = [h('a', 0, 100), { ...h('b', 1, 100), countable: false }, h('c', 1, 100)];
    const s = settle(noSeed, wagers, 1);
    expect(s.humanCount).toBe(2);
    expect(s.hitCount).toBe(1);
    expect(s.results.find((r) => r.playerId === 'b')?.payout).toBe(150);
  });

  it('不正な選択肢や賭け数はエラーにする', () => {
    expect(() => settle(noSeed, [h('a', 5, 100)], 0)).toThrow();
    expect(() => settle(noSeed, [h('a', 0, 0)], 0)).toThrow();
    expect(() => settle(noSeed, [], 3)).toThrow();
  });

  it('人間の割合を数える', () => {
    expect(humanShares(noSeed, [h('a', 0, 10), h('b', 0, 10), h('c', 2, 10), h('d', 2, 10)])).toEqual([0.5, 0, 0.5]);
  });
});

describe('賭け数の検証', () => {
  it('10〜100 の10単位だけ通す', () => {
    expect(validateStake(10)).toBeNull();
    expect(validateStake(100)).toBeNull();
    expect(validateStake(0)).not.toBeNull();
    expect(validateStake(110)).not.toBeNull();
    expect(validateStake(15)).not.toBeNull();
    expect(validateStake(12.5)).not.toBeNull();
  });
});

describe('珍しさの判定', () => {
  it('ひとり当て・まさか当て・的中・はずれ・全員はずれ', () => {
    expect(classifyResult(true, 1, 100, true)).toBe('hitori');
    expect(classifyResult(true, 1, 100, false)).toBe('hitori');
    expect(classifyResult(true, 30, 100, true)).toBe('masaka');
    expect(classifyResult(true, 31, 100, true)).toBe('atari');
    expect(classifyResult(true, 15, 100, false)).toBe('atari');
    expect(classifyResult(false, 3, 100, true)).toBe('hazure');
    expect(classifyResult(false, 0, 100, false)).toBe('zenmetsu');
  });

  it('参加者が10人未満なら称号を付けない', () => {
    expect(classifyResult(true, 1, 5, true)).toBe('atari');
    expect(classifyResult(true, 1, 10, true)).toBe('hitori');
  });

  it('いちばん不人気の判定は同数を除く', () => {
    expect(isLeastPopular([50, 30, 20], 2)).toBe(true);
    expect(isLeastPopular([50, 30, 20], 1)).toBe(false);
    expect(isLeastPopular([50, 25, 25], 2)).toBe(false);
    expect(isLeastPopular([50, 25, 25], 9)).toBe(false);
  });

  it('精算結果に選択肢ごとの人数が入る', () => {
    const s = settle(noSeed, [h('a', 0, 10), h('b', 0, 10), h('c', 2, 10)], 2);
    expect(s.optionCounts).toEqual([2, 0, 1]);
  });

  it('上位〇% は同点を同じ順位にする', () => {
    const s = settle(noSeed, [h('a', 0, 100), h('b', 1, 100), h('c', 1, 100), h('d', 2, 100)], 0);
    expect(topPercent(s.results, 'a')).toBe(25);
    expect(topPercent(s.results, 'b')).toBe(50);
    expect(topPercent(s.results, 'zzz')).toBeNull();
  });

  it('要約の一文を作る', () => {
    const wagers = Array.from({ length: 12 }, (_, i) => h(`p${i}`, i === 0 ? 2 : 0, 100));
    const s = settle(noSeed, wagers, 2);
    const sum = summarize(s, 'p0');
    expect(sum?.kind).toBe('hitori');
    expect(sum?.headline).toBe('当てたのは 12人中 1人');
    expect(summarize(settle(noSeed, wagers, 1), 'p0')?.headline).toBe('12人 全員はずれ');
    expect(sum?.boast).toBe('12人中 ただひとり当てた');
  });

  it('まさか当ての見出し', () => {
    // 10人: 6人が0、2人が1、2人が2 → 同数なので2が当たってもまさかではない
    const tie = [0, 0, 0, 0, 0, 0, 1, 1, 2, 2].map((o, i) => h(`p${i}`, o, 100));
    expect(summarize(settle(noSeed, tie, 2), 'p8')?.kind).toBe('atari');
    const lp = [0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2].map((o, i) => h(`p${i}`, o, 100));
    const sum = summarize(settle(noSeed, lp, 2), 'p9');
    expect(sum?.kind).toBe('masaka');
    expect(sum?.boast).toBe('いちばん人気のない答えを当てた 11人中 2人');
  });

  it('連続的中の見出しは、少数の人だけが持っているときに出す', () => {
    const wagers = Array.from({ length: 20 }, (_, i) => h(`p${i}`, i < 12 ? 0 : 1, 100));
    const s = settle(noSeed, wagers, 0);
    expect(summarize(s, 'p0', { days: 5, holders: 3 })?.boast).toBe('5回連続で当てているのは 20人中 3人だけ');
    expect(summarize(s, 'p0', { days: 5, holders: 11 })?.boast).toMatch(/^当てた 上位/);
    expect(summarize(s, 'p0', { days: 2, holders: 1 })?.boast).toMatch(/^当てた 上位/);
  });

  it('はずれた人には「〇人と一緒に散った」', () => {
    const wagers = [0, 0, 0, 1, 1, 2, 2, 2, 2, 2].map((o, i) => h(`p${i}`, o, 100));
    expect(summarize(settle(noSeed, wagers, 0), 'p5')?.boast).toBe('10人中 5人と一緒に散った');
  });

  it('数えられない人には、自分も数えた人数を見せ、称号は付けない', () => {
    const wagers: Wager[] = Array.from({ length: 12 }, (_, i) => h(`p${i}`, 0, 100));
    wagers.push({ ...h('sybil', 2, 100), countable: false });
    const s = settle(noSeed, wagers, 2);
    const sum = summarize(s, 'sybil');
    expect(sum?.kind).toBe('atari');
    expect(sum?.headline).toBe('当てたのは 13人中 1人');
    expect(sum?.topPercent).toBeNull();
    // ほかの人から見ると全員はずれ
    expect(summarize(s, 'p0')?.kind).toBe('zenmetsu');
  });
});

describe('連続的中', () => {
  it('当たれば伸び、外れるか休むと途切れる', () => {
    const day1 = settle(noSeed, [h('a', 0, 10), h('b', 0, 10), h('c', 1, 10)], 0);
    let st = updateStreaks(new Map(), day1.results);
    expect(st.get('a')).toBe(1);
    expect(st.get('c')).toBe(0);
    const day2 = settle(noSeed, [h('a', 0, 10), h('c', 1, 10)], 1);
    st = updateStreaks(st, day2.results);
    expect(st.get('a')).toBe(0);
    expect(st.get('c')).toBe(1);
    expect(st.has('b')).toBe(false);
    expect(countStreakHolders(st, 1)).toBe(1);
  });
});

describe('複数アカウントの除外', () => {
  it('同じネットワークから別の選択肢に賭けたまとまりを外す', () => {
    const wagers = [h('a', 0, 100), h('b', 1, 100), h('c', 2, 100), h('d', 1, 100)];
    const signals = [
      { playerId: 'a', deviceId: 'd1', networkKey: 'n1' },
      { playerId: 'b', deviceId: 'd2', networkKey: 'n1' },
      { playerId: 'c', deviceId: 'd3', networkKey: 'n1' },
      { playerId: 'd', deviceId: 'd4', networkKey: 'n2' },
    ];
    expect([...findSuspiciousPlayers(wagers, signals)].sort()).toEqual(['a', 'b', 'c']);
    const filtered = applySybilFilter(wagers, signals);
    expect(filtered.filter((w) => w.countable === false)).toHaveLength(3);
  });

  it('同じネットワークでも同じ選択肢なら外さない（家族が同じ答え）', () => {
    const wagers = [h('a', 1, 100), h('b', 1, 100)];
    const signals = [
      { playerId: 'a', deviceId: 'd1', networkKey: 'n1' },
      { playerId: 'b', deviceId: 'd2', networkKey: 'n1' },
    ];
    expect(findSuspiciousPlayers(wagers, signals).size).toBe(0);
  });

  it('端末IDとネットワークの両方をたどってまとめる', () => {
    const wagers = [h('a', 0, 100), h('b', 0, 100), h('c', 2, 100)];
    const signals = [
      { playerId: 'a', deviceId: 'd1', networkKey: 'n1' },
      { playerId: 'b', deviceId: 'd1', networkKey: 'n2' },
      { playerId: 'c', deviceId: 'd9', networkKey: 'n2' },
    ];
    expect(findSuspiciousPlayers(wagers, signals).size).toBe(3);
  });
});

describe('種つき乱数', () => {
  it('同じ種なら同じ列になる', () => {
    const a = createRng('abc');
    const b = createRng('abc');
    const c = createRng('abd');
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect(c()).not.toBe(xs[0]);
  });

  it('重みつきで選ぶ', () => {
    const rng = createRng('w');
    const counts = [0, 0, 0];
    for (let i = 0; i < 10000; i++) counts[pickWeighted(rng, [1, 2, 7])]! += 1;
    expect(counts[2]! / 10000).toBeGreaterThan(0.65);
    expect(counts[0]! / 10000).toBeLessThan(0.13);
  });
});
