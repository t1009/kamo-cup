/**
 * SG の予想レース（D268。持ち主の「SGの予想レースも作ってください」）のテスト。
 * 毎日 12時・18時・21時の毎時の予想レースは「SG 予想レース」: 出走は G1 を勝ったカモ（KAMO CUP の出走権をとったカモ）の記録だけで、
 * 足りない枠は名物のカモ。当たりのもとは SG_PICK_PT。2026-11-23 の回から（前の回の払い戻しは前のまま）。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { HOURLY_PICK_PT, SG_PICK_PT, isSgPickSlot, pickBaseOf } from '../src/core/duckcup.ts';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import { makeAbility, rng, type Rival, type Stage } from '../src/core/duckrace.ts';

const DAY = '2026-11-23';

/** テスト用のサーバーと、G1 クラスのゴーストを入れる道具（mainWin はいちばん上の勝ちの格）。 */
function setup(at: string) {
  const { ctx } = makeCtx(`${DAY}T${at}:00+09:00`);
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: () => '203.0.113.5',
    rateLimitPerMin: 10_000,
  });
  const ghost = (name: string, owner: string, mainWin: Stage) => {
    const rival: Rival & { owner: string } = {
      name,
      look: 5,
      ability: makeAbility(rng(name.length), 2.45),
      cond: 0,
      tactic: 'senko',
      owner: `${name}の持ち主`,
      record: { runs: 8, wins: 3, main: { stage: mainWin } },
    };
    return ctx.db.run(
      'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
      DAY,
      'kessho',
      owner,
      JSON.stringify(rival),
      `${DAY}T00:00:00.000Z`,
    );
  };
  const hub = async () =>
    (await (await app.request('/api/kamo/predict', { headers: { cookie: `kc_pid=${'a'.repeat(32)}` } })).json()) as {
      next: { race: string; sg?: boolean; base: number; entries: { name: string }[] };
    };
  return { ghost, hub };
}

describe('SG の予想レース（D268）', () => {
  it('2026-11-23 から、12時・18時・21時の回が SG。当たりのもとは SG_PICK_PT（ふつうの回は前のまま）', () => {
    expect([12, 18, 21].every((h) => isSgPickSlot(DAY, h))).toBe(true);
    expect(isSgPickSlot(DAY, 13)).toBe(false);
    expect(isSgPickSlot('2026-11-22', 12)).toBe(false);
    expect(SG_PICK_PT).toBeGreaterThan(HOURLY_PICK_PT);
    expect(pickBaseOf(`h:${DAY}:12`)).toBe(SG_PICK_PT);
    expect(pickBaseOf(`h:${DAY}:13`)).toBe(HOURLY_PICK_PT);
    expect(pickBaseOf('h:2026-11-22:12')).toBe(HOURLY_PICK_PT);
  });

  it('SG の回の出走は、G1 を勝ったカモの記録だけ（足りない枠は名物のカモ）。ふつうの回は前のまま', async () => {
    const sg = setup('11:20');
    await sg.ghost('ジーワン', 'p1'.padEnd(32, '0'), 'kessho');
    await sg.ghost('ジースリー', 'p2'.padEnd(32, '0'), 'junkessho');
    const h = await sg.hub();
    expect(h.next.race).toBe(`h:${DAY}:12`);
    expect(h.next.sg).toBe(true);
    expect(h.next.base).toBe(SG_PICK_PT);
    const names = h.next.entries.map((e) => e.name);
    expect(names).toContain('ジーワン');
    expect(names).not.toContain('ジースリー');

    const normal = setup('10:20');
    await normal.ghost('ジーワン', 'p1'.padEnd(32, '0'), 'kessho');
    await normal.ghost('ジースリー', 'p2'.padEnd(32, '0'), 'junkessho');
    const n = await normal.hub();
    expect(n.next.sg ?? false).toBe(false);
    expect(n.next.base).toBe(HOURLY_PICK_PT);
    expect(n.next.entries.map((e) => e.name)).toContain('ジースリー');
  });
});

describe('払い戻しの pt の誤差（D275）', () => {
  it('もと × 倍率を、小数の誤差なく切り捨てる（50 × 2.3 は 114 ではなく 115）', async () => {
    const { pickPayout } = await import('../src/core/duckcup.ts');
    expect(pickPayout(50, 2.3)).toBe(115);
    expect(pickPayout(20, 11)).toBe(220);
    expect(pickPayout(100, 1.15)).toBe(120);
  });
});
