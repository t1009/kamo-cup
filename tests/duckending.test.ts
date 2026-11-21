/**
 * 引退のエンディング（D212）のテスト。持ち主の「エンディングがあっさりすぎる。もうちょっと演出を」。
 * 読み当ての問題ごとの〇×と、一生の思い出の行（デビュー・初勝利・昇級・G1・走った数）を確かめる。
 */
import { describe, expect, it } from 'vitest';
import { careerMemories, quizMarks } from '../src/core/duckending.ts';
import { newCareer, SECTIONS, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { quizHits } from '../src/core/duckturn.ts';

/** その格の1戦。 */
const rec = (stage: Stage, place: number): RaceRecord => ({ stage, place, training: 'run', splits: [1, 1, 1] });

describe('エンディング', () => {
  it('読み当ての〇×は、当たった数（quizHits）と合う', () => {
    const c = newCareer('2026-11-23', 'end');
    const a = c.ability;
    const best = SECTIONS.reduce((x, s) => (a[s] > a[x] ? s : x), SECTIONS[0]!);
    const q = { section: best, weather: a.weather === 'ame' ? ('hare' as const) : ('ame' as const), trait: a.quirk };
    const m = quizMarks(c, q);
    expect(m).toEqual({ section: true, weather: false, trait: true });
    expect([m.section, m.weather, m.trait].filter(Boolean).length).toBe(quizHits(c, q));
  });

  it('思い出の行: デビュー・初勝利・昇級・G1・走った数', () => {
    const c: Career = {
      ...newCareer('2026-11-23', 'mem'),
      races: [rec('maiden', 3), rec('maiden', 1), rec('yosen', 1), rec('junkessho', 2), rec('kessho', 1)],
      peak: 3,
    };
    const ms = careerMemories(c).map((m) => m.key);
    expect(ms[0]).toBe('debut');
    expect(ms).toContain('firstWin');
    expect(ms).toContain('reach');
    expect(ms).toContain('g1win');
    expect(ms[ms.length - 1]).toBe('races');
    expect(careerMemories(c).find((m) => m.key === 'firstWin')?.n).toBe(2);
  });

  it('デビュー戦で勝ったら「デビュー戦で勝った」（初勝利の行は出さない）', () => {
    const c: Career = { ...newCareer('2026-11-23', 'mem2'), races: [rec('maiden', 1), rec('yosen', 4)] };
    const ms = careerMemories(c).map((m) => m.key);
    expect(ms[0]).toBe('debutWin');
    expect(ms).not.toContain('firstWin');
  });
});
