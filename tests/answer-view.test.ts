/**
 * 答え合わせの画面（D460 の2周目。src/web/duck/answer-view.ts）のテスト。
 * 辛口レビューの「灰色の×が3つと、下半分の空白だけ。笑わせるでも悔しがらせるでもない」「答案返しになっている」。
 */
import { describe, expect, it } from 'vitest';
import { newCareer, type Career, type RaceRecord, type Weather } from '../src/core/duckrace.ts';
import { answerFacts, hitsLine } from '../src/web/duck/answer-view.ts';

/** その天気と着順の1戦。 */
const run = (weather: Weather, place: number): RaceRecord => ({ stage: 'maiden', place, weather, training: 'run', splits: [] });
/** 雨が得意な、のんびり屋のカモ。 */
function duck(): Career {
  const c = newCareer('2027-01-02', 'answer');
  const ability = { ...c.ability, run: 2, swim: 7.2, fly: 5, weather: 'ame' as const, quirk: 'nonbiri' as const, quirk2: undefined };
  return { ...c, stage: 'retired', ability, races: [run('ame', 1), run('hare', 5), run('ame', 1), run('ame', 4)] };
}

describe('答え合わせ', () => {
  it('答えのうらづけ（力の数・その天気の成績・性格の説明）を添える', () => {
    const facts = answerFacts(duck());
    expect(facts.section).toBe('陸 2・水 7・空 5（10まで）');
    expect(facts.weather).toBe('雨の日は、3戦2勝だった');
    expect(facts.trait).toBe('出だしは遅いが、最後に伸びる');
  });
  it('着順が、得意な天気と逆を向いていたカモは、読みにくかったと言う', () => {
    expect(answerFacts({ ...duck(), races: [run('ame', 7), run('hare', 1)] }).weather).toBe('雨の日は、1戦0勝だった。着順だけでは、読みにくかった');
  });
  it('得意な天気で1度も走らなかったカモは、そう言う', () => {
    expect(answerFacts({ ...duck(), races: [run('hare', 5)] }).weather).toBe('雨の日は、1度も走らなかった');
  });
  it('当たった数で、ひとことが変わる（0でも、終わりを笑える）', () => {
    const said = [0, 1, 2, 3].map((hits) => hitsLine(hits, 'クロ'));
    expect(new Set(said).size).toBe(4);
    expect(said[0]).toBe('ぜんぶ、はずれ。クロは、最後までひみつのカモだった');
  });
});
