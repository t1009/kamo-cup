/**
 * 決まりの版2のカモの一生（D204）のテスト。持ち主の声:
 * 「1日で無制限に遊べたほうが楽しい」「引退はプレイヤーが選べる（強制引退も要る）」「早熟・晩成。何戦目からか衰える」「7〜15戦くらいで引退」
 * 「未勝利を勝ったら、運がよければ G3 にも格上挑戦」「G1 を勝っても G2 を選べる」。
 */
import { describe, expect, it } from 'vitest';
import {
  GROWTH,
  advance,
  careerV2,
  closeSeason,
  growthOf,
  newCareer,
  raceOptions,
  raceTitle,
  type Career,
  type GrowthType,
  type RaceRecord,
  type Stage,
} from '../src/core/duckrace.ts';
import { OLD_RACE_PREFIX } from '../src/core/duckracename.ts';
import { sgQualified } from '../src/core/duckcup.ts';
import { careerHead } from '../src/core/duckturn.ts';

const V2 = '2026-11-23';
const V1 = '2026-11-15';

/** そのクラスの1戦の記録（ひと休み・何も育たない手順）。 */
const rec = (stage: Stage, place: number, extra: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1], ...extra });

/** 型が t の今日のカモを1羽さがす。 */
function duckOf(t: GrowthType, date = V2): Career {
  for (let k = 0; k < 500; k++) {
    const c = newCareer(date, `g${k}`);
    if (growthOf(c) === t) return c;
  }
  throw new Error('見つからない');
}

/** n 戦、そのクラスで3着を続ける（4着以下ではないので、連続の引退にはならない）。 */
function runThirds(c: Career, n: number): Career {
  let x = c;
  for (let k = 0; k < n && x.stage !== 'retired'; k++) x = advance(x, rec(x.stage, 3));
  return x;
}

