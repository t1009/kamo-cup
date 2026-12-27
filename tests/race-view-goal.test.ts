/**
 * レースの絵の、ゴールのところ（D419 のレビューの指摘）のテスト。にせの画用紙と時計で、本物の playRace を動かす。
 * はじめの作りでは、1着のゴールのあと勝ったカモを追い続け、自分のカモが1着でないレースの約半分で、自分のゴールが映らなかった。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCareer, nextField, raceOptions, rulesOf, simulateRace } from '../src/core/duckrace.ts';
import type { Shot } from '../src/web/duck/camera.ts';
import { playSpeed } from '../src/web/duck/race-speed.ts';
import { playRace, VIEW_H } from '../src/web/duck/race-view.ts';

/** 絵の幅（390px のスマホ）と、1コマの長さ（ミリ秒）、1レースのコマの上限。 */
const WIDTH = 195;
const FRAME_MS = 1000 / 60;
const FRAMES_MAX = 6000;
/** カモの絵の大きさ（引きの絵のドット。寄ると1.5倍）。 */
const DUCK = 16;
const CLOSE = 1.5;
/** 1ドットの大きさ（画素）と、1レースに寄ってよい回数・寄っていてよい長さの平均（レース全体に対する割合。D424。前は 0.42）。 */
const DOT = 2;
const CLOSE_UPS_MAX = 2;
const CLOSE_SHARE_MAX = 0.2;
/** 走らせるレースの数。 */
const RACES = 40;

/** 何もしない。 */
const noop = (): void => {
  // 使わないので空
};

/** 描かれたものを捨てる画用紙。寄っているか（1ドットを大きく描いたか）だけ onDraw に渡す。 */
function fakeCanvas(onDraw: (close: boolean) => void = noop): HTMLCanvasElement {
  const pen = new Proxy<Record<string, unknown>>(
    {},
    {
      get: (values, key) => {
        if (key === 'drawImage')
          return (...parts: unknown[]) => {
            onDraw(Number(parts[3]) > WIDTH * DOT);
          };
        return key in values ? values[String(key)] : () => ({ data: new Uint8ClampedArray(4) });
      },
      set: (values, key, value) => {
        values[String(key)] = value;
        return true;
      },
    },
  );
  return { width: 0, height: 0, dataset: {}, getContext: () => pen } as unknown as HTMLCanvasElement;
}

/** 1レースを終わりまで流し、自分のゴールが映ったか・そのときの寄り・勝ったカモに寄ったかを見る。 */
function watch(k: number): { won: boolean; seen: boolean; kinds: string[]; closeUps: number; share: number } {
  const key = `goal-${String(k)}`;
  const career = newCareer('2026-12-28', key);
  const options = raceOptions(career, key);
  const option = options[k % options.length]!;
  const { field } = nextField(career, key, 'run', option);
  const result = simulateRace(field, option.seed, option.course, option.weather, true, 'ryo', rulesOf(career));
  const me = field.findIndex((duck) => duck.isPlayer);
  let now = 0;
  const waiting: FrameRequestCallback[] = [];
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  vi.stubGlobal('window', { setTimeout: () => 0 });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    waiting.push(run);
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', noop);
  const state = { close: false, ended: false, mineDone: false, seen: false };
  const kinds: string[] = [];
  /** 寄った回数・寄っていたコマの数・ぜんぶのコマの数。 */
  const count = { closeUps: 0, close: 0, all: 0 };
  const canvas = fakeCanvas((zoomed) => {
    state.close = zoomed;
  });
  // 自分のカモがゴールした tick の実況を足して、その時を知る
  const mark = { tick: result.finish[me]!, who: 'kuma' as const, text: 'own-goal' };
  const events = [...result.events, mark].toSorted((a, b) => a.tick - b.tick);
  playRace({
    canvas,
    field,
    result: { ...result, events },
    course: option.course,
    weather: option.weather,
    colors: {},
    width: WIDTH,
    speed: () => playSpeed(option.course),
    onShot: (shot: Shot | null) => {
      if (shot) kinds.push(shot.kind);
    },
    onEvent: (event) => {
      if (event.text === mark.text) state.mineDone = true;
    },
    onEnd: () => {
      state.ended = true;
    },
  });
  for (let frame = 0; frame < FRAMES_MAX && !state.ended; frame++) {
    now += FRAME_MS;
    const [before, wasClose] = [state.mineDone, state.close];
    waiting.shift()?.(now);
    count.all++;
    if (state.close) count.close++;
    if (state.close && !wasClose) count.closeUps++;
    if (before || !state.mineDone) continue;
    const [x = Number.NaN, y = Number.NaN] = (canvas.dataset.mine ?? '').split(',').map(Number);
    const size = state.close ? DUCK * CLOSE : DUCK;
    state.seen = x > -size && x < WIDTH && y > -size && y < VIEW_H;
  }
  return { won: result.order[0] === me, seen: state.seen, kinds, closeUps: count.closeUps, share: count.close / count.all };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ゴールのカメラ', () => {
  it('自分のカモがゴールする瞬間は、何着でも、いつも映っている。どのレースも、終わりは勝ったカモの札。寄りは2回まで', () => {
    const races = Array.from({ length: RACES }, (_, k) => watch(k));
    expect(races.some((race) => !race.won)).toBe(true);
    expect(races.flatMap((race, k) => (race.seen ? [] : [k]))).toEqual([]);
    expect(races.every((race) => race.kinds.at(-1) === 'winner')).toBe(true);
    // 持ち主の「ズームが多すぎて目が痛い」（D424。前は平均3.5回・多いと6回・映像の4割）
    expect(Math.max(...races.map((race) => race.closeUps))).toBeLessThanOrEqual(CLOSE_UPS_MAX);
    expect(races.reduce((sum, race) => sum + race.share, 0) / races.length).toBeLessThan(CLOSE_SHARE_MAX);
  }, 60_000);
});
