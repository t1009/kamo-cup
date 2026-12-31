/** 生まれつきのくせの説明（D454）: 3枚の札の日は、エサも調教も自分で選ばないので、直し方の宿題を出さず、短く言う。 */
import { describe, expect, it } from 'vitest';
import { KUSE, kuseNote } from '../src/core/duckrace.ts';
import { PLAN_RULES } from '../src/core/duckrules.ts';
import { EN } from '../src/web/duck/strings-en.ts';

/** スマホの幅（390px）で、くせの名前と同じ1行に入る字の数。 */
const ONE_LINE = 18;

describe('くせの説明', () => {
  it.each(KUSE)('%s: 3枚の札の日は、1行に入り、エサの話をしない', (kuse) => {
    const note = kuseNote(kuse, PLAN_RULES);
    expect(note.length).toBeLessThanOrEqual(ONE_LINE);
    expect(note).not.toMatch(/エサ|調教|直るかも/);
    expect(EN[note]).toBeTruthy();
  });
  it('前の決まりの卵は、直し方の手がかりを残す', () => {
    expect(kuseNote('batekuse', PLAN_RULES - 1)).toMatch(/エサ/);
  });
});
