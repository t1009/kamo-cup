/**
 * KAMO CUP・KAMO DERBY に出ると引退になることが、出る前に分かる（D444。持ち主の「KAMOCUPに出走＝引退レースとわかるようにして」）。
 */
import { describe, expect, it } from 'vitest';
import { newCareer, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { FIELD_RULES, rulesFrom } from '../src/core/duckrules.ts';
import { YOUNG_RACES } from '../src/core/duckyoung.ts';
import { finalAskHtml } from '../src/web/duck/final-view.ts';
import { finalLine } from '../src/web/duck/status.ts';

/** races 戦目に G1 を勝ったカモ。 */
function winner(races: number): Career {
  const c = newCareer(rulesFrom(FIELD_RULES), 'final-race');
  const g1: RaceRecord = { stage: 'kessho', place: 1, training: 'run', splits: [], plan: 'win' };
  return { ...c, name: 'モナカ', stage: 'kessho', races: Array.from({ length: races }, () => g1) };
}

describe('最後の1戦は引退レース（D444）', () => {
  it('出るかを聞くとき、勝っても負けても引退になると、いちばん上で言う', () => {
    for (const races of [YOUNG_RACES - 1, YOUNG_RACES + 3])
      for (const only of [false, true]) {
        const html = finalAskHtml(winner(races), only);
        expect(html).toContain('勝っても負けても引退');
        expect(html.indexOf('data-final')).toBeLessThan(html.indexOf('出場しますか？'));
      }
  });
  it('「出る」のボタンにも、引退レースと書く', () => {
    expect(finalAskHtml(winner(YOUNG_RACES + 3), false)).toMatch(/data-cup-go>.*KAMO CUP に出る.*引退レース.*<\/button>/s);
  });
  it('出走前の札と、「走る」の上に出す1行も、同じことを言う', () => {
    expect(finalLine()).toContain('引退レース：勝っても負けても引退');
  });
});