describe('成長の型', () => {
  it('早熟・ふつう・晩成がある（卵から決まる。同じカモはいつも同じ）', () => {
    const types = new Set(Array.from({ length: 200 }, (_, k) => growthOf(newCareer(V2, `t${k}`))));
    expect(types).toEqual(new Set(['soujuku', 'futsu', 'bansei']));
    const c = newCareer(V2, 'same');
    expect(growthOf(c)).toBe(growthOf(newCareer(V2, 'same')));
  });

  it('版2の早熟は生まれつき強く、晩成は弱い（区間の合計で）', () => {
    const sum = (t: GrowthType) => {
      const xs = Array.from({ length: 400 }, (_, k) => newCareer(V2, `s${k}`))
        .filter((c) => growthOf(c) === t)
        .map((c) => c.ability.run + c.ability.swim + c.ability.fly);
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    expect(sum('soujuku') - sum('bansei')).toBeGreaterThan(GROWTH.soujuku.born - GROWTH.bansei.born);
  });

  it('衰えるのは型の peak 戦を過ぎてから。衰えは区間の能力が下がる', () => {
    const c = duckOf('soujuku');
    const before = runThirds({ ...c, stage: 'yosen' }, GROWTH.soujuku.peak);
    const after = advance(before, rec('yosen', 3));
    expect(after.ability.run).toBeLessThan(before.ability.run);
    expect(after.ability.swim).toBeLessThan(before.ability.swim);
  });

  it('衰えきると強制引退（早熟は早く、晩成は遅い。7〜15戦）', () => {
    for (const t of ['soujuku', 'futsu', 'bansei'] as const) {
      const end = runThirds({ ...duckOf(t), stage: 'yosen' }, 30);
      expect(end.stage).toBe('retired');
      expect(end.races.length).toBe(GROWTH[t].life);
      expect(end.races.length).toBeGreaterThanOrEqual(7);
      expect(end.races.length).toBeLessThanOrEqual(15);
    }
  });
});

describe('引退', () => {
  it('版2は1日10戦の上限がない（晩成は10戦をこえて走れる）', () => {
    const c = runThirds({ ...duckOf('bansei'), stage: 'yosen' }, 11);
    expect(c.stage).not.toBe('retired');
    expect(runThirds({ ...duckOf('bansei', V1), stage: 'yosen' }, 11).stage).toBe('retired');
  });

  it('4着以下が続くと引退は残る（L は3回）', () => {
    let c: Career = { ...duckOf('bansei'), stage: 'yosen' };
    for (let k = 0; k < 3; k++) c = advance(c, rec('yosen', 5));
    expect(c.stage).toBe('retired');
  });

  it('自分で引退させられる（closeSeason）。G1 を勝っていれば優勝の引退', () => {
    const c = runThirds({ ...duckOf('futsu'), stage: 'yosen' }, 2);
    expect(closeSeason(c).endReason).toBe('haitai');
    const champ = advance({ ...duckOf('futsu'), stage: 'kessho' }, rec('kessho', 1));
    expect(champ.stage).toBe('kessho');
    expect(closeSeason(champ).endReason).toBe('kanso');
  });

  it('版2の G1 は、勝っても負けても引退しない（そのあとも走れる）', () => {
    const k = { ...duckOf('bansei'), stage: 'kessho' as const };
    expect(advance(k, rec('kessho', 1)).stage).toBe('kessho');
    expect(advance(k, rec('kessho', 6)).stage).toBe('kessho');
    expect(advance({ ...duckOf('bansei', V1), stage: 'kessho' }, rec('kessho', 1)).stage).toBe('retired');
  });
});

describe('格上挑戦と G1 のあと', () => {
  it('版2の L は、3回に1回くらい、札の1つが G3（格上挑戦）', () => {
    let up = 0;
    // 版19（12/26 の卵）からは、3つ目の札がいつも格上（tests/plan19.test.ts）なので、その前の日まで
    const days = 28;
    const n = 300;
    for (let k = 0; k < n; k++) {
      // 今日の卵のレース表は、同じ日・同じクラス・同じ戦目なら全員おなじなので、日をずらして数える
      const day = new Date(Date.parse(`${V2}T00:00:00Z`) + (k % days) * 86_400e3).toISOString().slice(0, 10);
      const c: Career = { ...newCareer(day, `u${k}`), stage: 'yosen', races: Array.from({ length: 1 + Math.floor(k / days) }, () => rec('maiden', 1)) };
      if (raceOptions(c, `u${k}`).some((o) => o.grade === 'junkessho')) up++;
    }
    expect(up / n).toBeGreaterThan(0.2);
    expect(up / n).toBeLessThan(0.45);
    const v1: Career = { ...newCareer(V1, 'u'), stage: 'yosen', races: [rec('maiden', 1)] };
    expect(raceOptions(v1, 'u').every((o) => o.grade === undefined)).toBe(true);
  });

  it('L のカモが格上の G3 を勝つと、重賞へ上がり、収得賞金も入る', () => {
    const c = advance({ ...duckOf('futsu'), stage: 'yosen', races: [rec('maiden', 1)] }, rec('junkessho', 1));
    expect(c.stage).toBe('junkessho');
    expect(c.earn).toBe(2);
  });

  it('版2の G1 クラスは、G1・G2・G3 の3つの札から選べる', () => {
    const c: Career = { ...newCareer(V2, 'k'), stage: 'kessho', races: [rec('maiden', 1), rec('yosen', 1), rec('g2', 1)] };
    expect(new Set(raceOptions(c, 'k').map((o) => o.grade))).toEqual(new Set(['kessho', 'g2', 'junkessho']));
  });
});

describe('1日に何羽でも（D213）', () => {
  it('版2の日は、2羽目からの卵も今日の卵と同じ一生の決まり（版1の日のおかわりの卵は前のまま）', () => {
    expect(careerV2(newCareer(V2, 'k', 1))).toBe(true);
    expect(careerV2(newCareer(V2, 'k', 5))).toBe(true);
    expect(careerV2(newCareer(V1, 'k', 1))).toBe(false);
  });

  it('版2の2羽目からの卵も、成長の型で生まれつきの能力が変わる（早熟は強く、晩成は弱く）', () => {
    const sum = (t: GrowthType) => {
      const xs = Array.from({ length: 400 }, (_, k) => newCareer(V2, `e${k}`, 1 + (k % 3)))
        .filter((c) => growthOf(c) === t)
        .map((c) => c.ability.run + c.ability.swim + c.ability.fly);
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    expect(sum('soujuku') - sum('bansei')).toBeGreaterThan(GROWTH.soujuku.born - GROWTH.bansei.born);
  });

  it('2羽目からの卵は、親を受け継がず、その人だけの出走表', () => {
    const lineage = { sire: { id: 1, name: 'チチ', look: 3, best: 'run' as const, weather: 'hare' as const, gen: 1 } };
    expect(newCareer(V2, 'k', 1, lineage).lineage).toBeUndefined();
    const a = raceOptions(newCareer(V2, 'k1', 1), 'k1');
    const b = raceOptions(newCareer(V2, 'k2', 1), 'k2');
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });
});

describe('KAMO CUP（SG）（D215）', () => {
  it('出られるのは G1 を勝ったカモだけ（CPU の G1 の札の1着か、KAMO CUP の1着）。G1 クラスの G2・G3 を勝っても出られない', () => {
    const base = [rec('maiden', 1), rec('yosen', 1), rec('g2', 1)];
    expect(sgQualified({ races: base })).toBe(false);
    expect(sgQualified({ races: [...base, rec('kessho', 2)] })).toBe(false);
    expect(sgQualified({ races: [...base, rec('junkessho', 1), rec('g2', 1)] })).toBe(false);
    expect(sgQualified({ races: [...base, rec('kessho', 1, { title: 3 })] })).toBe(true);
    expect(sgQualified({ races: [...base, rec('kessho', 1, { cup: 0 })] })).toBe(true);
  });

  it('KAMO CUP を勝ったカモは、そのあと衰えて引退しても「KAMO CUP 優勝」', () => {
    const won = advance({ ...duckOf('futsu'), stage: 'kessho', races: [rec('maiden', 1), rec('yosen', 1)] }, rec('kessho', 1, { cup: 0 }));
    const later = closeSeason(advance(won, rec('g2', 3)));
    expect(later.endReason).toBe('kanso');
    expect(careerHead(later)).toBe('KAMO CUP 優勝');
    // CPU の G1 の札だけを勝ったカモは「G1 優勝」
    const g1 = closeSeason(advance({ ...duckOf('futsu'), stage: 'kessho' }, rec('kessho', 1, { title: 2 })));
    expect(careerHead(g1)).toBe('G1 優勝');
  });

  it('CPU の G1 の札は「〇〇大賞」。KAMO CUP の名前は、KAMO CUP（SG）だけ', () => {
    expect(raceTitle('kessho', 3)).toBe(`${OLD_RACE_PREFIX[3]![0]}大賞`);
    expect(raceTitle('kessho', 3, true)).toBe(`${OLD_RACE_PREFIX[3]![1]} Grand Prix`);
    expect(raceTitle('kessho', undefined)).toBe('KAMO CUP');
    expect(raceTitle('kessho', -1)).toBe('メインレース');
  });
});
