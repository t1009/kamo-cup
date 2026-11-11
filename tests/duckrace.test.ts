import { describe, expect, it } from 'vitest';
import partsJson from '../assets/kamo/parts.json';
import framesJson from '../assets/kamo/frames.json';
import { PALETTES } from '../src/generated/art.ts';
import {
  advance, careerScore, crowdBets, eggAbility, lookFor, lookParts, newCareer, newspaperMarks, nextField, parimutuelOdds,
  rarityAmong, simulateRace, MAIDEN_LIMIT, RACE_LEN, TICKS_PER_SEC, type Career, type Training,
} from '../src/core/duckrace.ts';

const paletteKeys = Object.keys(PALETTES.jikkyo!.colors);

/** 自分のカモを最後まで走らせる（調教は順に回す）。 */
function play(key: string, date = '2026-11-12'): Career {
  let c = newCareer(date, key);
  const ts: Training[] = ['run', 'swim', 'fly', 'rest'];
  while (c.stage !== 'retired') {
    const t = ts[c.races.length % 4]!;
    const { field, seed } = nextField(c, key, t);
    const res = simulateRace(field, seed);
    const me = field.findIndex((e) => e.isPlayer);
    c = advance(c, { stage: c.stage, place: res.order.indexOf(me) + 1, training: t, splits: res.splits[me]! });
  }
  return c;
}

describe('カモのレース', () => {
  it('同じ出走表と種なら、同じ結果になる（端末で再生しても同じ）', () => {
    const c = newCareer('2026-11-12', 'a');
    const { field, seed } = nextField(c, 'a', 'swim');
    const x = simulateRace(field, seed, true);
    const y = simulateRace(field, seed, true);
    expect(x.order).toEqual(y.order);
    expect(x.track.length).toBe(y.track.length);
    expect(x.track[x.track.length - 1]!.every((p) => p >= RACE_LEN)).toBe(true);
  });

  it('レースはおよそ14秒（1ゲーム3分に収まる）で、区間タイムと実況が出る', () => {
    const c = newCareer('2026-11-12', 'a');
    const { field, seed } = nextField(c, 'a', 'run');
    const res = simulateRace(field, seed, true);
    expect(res.track.length / TICKS_PER_SEC).toBeGreaterThan(10);
    expect(res.track.length / TICKS_PER_SEC).toBeLessThan(18);
    expect(res.splits.every((s) => s.length === 3 && s.every((x) => x > 0))).toBe(true);
    expect(res.events[0]?.text).toContain('スタート');
    expect(res.events.some((e) => e.text.includes('ゴール'))).toBe(true);
  });

  it('得意な区間の適性が高いカモほど、その区間が速い（読む手がかりになる）', () => {
    const c = newCareer('2026-11-12', 'a');
    const { field } = nextField(c, 'a', 'rest');
    const f = field.map((e, i) => ({ ...e, cond: 0, ability: { ...e.ability, quirk: 'majime' as const, run: 5, fly: 5, stamina: 5, swim: i === 0 ? 10 : 2 } }));
    let faster = 0;
    for (let s = 0; s < 40; s++) {
      const res = simulateRace(f, 1000 + s);
      const others = res.splits.slice(1).map((x) => x[1]!);
      if (res.splits[0]![1]! < Math.min(...others)) faster++;
    }
    expect(faster).toBeGreaterThan(30);
  });

  it('今日の卵は、その日の全員で同じ能力。見た目は人ごとに違う', () => {
    expect(newCareer('2026-11-12', 'a').ability).toEqual(newCareer('2026-11-12', 'b').ability);
    expect(eggAbility('2026-11-12')).not.toEqual(eggAbility('2026-11-13'));
    const looks = new Set(Array.from({ length: 200 }, (_, i) => lookFor(`p${i}`, '2026-11-12')));
    expect(looks.size).toBeGreaterThan(150);
  });
});

