/**
 * レースのペース（D327。版8の卵と、11/27 からの予想レースなど）のテスト。
 * 持ち主の声（2026-11-26）:「レースの展開のアヤが表現されればいい。競馬みたいに。ペースによって勝ち負けが影響したり」「逆もしかり。ペース配分的なところも」。
 * 版7は 85% が写真判定で、前に行くカモの数で勝つ作戦が変わらなかった（docs/reviews/race-2026-11-26）。
 */
import { describe, expect, it } from 'vitest';
import {
  ALL_TACTICS,
  VARIED_COURSES,
  courseLength,
  cpuTactic,
  makeAbility,
  predictPace,
  raceTacticAt,
  raceTacticOn,
  rng,
  simulateRace,
  staminaReview,
  type Entrant,
  type Pace,
  type Section,
  type Tactic,
} from '../src/core/duckrace.ts';
import { TALK_SPURT } from '../src/core/ducktalk.ts';

const FRONT: readonly Tactic[] = ['oonige', 'nige', 'senko'];
const BACK: readonly Tactic[] = ['sashi', 'oikomi'];
/** ためた脚で伸びるときの実況（名前のあと。D459 で、やさしい言葉に変えた）。 */
const SPURT = TALK_SPURT[0]!('');

/** ふつうの出走表（8羽・CPU と同じ作戦の配り方）で n レース走らせて、ペースごとの勝ちと、ゴールの差を数える。 */
function paceStatsRaw(rules: number, n: number) {
  const by: Record<Pace, { races: number; fw: number; bw: number; fr: number; br: number }> = {
    slow: { races: 0, fw: 0, bw: 0, fr: 0, br: 0 },
    mid: { races: 0, fw: 0, bw: 0, fr: 0, br: 0 },
    high: { races: 0, fw: 0, bw: 0, fr: 0, br: 0 },
  };
  const wins: Partial<Record<Tactic, number>> = {};
  const runs: Partial<Record<Tactic, number>> = {};
  let close = 0;
  let wide = 0;
  let maxSpread = 0;
  let paces = 0;
  for (let k = 0; k < n; k++) {
    const r = rng(k * 7919 + 13);
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${i}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
      cond: 0,
      look: i,
      tactic: cpuTactic(rules, r()),
    }));
    const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
    const len = courseLength(course);
    const res = simulateRace(field, 5000 + k, course, (['hare', 'ame', 'kaze'] as const)[k % 3]!, true, 'ryo', rules);
    if (res.pace) paces++;
    const w = field[res.order[0]!]!.tactic!;
    wins[w] = (wins[w] ?? 0) + 1;
    field.forEach((e) => (runs[e.tactic!] = (runs[e.tactic!] ?? 0) + 1));
    const row = res.track.find((x) => Math.max(...x) >= len) ?? res.track[res.track.length - 1]!;
    // ゴールの瞬間の1着と2着の差（m）。0.15秒の差は、このゲームの速さでは約4m にあたり、写真判定の物差しにならない
    const s = [...row].sort((a, b) => b - a);
    if (s[0]! - s[1]! < 1) close++;
    if (s[0]! - s[1]! >= 5) wide++;
    // 開きはコースの長さに比べて（長いコースほど開く）
    maxSpread = Math.max(maxSpread, (Math.max(...row) - Math.min(...row)) / len);
    const b = by[res.pace ?? 'mid'];
    b.races++;
    b.fr += field.filter((e) => FRONT.includes(e.tactic!)).length;
    b.br += field.filter((e) => BACK.includes(e.tactic!)).length;
    if (FRONT.includes(w)) b.fw++;
    if (BACK.includes(w)) b.bw++;
  }
  /** 公平な取り分（出た数 ÷ 8）の何倍勝ったか。 */
  const ratio = (wn: number, rn: number) => wn / Math.max(1, rn / 8);
  const share = Object.fromEntries(ALL_TACTICS.map((t) => [t, ratio(wins[t] ?? 0, runs[t] ?? 0)])) as Record<Tactic, number>;
  return {
    share,
    front: { slow: ratio(by.slow.fw, by.slow.fr), high: ratio(by.high.fw, by.high.fr) },
    back: { slow: ratio(by.slow.bw, by.slow.br), high: ratio(by.high.bw, by.high.br) },
    races: { slow: by.slow.races, mid: by.mid.races, high: by.high.races },
    close: close / n,
    wide: wide / n,
    maxSpread,
    paces,
  };
}

