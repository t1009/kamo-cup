/**
 * コードレビュー（2026-11-10、docs/self-review.md）で見つかった不具合の再現テスト。
 * 直す前に失敗することを確かめてから直した。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import type { Db, Param } from '../src/server/db.ts';
import { adoptBox, getAdmin, getResult, getToday, listBox, makeNameplate, moderateBox, placeBet, reportBox, submitBox, tick, judgeSpecial } from '../src/server/game.ts';
import { createApp, ipPrefix } from '../src/server/app.ts';
import { findSuspiciousPlayers } from '../src/core/sybil.ts';
import { makeCtx, who } from './helpers.ts';

const START = '2026-11-10T12:00:00+09:00';

/** D1 と同じく、1つのクエリに渡せる変数を100個までにする。 */
function d1Limits(db: Db): Db {
  const check = (sql: string, params: Param[]) => {
    if (params.length > 100) throw new Error(`D1 の上限超え: 変数 ${params.length} 個 (${sql.slice(0, 40)}…)`);
  };
  return {
    all: (sql, ...p) => (check(sql, p), db.all(sql, ...p)),
    get: (sql, ...p) => (check(sql, p), db.get(sql, ...p)),
    run: (sql, ...p) => (check(sql, p), db.run(sql, ...p)),
    batch: (stmts) => (stmts.forEach((s) => check(s.sql, s.params)), db.batch(stmts)),
  };
}

describe('レビュー指摘1: D1 の変数100個の上限', () => {
  it('150人が賭けても精算できる', async () => {
    const { ctx, clock } = makeCtx(START);
    ctx.db = d1Limits(ctx.db);
    await tick(ctx);
    const id = (await getToday(ctx, null)).odai!.id;
    for (let i = 0; i < 150; i++) await placeBet(ctx, who(`p${i}`), { odaiId: id, option: i % 3, stake: 100 });
    clock.set('2026-11-10T21:00:00+09:00');
    const r = await tick(ctx);
    expect(r.settled).toEqual([id]);
  });
});

describe('レビュー指摘3: 日曜特番で連続的中の文が出ない', () => {
  it('村で連続的中中の人が特番を当てても、連続の見出しにならない', async () => {
    const { ctx, clock } = makeCtx('2026-11-12T12:00:00+09:00'); // 木曜
    await tick(ctx);
    for (const date of ['2026-11-12', '2026-11-13', '2026-11-14']) {
      const id = (await getToday(ctx, null)).odai!.id;
      const outcome = (await ctx.db.get<{ outcome: number }>('SELECT outcome FROM odai WHERE id = ?', id))!.outcome;
      await placeBet(ctx, who('ace'), { odaiId: id, option: outcome, stake: 100 });
      for (let k = 0; k < 10; k++) await placeBet(ctx, who(`x${date}${k}`), { odaiId: id, option: (outcome + 1) % 3, stake: 10 });
      clock.set(`${date}T21:00:00+09:00`);
      await tick(ctx);
    }
    const sunday = (await getToday(ctx, null)).odai!;
    expect(sunday.kind).toBe('special');
    await placeBet(ctx, who('ace'), { odaiId: sunday.id, option: 0, stake: 100 });
    for (let k = 0; k < 10; k++) await placeBet(ctx, who(`y${k}`), { odaiId: sunday.id, option: 1, stake: 10 });
    clock.set('2026-11-15T21:00:00+09:00');
    await tick(ctx);
    await judgeSpecial(ctx, sunday.id, 0, '確認した値 1.2');
    const res = await getResult(ctx, sunday.id, 'ace');
    if (!('mine' in res) || !res.mine) throw new Error('結果がない');
    expect(res.mine.boast).not.toContain('日連続');
    expect(res.mine.streak).toBeNull();
  });
});

describe('レビュー指摘4: 回線の共有で普通の人がまとめて外れない', () => {
  it('同じ回線のキーが5人以上なら、回線だけではまとめない（端末が同じならまとめる）', () => {
    const wagers = Array.from({ length: 6 }, (_, i) => ({ playerId: `m${i}`, option: i % 3, stake: 10, kind: 'human' as const }));
    const signals = wagers.map((w) => ({ playerId: w.playerId, deviceId: `d-${w.playerId}`, networkKey: 'carrier-nat' }));
    expect(findSuspiciousPlayers(wagers, signals).size).toBe(0);
    // 3つの窓での全押さえは、これまでどおり外す
    const sybil = [0, 1, 2].map((o) => ({ playerId: `s${o}`, option: o, stake: 10, kind: 'human' as const }));
    expect(findSuspiciousPlayers(sybil, sybil.map((w) => ({ playerId: w.playerId, deviceId: `d-${w.playerId}`, networkKey: 'home' }))).size).toBe(3);
  });
});

describe('レビュー指摘5: 結果が締切より前に分かるお題は採用しない', () => {
  it('結果の日時が特番の締切以前なら断る', async () => {
    const { ctx } = makeCtx(START, { aheadDays: 7 });
    await tick(ctx);
    await makeNameplate(ctx, 'a', 0, 0);
    const early = await submitBox(ctx, 'a', { title: '土曜の正午、福岡の気温の小数点以下は？', options: ['0〜3', '4〜6', '7〜9'], judgeMethod: '気象庁のアメダス「福岡」の土曜12時の気温を見る', resultAt: '2026-11-14T12:10:00+09:00', genre: '天気' });
    expect(early.ok).toBe(true);
    await expect(adoptBox(ctx, early.id, '2026-11-15')).rejects.toThrow('結果');
  });
});

