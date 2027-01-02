/**
 * 着せ替え（かぶりもの。D214）の core のテスト。見た目だけを変え、生まれつきの見た目の番号（図鑑・肩書き）は変えない。
 */
import { describe, expect, it } from 'vitest';
import partsJson from '../assets/kamo/parts.json';
import { LOOK_COUNT } from '../src/core/ducklooks.ts';
import { bornLook, dressedLook, lookParts, newCareer, nextField, sexOf, simulateRace } from '../src/core/duckrace.ts';
import { DECOS, HAT_DECOS, hatOfDeco } from '../src/core/duckshop.ts';

const PARTS = partsJson as unknown as { hats: { name: string }[] };

describe('bornLook（着せ替えた番号から、生まれつきの見た目の番号へ。D217）', () => {
  it('着せ替えた番号は、生まれつきの番号（0〜999）にもどる。生まれつきの番号はそのまま', () => {
    for (const look of [0, 45, 199, 999]) {
      expect(bornLook(look)).toBe(look);
      for (let hat = 0; hat < 10; hat++) expect(bornLook(dressedLook(look, hat))).toBe(look);
    }
  });

  it('見た目はレースの結果に関係しない（出走表の見た目を着せ替えても、着順もタイムも同じ）', () => {
    const { field, option } = nextField(newCareer('2026-11-23', 'dress'), 'dress', 'rest');
    const dressed = field.map((e, i) => ({ ...e, look: dressedLook(e.look, i) }));
    expect(simulateRace(dressed, 12_345, option.course, option.weather)).toEqual(simulateRace(field, 12_345, option.course, option.weather));
  });
});

describe('dressedLook（着せ替えた見た目の番号）', () => {
  it('かぶりものを選ばなければ（null）、生まれつきのまま', () => {
    expect(dressedLook(123, null)).toBe(123);
    expect(dressedLook(0, null)).toBe(0);
  });

  it('かぶりものだけ（百の位）を置きかえ、体の色と頭の模様は変えない', () => {
    for (const look of [0, 45, 199, 999]) {
      for (let hat = 0; hat < 10; hat++) {
        const p = lookParts(dressedLook(look, hat));
        expect(p.hat).toBe(hat);
        expect(p.body).toBe(lookParts(look).body);
        expect(p.head).toBe(lookParts(look).head);
      }
    }
  });

  it('性別（オスの巻き毛）は生まれつきのまま（見た目の番号ごと置きかえると、かき混ぜた性別が変わってしまう）', () => {
    for (let look = 0; look < 1000; look += 7) for (let hat = 0; hat < 10; hat++) expect(sexOf(dressedLook(look, hat))).toBe(sexOf(look));
  });

  it('着せ替えた番号は 1000 以上（図鑑の 0〜999 に入らず、生まれつきの見た目とまちがえない）', () => {
    for (let hat = 0; hat < 10; hat++) expect(dressedLook(12, hat)).toBeGreaterThanOrEqual(LOOK_COUNT);
  });

  it('生まれつきの見た目の番号（0〜999）の部品と性別は、前と同じ', () => {
    expect(lookParts(523)).toEqual({ body: 3, head: 2, hat: 5, pattern: 0 });
    expect(lookParts(dressedLook(523, 1))).toEqual({ body: 3, head: 2, hat: 1, pattern: 0 });
  });
});

describe('かぶりものの品（お店）', () => {
  it('かぶりもの1〜16の16（10番からはお店だけの品。D222）。場所は hat、値段は 0 より大きい', () => {
    expect(HAT_DECOS).toHaveLength(16);
    for (const d of HAT_DECOS) {
      expect(d.slot).toBe('hat');
      expect(d.price).toBeGreaterThan(0);
    }
  });

  it('名前は絵のデータ（parts.json）のかぶりものと同じ並び', () => {
    expect(HAT_DECOS.map((d) => d.name)).toEqual(PARTS.hats.slice(1).map((h) => h.name));
  });

  it('お店の品の一覧（DECOS）に入っていて、番号はほかの飾りとぶつからない', () => {
    for (const d of HAT_DECOS) expect(DECOS).toContain(d);
    expect(new Set(DECOS.map((d) => d.id)).size).toBe(DECOS.length);
  });

  it('品の番号から、かぶりものの番号（1〜16）が分かる。かぶりもの以外・知らない番号は null', () => {
    expect(HAT_DECOS.map((d) => hatOfDeco(d.id))).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(hatOfDeco('frame-kin')).toBeNull();
    expect(hatOfDeco('hat0')).toBeNull();
    expect(hatOfDeco(undefined)).toBeNull();
  });

  it('王冠はほかのかぶりものより高い', () => {
    const crown = HAT_DECOS.find((d) => d.name === '王冠')!;
    for (const d of HAT_DECOS) if (d !== crown) expect(crown.price).toBeGreaterThan(d.price);
  });
});
