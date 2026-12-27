/**
 * レースの絵の、ゴールのところ（D419 のレビューの指摘）のテスト。にせの画用紙と時計で、本物の playRace を動かす。
 * はじめの作りでは、1着のゴールのあと勝ったカモを追い続け、自分のカモが1着でないレースの約半分で、自分のゴールが映らなかった。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCareer, nextField, raceOptions, simulateRace } from '../src/core/duckrace.ts';
import type { Shot } from '../src/web/duck/camera.ts';
import { playSpeed } from '../src/web/duck/race-speed.ts';
import { playRace, VIEW_H } from '../src/web/duck/race-view.ts';

/** 絵の幅（390px のスマホ）と、1コマの長さ（ミリ秒）、1レースのコマの上限。 */
const WIDTH = 195;
const FRAME_MS = 1000 / 60;
const FRAMES_MAX = 6000;
/** カモの絵の大きさ（引きの絵の画素。寄ると2倍）。 */
const DUCK = 16;
/** 走らせるレースの数。 */
const RACES = 40;

/** 何もしない。 */
const noop = (): void => {
  // 使わないので空
};

/** 描かれたものを捨てる画用紙。寄っているか（切り取って描いたか）だけ onDraw に渡す。 */
function fakeCanvas(onDraw: (close: boolean) => void = noop): HTMLCanvasElement {
  const pen = new Proxy<Record<string, unknown>>(
    {},
    {
      get: (values, key) => {
        if (key === 'drawImage')
          return (...parts: unknown[]) => {
            onDraw(parts.length > 3);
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
function watch(k: number): { won: boolean; seen: boolean; kinds: string[] } {
  const key = `goal-${String(k)}`;
  const career = newCareer('2026-12-28', key);
  const options = raceOptions(career, key);
  const option = options[k % options.length]!;
  const { field } = nextField(career, key, 'run', option);
  const result = simulateRace(field, option.seed, option.course, option.weather, true, 'ryo', 27);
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
    const before = state.mineDone;
    waiting.shift()?.(now);
    if (before || !state.mineDone) continue;
    const [x = Number.NaN, y = Number.NaN] = (canvas.dataset.mine ?? '').split(',').map(Number);
    const size = state.close ? DUCK * 2 : DUCK;
    state.seen = x > -size && x < WIDTH && y > -size && y < VIEW_H;
  }
  return { won: result.order[0] === me, seen: state.seen, kinds };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ゴールのカメラ', () => {
  it('自分のカモがゴールする瞬間は、何着でも、いつも映っている。どのレースも、終わりは勝ったカモの札', () => {
    const races = Array.from({ length: RACES }, (_, k) => watch(k));
    expect(races.some((race) => !race.won)).toBe(true);
    expect(races.flatMap((race, k) => (race.seen ? [] : [k]))).toEqual([]);
    expect(races.every((race) => race.kinds.at(-1) === 'winner')).toBe(true);
  }, 60_000);
});
