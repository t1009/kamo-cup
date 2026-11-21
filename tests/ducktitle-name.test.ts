/**
 * カモの肩書き（D211）のテスト。持ち主の「そのカモだけの肩書きこそ、かなりパターンがあったほうがいい」「1000種類くらいあってもいい」。
 * 肩書きは「どんなカモか（前半）」と「どんな一生だったか（後半）」の組み合わせ。同じカモはいつも同じ肩書き。
 */
import { describe, expect, it, vi } from 'vitest';
import { careerTitle, TITLE_NOUNS, TITLE_PREFIXES } from '../src/core/ducktitle.ts';
import { closeSeason, newCareer, raceOptions, type Career } from '../src/core/duckrace.ts';
import { playTurn, TRAININGS } from '../src/core/duckturn.ts';

// 300羽を引退まで走らせるので、ほかのテストと同時に流れて重いときも時間切れにならないように
vi.setConfig({ testTimeout: 60_000 });

/** k 番目のカモを、いろいろな手順で引退まで走らせる（版2の日）。 */
function life(k: number): Career {
  let c = newCareer('2026-11-23', `life${k}`);
  for (let n = 0; n < 20 && c.stage !== 'retired'; n++) {
    const opts = raceOptions(c, `life${k}`);
    const training = TRAININGS[(k + n) % TRAININGS.length]!;
    c = playTurn(c, `life${k}`, { option: (k * 7 + n) % opts.length, training, food: (['pan', 'sakana', 'aona'] as const)[(k + n) % 3]! }).career;
    // 3羽に1羽は、とちゅうで自分で引退させる
    if (k % 3 === 0 && n === 2 + (k % 5)) c = closeSeason(c);
  }
  return c.stage === 'retired' ? c : closeSeason(c);
}

describe('カモの肩書き', () => {
  it('前半と後半の組み合わせで、1000通りより多い', () => {
    expect(TITLE_PREFIXES.length * TITLE_NOUNS.length).toBeGreaterThanOrEqual(1000);
  });

  it('同じカモはいつも同じ肩書き。日本語と英語がある', () => {
    const c = life(1);
    expect(careerTitle(c)).toEqual(careerTitle(c));
    expect(careerTitle(c).ja.length).toBeGreaterThan(0);
    expect(careerTitle(c).en.length).toBeGreaterThan(0);
  });

  it('いろいろなカモを走らせると、肩書きがたくさんに分かれる', () => {
    const titles = new Set(Array.from({ length: 300 }, (_, k) => careerTitle(life(k)).ja));
    expect(titles.size).toBeGreaterThanOrEqual(150);
  });

  it('「馬」の字を使わず、長すぎない（カードに収まる）', () => {
    for (const p of TITLE_PREFIXES) expect(p.ja).not.toContain('馬');
    for (const n of TITLE_NOUNS) expect(n.ja).not.toContain('馬');
    for (let k = 0; k < 100; k++) expect(careerTitle(life(k)).ja.length).toBeLessThanOrEqual(18);
  });

  it('G1 を勝ったカモは、頂点の肩書き', () => {
    const c = life(2);
    const champ: Career = { ...c, endReason: 'kanso', races: [...c.races, { stage: 'kessho', place: 1, training: 'run', splits: [1, 1, 1] }] };
    expect(TITLE_NOUNS.find((n) => n.ja === careerTitle(champ).noun)?.story).toBe('champion');
  });
});
