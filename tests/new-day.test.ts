/**
 * 開いたまま日付が変わったときの決まり（D464）: 卵の画面はすぐ、今日のカモの画面は、サーバーが前の日の1戦を受け付ける0時10分までは替えない。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jstToday, staleDay, watchNewDay } from '../src/web/duck/new-day.ts';
import { NEW_DAY_CHECK_MS } from '../src/web/duck/timing.ts';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: vi.fn() });
  vi.stubGlobal('addEventListener', vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('前の日のままか（D464）', () => {
  it('日本の日付で見る', () => {
    vi.setSystemTime('2027-01-02T23:59:59+09:00');
    expect(jstToday()).toBe('2027-01-02');
    vi.setSystemTime('2027-01-03T00:00:00+09:00');
    expect(jstToday()).toBe('2027-01-03');
  });

  it('卵の画面は、端末の時計が少し進んでいてもよいよう、0時の1分あとから', () => {
    vi.setSystemTime('2027-01-03T00:00:30+09:00');
    expect(staleDay('2027-01-02', 'egg')).toBe(false);
    vi.setSystemTime('2027-01-03T00:01:00+09:00');
    expect(staleDay('2027-01-02', 'egg')).toBe(true);
    expect(staleDay('2027-01-03', 'egg')).toBe(false);
  });

  it('カモがいるときは、0時10分まで前の日のまま（続けて走れる。D117）', () => {
    vi.setSystemTime('2027-01-03T00:09:59+09:00');
    expect(staleDay('2027-01-02', 'duck')).toBe(false);
    vi.setSystemTime('2027-01-03T00:10:00+09:00');
    expect(staleDay('2027-01-02', 'duck')).toBe(true);
  });
});

describe('日付が変わったかの見張り（D464）', () => {
  it('シートを開いているなど、手がふさがっているあいだは待ち、あいたら1回だけ替える', () => {
    vi.setSystemTime('2027-01-03T00:05:00+09:00');
    let free = false;
    const renew = vi.fn();
    watchNewDay(() => free, renew);
    vi.advanceTimersByTime(NEW_DAY_CHECK_MS * 2);
    expect(renew).not.toHaveBeenCalled();
    free = true;
    vi.advanceTimersByTime(NEW_DAY_CHECK_MS * 3);
    expect(renew).toHaveBeenCalledTimes(1);
  });
});
