/**
 * 出走前の見かけ（D164）と、勝ち負けのほかのやる気（D157）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { motivationAfterRace, newCareer, rng, makeAbility, type Ability, type Entrant, type Quirk } from '../src/core/duckrace.ts';
import { demeanor } from '../src/core/duckpaddock.ts';

/** テスト用の、出走するカモ（調子・枠・能力を変えられる）。 */
const entrant = (cond: number, lane = 1, ability?: Ability): Entrant => ({
  name: 'ガー子',
  lane,
  cond,
  look: 1,
  ability: ability ?? makeAbility(rng(lane), 1),
});

describe('勝ち負けのほかのやる気（D157）', () => {
  const withTrait = (q: Quirk | null): Ability => {
    const a = newCareer('2026-11-13', 'k1').ability;
    return { ...a, quirk: q ?? a.quirk, quirk2: undefined, weather: 'kaze' };
  };
  const rec = (o: Partial<{ ranks: number[]; firstRank: number; stage: 'maiden' | 'kessho'; weather: 'hare' | 'ame' | 'kaze' }> = {}) =>
    ({ clues: { sectionRanks: o.ranks ?? [3, 4, 5] }, firstRank: o.firstRank ?? 4, stage: o.stage ?? 'maiden', weather: o.weather ?? 'hare' }) as const;

  it('性格に合った出来事なら、負けても上がる（大負けなら下がらない）', () => {
    expect(motivationAfterRace(0, 2, false, 6, { ability: withTrait('makezugirai'), rec: rec() }).note).toContain('悔しくて');
    expect(motivationAfterRace(0, 4, false, 6, { ability: withTrait('ochoshi'), rec: rec({ firstRank: 1 }) }).m).toBe(1);
    expect(motivationAfterRace(0, 4, false, 8, { ability: withTrait('sabishigari'), rec: rec() }).m).toBe(1);
    expect(motivationAfterRace(0, 4, false, 8, { ability: withTrait('medachi'), rec: rec({ stage: 'kessho' }) }).m).toBe(1);
    const big = motivationAfterRace(0, 6, false, 6, { ability: withTrait('ochoshi'), rec: rec({ firstRank: 1 }) });
    expect(big.m).toBe(0);
    expect(big.note).toContain('負けたけれど');
  });

  it('区間で一番・好きな天気・まじめは、大負けでも下がらない（上げはしない）', () => {
    expect(motivationAfterRace(0, 6, false, 6, { ability: withTrait(null), rec: rec({ ranks: [1, 6, 6] }) })).toEqual({
      m: 0,
      note: '負けたけれど、ひとつの区間で一番速かった。手ごたえをつかんだみたい',
    });
    expect(motivationAfterRace(0, 6, false, 6, { ability: withTrait(null), rec: rec({ weather: 'kaze' }) }).m).toBe(0);
    expect(motivationAfterRace(0, 6, false, 6, { ability: withTrait('majime'), rec: rec() }).m).toBe(0);
    expect(motivationAfterRace(0, 3, false, 6, { ability: withTrait(null), rec: rec({ ranks: [1, 4, 5] }) }).m).toBe(0);
    // 何もなければ今までどおり
    expect(motivationAfterRace(0, 6, false, 6, { ability: withTrait(null), rec: rec() }).m).toBe(-1);
    expect(motivationAfterRace(0, 1, false, 6).note).toBe('勝って、やる気が上がった');
  });
});

describe('出走前の見かけ（D164）', () => {
  const withQuirk = (q: Quirk, cond = 0, temper = 0, lane = 1): Entrant => {
    const e = entrant(cond, lane);
    return { ...e, ability: { ...e.ability, quirk: q, quirk2: undefined, temper } };
  };
  it('まじめは顔に出ない・お調子者はたいていにこにこ・さびしがりは頭数が少ないとしょんぼりしがち', () => {
    let smile = 0;
    let sad6 = 0;
    let sad10 = 0;
    for (let s = 0; s < 200; s++) {
      expect(demeanor(withQuirk('majime', 0.05), s, 6)).toBeNull();
      if (demeanor(withQuirk('ochoshi', -0.05), s, 6)?.face === 'smile') smile++;
      if (demeanor(withQuirk('sabishigari'), s, 6)?.face === 'sad') sad6++;
      if (demeanor(withQuirk('sabishigari'), s, 10)?.face === 'sad') sad10++;
    }
    // お調子者は、調子が悪くても にこにこ
    expect(smile).toBeGreaterThan(150);
    expect(sad6).toBeGreaterThan(100);
    expect(sad10).toBe(0);
  });

  it('ほかのカモは半分ほどしか顔に出ず、出ても調子とずれることがある。同じレース・同じ枠なら同じ見かけ', () => {
    let shown = 0;
    let smileGood = 0;
    let droopyGood = 0;
    for (let s = 0; s < 400; s++) {
      const d = demeanor(withQuirk('nonbiri', 0.04, -1), s, 6);
      if (d) shown++;
      if (d?.face === 'smile') smileGood++;
      if (d?.face === 'droopy') droopyGood++;
    }
    expect(shown).toBeGreaterThan(120);
    expect(shown).toBeLessThan(280);
    expect(smileGood).toBeGreaterThan(droopyGood);
    expect(demeanor(withQuirk('nonbiri', 0.04), 9, 6)).toEqual(demeanor(withQuirk('nonbiri', 0.04), 9, 6));
  });
});