/** 最後の区間の種類ごとの、前に行く作戦・後ろで控える作戦・持久力の高いカモの勝ち。 */
function byFinal(n: number): Partial<Record<Section, { fw: number; fr: number; bw: number; br: number; tw: number; tr: number }>> {
  const out: Partial<Record<Section, { fw: number; fr: number; bw: number; br: number; tw: number; tr: number }>> = {};
  for (let k = 0; k < n; k++) {
    const r = rng(k * 7919 + 13);
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${i}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
      cond: 0,
      look: i,
      tactic: cpuTactic(8, r()),
    }));
    const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
    const fin = course.segments[course.segments.length - 1]!.kind;
    const res = simulateRace(field, 5000 + k, course, 'hare', false, 'ryo', 8);
    const w = field[res.order[0]!]!;
    const b = (out[fin] ??= { fw: 0, fr: 0, bw: 0, br: 0, tw: 0, tr: 0 });
    b.fr += field.filter((e) => FRONT.includes(e.tactic!)).length;
    b.br += field.filter((e) => BACK.includes(e.tactic!)).length;
    b.tr += field.filter((e) => e.ability.stamina >= 7).length;
    if (FRONT.includes(w.tactic!)) b.fw++;
    if (BACK.includes(w.tactic!)) b.bw++;
    if (w.ability.stamina >= 7) b.tw++;
  }
  return out;
}

/** コースの長さごとの、ペースの数。 */
function byLength(n: number): Record<number, Record<Pace, number> & { races: number }> {
  const out: Record<number, Record<Pace, number> & { races: number }> = {};
  for (let k = 0; k < n; k++) {
    const r = rng(k * 7919 + 13);
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${i}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
      cond: 0,
      look: i,
      tactic: cpuTactic(8, r()),
    }));
    const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
    const len = courseLength(course);
    const res = simulateRace(field, 5000 + k, course, 'hare', false, 'ryo', 8);
    const b = (out[len] ??= { slow: 0, mid: 0, high: 0, races: 0 });
    b.races++;
    b[res.pace ?? 'mid']++;
  }
  return out;
}

describe('レースのペース（D327）', () => {
  it('予想ペースは、前に行く作戦の多さで決まる（前がいなければスロー、逃げが多ければハイ）', () => {
    expect(predictPace(['jizai', 'sashi', 'oikomi', 'sashi', 'jizai', 'senko', 'oikomi', 'jizai'])).toBe('slow');
    expect(predictPace(['nige', 'sashi', 'senko', 'jizai', 'oikomi', 'oikomi', 'sashi', 'jizai'])).toBe('mid');
    expect(predictPace(['oonige', 'nige', 'nige', 'senko', 'senko', 'oikomi', 'sashi', 'jizai'])).toBe('high');
  });

  it('短いコース（240m）はハイペースになりがち、長いコース（420m）はスローになりがち', () => {
    const tactics: Tactic[] = ['nige', 'senko', 'jizai', 'sashi', 'jizai', 'oikomi', 'sashi', 'jizai'];
    expect(predictPace(tactics, 240)).toBe('high');
    expect(predictPace(tactics, 300)).toBe('mid');
    expect(predictPace(tactics, 420)).toBe('slow');
    // 1600 レースは1回だけ走らせる（前は share のたびに走らせ、4回分かかって、テストの時計が止まって見えた）
    const s = byLength(1600);
    const share = (len: number, pace: Pace) => s[len]![pace] / Math.max(1, s[len]!.races);
    expect(share(240, 'high') - share(420, 'high')).toBeGreaterThan(0.25);
    expect(share(420, 'slow') - share(240, 'slow')).toBeGreaterThan(0.25);
  }, 300_000);

  it('最後の区間で有利不利が変わる: 空は逆転しづらく（前が残る）、陸は後ろから差しやすい、水は持久力の勝負', () => {
    const f = byFinal(2400);
    // 前に行く作戦の勝ち ÷ 後ろで控える作戦の勝ち
    const adv = (k: Section) => f[k]!.fw / Math.max(1, f[k]!.fr) / (f[k]!.bw / Math.max(1, f[k]!.br));
    expect(adv('fly') - adv('run')).toBeGreaterThan(0.5);
    // 持久力の高いカモ（7以上）の勝ち（公平な取り分の何倍）
    const tough = (k: Section) => f[k]!.tw / Math.max(1, f[k]!.tr / 8);
    expect(tough('swim') - tough('run')).toBeGreaterThan(0.2);
  }, 300_000);

  it('版8は、スローなら前に行く作戦が、ハイなら後ろで控える作戦が勝つ（1.3 倍以上と 0.85 倍以下）', () => {
    const s = paceStats(8, 2000);
    expect(s.paces).toBe(2000);
    expect(s.races.slow).toBeGreaterThan(300);
    expect(s.races.high).toBeGreaterThan(300);
    expect(s.front.slow).toBeGreaterThan(1.3);
    expect(s.back.slow).toBeLessThan(0.85);
    expect(s.back.high).toBeGreaterThan(1.3);
    expect(s.front.high).toBeLessThan(0.85);
  }, 300_000);

  it('版8でも、ならすと作戦ごとの勝ちはつり合い、ゴールで1m未満の差は4割未満・5m以上は2割以上、開きはコースの長さの18%未満', () => {
    const s = paceStats(8, 2000);
    for (const t of ALL_TACTICS) {
      expect(s.share[t], t).toBeGreaterThan(0.6);
      expect(s.share[t], t).toBeLessThan(1.5);
    }
    expect(s.close).toBeLessThan(0.4);
    expect(s.wide).toBeGreaterThan(0.2);
    // 版7は1m未満が46%（ゴールで団子）
    expect(paceStats(7, 400).close).toBeGreaterThan(0.4);
    expect(s.maxSpread).toBeLessThan(0.18);
  }, 300_000);

  it('版7（11/26 の卵）と、11/26 までの予想レースなどは前のまま（ペースなし）', () => {
    expect(paceStats(7, 50).paces).toBe(0);
    expect(raceTacticAt(Date.parse('2026-11-26T23:59:00+09:00'))).toBe(7);
    expect(raceTacticAt(Date.parse('2026-11-27T00:00:00+09:00'))).toBe(8);
    expect(raceTacticAt(Date.parse('2026-11-25T23:00:00+09:00'))).toBe(0);
    expect(raceTacticOn('2026-11-27')).toBe(8);
  });
});

