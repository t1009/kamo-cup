/**
 * お店の品を増やす（D222）のテスト。持ち主が選んだ案E（docs/balance-2026-11-21.md）: pt の使い道を足す。
 * かぶりものを7つ（10〜16番。生まれつきの見た目には出ない、お店だけの品）、カードの枠と舞台を2つずつ。
 */
import { describe, expect, it } from 'vitest';
import partsJson from '../assets/kamo/parts.json';
import palettes from '../assets/palettes.json';
import { bornLook, dressedLook, lookParts } from '../src/core/duckrace.ts';
import { DECOS, FRAME_COLORS, HAT_DECOS, STAGE_STYLES, hatOfDeco } from '../src/core/duckshop.ts';

const PARTS = partsJson as unknown as { hats: { id: string; name: string; legend: Record<string, string>; rows: string[] }[] };
const KEYS = new Set((palettes as { keys: string[] }).keys);
/** 生まれつきの見た目に出るかぶりもの（百の位の 0〜9）。 */
const BORN_HATS = 10;

describe('お店の品を増やす（D222）', () => {
  it('かぶりものは16。10番からはお店だけの品（生まれつきの見た目には出ない）', () => {
    expect(HAT_DECOS).toHaveLength(16);
    expect(PARTS.hats).toHaveLength(17);
    for (let look = 0; look < 1000; look++) expect(lookParts(look).hat).toBeLessThan(BORN_HATS);
  });

  it('新しいかぶりものの絵: 16×10 のドットで、色はパレットのキーだけ', () => {
    for (const h of PARTS.hats.slice(BORN_HATS)) {
      expect(h.rows, h.id).toHaveLength(10);
      for (const r of h.rows) expect(r.length, h.id).toBe(16);
      for (const c of Object.values(h.legend)) expect(KEYS.has(c), `${h.id}: ${c}`).toBe(true);
      const used = new Set(h.rows.join('').replace(/\./g, ''));
      expect(used.size, h.id).toBeGreaterThan(0);
      for (const ch of used) expect(h.legend[ch], `${h.id}: ${ch}`).toBeDefined();
    }
  });

  it('新しいかぶりものも、着せ替えた番号から部品と生まれつきの番号にもどる', () => {
    for (let hat = BORN_HATS; hat <= HAT_DECOS.length; hat++) {
      const l = dressedLook(345, hat);
      expect(lookParts(l).hat).toBe(hat);
      expect(bornLook(l)).toBe(345);
      expect(hatOfDeco(`hat${hat}`)).toBe(hat);
    }
  });

  it('カードの枠と舞台が2つずつ増え、色はパレットのキー', () => {
    expect(Object.keys(FRAME_COLORS)).toHaveLength(5);
    expect(Object.keys(STAGE_STYLES)).toHaveLength(5);
    for (const f of Object.values(FRAME_COLORS)) for (const c of [f.outer, f.inner]) expect(KEYS.has(c), c).toBe(true);
    for (const s of Object.values(STAGE_STYLES)) for (const c of [s.sky, ...s.dots]) expect(KEYS.has(c), c).toBe(true);
    for (const id of [...Object.keys(FRAME_COLORS), ...Object.keys(STAGE_STYLES)]) expect(DECOS.map((d) => d.id)).toContain(id);
  });

  it('お店の品の合計は 15,000pt 前後（前は約8,000pt。うまい人が1羽目で1日に稼ぐ約1,000pt の2週間分くらい）', () => {
    const total = DECOS.reduce((a, d) => a + d.price, 0);
    expect(total).toBeGreaterThanOrEqual(14_000);
    expect(total).toBeLessThanOrEqual(17_000);
    expect(new Set(DECOS.map((d) => d.id)).size).toBe(DECOS.length);
  });
});
