/**
 * お別れの、思い出の場面（D460 の1周目。src/core/duckbye.ts・src/pixel/bye-stage.ts）のテスト。
 * 辛口レビューの「別れが箇条書きだ」「画面の下3分の2が空っぽ」「いちばんの勝ちの行が出る時に、カモが画面にいない」。
 */
import { describe, expect, it } from 'vitest';
import { byeScenes } from '../src/core/duckbye.ts';
import { newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { raceTitle } from '../src/core/duckracename.ts';
import { drawBye, type ByeShot } from '../src/pixel/bye-stage.ts';
import { Raster } from '../src/pixel/raster.ts';
import { memoryText } from '../src/web/duck/ending-view.ts';

/** その格の1戦。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'run', splits: [1, 1, 1], ...more });
/** 引退したカモ。 */
const retired = (races: RaceRecord[]): Career => ({ ...newCareer('2027-01-02', 'bye'), races, stage: 'retired' });
/** お別れの言葉。 */
const lines = (races: RaceRecord[]): string[] => byeScenes(retired(races)).map(({ memory }) => memoryText(memory, null));

describe('思い出の場面', () => {
  it('走った順に進み、どの行が何戦目の話かを持つ。最後は、全部の戦を見せて、夕日の道', () => {
    const scenes = byeScenes(retired([rec('maiden', 4), rec('maiden', 1), rec('yosen', 1), rec('kessho', 1, { title: 1 }), rec('kessho', 9, { cup: 0 })]));
    const ns = scenes.map(({ n }) => n);
    expect(ns).toEqual(ns.toSorted((a, b) => a - b));
    expect(scenes[0]).toMatchObject({ n: 1, view: 'debut' });
    expect(scenes.at(-1)).toMatchObject({ n: 5, view: 'leave' });
    expect(scenes.find(({ memory }) => memory.key === 'g1win')).toMatchObject({ n: 4, view: 'crown', isPeak: true });
    expect(scenes.find(({ memory }) => memory.key === 'final')).toMatchObject({ n: 5, view: 'cup' });
    expect(scenes.filter(({ isPeak }) => isPeak)).toHaveLength(1);
  });

  it('勝ちは表彰台、惜しい負けは、すぐ前に勝ったカモがいる景色', () => {
    const scenes = byeScenes(retired([rec('maiden', 2), rec('maiden', 1), rec('kessho', 2, { margin: 0.1 }), rec('junkessho', 8)]));
    expect(scenes.find(({ memory }) => memory.key === 'firstWin')?.view).toBe('won');
    expect(scenes.find(({ memory }) => memory.key === 'g1close')?.view).toBe('close');
  });

  it('その日の天気を、景色に入れる', () => {
    const scenes = byeScenes(retired([rec('maiden', 4, { weather: 'ame' }), rec('maiden', 1, { weather: 'hare' })]));
    expect(scenes.slice(0, 2).map(({ isRainy }) => isRainy)).toEqual([true, false]);
    expect(scenes.at(-1)?.isRainy).toBe(false);
  });
});

describe('そのカモだけの話をする', () => {
  it('重賞を勝てなかったカモは、いちばん惜しかった重賞を言う（「10戦目の G3、0.6秒差の2着が、お別れに出てこない」）', () => {
    const said = lines([rec('maiden', 1), rec('yosen', 1), rec('junkessho', 2, { margin: 0.1, title: 0 }), rec('junkessho', 7), rec('junkessho', 8)]);
    expect(said.some((text) => /（G3）は2着。1着まで、あと0\.\d秒だった/.test(text))).toBe(true);
  });

  it('ふつうの成績のカモは、結びで、いちばん大きな勝ちのレースの名前を言う（「どのカモにも言える結びは、いらない」）', () => {
    const races = [rec('maiden', 1), rec('yosen', 5), rec('yosen', 1, { title: 2 }), rec('yosen', 8, { title: 3 }), rec('yosen', 9, { title: 4 })];
    expect(lines(races).at(-1)).toMatch(/^5戦2勝。.+の1着は、ずっと忘れない$/);
    expect(lines(races).at(-1)).toContain(raceTitle('yosen', 2)!);
    const graded = lines([rec('maiden', 1), rec('yosen', 5), rec('junkessho', 1, { title: 2 }), rec('junkessho', 8, { title: 3 })]);
    expect(graded.at(-1)).toBe(`4戦2勝。${raceTitle('junkessho', 2)!}の勝ちカモとして、名を残した`);
  });

  it('最後の1戦が重賞や G1 なら、大きく負けていても、その日のことを言う（「最後の G1 を、なかったことにした」）', () => {
    const races = [rec('maiden', 1), rec('yosen', 1), rec('kessho', 2, { margin: 0.1, title: 1 }), rec('kessho', 8, { margin: 0.6, title: 4 })];
    expect(lines(races)).toContain(`最後の ${raceTitle('kessho', 4)!} は8着。強い相手と走りきった`);
    expect(byeScenes(retired(races)).find(({ memory }) => memory.key === 'final')).toMatchObject({ n: 4, view: 'lost' });
    expect(lines([rec('maiden', 1), rec('yosen', 8, { margin: 0.6 })]).some((text) => text.startsWith('最後の'))).toBe(false);
  });

  it('勝ちの着差は、結果の表で見せた差と同じ（0.6秒差で勝ったのに、お別れで 0.5秒差と言っていた）', () => {
    const races = [rec('maiden', 1), rec('junkessho', 1, { title: 2, margin: 0.09, gap: 0.6 }), rec('junkessho', 8)];
    expect(lines(races).some((text) => text.includes('0.6秒差で勝った'))).toBe(true);
  });

  it('2着が3回以上あるカモは、結びでそのことを言う（「『いい走りを、たくさん』では、どのカモにも言える」）', () => {
    const said = lines([rec('maiden', 2), rec('maiden', 1), rec('yosen', 2), rec('yosen', 2), rec('yosen', 6)]);
    expect(said.at(-1)).toBe('5戦1勝、2着が3回。いつも、あと少しのところにいた');
  });
});

describe('場面の絵', () => {
  const size = [195, 200] as const;
  /** その場面の絵の画素。 */
  const draw = (shot: Partial<ByeShot>, seconds = 1): string => {
    const r = new Raster(...size);
    drawBye(r, { view: 'debut', isRainy: false, joy: false, ...shot }, 12, seconds);
    return r.data.join('');
  };

  it('場面ごとに、ちがう絵になる。雨の日もちがう', () => {
    const views = (['debut', 'won', 'crown', 'close', 'lost', 'cup', 'grow', 'leave'] as const).map((view) => draw({ view }));
    expect(new Set(views).size).toBe(views.length);
    expect(draw({ view: 'lost', isRainy: true })).not.toBe(draw({ view: 'lost' }));
  });

  it('最後の場面では、カモが歩いてきて、ふり返って止まる（いなくならない）', () => {
    expect(draw({ view: 'leave' }, 0.2)).not.toBe(draw({ view: 'leave' }, 1.5));
    // 歩いてきたあとは、いつまで待っても、同じ所にいる
    expect(draw({ view: 'leave' }, 3.9)).toBe(draw({ view: 'leave' }, 3.95));
  });
});