/** スタミナの数（版8・D327）: 作戦とペース・持久力ごとに、使いきった割合と、使いきったカモの順位の落ち方。 */
function gaugeStatsRaw(n: number) {
  const spent = { oonigeHigh: { s: 0, n: 0 }, oonigeSlow: { s: 0, n: 0 }, frontLow: { s: 0, n: 0 }, frontHigh: { s: 0, n: 0 } };
  /** 使いきったかを1つ数える。 */
  const add = (c: { s: number; n: number }, out: boolean) => {
    c.s += out ? 1 : 0;
    c.n++;
  };
  let drop = 0;
  let drops = 0;
  let playerTalk = 0;
  let playerSpent = 0;
  for (let k = 0; k < n; k++) {
    const r = rng(k * 7919 + 13);
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${i}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
      cond: 0,
      look: i,
      tactic: cpuTactic(8, r()),
      isPlayer: i === 0,
    }));
    const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
    const res = simulateRace(field, 5000 + k, course, 'hare', true, 'ryo', 8);
    field.forEach((e, i) => {
      const out = (res.spentAt?.[i] ?? -1) >= 0;
      if (e.tactic === 'oonige' && res.pace === 'high') add(spent.oonigeHigh, out);
      if (e.tactic === 'oonige' && res.pace === 'slow') add(spent.oonigeSlow, out);
      if (FRONT.includes(e.tactic!) && e.ability.stamina <= 4) add(spent.frontLow, out);
      if (FRONT.includes(e.tactic!) && e.ability.stamina >= 7) add(spent.frontHigh, out);
      if (out) {
        const t = res.spentAt![i]!;
        const row = res.track[Math.min(t, res.track.length - 1)]!;
        const rankThen = [...row.keys()].sort((a, b) => row[b]! - row[a]!).indexOf(i);
        drop += res.order.indexOf(i) - rankThen;
        drops++;
        if (e.isPlayer) {
          playerSpent++;
          if (res.events.some((ev) => ev.i === i && ev.text.includes('スタミナが切れた'))) playerTalk++;
        }
      }
    });
  }
  const rate = (c: { s: number; n: number }) => c.s / Math.max(1, c.n);
  return {
    oonigeHigh: rate(spent.oonigeHigh),
    oonigeSlow: rate(spent.oonigeSlow),
    frontLow: rate(spent.frontLow),
    frontHigh: rate(spent.frontHigh),
    drop: drop / Math.max(1, drops),
    playerSpent,
    playerTalk,
  };
}

