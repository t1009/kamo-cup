/**
 * 読み当ての途中の保存（D461。src/web/duck/quiz-progress.ts）のテスト: 1問ごとに答えが出るので、答えを見てから画面を離れても、やり直せない・引退を取り消せない。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepQuiz, keptQuiz, quizOf } from '../src/web/duck/quiz-progress.ts';

/** 途中のカモ（着順・何羽目か・名前）。 */
const duck = (places = [5, 1], eggNo = 0, name = 'クロ') => ({ date: '2027-01-03', eggNo, name, races: places.map((place) => ({ place })) });

describe('読み当ての途中', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
      removeItem: (key: string) => kept.delete(key),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('答えたところまでと、自分で引退させたかを覚える', () => {
    expect(keptQuiz(duck())).toBeNull();
    keepQuiz(duck(), { retire: true, picked: ['swim'] });
    expect(keptQuiz(duck())).toEqual({ retire: true, picked: ['swim'] });
    keepQuiz(duck(), { retire: false, picked: ['swim', 'ame'] });
    expect(keptQuiz(duck())).toEqual({ retire: false, picked: ['swim', 'ame'] });
  });
  it('ほかのカモ（次の卵・戦績か名前がちがう。同じ端末でほかの記録をよびだしたときも）には使わない', () => {
    keepQuiz(duck(), { retire: true, picked: ['swim'] });
    expect(keptQuiz(duck([5, 1, 1]))).toBeNull();
    expect(keptQuiz(duck([1, 5]))).toBeNull();
    expect(keptQuiz(duck([5, 1], 1))).toBeNull();
    expect(keptQuiz(duck([5, 1], 0, 'シロ'))).toBeNull();
  });
  it('昨日のカモの途中は、今日のカモに答えても消えない。古いものから忘れる（3羽まで）', () => {
    keepQuiz(duck(), { retire: false, picked: ['swim'] });
    keepQuiz(duck([1], 1), { retire: true, picked: ['run'] });
    keepQuiz(duck([1], 1), { retire: true, picked: ['run', 'ame'] });
    expect(keptQuiz(duck())).toEqual({ retire: false, picked: ['swim'] });
    expect(keptQuiz(duck([1], 1))).toEqual({ retire: true, picked: ['run', 'ame'] });
    keepQuiz(duck([1], 2), { retire: true, picked: ['run'] });
    keepQuiz(duck([1], 3), { retire: true, picked: ['run'] });
    expect(keptQuiz(duck())).toBeNull();
    expect(keptQuiz(duck([1], 1))).not.toBeNull();
  });
  it('壊れた保存は、なかったことにする', () => {
    for (const broken of ['{', '[]', '[null]', 'null', '{"picked":["swim"]}', '[{"picked":["swim"]}]']) {
      localStorage.setItem('kamo_quiz', broken);
      expect(keptQuiz(duck())).toBeNull();
    }
    for (const picked of [['moon'], ['swim', 'snow'], [], ['swim', 'ame', 'nonbiri', 'maigo']]) {
      keepQuiz(duck(), { retire: false, picked });
      expect(keptQuiz(duck())).toBeNull();
    }
  });
});

describe('3つそろった答え', () => {
  it('3つそろうまでは、送るものがない', () => {
    expect(quizOf(['swim', 'ame'])).toBeNull();
    expect(quizOf(['swim', 'ame', 'nonbiri'])).toEqual({ section: 'swim', weather: 'ame', trait: 'nonbiri' });
  });
});