describe('現役生活', () => {
  it('未勝利戦は5戦まで。勝てなければ引退、勝てばトーナメント', () => {
    for (let i = 0; i < 40; i++) {
      const c = play(`p${i}`);
      const maiden = c.races.filter((r) => r.stage === 'maiden');
      expect(maiden.length).toBeLessThanOrEqual(MAIDEN_LIMIT);
      if (c.endReason === 'mishori') expect(maiden.every((r) => r.place > 1)).toBe(true);
      else expect(maiden[maiden.length - 1]!.place).toBe(1);
    }
  });

  it('トーナメントは上位2着が勝ち上がり、決勝のあとは完走で引退', () => {
    let reachedFinal = 0;
    for (let i = 0; i < 120; i++) {
      const c = play(`q${i}`);
      for (const r of c.races) if (r.stage === 'yosen' || r.stage === 'junkessho') {
        const next = c.races[c.races.indexOf(r) + 1];
        if (r.place <= 2) expect(next).toBeDefined();
        else expect(next).toBeUndefined();
      }
      if (c.endReason === 'kanso') reachedFinal++;
    }
    expect(reachedFinal).toBeGreaterThan(0);
  });

  it('勝ち上がるほど現役生活の点が高い。引退カードの珍しさ（上位%）が出る', () => {
    const cs = Array.from({ length: 30 }, (_, i) => play(`r${i}`));
    const lose = cs.find((c) => c.endReason === 'mishori');
    const fin = cs.find((c) => c.endReason === 'kanso');
    if (lose && fin) expect(careerScore(fin)).toBeGreaterThan(careerScore(lose));
    const rare = rarityAmong(cs[0]!, 200);
    expect(rare.topPercent).toBeGreaterThanOrEqual(1);
    expect(rare.topPercent).toBeLessThanOrEqual(100);
  });
});

describe('決勝の賭け', () => {
  it('印の重いカモほど人気になり、倍率はパリミュチュエルで1倍以上', () => {
    const marks = ['◎', '○', '▲', '△', '', ''];
    const { stakes, counts } = crowdBets(marks, 7);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(300);
    expect(stakes[0]!).toBeGreaterThan(stakes[5]!);
    const odds = parimutuelOdds(stakes);
    expect(odds.every((o) => o >= 1)).toBe(true);
    expect(odds[5]!).toBeGreaterThan(odds[0]!);
  });

  it('新聞の印は4つだけ', () => {
    const c = newCareer('2026-11-12', 'a');
    const { field } = nextField(c, 'a', 'run');
    expect(newspaperMarks(field, 3).filter(Boolean).sort()).toEqual(['△', '○', '◎', '▲'].sort());
  });
});

describe('見た目の部品（1000種類）', () => {
  it('体の色10 × 頭の模様10 × かぶりもの10。どの組み合わせも作れる', () => {
    expect(partsJson.bodies.length * partsJson.heads.length * partsJson.hats.length).toBe(1000);
    const seen = new Set<string>();
    for (let n = 0; n < 1000; n++) {
      const p = lookParts(n);
      seen.add(`${p.body}-${p.head}-${p.hat}`);
    }
    expect(seen.size).toBe(1000);
  });

  it('部品の格子は16列で、色はパレットにある', () => {
    for (const b of partsJson.bodies) expect(paletteKeys).toContain(b.color);
    for (const part of [...partsJson.heads, ...partsJson.hats]) {
      for (const row of part.rows) expect(row.length, part.id).toBe(16);
      for (const v of Object.values(part.legend as Record<string, string>)) expect(paletteKeys).toContain(v);
      for (const row of part.rows) for (const ch of row) if (ch !== '.') expect(Object.keys(part.legend), `${part.id} ${ch}`).toContain(ch);
    }
    for (const [id, rows] of Object.entries(framesJson.frames as Record<string, string[]>)) {
      expect(rows.length, id).toBe(16);
      for (const row of rows) expect(row.length, id).toBe(16);
    }
  });
});
