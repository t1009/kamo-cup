/**
 * 区間の列の順はコースの順（D255）のテスト。持ち主の「この順番は、ちゃんとコースの順番に並ぶようにしてください」。
 * 着順と区間タイムの表は、いつも「陸・水・空」の順だった。コースで初めて出てくる順に並べる（同じ区間が何度出ても、1列）。
 */
import { describe, expect, it } from 'vitest';
import { sectionOrder, type Course } from '../src/core/duckrace.ts';

/** 区間の並びだけを決めたコース。 */
const course = (kinds: ('run' | 'swim' | 'fly')[]): Course =>
  ({ id: 'x', name: 'x', segments: kinds.map((kind) => ({ kind, len: 100 })) }) as unknown as Course;

describe('区間の列の順（D255）', () => {
  it('コースで初めて出てくる順（空→水→陸のコースなら、空・水・陸）', () => {
    expect(sectionOrder(course(['fly', 'swim', 'run']))).toEqual(['fly', 'swim', 'run']);
    expect(sectionOrder(course(['swim', 'run']))).toEqual(['swim', 'run']);
  });

  it('同じ区間が何度も出てくるコースは、初めて出てくる順に1列ずつ', () => {
    expect(sectionOrder(course(['run', 'swim', 'run', 'swim']))).toEqual(['run', 'swim']);
    expect(sectionOrder(course(['fly', 'run', 'fly', 'swim']))).toEqual(['fly', 'run', 'swim']);
  });
});