describe('スタミナの減り（D327。持ち主の「スタミナを消費しきると、こうなる。このペースだとスタミナをこう消費する」）', () => {
  it('ハイペースの大逃げは、スローよりずっと多くスタミナを使いきる。持久力の低い前のカモほど使いきる', () => {
    const g = gaugeStats(1500);
    expect(g.oonigeHigh - g.oonigeSlow).toBeGreaterThan(0.3);
    expect(g.frontLow - g.frontHigh).toBeGreaterThan(0.2);
  }, 300_000);

  it('使いきったカモは、使いきったときより順位を落とす（平均 1.5 着以上）。自分のカモなら実況で「スタミナが切れた」', () => {
    const g = gaugeStats(1500);
    expect(g.drop).toBeGreaterThan(1.5);
    expect(g.playerSpent).toBeGreaterThan(20);
    expect(g.playerTalk).toBe(g.playerSpent);
  }, 300_000);

  it('レースの結果に、ゴールのときのスタミナの残り（0〜1）がある（版8から）', () => {
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${i}`,
      lane: i + 1,
      ability: makeAbility(rng(i + 1), 0),
      cond: 0,
      look: i,
      tactic: 'jizai',
    }));
    const res = simulateRace(field, 7, VARIED_COURSES[0]!, 'hare', false, 'ryo', 8);
    expect(res.staminaLeft).toHaveLength(8);
    for (const x of res.staminaLeft!) expect(x).toBeGreaterThanOrEqual(0);
    expect(simulateRace(field, 7, VARIED_COURSES[0]!, 'hare', false, 'ryo', 7).staminaLeft).toBeUndefined();
  });
});

/** 後ろで控える作戦（差し・追い込み）の、末脚・脚を余す・前が壁（版8・D327）。自分のカモは追い込みか差し。 */
function closerStatsRaw(n: number) {
  const left: Record<Pace, { sum: number; n: number; backLeft: number }> = {
    slow: { sum: 0, n: 0, backLeft: 0 },
    mid: { sum: 0, n: 0, backLeft: 0 },
    high: { sum: 0, n: 0, backLeft: 0 },
  };
  const wall = { n: 0, place: 0, left: 0 };
  const open = { n: 0, place: 0, left: 0 };
  let spurtTalk = 0;
  let wallTalk = 0;
  let playerWalled = 0;
  for (let k = 0; k < n; k++) {
    const r = rng(k * 7919 + 13);
    const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
      name: `d${i}`,
      lane: i + 1,
      ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
      cond: 0,
      look: i,
      tactic: i === 0 ? (k % 2 ? 'oikomi' : 'sashi') : cpuTactic(8, r()),
      isPlayer: i === 0,
    }));
    const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
    const res = simulateRace(field, 5000 + k, course, 'hare', true, 'ryo', 8);
    field.forEach((e, i) => {
      if (!BACK.includes(e.tactic!)) return;
      const l = res.staminaLeft![i]!;
      const place = res.order.indexOf(i) + 1;
      const b = left[res.pace!];
      b.n++;
      b.sum += l;
      if (place >= 6 && l >= 0.12) b.backLeft++;
      const w = (res.walled?.[i] ?? 0) > 0 ? wall : open;
      w.n++;
      w.place += place;
      w.left += l;
    });
    if (res.events.some((ev) => ev.i === 0 && ev.text.endsWith(SPURT))) spurtTalk++;
    if ((res.walled?.[0] ?? 0) > 0) {
      playerWalled++;
      if (res.events.some((ev) => ev.i === 0 && ev.text.includes('前が壁'))) wallTalk++;
    }
  }
  const avg = (x: { sum: number; n: number }) => x.sum / Math.max(1, x.n);
  const rate = (x: { backLeft: number; n: number }) => x.backLeft / Math.max(1, x.n);
  return {
    leftSlow: avg(left.slow),
    leftHigh: avg(left.high),
    backLeftSlow: rate(left.slow),
    backLeftHigh: rate(left.high),
    wallShare: wall.n / Math.max(1, wall.n + open.n),
    wallPlace: wall.place / Math.max(1, wall.n),
    openPlace: open.place / Math.max(1, open.n),
    wallLeft: wall.left / Math.max(1, wall.n),
    openLeft: open.left / Math.max(1, open.n),
    spurtTalk: spurtTalk / n,
    playerWalled,
    wallTalk,
  };
}

describe('差し・追い込みの末脚と弱み（D327。持ち主の「使い切れないまま終わることもあり得る」「前が壁になることもある」）', () => {
  it('ハイペースでは、ためたスタミナを末脚で使いきる。スローは瞬発力の勝負で、脚を余して届かないことがある', () => {
    const c = closerStats(1500);
    expect(c.leftHigh).toBeLessThan(0.08);
    expect(c.leftSlow - c.leftHigh).toBeGreaterThan(0.05);
    expect(c.backLeftSlow).toBeGreaterThan(0.15);
    expect(c.backLeftSlow - c.backLeftHigh).toBeGreaterThan(0.1);
  }, 300_000);

  it('直線で前がふさがって外にも出られないと「前が壁」: 末脚が止まり、着順が落ちてスタミナが余る', () => {
    const c = closerStats(1500);
    expect(c.wallShare).toBeGreaterThan(0.08);
    expect(c.wallShare).toBeLessThan(0.4);
    expect(c.wallPlace - c.openPlace).toBeGreaterThan(0.5);
    expect(c.wallLeft - c.openLeft).toBeGreaterThan(0.015);
    expect(c.playerWalled).toBeGreaterThan(20);
    expect(c.wallTalk).toBe(c.playerWalled);
  }, 300_000);

  it('自分のカモが脚をためて直線に入ると、実況で「末脚」', () => {
    expect(closerStats(300).spurtTalk).toBeGreaterThan(0.5);
  }, 300_000);

  it('ふりかえりのひとこと: ばてた・前が壁で脚を余した・脚を余した・使いきった', () => {
    expect(staminaReview(0, 30, 6, false)).toBe('スタミナが切れて、最後にばてた');
    expect(staminaReview(0.3, -1, 6, true)).toBe('前が壁になって、力が残ってしまった');
    expect(staminaReview(0.3, -1, 6, false)).toBe('力が残ったまま、届かなかった');
    expect(staminaReview(0.3, -1, 1, false)).toBe('');
    expect(staminaReview(0.02, -1, 5, false)).toBe('力を出しきって走った');
  });
});

describe('実況のうそを消す（D330。辛口レビュー第5回の「先頭のカモに『ためた脚』」）', () => {
  it('「ためた脚で末脚」は、そのとき前の2羽にいないカモにだけ言う（先頭や2番手は脚をためていない）', () => {
    let said = 0;
    for (let k = 0; k < 400; k++) {
      const r = rng(k * 7919 + 13);
      const field: Entrant[] = Array.from({ length: 8 }, (_, i) => ({
        name: `d${i}`,
        lane: i + 1,
        ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
        cond: 0,
        look: i,
        tactic: i === 0 ? (['oonige', 'nige', 'senko', 'jizai', 'sashi'] as const)[k % 5] : cpuTactic(8, r()),
        isPlayer: i === 0,
      }));
      const res = simulateRace(field, 5000 + k, VARIED_COURSES[k % VARIED_COURSES.length]!, 'hare', true, 'ryo', 8);
      for (const ev of res.events.filter((e) => e.i === 0 && e.text.endsWith(SPURT))) {
        const row = res.track[Math.min(ev.tick, res.track.length - 1)]!;
        const rank = [...row.keys()].sort((a, b) => row[b]! - row[a]!).indexOf(0);
        expect(rank, `レース ${k}`).toBeGreaterThanOrEqual(2);
        said++;
      }
    }
    expect(said).toBeGreaterThan(30);
  }, 300_000);
});

/** 同じ引数の重い数え上げは1回だけ走らせる（2つのテストで同じ数を使う。長く止まると vitest の見張りが時間切れのエラーを出した）。 */
function memo<A extends unknown[], R>(f: (...a: A) => R): (...a: A) => R {
  const cache = new Map<string, R>();
  return (...a) => {
    const k = JSON.stringify(a);
    if (!cache.has(k)) cache.set(k, f(...a));
    return cache.get(k)!;
  };
}
const paceStats = memo(paceStatsRaw);
const gaugeStats = memo(gaugeStatsRaw);
const closerStats = memo(closerStatsRaw);
