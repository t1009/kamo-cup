/**
 * 来た元を細かく分ける（D320）と、運営の端末を数えから外す（D321）のテスト。
 * 持ち主への批評（docs/pdca/2026-11-25-critique.md）の施策3・4。今は「直接」が9割で、どの宣伝が効いたかが分からない。
 * - 投稿サイトや記事に貼るリンクに ?via=itch のような決まったしるしをつけ、開いた・卵を割った・2戦目・次の日も来た を、しるしごとに数える。
 * - 持ち主の端末（運営）は、数えに入れない。
 */
import { describe, expect, it } from 'vitest';
import { VIA_TAGS, viaOf } from '../src/core/duckcount.ts';
import { addStaff, countEvent, countReport, listStaff, removeStaff } from '../src/server/kamocount.ts';
import { makeCtx } from './helpers.ts';

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const C = 'c'.repeat(32);

describe('来た元のしるし（D320）', () => {
  it('?via= の決まったしるしだけを読む（ほかは読まない）', () => {
    expect(VIA_TAGS).toContain('itch');
    expect(VIA_TAGS).toContain('mugen');
    expect(VIA_TAGS).toContain('discord');
    expect(viaOf('?via=itch')).toBe('via_itch');
    expect(viaOf('?x=1&via=mugen')).toBe('via_mugen');
    expect(viaOf('?via=unknown')).toBeNull();
    expect(viaOf('?via=ITCH')).toBeNull();
    expect(viaOf('')).toBeNull();
  });

  it('しるしは数える出来事として受け付け、知らないしるしははねる', async () => {
    const { ctx } = makeCtx('2026-11-25T10:00:00+09:00');
    await countEvent(ctx, A, '2026-11-25', { name: 'via_itch' });
    const [today] = await countReport(ctx, '2026-11-25', 1);
    expect(today!.counts.via_itch).toBe(1);
    await expect(countEvent(ctx, A, '2026-11-25', { name: 'via_unknown' })).rejects.toThrow();
  });

  it('卵を割った・2戦目は、その人が開いたときの来た元ごとにも数える（しるしがあれば、しるしを先にする）', async () => {
    const { ctx } = makeCtx('2026-11-25T10:00:00+09:00');
    await countEvent(ctx, A, '2026-11-25', { name: 'src_direct' });
    await countEvent(ctx, A, '2026-11-25', { name: 'via_itch' });
    await countEvent(ctx, A, '2026-11-25', { name: 'hatch' });
    await countEvent(ctx, A, '2026-11-25', { name: 'race2' });
    await countEvent(ctx, B, '2026-11-25', { name: 'src_search' });
    await countEvent(ctx, B, '2026-11-25', { name: 'hatch' });
    await countEvent(ctx, B, '2026-11-25', { name: 'hatch' });
    const [today] = await countReport(ctx, '2026-11-25', 1);
    expect(today!.bySource.via_itch).toEqual({ open: 1, touch: 0, hatch: 1, race2: 1, return: 0 });
    expect(today!.bySource.src_search).toEqual({ open: 1, touch: 0, hatch: 1, race2: 0, return: 0 });
    // しるしのある人は、しるしのほうにだけ足す
    expect(today!.bySource.src_direct).toEqual({ open: 1, touch: 0, hatch: 0, race2: 0, return: 0 });
  });

  it('次の日も来たは、前の日に開いたときの来た元に足す', async () => {
    const { ctx } = makeCtx('2026-11-26T10:00:00+09:00');
    await countEvent(ctx, A, '2026-11-25', { name: 'open' });
    await countEvent(ctx, A, '2026-11-25', { name: 'via_mugen' });
    await countEvent(ctx, A, '2026-11-26', { name: 'open' });
    await countEvent(ctx, A, '2026-11-26', { name: 'src_direct' });
    const [today] = await countReport(ctx, '2026-11-26', 1);
    expect(today!.counts.return).toBe(1);
    expect(today!.bySource.via_mugen?.return).toBe(1);
  });

  it('来た元ごとの数（hatch:via_itch など）は、画面からは送れない', async () => {
    const { ctx } = makeCtx('2026-11-25T10:00:00+09:00');
    await expect(countEvent(ctx, A, '2026-11-25', { name: 'hatch:via_itch' })).rejects.toThrow();
  });
});

describe('運営の端末を数えから外す（D321）', () => {
  it('端末の番号の頭（6文字以上）で運営の印をつけると、その端末の出来事は数えない', async () => {
    const { ctx } = makeCtx('2026-11-25T10:00:00+09:00');
    await countEvent(ctx, A, '2026-11-25', { name: 'open' });
    await countEvent(ctx, B, '2026-11-25', { name: 'open' });
    expect(await addStaff(ctx, 'aaaaaa', '持ち主のスマホ')).toEqual({ playerId: 'aaaaaa', note: '持ち主のスマホ' });
    await countEvent(ctx, A, '2026-11-25', { name: 'hatch' });
    await countEvent(ctx, B, '2026-11-25', { name: 'hatch' });
    const [today] = await countReport(ctx, '2026-11-25', 1);
    expect(today!.counts.hatch).toBe(1);
    expect(await listStaff(ctx)).toEqual([{ playerId: 'aaaaaa', note: '持ち主のスマホ' }]);
    await removeStaff(ctx, 'aaaaaa');
    expect(await listStaff(ctx)).toEqual([]);
  });

  it('頭が短い・見つからない・2人以上に当てはまるときは、印をつけない', async () => {
    const { ctx } = makeCtx('2026-11-25T10:00:00+09:00');
    await countEvent(ctx, A, '2026-11-25', { name: 'open' });
    await countEvent(ctx, C, '2026-11-25', { name: 'open' });
    await countEvent(ctx, `${'c'.repeat(6)}${'d'.repeat(26)}`, '2026-11-25', { name: 'open' });
    await expect(addStaff(ctx, 'aaa', '')).rejects.toThrow('6文字');
    await expect(addStaff(ctx, 'eeeeee', '')).rejects.toThrow('見つかりません');
    await expect(addStaff(ctx, 'cccccc', '')).rejects.toThrow('2人以上');
  });
});
