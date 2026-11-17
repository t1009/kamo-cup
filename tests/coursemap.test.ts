/**
 * コース図（D155）のテスト: assets/courses/ のコース図が、レースの計算のコースと合っているか。走路のたどり方と、地点から場所への変換。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { COURSES, RACE_LEN } from '../src/core/duckrace.ts';
import { checkCourseMap, mapPoint, tracePath, type CourseMapSource } from '../src/core/coursemap.ts';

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
