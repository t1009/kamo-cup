/**
 * 称号（D165）のテスト: 条件・続いた日数・サーバーで数えて選ぶ・順位表に出る・新しく取った称号の知らせ。
 */
import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx, type Reply } from './helpers.ts';
import { TITLES, earnedTitles, longestStreak, type TitleStats } from '../src/core/ducktitles.ts';
import { careerStats } from '../src/core/ducktitlestats.ts';

const zero: TitleStats = {
  raised: 0,
  wins: 0,
  reachedL: 0,
  gradedWins: 0,
  g1Runs: 0,
  g1Wins: 0,
  top1: 0,
  read3: 0,
  mishori: 0,
  dayStreak: 0,
  duelWins: 0,
  duelDefends: 0,
  versusWins: 0,
  invites: 0,
  seen: 0,
  ...careerStats([]),
};

describe('称号の条件（D165）', () => {
  it('はじめは何もない。数がそろうと取れる。名前と id はかぶらず、「馬」の字を使わない', () => {
    expect(earnedTitles(zero)).toEqual([]);
    expect(earnedTitles({ ...zero, wins: 1, mishori: 1 })).toEqual(['win1']);
    expect(new Set(TITLES.map((t) => t.id)).size).toBe(TITLES.length);
    expect(new Set(TITLES.map((t) => t.name)).size).toBe(TITLES.length);
    // D207 で、もう取れない6つ（ファイナルレース・いっせいレース・いっしょに走る調教・pt のエサ・ヒントなし）を外して47
    expect(TITLES.length).toBeGreaterThanOrEqual(45);
    expect(TITLES.every((t) => !t.name.includes('馬') && !t.note.includes('馬'))).toBe(true);
  });

  it('もう取れない実績（予想・血統・ベータの席）には条件がなく、数がそろっても取れない（D400・D465）', () => {
    const retired = TITLES.filter((t) => t.retired);
    expect(retired.map((t) => t.id)).toEqual(expect.arrayContaining(['hit1', 'recovery', 'gen3', 'gen5', 'beta']));
    expect(retired.every((t) => t.need === undefined)).toBe(true);
    expect(TITLES.filter((t) => !t.retired && t.need === undefined)).toEqual([]);
    expect(earnedTitles({ ...zero, raised: 100, wins: 200 }).some((id) => retired.some((t) => t.id === id))).toBe(false);
  });

  it('続いた日数は、いちばん長い連続', () => {
    expect(longestStreak([])).toBe(0);
    expect(longestStreak(['2026-11-01', '2026-11-02', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-06'])).toBe(3);
  });
});

describe('称号をサーバーで数えて選ぶ（D165）', () => {
  it('もう取れない称号も、前に取った人には残る（D465）。選ぶと今日の上位に出て、知らせたら新しい称号から消える', async () => {
    const { ctx, clock } = makeCtx('2026-11-13T20:35:00+09:00');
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
    let cookie = '';
    const b = async <T>(path: string, body?: unknown): Promise<Reply<T>> => {
      const res = await app.request(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0]!;
      return { status: res.status, json: (await res.json().catch(() => ({}))) as T };
    };
    interface TV {
      titles: { id: string; name: string; note: string; earned: boolean }[];
      earned: number;
      pick: string | null;
      fresh: string[];
    }
    await b('/api/kamo/me');
    await ctx.db.run("INSERT INTO kamo_achievement (player_id, id, unlocked_at) VALUES ('someone', 'solo1', '2026-11-01T00:00:00.000Z')");
    let v = await b<TV>('/api/kamo/titles');
    expect(v.json.earned).toBe(0);
    // 伏せた称号は、取るまで名前を出さない
    expect(v.json.titles.find((t) => t.id === 'heavy1')!.name).toBe('？？？');
    expect(v.json.titles.find((t) => t.id === 'heavy1')!.note).toBe('解除するまでひみつ');
    // もう取れない称号は、取っていない人には見せない
    expect(v.json.titles.map((t) => t.id)).not.toEqual(expect.arrayContaining(['hit1']));
    expect((await b('/api/kamo/titles/pick', { id: 'hit1' })).status).toBe(400);
    // 前に取って、記録に残っている人
    await ctx.db.run(
      "INSERT INTO kamo_achievement (player_id, id, unlocked_at) VALUES (?, 'hit1', '2026-11-13T12:05:00.000Z')",
      /=([0-9a-f]{32})/.exec(cookie)![1]!,
    );
    v = await b<TV>('/api/kamo/titles');
    expect(v.json.titles.find((t) => t.id === 'hit1')!.earned).toBe(true);
    expect(v.json.titles.map((t) => t.id)).not.toContain('solo1');
    expect(v.json.fresh).toEqual(['hit1']);
    expect((await b<TV>('/api/kamo/titles/pick', { id: 'hit1' })).json.pick).toBe('hit1');
    await b('/api/kamo/titles/seen', {});
    expect((await b<TV>('/api/kamo/titles')).json.fresh).toEqual([]);
    // 今日の上位: 走った人の行に称号
    clock.set('2026-11-14T10:00:00+09:00');
    const me = (await b<{ key: string; today: string }>('/api/kamo/me')).json;
    await b('/api/kamo/season/slot', { kind: 'free' });
    expect((await b('/api/kamo/season/turn', { week: me.today, name: 'ガー子', turn: { option: 0, training: 'run', food: 'pan' } })).status).toBe(200);
    const week = await b<{ rows: { me: boolean; title?: string }[] }>('/api/kamo/week');
    expect(week.json.rows.find((r) => r.me)!.title).toBe('はじめての的中');
    // 実績（D166）: 解除した日と、全体の解除率（遊んだ人2人のうち1人）
    const after = await b<{ titles: { id: string; unlockedAt: string | null; rate: number }[] }>('/api/kamo/titles');
    const hit1 = after.json.titles.find((t) => t.id === 'hit1')!;
    expect(hit1.unlockedAt!.slice(0, 10)).toBe('2026-11-13');
    expect(hit1.rate).toBe(50);
    expect(after.json.titles.find((t) => t.id === 'graded1')!).toMatchObject({ unlockedAt: null, rate: 0 });
  });
});
