/**
 * 自分のカモの絵を動かす係（D440。src/web/duck/scene-view.ts の startStage）のテスト: 見せおわったら1回だけ知らせる・タップで飛ばす・止めたら知らせない・幅が変わったら描きなおす。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startStage, type StagePlayer } from '../src/web/duck/scene-view.ts';

/** きたえる場面と、その長さ（ミリ秒）より長い時間。 */
const TRAIN = { kind: 'train', section: 'run' } as const;
const LONG_MS = 5000;

/** 幅が変わったときに呼ばれるもの（ブラウザの ResizeObserver のかわり）。 */
let resized: (() => void)[] = [];
/** ブラウザの ResizeObserver のかわり。 */
class FakeObserver {
  private readonly call: () => void;
  constructor(call: () => void) {
    this.call = call;
  }
  observe(): void {
    resized.push(this.call);
  }
  disconnect(): void {
    resized = resized.filter((x) => x !== this.call);
  }
}

/** 絵の枠とキャンバスのかわり（width は、枠の幅。px）。 */
function fakeStage(width: number): { root: HTMLElement; canvas: HTMLCanvasElement; box: { clientWidth: number } } {
  const context = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: vi.fn(),
  };
  const canvas = Object.assign(new EventTarget(), { width: 0, height: 0, style: {}, getContext: () => context }) as unknown as HTMLCanvasElement;
  const box = { clientWidth: width, dataset: {}, querySelector: () => canvas };
  return { root: { querySelector: () => box } as unknown as HTMLElement, canvas, box };
}

describe('カモの絵を動かす係（D440）', () => {
  let player: StagePlayer | undefined;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('ResizeObserver', FakeObserver);
  });
  afterEach(() => {
    player?.stop();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /** 幅 width の枠で動かしはじめる。 */
  const start = (width = 390): ReturnType<typeof fakeStage> & { player: StagePlayer } => {
    const stage = fakeStage(width);
    player = startStage(stage.root, () => 12, { kind: 'home', heat: 3 });
    return { ...stage, player };
  };

  it('場面をかえずに待つ間も、タップで進み、止めたら知らせない（D449）', () => {
    const { player: first, canvas, box } = start();
    first.play(TRAIN, vi.fn());
    vi.advanceTimersByTime(LONG_MS);
    const done = vi.fn();
    first.wait(done, LONG_MS);
    expect((box as unknown as { dataset: { shot: string } }).dataset.shot).toBe('train');
    expect(done).not.toHaveBeenCalled();
    canvas.dispatchEvent(new Event('click'));
    expect(done).toHaveBeenCalledTimes(1);
    first.wait(done, LONG_MS);
    first.stop();
    vi.advanceTimersByTime(LONG_MS * 2);
    expect(done).toHaveBeenCalledTimes(1);
  });
  it('見せおわったら、1回だけ知らせる', () => {
    const done = vi.fn();
    start().player.play(TRAIN, done);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(LONG_MS);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('見せる長さを、短くできる（3枚の札の日は、毎回の待ち時間を短く。D449）', () => {
    const done = vi.fn();
    start().player.play(TRAIN, done, 800);
    vi.advanceTimersByTime(799);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('絵をタップしたら、すぐ知らせる。2回タップしても、時間がたっても、1回だけ', () => {
    const done = vi.fn();
    const { canvas, player: stage } = start();
    stage.play(TRAIN, done);
    canvas.dispatchEvent(new Event('click'));
    canvas.dispatchEvent(new Event('click'));
    vi.advanceTimersByTime(LONG_MS);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('止めたら、タップしても時間がたっても、知らせない', () => {
    const done = vi.fn();
    const { canvas, player: stage } = start();
    stage.play(TRAIN, done);
    stage.stop();
    canvas.dispatchEvent(new Event('click'));
    vi.advanceTimersByTime(LONG_MS);
    expect(done).not.toHaveBeenCalled();
    expect(resized).toHaveLength(0);
  });

  it('1ドットはいつもちょうど2px（はんぱな幅は、少し広く描いてはしを切る）。幅が変わったら描きなおす', () => {
    const { canvas, box } = start(375);
    expect([canvas.width, canvas.style.inlineSize]).toEqual([188, '376px']);
    box.clientWidth = 480;
    for (const call of resized) call();
    expect([canvas.width, canvas.style.inlineSize]).toEqual([240, '480px']);
  });
});
