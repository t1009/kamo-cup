/**
 * 動画の「読む → 選ぶ → 勝つ」（D365。scripts/story-plan.ts）で遊ぶ手順の選び方と、動画のカモのテスト。
 * 録画のカモは、画面の「おまかせ」と同じ選び方で遊ぶ（1戦目は3タップ・2戦目は信頼0なのでふれあう・3戦目からは読みメモの合いそうで選ぶ）。
 */
import { describe, expect, it } from 'vitest';
import { clueOf, findStoryPlan, isPhoto, screenPick, READ_RACE } from '../scripts/story-plan.ts';
import { autoFood } from '../src/core/duckauto.ts';
import { trainAdvice } from '../src/core/duckpreptip.ts';
import { newCareer, raceOptions, type Career } from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { REC_SALT } from '../video/kit.ts';
import { S4_STORY } from '../video/s4.ts';

const DAY = '2026-12-06';
/** 試すカモの鍵の数（1戦目のあとも未勝利戦のカモを探す）。 */
const KEYS = 40;
/** 動画のカモを探したときの、KAMO CUP の前までのレースの数の上限（scripts/remotion-rec.ts と同じ）。 */
const MAX_TURNS = 10;

describe('画面のおまかせと同じ選び方（D365）', () => {
  it('1戦目は、はじめの札・画面のおすすめの調教・おまかせのエサ（作戦はない）', () => {
    const c = newCareer(DAY, 'story-0');
    const o = raceOptions(c, 'story-0')[0]!;
    expect(screenPick(c, 'story-0')).toEqual({ option: 0, training: trainAdvice(o, null, c.motivation).pick, food: autoFood([], o) });
  });

  it('2戦目も未勝利戦なら、信頼が0なので「ふれあう」（画面のおすすめと同じ。D363）', () => {
    const seconds: Career[] = [];
    for (let k = 0; k < KEYS; k++) {
      const c = newCareer(DAY, `story-${String(k)}`);
      seconds.push(playTurn(c, `story-${String(k)}`, screenPick(c, `story-${String(k)}`)).career);
    }
    const k = seconds.findIndex((c) => c.stage === 'maiden' && c.motivation >= 0);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(screenPick(seconds[k]!, `story-${String(k)}`).training).toBe('fureai');
  });

  it('写真判定になるのは、1着と2着の差がレースの絵で0.6コマより小さいとき', () => {
    expect(isPhoto(0.02)).toBe(true);
    expect(isPhoto(0.1)).toBe(false);
  });
});

describe('1戦目の手がかり（結果の画面の「よかったのは〇〇の区間」。D315・D365）', () => {
  it('区間の順位がいちばんよい区間（コースにない区間の 0 は数えない。同じ順位なら前の区間）', () => {
    expect(clueOf([0, 2, 5])).toBe('swim');
    expect(clueOf([2, 2, 0])).toBe('run');
  });

  it('いちばんよくても4位より下なら、結果の画面に行が出ないので、手がかりなし', () => {
    expect(clueOf([4, 5, 6])).toBeUndefined();
    expect(clueOf([])).toBeUndefined();
    expect(clueOf()).toBeUndefined();
  });
});

describe('動画のカモ（video/s4.ts の S4_STORY）', () => {
  it('いまのゲームでも物語どおりに走り、手がかり・答えが台本の字幕と同じ', async () => {
    const key = await kamoKey(REC_SALT, S4_STORY.pid);
    const plan = findStoryPlan(S4_STORY.day, 'ガー子', [S4_STORY.pid], () => key, MAX_TURNS);
    expect(plan).not.toBeNull();
    expect(plan!.clue).toBe(S4_STORY.answer.section);
    expect(plan!.quiz).toMatchObject(S4_STORY.answer);
    expect(plan!.turns[1]!.training).toBe('fureai');
    expect(plan!.stages[READ_RACE]).toMatch(/1$/);
  });
});
