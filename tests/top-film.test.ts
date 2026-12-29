/**
 * 最初の画面の上で流れる映像（D438）のテスト: 1羽が、卵からかえる → 陸・水・空をきたえる → G1 で差して1着。
 */
import { describe, expect, it } from 'vitest';
import { Raster } from '../src/pixel/raster.ts';
import { drawTopFilm, raceAt, sceneAt, secondsShown, TOP_FILM_H, TOP_FILM_ROUNDS, TOP_FILM_SEC, TOP_STILL_SEC, type TopScene } from '../src/pixel/top-film.ts';
import { EN } from '../src/web/duck/strings-en.ts';
import { TOP_WORDS } from '../src/web/duck/top-demo.ts';

/** 画面の幅ごとの、絵の横幅（ドット。いちばん狭い・320px・390px・いちばん広い）。 */
const WIDTHS = [150, 160, 194, 240];
/** 時間をきざむ幅（秒）。 */
const STEP = 0.05;

/** 1回りのあいだに出る場面を、出る順に。 */
function scenes(): TopScene[] {
  const seen: TopScene[] = [];
  for (let t = 0; t < TOP_FILM_SEC; t += STEP) if (seen.at(-1) !== sceneAt(t).name) seen.push(sceneAt(t).name);
  return seen;
}

/** その秒の絵。 */
function shot(width: number, seconds: number): Uint8Array {
  const r = new Raster(width, TOP_FILM_H);
  drawTopFilm(r, seconds);
  return r.data;
}

describe('最初の画面の映像（D438）', () => {
  it('卵 → うまれる → 陸・水・空 → G1 → 差す → 1着 の順に、1回ずつ出る', () => {
    expect(scenes()).toEqual(['egg', 'born', 'run', 'swim', 'fly', 'race', 'ahead', 'win']);
  });

  it('終わったら、はじめに戻る', () => {
    expect(sceneAt(TOP_FILM_SEC).name).toBe('egg');
    expect(shot(194, TOP_FILM_SEC + 3)).toEqual(shot(194, 3));
  });

  it('「差した！」と出るときには、どの幅でも、ほんとうに先頭にいる（出走のときは後ろ）', () => {
    for (const width of WIDTHS) {
      const [start, ahead, goal] = [raceAt(0, width), raceAt(sceneAt(startOf('ahead')).part, width), raceAt(1, width)];
      expect(start.mine, `${width}`).toBeLessThan(Math.max(...start.rivals));
      expect(ahead.mine, `${width}`).toBeGreaterThan(Math.max(...ahead.rivals));
      expect(goal.mine, `${width}`).toBeGreaterThan(Math.max(...goal.rivals));
      expect(goal.mine, `${width}`).toBeLessThan(width);
      expect(goal.mine, `${width}`).toBeGreaterThan(goal.post);
    }
  });

  it('場面ごとに絵がちがう（どの幅でも）', () => {
    for (const width of WIDTHS) {
      const shots = new Set(scenes().map((name) => shot(width, startOf(name) + 0.5).join('')));
      expect(shots.size, `${width}`).toBe(scenes().length);
    }
  });

  it('止まった絵は1着の場面。何回か流したら、その絵で止まる（いつまでも動かさない）', () => {
    expect(sceneAt(TOP_STILL_SEC).name).toBe('win');
    const end = TOP_FILM_ROUNDS * TOP_FILM_SEC;
    expect(secondsShown(3)).toBe(3);
    expect(secondsShown(end - TOP_FILM_SEC + 3)).toBe(end - TOP_FILM_SEC + 3);
    expect(secondsShown(end)).toBe(TOP_STILL_SEC);
    expect(secondsShown(end * 2)).toBe(TOP_STILL_SEC);
  });

  it('どの場面にも字幕があり、英語もある。320px に1行で入る長さ', () => {
    for (const name of scenes()) {
      const words = TOP_WORDS[name];
      expect(words.length, words).toBeLessThanOrEqual(10);
      expect(EN[words], words).toBeTruthy();
      expect(EN[words]!.length, words).toBeLessThanOrEqual(20);
    }
  });
});

/** その場面が始まる秒。 */
function startOf(name: TopScene): number {
  for (let t = 0; t < TOP_FILM_SEC; t += STEP / 5) if (sceneAt(t).name === name) return t;
  throw new Error(`場面がない: ${name}`);
}
