/**
 * お別れの言葉と、引退のわけ（D459。辛口レビュー2周目）のテスト。「名作の育成ゲームは、最後に『いちばんの日』を見せる」「戦った順に並べて」。
 */
import { describe, expect, it } from 'vitest';
import { answerWords, bestSections } from '../src/core/duckanswer.ts';
import { careerMemories, quizMarks, type Memory } from '../src/core/duckending.ts';
import { advance, growthOf, maidenLimit, newCareer, retireNote, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { quizHits } from '../src/core/duckturn.ts';

/** その格の1戦。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'run', splits: [1, 1, 1], ...more });
/** その戦績のカモの思い出。 */
const memories = (races: RaceRecord[], base: Career = newCareer('2027-01-02', 'bye')): Memory[] => careerMemories({ ...base, races });
/** その戦績のカモの、結びの言い方。 */
const closing = (races: RaceRecord[]) => memories(races).at(-1)!.closing;

/** その成長の型の、新しいカモ。 */
function duckOf(growth: 'soujuku' | 'bansei'): Career {
  for (let k = 0; ; k++) {
    const c = newCareer('2027-01-02', `grow-${String(k)}`);
    if (growthOf(c) === growth) return c;
  }
}

describe('お別れの思い出', () => {
  it('走った順に並べる（辛口レビューの「8戦目の次に、2戦目の話に戻る」）', () => {
    const races = [
      rec('maiden', 4),
      rec('maiden', 2, { margin: 0.02 }),
      rec('maiden', 1, { margin: 0.1 }),
      rec('yosen', 5),
      rec('yosen', 1, { margin: 0.2, title: 2 }),
      rec('junkessho', 2),
      rec('junkessho', 1, { margin: 0.1 }),
      rec('kessho', 2, { margin: 0.2 }),
      rec('g2', 8),
    ];
    const at = memories(races)
      .slice(1, -1)
      .flatMap((m) => m.n ?? []);
    expect(at).toEqual(at.toSorted((a, b) => a - b));
  });

  it('G1 で3着以内に入ったら、着差が大きくても、いちばんいい着順の日を言う（2着より、着差の小さい4着を選んでいた）', () => {
    const races = [rec('maiden', 1), rec('kessho', 2, { margin: 0.5, title: 1 }), rec('kessho', 4, { margin: 0.05, title: 2 })];
    expect(memories(races).find((m) => m.key === 'g1close')).toMatchObject({ n: 2, place: 2, title: 1 });
  });

  it('いちばん上のクラスの勝ちを、レースの名前で言う（初勝利・見せ場の勝ちと同じ日なら、くり返さない）', () => {
    const won = rec('junkessho', 1, { margin: 0.18, title: 4 });
    expect(memories([rec('maiden', 1), rec('yosen', 1), won, rec('g2', 7), rec('g2', 8)]).find((m) => m.key === 'bestWin')).toMatchObject({
      n: 3,
      stage: 'junkessho',
      title: 4,
    });
    const far = rec('junkessho', 1, { margin: 2, title: 4 });
    expect(memories([rec('maiden', 1), far]).map((m) => m.key)).not.toContain('bestWin');
    expect(memories([rec('maiden', 4), rec('maiden', 1)]).map((m) => m.key)).not.toContain('bestWin');
  });

  it('いちばん強い時期の前に引退した晩成のカモには、そのことを言う', () => {
    const races = [rec('maiden', 4), rec('maiden', 5), rec('maiden', 4)];
    expect(memories(races, duckOf('bansei')).map((m) => m.key)).toContain('notYet');
    expect(memories(races, duckOf('soujuku')).map((m) => m.key)).not.toContain('notYet');
    const long = Array.from({ length: 16 }, () => rec('yosen', 3));
    expect(memories(long, duckOf('bansei')).map((m) => m.key)).not.toContain('notYet');
  });

  it('結びの言葉は、走りぬいた・G1 まであと少し・大きな勝ち・ふつう で変える（どのカモも「よく走りきった」だった）', () => {
    const two = [rec('maiden', 1), rec('yosen', 1)];
    expect(closing([rec('maiden', 2), ...two, rec('kessho', 1)])).toBe('top');
    expect(closing([...two, rec('kessho', 2)])).toBe('near');
    expect(closing([rec('maiden', 2), ...two, rec('junkessho', 1)])).toBe('graded');
    expect(closing([...two, ...Array.from({ length: 18 }, () => rec('yosen', 3))])).toBe('all');
    expect(closing(two)).toBeUndefined();
  });
});

describe('引退のわけ', () => {
  it('格上の L を走って、未勝利のまま終わったカモにも、わけを言う（何も出ないまま「引退式へ」になっていた）', () => {
    let c = duckOf('bansei');
    const limit = maidenLimit(c);
    for (let k = 0; k < limit; k++) c = advance(c, rec(k < 2 ? 'maiden' : 'yosen', 4));
    expect(c.stage).toBe('retired');
    expect(retireNote(c)).toBe(`${String(limit)}戦で1勝もできなかったので、このレースで引退です`);
  });
});

describe('読み当ての答え', () => {
  it('引退カードの棒が同じ長さの区間は、どれも答えに入れ、どれを選んでも当たり（陸7・水7 なのに、答えは「水」だけだった）', () => {
    const c = newCareer('2027-01-02', 'tie');
    const ability = { ...c.ability, run: 6.8, swim: 7.2, fly: 5 };
    expect(bestSections(ability)).toEqual(['run', 'swim']);
    expect(answerWords(ability).sections).toEqual(['陸', '水']);
    const quiz = { section: 'run', weather: ability.weather, trait: ability.quirk } as const;
    expect(quizMarks({ ...c, ability }, quiz).section).toBe(true);
    expect(quizHits({ ...c, ability }, quiz)).toBe(3);
  });
});
