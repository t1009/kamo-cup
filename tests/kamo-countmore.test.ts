/**
 * 流行らなかったときに、どこがダメだったかが分かる数え（D270。持ち主の「だめだったら何がダメだったのかとかわかるようにしていきたい」）のテスト。
 * - 次の日も来た（北極星）: 前の日に開いた端末が、次の日にまた開いたら return を数える。
 * - 来た元: 開いたときの来た元を、5つの分け方（X・そのほかの SNS・検索・シェアのリンク・直接）だけで数える（アドレスは残さない）。
 * - 卵の画面を見た（egg_view）: 開いた → 卵を割った のあいだで、卵の画面まで来たかを分ける。
 */
import { describe, expect, it } from 'vitest';
import { SOURCE_KINDS, countEvent, countReport, sourceOf } from '../src/server/kamocount.ts';
import { makeCtx } from './helpers.ts';

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);

describe('次の日も来た・来た元・卵の画面（D270）', () => {
  it('前の日に開いた端末が次の日も開くと return。初めての端末は数えない。1日1回', async () => {
    const { ctx } = makeCtx('2026-11-23T10:00:00+09:00');
    await countEvent(ctx, A, '2026-11-22', { name: 'open' });
    await countEvent(ctx, A, '2026-11-23', { name: 'open' });
    await countEvent(ctx, A, '2026-11-23', { name: 'open' });
    await countEvent(ctx, B, '2026-11-23', { name: 'open' });
    const [today] = await countReport(ctx, '2026-11-23', 1);
    expect(today!.counts.return).toBe(1);
    expect(today!.counts.open).toBe(2);
    // 次の日も来た割合は、前の日に開いた人数とくらべる
    expect(today!.rates['次の日も来た']).toBe(100);
  });

  it('来た元は5つの分け方だけ（X・そのほかの SNS・検索・シェアのリンク・直接）', () => {
    expect(SOURCE_KINDS).toEqual(['src_x', 'src_sns', 'src_search', 'src_link', 'src_direct']);
    expect(sourceOf('https://t.co/abc', '/duck.html')).toBe('src_x');
    expect(sourceOf('https://x.com/kamocup/status/1', '/duck.html')).toBe('src_x');
    expect(sourceOf('https://app.slack.com/client/T1/C2', '/duck.html')).toBe('src_sns');
    expect(sourceOf('https://www.google.com/', '/duck.html')).toBe('src_search');
    expect(sourceOf('', '/k/15')).toBe('src_link');
    expect(sourceOf('', '/duck.html')).toBe('src_direct');
    expect(sourceOf('https://kamocup.app/duck.html', '/duck.html')).toBe('src_direct');
  });

  it('来た元と卵の画面は、数える出来事として受け付ける', async () => {
    const { ctx } = makeCtx('2026-11-23T10:00:00+09:00');
    await countEvent(ctx, A, '2026-11-23', { name: 'src_x' });
    await countEvent(ctx, A, '2026-11-23', { name: 'egg_view' });
    const [today] = await countReport(ctx, '2026-11-23', 1);
    expect(today!.counts.src_x).toBe(1);
    expect(today!.counts.egg_view).toBe(1);
    await expect(countEvent(ctx, A, '2026-11-23', { name: 'src_unknown' })).rejects.toThrow();
  });
});

describe('卵をたたいた（D335）', () => {
  it('卵の画面 → 卵をたたいた → 卵を割った を分けて数え、割合も出す', async () => {
    const { ctx } = makeCtx('2026-11-28T10:00:00+09:00');
    for (const p of [A, B]) await countEvent(ctx, p, '2026-11-28', { name: 'egg_view' });
    await countEvent(ctx, A, '2026-11-28', { name: 'egg_tap' });
    await countEvent(ctx, A, '2026-11-28', { name: 'egg_tap' });
    const [today] = await countReport(ctx, '2026-11-28', 1);
    expect(today!.counts.egg_tap).toBe(1);
    expect(today!.rates['卵の画面→たたいた']).toBe(50);
  });
});

describe('来た元の見分けの直し（D275）', () => {
  it('Android のアプリから来た人は、アプリの名前で分ける（前は「シェアのリンク」になっていた）', () => {
    expect(sourceOf('android-app://com.twitter.android/', '/duck.html')).toBe('src_x');
    expect(sourceOf('android-app://jp.naver.line.android/', '/duck.html')).toBe('src_sns');
    expect(sourceOf('android-app://com.Slack/', '/duck.html')).toBe('src_sns');
    expect(sourceOf('android-app://com.google.android.googlequicksearchbox/', '/duck.html')).toBe('src_search');
  });

  it('ログインから戻ったときは、ログインの窓口を来た元にしない（直接）', () => {
    expect(sourceOf('https://accounts.google.com/', '/duck.html')).toBe('src_direct');
    expect(sourceOf('https://access.line.me/', '/duck.html')).toBe('src_direct');
  });
});
