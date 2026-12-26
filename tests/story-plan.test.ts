/**
 * 動画の「読む → 選ぶ → 勝つ」（D365。scripts/story-plan.ts）で遊ぶ手順の選び方と、動画のカモのテスト。
 * 録画のカモは、画面の「おまかせ」と同じ選び方で遊ぶ（1戦目は3タップ・2戦目は信頼0なのでふれあう・3戦目からは読みメモの合いそうで選ぶ）。
 */
import { describe, expect, it } from 'vitest';
import { clearClue, findStoryPlan, isPhoto, screenPick, READ_RACE } from '../scripts/story-plan.ts';
import { autoFood } from '../src/core/duckauto.ts';
import { memoOf } from '../src/core/duckplan.ts';
import { trainAdvice } from '../src/core/duckpreptip.ts';
import { newCareer, practiceOf, raceOptions, type Career } from '../src/core/duckrace.ts';
import { rulesFrom } from '../src/core/duckrules.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { REC_SALT } from '../video/kit.ts';
import { S4_STORY } from '../video/s4.ts';

const DAY = '2026-12-06';
/** 試すカモの鍵の数（1戦目のあとも未勝利戦のカモを探す）。 */
const KEYS = 40;
/** S4 の「選ぶ」場面に映る札の数（はじめの2枚。video/s4.ts の PICK）。 */
const PICK_CARDS = 2;

describe('画面のおまかせと同じ選び方（D365）', () => {
  it('1戦目は、はじめの札・画面のおすすめの調教・おまかせのエサ（作戦はない）', () => {
    const c = newCareer(DAY, 'story-0');
    const o = raceOptions(c, 'story-0')[0]!;
    expect(screenPick(c, 'story-0')).toEqual({ option: 0, training: trainAdvice(o, null, c.motivation).pick, food: autoFood([], o) });
  });

  it('コツの日に教わった苦手も、画面と同じく読みメモに入れる（D393）', () => {
    const c = Array.from({ length: KEYS }, (_, k) => `story-${String(k)}`)
      .map((key) => playTurn(newCareer(rulesFrom(16), key), key, screenPick(newCareer(rulesFrom(16), key), key)).career)
      .find((x) => x.stage !== 'retired' && practiceOf(x)?.kind === 'kotsu')!;
    const p = practiceOf(c)!;
    if (p.kind !== 'kotsu') throw new Error('コツの日のカモがいない');
    expect(memoOf(c).sections[p.section].grade).toBe('△');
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

  it('1戦目の手がかりがはっきりしているのは、いちばんよい区間と、ほかの区間の順位が CLEAR_GAP 以上はなれているとき（6回目のレビューの「陸3位・水2位は差が1つ」）', () => {
    expect(clearClue([5, 1, 4])).toBe(true);
    expect(clearClue([3, 2, 0])).toBe(false);
    expect(clearClue([4, 1, 2])).toBe(false);
    expect(clearClue([0, 1, 0])).toBe(false);
    expect(clearClue([5, 5, 6])).toBe(false);
  });

  it('写真判定になるのは、1着と2着の差がレースの絵で0.6コマより小さいとき', () => {
    expect(isPhoto(0.02)).toBe(true);
    expect(isPhoto(0.1)).toBe(false);
  });
});

describe('動画のカモ（video/s4.ts の S4_STORY）', () => {
  it('いまのゲームでも物語どおりに走り、手がかり・答え・1戦目の着順と区間の順位が台本の字幕と同じ', async () => {
    const key = await kamoKey(REC_SALT, S4_STORY.pid);
    const plan = findStoryPlan(S4_STORY.day, S4_STORY.name, [S4_STORY.pid], () => key, S4_STORY.maxTurns);
    expect(plan).not.toBeNull();
    expect(plan!.clue).toBe(S4_STORY.answer.section);
    expect(plan!.quiz).toMatchObject(S4_STORY.answer);
    expect(plan!.turns[1]!.training).toBe('fureai');
    expect(plan!.races[READ_RACE]?.place).toBe(1);
    expect(plan!.races[0]?.place).toBe(S4_STORY.debut.place);
    expect(plan!.debutRanks).toEqual(S4_STORY.debut.ranks);
    // G1 は何戦目か（字幕の「7戦目の G1」と、引退カードの「8戦」= G1 の次の KAMO CUP。D371）
    expect(plan!.races).toHaveLength(S4_STORY.g1Race);
  });

  it('3戦目の札の並び: はじめの2枚に、選ぶ札（水の区間がない）と、水の区間がある札が入る（字幕「水があるレースより水がないレースへ」と S4 の PICK の切り出し。D371）', async () => {
    const key = await kamoKey(REC_SALT, S4_STORY.pid);
    const plan = findStoryPlan(S4_STORY.day, S4_STORY.name, [S4_STORY.pid], () => key, S4_STORY.maxTurns)!;
    let c: Career = { ...newCareer(S4_STORY.day, key, 0), name: S4_STORY.name };
    for (const t of plan.turns.slice(0, READ_RACE)) c = playTurn(c, key, t).career;
    const firstTwo = raceOptions(c, key).slice(0, PICK_CARDS);
    const pick = plan.turns[READ_RACE]!.option;
    const hasWater = (k: number): boolean => firstTwo[k]!.course.segments.some((g) => g.kind === 'swim');
    expect(pick).toBeLessThan(PICK_CARDS);
    expect(hasWater(pick)).toBe(false);
    expect(hasWater(1 - pick)).toBe(true);
  });
});