describe('レビュー指摘6: 通報', () => {
  it('同じ回線からの通報は1件に数える。戻したら通報の数を0にする', async () => {
    const { ctx } = makeCtx(START);
    await tick(ctx);
    await makeNameplate(ctx, 'a', 0, 0);
    const { id } = await submitBox(ctx, 'a', { title: '月曜の正午、福岡の気温の小数点以下は？', options: ['0〜3', '4〜6', '7〜9'], judgeMethod: '気象庁のアメダス「福岡」の月曜12時の気温を見る', resultAt: '2026-11-16T12:10:00+09:00', genre: '天気' });
    for (const p of ['x', 'y', 'z']) await reportBox(ctx, who(p, 'same-net'), id);
    expect((await listBox(ctx, null)).items.length).toBe(1);
    for (const p of ['q', 'r']) await reportBox(ctx, who(p), id);
    expect((await listBox(ctx, null)).items.length).toBe(0);
    await moderateBox(ctx, id, 'restore');
    await reportBox(ctx, who('s'), id);
    expect((await listBox(ctx, null)).items.length).toBe(1);
    expect((await getAdmin(ctx)).hidden).toEqual([]);
  });
});

describe('レビュー指摘7・8: シェアの着地ページ', () => {
  async function settled() {
    const { ctx, clock } = makeCtx(START);
    const app = createApp({
      ctx, adminToken: 't', salt: 's', publicOrigin: 'https://m.example', deflate: async (raw) => new Uint8Array(deflateSync(raw)),
      indexHtml: async () => "<html><head><title>x</title><!--OGP--></head><body>$' $` $&</body></html>",
      getIp: () => '192.0.2.1',
    });
    await tick(ctx);
    const id = (await getToday(ctx, null)).odai!.id;
    for (let i = 0; i < 12; i++) await placeBet(ctx, who(`p${i}`), { odaiId: id, option: i % 3, stake: 100 });
    clock.set('2026-11-10T21:00:00+09:00');
    await tick(ctx);
    return { app, id, ctx };
  }

  it('実際の結果と合わない種類（ひとり当て）を名乗れない', async () => {
    const { app, id } = await settled();
    const html = await (await app.request(`/s/${id}/hitori`)).text();
    expect(html).not.toContain('ひとり当て');
    expect(html).toContain(`/og/${id}/atari.png`);
    const png = await app.request(`/og/${id}/hitori.png`);
    expect(png.status).toBe(404);
  });

  it('お題の文に $' + "'" + ' が入っても、HTML が崩れない（置き換えの特別な記号として扱わない）', async () => {
    const { app, id, ctx } = await settled();
    await ctx.db.run('UPDATE odai SET result_title = ? WHERE id = ?', "ドル$'記号$`のお題", id);
    const html = await (await app.request(`/s/${id}/atari`)).text();
    expect(html).toContain("ドル$'記号$`のお題");
    expect(html).toContain('og:image');
    expect(html.match(/<body>/g)?.length).toBe(1);
  });
});

describe('レビュー指摘9: 締切と同時の賭け', () => {
  it('判定のあと精算が始まっていたら、札は入らない', async () => {
    const { ctx } = makeCtx(START);
    await tick(ctx);
    const id = (await getToday(ctx, null)).odai!.id;
    const inner = ctx.db;
    ctx.db = {
      ...inner,
      run: async (sql, ...p) => {
        if (sql.includes('INSERT') && sql.includes('INTO bet')) await inner.run("UPDATE odai SET status = 'settling' WHERE id = ?", id);
        return inner.run(sql, ...p);
      },
    };
    await expect(placeBet(ctx, who('late'), { odaiId: id, option: 0, stake: 10 })).rejects.toThrow('受付は終わりました');
    const n = await inner.get<{ n: number }>('SELECT COUNT(*) AS n FROM bet');
    expect(n?.n).toBe(0);
  });
});

describe('レビュー指摘10', () => {
  it('精算の途中で止まった（settling のまま10分以上）お題を、見回りがやり直す', async () => {
    const { ctx, clock } = makeCtx(START);
    await tick(ctx);
    const id = (await getToday(ctx, null)).odai!.id;
    await placeBet(ctx, who('a'), { odaiId: id, option: 0, stake: 100 });
    clock.set('2026-11-10T21:00:00+09:00');
    await ctx.db.run("UPDATE odai SET status = 'settling', settled_at = ? WHERE id = ?", new Date(clock.t).toISOString(), id);
    clock.add(11 * 60e3);
    await tick(ctx);
    const row = await ctx.db.get<{ status: string }>('SELECT status FROM odai WHERE id = ?', id);
    expect(row?.status).toBe('settled');
  });

  it('IPv6 の省略形と、IPv4 を IPv6 で表した形も正しくまとめる', () => {
    expect(ipPrefix('2001:db8::1')).toBe(ipPrefix('2001:0db8:0000:0000:ffff::2'));
    expect(ipPrefix('2001:db8:1::1')).not.toBe(ipPrefix('2001:db8:2::1'));
    expect(ipPrefix('::ffff:203.0.113.9')).toBe(ipPrefix('203.0.113.200'));
  });
});

describe('レビューで見つけた追加の不具合: 作り置きの日曜特番', () => {
  it('どのお題も、締切（日曜21時）より後に結果が決まる', async () => {
    const stock = (await import('../content/odai-stock.json')).default as { items: Array<{ id: string; title: string; judge: string; resultAfterCloseHours: number }> };
    for (const it of stock.items) {
      expect(it.resultAfterCloseHours, it.id).toBeGreaterThanOrEqual(1);
      expect(it.resultAfterCloseHours, it.id).toBeLessThanOrEqual(24);
      expect(`${it.title}${it.judge}`, it.id).not.toMatch(/日曜の(正午|朝|昼)|日曜\d+時/);
    }
  });
});
