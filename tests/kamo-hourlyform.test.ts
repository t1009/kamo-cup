/**
 * 予想の画面のカモ柱（D267。持ち主の「予想にはカモ柱あったほうがいいです。得意なコース形態も書いてほしい」）のテスト。
 * 毎時の予想レースのカモごとに: 戦績（〇戦〇勝・近走）・作戦・コンピューターの見立て（得意な区間・苦手な区間・得意な天気）。
 * 名物のカモは区間が平らなので、得意も苦手もない。自分のカモの隠れた得意は出さない。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx } from './helpers.ts';
import { makeAbility, rng, type Rival } from '../src/core/duckrace.ts';

const DAY = '2026-11-23';

/** 予想の画面のカモの行（src/server/kamopick.ts の CupEntry と form）。 */
interface Row {
  lane: number;
  name: string;
  me: boolean;
  form?: { kind: string; runs: number | null; wins: number | null; recent: number[]; tactic: string; strong: string[]; weak: string[]; weather: string | null };
}

describe('予想の画面のカモ柱（D267）', () => {
  it('人のカモは戦績・近走・作戦・得意な区間と苦手な区間・得意な天気。名物のカモは得意も苦手もない', async () => {
    const { ctx } = makeCtx(`${DAY}T10:20:00+09:00`);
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
    const a = makeAbility(rng(7), 2.45);
    const rival: Rival & { owner: string } = {
      name: 'ハシリダケ',
      look: 12,
      ability: { ...a, run: 9, swim: 4, fly: 6, weather: 'ame' },
      cond: 0,
      tactic: 'nige',
      owner: 'となりのたぬき',
      record: { runs: 9, wins: 3, main: null, recent: [1, 4, 2] },
    };
    await ctx.db.run(
      'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
      DAY,
      'kessho',
      'f'.repeat(32),
      JSON.stringify(rival),
      `${DAY}T00:00:00.000Z`,
    );
    const res = await app.request('/api/kamo/predict', { headers: { cookie: `kc_pid=${'a'.repeat(32)}` } });
    const hub = (await res.json()) as { next: { entries: Row[] } };
    const ghost = hub.next.entries.find((e) => e.name === 'ハシリダケ');
    expect(ghost?.form).toMatchObject({ runs: 9, wins: 3, recent: [1, 4, 2], strong: ['run'], weak: ['swim'], weather: 'ame' });
    expect(ghost?.form?.tactic).toBeTruthy();
    expect(ghost?.form?.kind).toBe('ghost');
    // 名物のカモと CPU は見分ける（D275。戦績がないだけで名物と決めていた）
    const legend = hub.next.entries.find((e) => e.form?.kind === 'star');
    expect(legend?.form?.strong).toEqual([]);
    expect(legend?.form?.weak).toEqual([]);
  });
});
