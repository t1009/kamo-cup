/**
 * コース図（D155）のテスト: assets/courses/ のコース図が、レースの計算のコースと合っているか。走路のたどり方と、地点から場所への変換。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { COURSES, RACE_LEN, newCareer, simulateRace, type Entrant } from '../src/core/duckrace.ts';
import { DEFAULT_PREP, versusEntrant } from '../src/core/duckversus.ts';
import { checkCourseMap, mapPoint, tracePath, type CourseMapSource } from '../src/core/coursemap.ts';

/** assets/courses から、コース図のデータを読む。 */
const load = (id: string) => JSON.parse(readFileSync(`assets/courses/${id}.json`, 'utf8')) as CourseMapSource;

describe('コース図（D155）', () => {
  it('どのコースにもコース図があり、走路の色の並びと曲がり角が、レースの計算のコースと合っている', () => {
    for (const c of COURSES) expect(checkCourseMap(c, load(c.id)), c.id).toEqual([]);
  });

  it('走路の途切れ・枝分かれ・S と G の数を見つける', () => {
    expect(tracePath(['SRRG']).errors).toEqual([]);
    expect(tracePath(['SR.RG']).errors[0]).toContain('途切れ');
    expect(tracePath(['SRRG', '.R..']).errors[0]).toContain('枝分かれ');
    expect(tracePath(['RRRG']).errors[0]).toContain('S（スタート）');
    expect(tracePath(['SRG', '...', 'RR.']).errors[0]).toContain('入っていない');
  });

  it('カーブでないところで曲がる・区間の色がちがうと、エラーになる', () => {
    const ike = COURSES.find((c) => c.id === 'ike')!;
    const src = load('ike');
    // 走路の色を1マスだけ変える（陸の真ん中を空に）
    const path = tracePath(src.rows).path;
    const p = path[3]!;
    const rows = src.rows.map((r, y) => (y === p.y ? r.slice(0, p.x) + 'F' + r.slice(p.x + 1) : r));
    expect(checkCourseMap(ike, { ...src, rows }).some((e) => e.includes('区間'))).toBe(true);
    // カーブのないコースとして照らし合わせると、曲がり角がカーブでないと言う
    expect(checkCourseMap({ ...ike, curves: [] }, src).some((e) => e.includes('カーブではありません'))).toBe(true);
  });

  it('地点（m）から、コース図の場所（S のマスから G のマスまで）', () => {
    const path = tracePath(['SRRRG']).path;
    expect(mapPoint(path, 0)).toEqual({ x: 0.5, y: 0.5 });
    expect(mapPoint(path, RACE_LEN)).toEqual({ x: 4.5, y: 0.5 });
    expect(mapPoint(path, RACE_LEN / 2)).toEqual({ x: 2.5, y: 0.5 });
    // ハンデで後ろからスタートしたカモは、スタートのマス
    expect(mapPoint(path, -30)).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe('フリーレーン（D156）', () => {
  it('コース図の曲がる向きが、カーブの向き（dir）とちがうとエラー', () => {
    const ike = COURSES.find((c) => c.id === 'ike')!;
    const flipped = { ...ike, curves: ike.curves.map((c) => ({ ...c, dir: 'R' as const })) };
    expect(checkCourseMap(flipped, load('ike')).some((e) => e.includes('右に曲がるはず'))).toBe(true);
  });

  it('先行はラチ沿い（0）へ寄り、差しは外めにかまえる。横の位置は記録される', () => {
    const base = { ...newCareer('2026-11-13', 'k1'), name: 'ガー子' };
    const e = versusEntrant(base, 'k1', DEFAULT_PREP, 'たぬき');
    const field: Entrant[] = [1, 2, 3, 4, 5, 6].map((lane) => ({
      ...e,
      lane,
      name: `カモ${lane}`,
      tactic: lane === 6 ? 'senko' : lane === 1 ? 'sashi' : 'jizai',
    }));
    const course = COURSES.find((c) => c.id === 'ike')!;
    const res = simulateRace(field, 3, course, 'hare', true);
    expect(res.lat.length).toBe(res.track.length);
    expect(res.lat[0]).toEqual([0, 1, 2, 3, 4, 5]);
    // 半分の地点のころ: 6枠の先行は内へ、1枠の差しは外へ
    const mid = res.track.findIndex((row) => Math.max(...row) > RACE_LEN / 2);
    expect(res.lat[mid]![5]!).toBeLessThan(5);
    expect(res.lat[mid]![0]!).toBeGreaterThanOrEqual(2);
  });

  it('コース図の点は、ラチの側（進む向きの左）へずらせる', () => {
    const path = tracePath(['SRRRG']).path;
    // 東へ進むとき、左は上（-y）
    const q = mapPoint(path, RACE_LEN / 2, 0.4);
    expect(q.x).toBe(2.5);
    expect(q.y).toBeCloseTo(0.1);
  });
});
