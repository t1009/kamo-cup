/**
 * 辛口レビュー（D460）の4周目の指摘からの、画面の直しのテスト: お別れの字の長さ・G1 の名前・順番の帯の動き・天気の手がかり。
 * 「0.8秒に『デビュー戦は2着』、1.6秒にはもう次の文。老眼には無理」「生涯一の勝ちに、レース名がない」「いちばん悪い風が正解。手がかりが着順だけなのだから、言い訳だ」。
 */
import { describe, expect, it } from 'vitest';
import { careerMemories } from '../src/core/duckending.ts';
import { readMemo, TRUST_MAX, type Clues } from '../src/core/duckmemo.ts';
import { newCareer, type Career, type RaceRecord, type Stage, type Weather } from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { answerFacts } from '../src/web/duck/answer-view.ts';
import { memoryText, readMs } from '../src/web/duck/ending-view.ts';
import { stillAt } from '../src/web/duck/scene-view.ts';
import { singular } from '../src/web/duck/trx-words.ts';
import { quizClues } from '../src/web/duck/memo-view.ts';
import { moveOf, orderHtml } from '../src/web/duck/race-screen.ts';

/** その格の1戦。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'run', splits: [1, 1, 1], ...more });
/** 引退したカモ。 */
const retired = (races: RaceRecord[]): Career => ({ ...newCareer('2027-01-02', 'round5'), races, stage: 'retired' });

describe('お別れの字', () => {
  it('長い文ほど長く出す。短い文でも2秒、長くても4秒まで', () => {
    expect(readMs('デビュー戦は2着。まずまずの出だし')).toBeGreaterThanOrEqual(2000);
    expect(readMs('6着')).toBe(2000);
    expect(readMs('銀世界大賞（G1）は6着。1着まで、あと0.8秒だった')).toBeGreaterThan(readMs('デビュー戦は2着。まずまずの出だし'));
    expect(readMs('あ'.repeat(200))).toBe(4000);
  });
  it('人気薄で G1 を勝った行に、レースの名前を入れる', () => {
    const win = careerMemories(retired([rec('maiden', 1), rec('kessho', 1, { title: 2, margin: 1 })])).find((m) => m.key === 'g1win')!;
    expect(memoryText(win, { odds: 15.6, race: 'G1' })).toMatch(/^15\.6倍の人気薄で .+（G1） を勝った！$/);
  });
});

describe('順番の帯の、自分のカモ', () => {
  it('順位が上がったか、下がったか', () => {
    expect(moveOf([1, 2, 0], [0, 1, 2], 0)).toBe('up');
    expect(moveOf([0, 1, 2], [1, 0, 2], 0)).toBe('down');
    expect(moveOf([0, 1, 2], [0, 2, 1], 0)).toBeNull();
    expect(moveOf([], [0, 2, 1], 0)).toBeNull();
  });
  it('動いたときだけ、自分の番号が跳ねる', () => {
    const field = [{ lane: 1, isPlayer: true }, { lane: 2 }];
    const state = { races: 3, done: false, photo: null };
    expect(orderHtml([0, 1], field, { ...state, moved: 'up' })).toContain('ochip mine up');
    expect(orderHtml([0, 1], field, state)).not.toMatch(/ up| down/);
  });
});

/** 天気 weather の日の手がかり。happy は、実況が「気持ちよさそう」と言ったか。 */
const day = (weather: Weather, place: number, happy?: true): Clues => ({ size: 6, weather, place, ...(happy && { happy }) });

describe('得意な天気の、手がかり', () => {
  it('実況に「気持ちよさそう」と言われた天気を、読み当ての問いの横に出す', () => {
    const { weather } = quizClues(readMemo([day('hare', 1), day('ame', 5, true), day('ame', 6, true)], TRUST_MAX));
    expect(weather).toContain('楽しそうだった日');
    expect(weather).toContain('雨 ×2');
    expect(quizClues(readMemo([day('hare', 1)], TRUST_MAX)).weather).not.toContain('楽しそうだった日');
  });
  it('答え合わせでも、そのことを言う（着順だけでは読みにくかった、と言わない）', () => {
    const races = [rec('maiden', 7, { weather: 'ame', clues: day('ame', 7, true) }), rec('maiden', 1, { weather: 'hare', clues: day('hare', 1) })];
    const c = retired(races);
    expect(answerFacts({ ...c, ability: { ...c.ability, weather: 'ame' } }).weather).toBe('雨の日は、1戦0勝だった。走りながら、楽しそうだった');
  });
  it('レースを走ると、実況が自分のカモのことを言ったときだけ、手がかりに残る。残った天気は、いつも得意な天気', () => {
    let seen = 0;
    for (let k = 0; k < 60; k++) {
      const key = `happy${String(k)}`;
      const c = { ...newCareer('2027-01-02', key), name: 'モナカ' };
      const after = playTurn(c, key, { option: 0, training: 'run', food: 'pan' }, true).career;
      const { clues, weather } = after.races.at(-1)!;
      if (!clues?.happy) continue;
      seen++;
      expect(weather).toBe(c.ability.weather);
    }
    expect(seen).toBeGreaterThan(0);
  });
});

/** place 着で、1着と gap 秒差だった G3 の、お別れの行。 */
const close = (place: number, gap: number): string => memoryText({ key: 'gradedClose', n: 3, stage: 'junkessho', title: 1, place, margin: 0.1, gap }, null);

describe('レビューで見つかったところ', () => {
  it('動きを減らす設定の人の、お別れの結びは、歩いてきてふり返ったところの絵', () => {
    const shot = { kind: 'bye', isRainy: false, joy: false } as const;
    expect(stillAt({ ...shot, view: 'leave' })).toBeGreaterThan(stillAt({ ...shot, view: 'debut' }));
  });
  it('惜しかった重賞は、同じタイムなら「あと0.0秒」と言わない。大きく離れた3着を「あと」と言わない', () => {
    expect(close(2, 0)).toContain('同じタイム');
    expect(close(3, 0.4)).toContain('あと0.4秒');
    expect(close(3, 6)).not.toContain('あと');
  });
  it('英語の「1 races」「1 wins」を、単数にする', () => {
    expect(singular('Rain: 1 races, won 1')).toBe('Rain: 1 race, won 1');
    expect(singular('avg. 2.1 (11 races), 1 wins')).toBe('avg. 2.1 (11 races), 1 win');
  });
});
