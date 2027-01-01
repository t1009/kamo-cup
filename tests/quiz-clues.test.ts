/**
 * 読み当ての手がかり（D461。src/core/duckclues.ts）のテスト: 一生のレースの記録から、いい走りをした日・楽しそうだった日・見えた性格を数える。
 * 前の手がかり（最近3戦の順位・平均の着順）は、すなおに読んでも3問とも当たるのが29%で、何戦育てても変わらなかった。
 */
import { describe, expect, it } from 'vitest';
import { bestSections } from '../src/core/duckanswer.ts';
import { lifeClues } from '../src/core/duckclues.ts';
import type { Clues } from '../src/core/duckmemo.ts';
import { planCards, planChoices } from '../src/core/duckplan.ts';
import { newCareer, SECTIONS, WEATHERS, type Career, type Section } from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';

/** 手がかりのついた1戦。 */
const day = (clues: Clues) => ({ clues });
/** 一生を走らせたカモ（札を順に選ぶ）。 */
function life(key: string): Career {
  let c: Career = { ...newCareer('2027-01-03', key), name: 'モナカ' };
  while (c.stage !== 'retired') {
    const cards = planCards(c, key);
    const first = cards[c.races.length % cards.length]!;
    const { plan, option, training, food } = first.plan === 'drill' ? planChoices(c, [first])[c.races.length % 2]! : first;
    c = playTurn(c, key, { plan, option, training, food, ...(c.races.length > 0 ? { tactic: 'jizai' as const } : {}) }, true).career;
  }
  return c;
}

describe('読み当ての手がかり', () => {
  it('いい走りをした日は、練習の手ごたえが◎か、その区間で1位だった日。同じ日は1回', () => {
    const { shone } = lifeClues([
      day({ feel: { section: 'swim', mark: '◎' }, tableRanks: [3, 1, 0], size: 6 }),
      day({ feel: { section: 'swim', mark: '○' }, tableRanks: [1, 2, 0], size: 6 }),
      day({ feel: { section: 'fly', mark: '◎' }, tableRanks: [2, 2, 4], size: 6 }),
    ]);
    expect(shone).toEqual({ run: 1, swim: 1, fly: 1 });
  });
  it('表の順位がない古い記録は、前の順位で数える。手がかりのない記録でも落ちない', () => {
    expect(lifeClues([day({ sectionRanks: [1, 0, 2] }), {}]).shone).toEqual({ run: 1, swim: 0, fly: 0 });
  });
  it('天気ごとに、走った数と、楽しそうだった数', () => {
    const { weather } = lifeClues([day({ weather: 'ame', happy: true }), day({ weather: 'ame' }), day({ weather: 'kaze' })]);
    expect(weather).toEqual({ hare: { runs: 0, happy: 0 }, ame: { runs: 2, happy: 1 }, kaze: { runs: 1, happy: 0 } });
  });
  it('見えた性格を、よく見えた順に', () => {
    const { traits } = lifeClues([day({ traits: ['maigo'] }), day({ traits: ['nonbiri', 'maigo'] })]);
    expect(traits).toEqual([
      { trait: 'maigo', count: 2 },
      { trait: 'nonbiri', count: 1 },
    ]);
  });
});

describe('本当に走らせたカモ', () => {
  const ducks = Array.from({ length: 60 }, (_, k) => life(`clue${String(k)}`));
  it('楽しそうだった天気と、見えた性格は、いつも答えと同じ', () => {
    for (const { ability, races } of ducks) {
      const { weather, traits } = lifeClues(races);
      expect(WEATHERS.filter((w) => weather[w].happy > 0 && w !== ability.weather)).toEqual([]);
      expect(traits.filter(({ trait }) => trait !== ability.quirk && trait !== ability.quirk2)).toEqual([]);
    }
  });
  it('星がいちばん多い区間は、4羽に3羽より多く、いちばん得意な区間', () => {
    const hits = ducks.filter(({ ability, races }) => {
      const { shone } = lifeClues(races);
      const top = SECTIONS.toSorted((a: Section, b: Section) => shone[b] - shone[a])[0]!;
      return bestSections(ability).includes(top);
    });
    expect(hits.length / ducks.length).toBeGreaterThan(0.75);
  });
});
