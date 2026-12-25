/**
 * 「さわった」の数え（D391）のテスト。開いた人のうち、画面に一度でもさわった人を数える。
 * 一度もさわらずに消えたのは自動の見回りの疑い、さわったのに卵を割らないのは画面の問題、と見分けるため。
 */
import { describe, expect, it } from 'vitest';
import { countEvent, countReport } from '../src/server/kamocount.ts';
import { afterTouch, firstTouch, type TouchTarget } from '../src/web/duck/touched.ts';
import { makeCtx as makeTestContext } from './helpers.ts';

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const DAY = '2026-12-26';

/** 出来事を手で起こせる、にせの画面。 */
function fakeTarget(): TouchTarget & { fire: (type: string, isTrusted: boolean) => void; listening: () => number } {
  const all: { type: string; run: (event: { isTrusted: boolean }) => void; signal: AbortSignal }[] = [];
  const live = (): typeof all => all.filter((x) => !x.signal.aborted);
  return {
    addEventListener: (type, run, options) => {
      all.push({ type, run, signal: options.signal });
    },
    fire: (type, isTrusted) => {
      for (const x of live().filter((y) => y.type === type)) x.run({ isTrusted });
    },
    listening: () => live().length,
  };
}

/** 約束の続きが動くまで待つ。 */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('さわった（D391）', () => {
  it('開いた → さわった を数え、割合と来た元ごとの数も出す', async () => {
    const { ctx } = makeTestContext(`${DAY}T10:00:00+09:00`);
    for (const p of [A, B]) {
      await countEvent(ctx, p, DAY, { name: 'open' });
      await countEvent(ctx, p, DAY, { name: 'src_direct' });
    }
    await countEvent(ctx, A, DAY, { name: 'touch' });
    await countEvent(ctx, A, DAY, { name: 'touch' });
    const [today] = await countReport(ctx, DAY, 1);
    expect(today!.counts.touch).toBe(1);
    expect(today!.rates['開いた→さわった']).toBe(50);
    expect(today!.bySource.src_direct).toEqual({ open: 2, touch: 1, hatch: 0, race2: 0, return: 0 });
  });

  it('数えはじめる前の日は、0% ではなく「なし」にする（全員が見回りだったと読まない）', async () => {
    const { ctx } = makeTestContext(`${DAY}T10:00:00+09:00`);
    await countEvent(ctx, A, '2026-12-25', { name: 'open' });
    const [, before] = await countReport(ctx, DAY, 2);
    expect(before!.rates['開いた→さわった']).toBeNull();
  });

  it.each(['pointerdown', 'pointermove', 'wheel', 'keydown', 'click'])('人の %s で知らせ、あとは聞くのをやめる', async (type) => {
    const target = fakeTarget();
    let n = 0;
    void firstTouch(target).then(() => n++);
    target.fire(type, true);
    await settle();
    expect(n).toBe(1);
    expect(target.listening()).toBe(0);
  });

  it('プログラムが作った出来事と、スクロールだけでは数えない（人が動かしたかが分からない）', async () => {
    const target = fakeTarget();
    let n = 0;
    void firstTouch(target).then(() => n++);
    target.fire('pointerdown', false);
    target.fire('scroll', true);
    await settle();
    expect(n).toBe(0);
    target.fire('pointerdown', true);
    await settle();
    expect(n).toBe(1);
  });

  it('日をまたいで聞き直すと、前の見張りはやめる（2回送らない）', async () => {
    const target = fakeTarget();
    let n = 0;
    void firstTouch(target).then(() => n++);
    const one = target.listening();
    void firstTouch(target).then(() => n++);
    expect(target.listening()).toBe(one);
    target.fire('wheel', true);
    await settle();
    expect(n).toBe(1);
  });

  it('読み込み中にさわっても、「開いた」と来た元が届いてから送る（先に届くと、来た元ごとに数えられない）', async () => {
    const target = fakeTarget();
    const log: string[] = [];
    const gate: { arrive?: () => void } = {};
    const open = new Promise<void>((resolve) => {
      gate.arrive = resolve;
    });
    const touched = firstTouch(target);
    target.fire('pointerdown', true);
    void afterTouch(touched, [open], () => log.push('touch'));
    await settle();
    expect(log).toEqual([]);
    gate.arrive?.();
    await settle();
    expect(log).toEqual(['touch']);
  });
});
