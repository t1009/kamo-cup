import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  adoptBox,
  confirmResult,
  createOdai,
  createRoom,
  getAdmin,
  getMetrics,
  getRank,
  getResult,
  getRoom,
  getToday,
  getTrends,
  importNews,
  joinRoom,
  listBox,
  logEvent,
  placeBet,
  redeemInvite,
  reportBox,
  submitBox,
  submitFeedback,
  submitReport,
  tick,
  voidOdai,
  voteBox,
  currentOdaiDate,
  publishAtFor,
  GameError,
  AUTHOR_POINTS,
} from '../src/server/game.ts';
import { makeCtx, openId, plate, scheduleHero, who } from './helpers.ts';

// 2026-11-11（水）21:30。11/12 のお題が公開された直後。
const START = '2026-11-11T21:30:00+09:00';

describe('お題の日と公開', () => {
  it('21時を過ぎると翌日のお題の日になり、公開は前夜21時', () => {
    expect(currentOdaiDate(Date.parse('2026-11-11T20:59:00+09:00'))).toBe('2026-11-11');
    expect(currentOdaiDate(Date.parse('2026-11-11T21:00:00+09:00'))).toBe('2026-11-12');
    expect(new Date(publishAtFor('2026-11-12')).toISOString()).toBe('2026-11-11T12:00:00.000Z');
  });

  it('お題が入っていない日は、自動のひな形で埋まり、受付中になる', async () => {
    const { ctx } = makeCtx(START);
    await tick(ctx);
    const t = await getToday(ctx, null);
    expect(t.open.length).toBeGreaterThanOrEqual(1);
    const o = t.open[0]!;
    expect(['数字の端', '天気']).toContain(o.category);
  });

  it('自動のお題は締切で締まり、判定待ちに回る', async () => {
    const { ctx, clock } = makeCtx(START);
    await tick(ctx);
    const o = (await getToday(ctx, null)).open[0]!;
    clock.t = Date.parse(o.closeAt) + 30_000;
    const r = await tick(ctx);
    expect(r.closed).toContain(o.id);
    expect((await getToday(ctx, null)).judging.map((j) => j.id)).toContain(o.id);
  });

  it('運営がひな形から作ったお題は、自動のお題より優先される（予約の差し替え）', async () => {
    const { ctx } = makeCtx('2026-11-11T12:00:00+09:00');
    await tick(ctx);
    const id = await scheduleHero(ctx);
    const row = await ctx.db.get<{ title: string; template: string; close_at: string }>('SELECT title, template, close_at FROM odai WHERE id = ?', id);
    expect(row?.template).toBe('hero-first');
    expect(row?.title).toContain('日本シリーズ第3戦');
    expect(row?.close_at).toBe('2026-11-12T09:00:00.000Z');
    const n = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM odai WHERE date = '2026-11-12'");
    expect(n?.n).toBe(1);
  });

  it('ひな形の値が足りない・締切がおかしいと断る', async () => {
    const { ctx } = makeCtx('2026-11-11T12:00:00+09:00');
    await expect(createOdai(ctx, { date: '2026-11-12', templateId: 'hero-first', values: {}, closeAt: '2026-11-12T09:00:00Z' })).rejects.toBeInstanceOf(Error);
    await expect(createOdai(ctx, { date: '2026-11-12', templateId: 'hero-first', values: { match: 'A' }, closeAt: '2026-11-11T12:30:00Z' })).rejects.toBeInstanceOf(GameError);
    await expect(createOdai(ctx, { date: '2026-11-12', templateId: 'nope', values: {} })).rejects.toBeInstanceOf(GameError);
  });

  it('受付中のお題の応答に結果を含めない', async () => {
    const { ctx, clock } = makeCtx('2026-11-11T12:00:00+09:00');
    await scheduleHero(ctx);
    clock.set(START);
    await tick(ctx);
    const text = JSON.stringify(await getToday(ctx, null));
    expect(text).not.toContain('outcome');
    expect(text).not.toContain('judge_note');
  });
});

describe('賭けて、締め切って、報告して、確定する', () => {
  async function setup(n = 12) {
    const { ctx, clock } = makeCtx('2026-11-11T12:00:00+09:00');
    const id = await scheduleHero(ctx);
    clock.set(START);
    await tick(ctx);
    for (let i = 0; i < n; i++) await placeBet(ctx, who(`p${i}`), { odaiId: id, option: i % 3, stake: 100 });
    return { ctx, clock, id };
  }

  it('1人1回。締切を過ぎたら賭けられない', async () => {
    const { ctx, clock, id } = await setup(1);
    await expect(placeBet(ctx, who('p0'), { odaiId: id, option: 1, stake: 10 })).rejects.toBeInstanceOf(GameError);
    await expect(placeBet(ctx, who('x'), { odaiId: id, option: 1, stake: 15 })).rejects.toBeInstanceOf(GameError);
    clock.set('2026-11-12T18:00:00+09:00');
    await expect(placeBet(ctx, who('x'), { odaiId: id, option: 1, stake: 10 })).rejects.toBeInstanceOf(GameError);
  });

  it('霧（締切1時間前）でオッズを隠す', async () => {
    const { ctx, clock, id } = await setup(3);
    const before = (await getToday(ctx, null)).open.find((o) => o.id === id)!;
    expect(before.odds).not.toBeNull();
    clock.set('2026-11-12T17:10:00+09:00');
    const o = (await getToday(ctx, null)).open.find((x) => x.id === id)!;
    expect(o.fog).toBe(true);
    expect(o.odds).toBeNull();
  });

  it('報告は名札のある人だけ、締切のあとに1回。確定で精算し、同じ報告の人は見届け人になる', async () => {
    const { ctx, clock, id } = await setup(12);
    await expect(submitReport(ctx, who('p0'), id, 2, '公式動画 0:03')).rejects.toBeInstanceOf(GameError);
    clock.set('2026-11-12T18:00:30+09:00');
    await tick(ctx);
    await expect(submitReport(ctx, who('p0'), id, 2, '公式動画 0:03')).rejects.toThrow('名札');
    await plate(ctx, 'p0');
    await plate(ctx, 'p1', 1);
    await expect(submitReport(ctx, who('p0'), id, 2, 'あ')).rejects.toBeInstanceOf(GameError);
    await submitReport(ctx, who('p0'), id, 2, '公式動画 0:03「いやー」');
    await submitReport(ctx, who('p1'), id, 0, '最高ですと言っていた');
    await expect(submitReport(ctx, who('p0'), id, 2, 'もう一度報告')).rejects.toBeInstanceOf(GameError);
    const admin = await getAdmin(ctx);
    const j = admin.judging.find((x) => x.id === id)!;
    expect(j.tally).toEqual([1, 0, 1]);
    await expect(confirmResult(ctx, id, 2, '')).rejects.toBeInstanceOf(GameError);
    await confirmResult(ctx, id, 2, '球団の公式動画 0:03 で「いやー」');
    const res = await getResult(ctx, id, 'p2');
    if (res.status !== 'settled' || !('mine' in res)) throw new Error('確定していない');
    expect(res.humanCount).toBe(12);
    expect(res.hitCount).toBe(4);
    expect(res.mine?.kind).not.toBe('hazure');
    const w = await ctx.db.all<{ id: string; witness: number }>("SELECT id, witness FROM player WHERE id IN ('p0', 'p1') ORDER BY id");
    expect(w.map((x) => x.witness)).toEqual([1, 0]);
  });

  it('無効にすると全員に返す', async () => {
    const { ctx, clock, id } = await setup(3);
    clock.set('2026-11-12T18:00:30+09:00');
    await tick(ctx);
    await voidOdai(ctx, id, '雨天中止');
    const bets = await ctx.db.all<{ payout: number; stake: number; kind: string }>('SELECT payout, stake, kind FROM bet WHERE odai_id = ?', id);
    expect(bets.every((b) => b.payout === b.stake && b.kind === 'void')).toBe(true);
    const res = await getResult(ctx, id, 'p0');
    expect(res.status).toBe('void');
  });

  it('同じ回線から別の答えに賭けた札は人数に入れない', async () => {
    const { ctx, clock, id } = await setup(10);
    for (let k = 0; k < 3; k++) await placeBet(ctx, who(`s${k}`, 'same-net'), { odaiId: id, option: k, stake: 100 });
    clock.set('2026-11-12T18:00:30+09:00');
    await tick(ctx);
    await confirmResult(ctx, id, 0, '公式記録で確認');
    const res = await getResult(ctx, id, 's0');
    if (res.status !== 'settled' || !('humanCount' in res)) throw new Error('確定していない');
    expect(res.humanCount).toBe(10);
  });
});

describe('傾向と解説の2人', () => {
  it('確定した結果が傾向にたまり、次のお題の本命派の予想が変わる', async () => {
    const { ctx, clock } = makeCtx('2026-11-11T12:00:00+09:00');
    const days = [
      ['2026-11-12', '2026-11-12T18:00:00+09:00'],
      ['2026-11-13', '2026-11-13T18:00:00+09:00'],
      ['2026-11-14', '2026-11-14T14:00:00+09:00'],
    ] as const;
    for (const [date, close] of days) {
      clock.set(new Date(publishAtFor(date) - 3 * 3600_000).toISOString());
      const id = await scheduleHero(ctx, date, close);
      clock.set(new Date(Date.parse(close) + 60_000).toISOString());
      await tick(ctx);
      await confirmResult(ctx, id, 2, '公式記録で確認');
    }
    const trends = await getTrends(ctx);
    expect(JSON.stringify(trends)).toContain('hero-first');
    clock.set('2026-11-15T12:00:00+09:00');
    const id = await scheduleHero(ctx, '2026-11-16', '2026-11-16T18:00:00+09:00');
    const picks = JSON.parse((await ctx.db.get<{ npc_picks: string }>('SELECT npc_picks FROM odai WHERE id = ?', id))!.npc_picks) as Array<{ who: string; option: number }>;
    expect(picks.find((p) => p.who === 'kuma')?.option).toBe(2);
    expect(picks.find((p) => p.who === 'kitsune')?.option).not.toBe(2);
  });
});

describe('お題箱と出題ポイント', () => {
  const good = (title = 'あしたの正午、福岡の気温の小数点以下は？') => ({
    title,
    options: ['0〜3', '4〜6', '7〜9'],
    judgeMethod: '気象庁のアメダス「福岡」の12時の気温を見る',
    resultAt: '2026-11-13T12:10:00+09:00',
    genre: '天気',
  });

  it('ふるいを通ると +10（1日1回まで）、5つの回線から票で +30、採用で +300', async () => {
    const { ctx } = makeCtx(START);
    await plate(ctx, 'a');
    const r1 = await submitBox(ctx, 'a', good());
    if (!r1.ok) throw new Error(JSON.stringify(r1));
    expect(r1.awarded).toBe(AUTHOR_POINTS.post);
    const r2 = await submitBox(ctx, 'a', good('あしたの正午、札幌の湿度の一の位は？'));
    if (!r2.ok) throw new Error(JSON.stringify(r2));
    expect(r2.awarded).toBe(0);
    for (let i = 0; i < 4; i++) await voteBox(ctx, who(`v${i}`), r1.id);
    expect((await getRank(ctx, 'a')).me?.authorPoints).toBe(10);
    await voteBox(ctx, who('v4'), r1.id);
    expect((await getRank(ctx, 'a')).me?.authorPoints).toBe(40);
    await adoptBox(ctx, r1.id, '2026-11-13', new Date(Date.parse('2026-11-12T23:59:00+09:00')).toISOString(), '正午の気温');
    expect((await getRank(ctx, 'a')).me?.authorPoints).toBe(340);
  });

  it('人が入るお題・政治は受け付けない', async () => {
    const { ctx } = makeCtx(START);
    await plate(ctx, 'a');
    expect((await submitBox(ctx, 'a', good('あしたの会見で、〇〇さんは何回「えー」と言う？'))).ok).toBe(false);
    expect((await submitBox(ctx, 'a', good('あしたの選挙の投票率の小数点以下は？'))).ok).toBe(false);
  });

  it('通報で隠れると、出題ポイントを取り消す', async () => {
    const { ctx } = makeCtx(START);
    await plate(ctx, 'a');
    const r = await submitBox(ctx, 'a', good());
    if (!r.ok) throw new Error(JSON.stringify(r));
    for (const p of ['x', 'y', 'z']) await reportBox(ctx, who(p), r.id);
    expect((await listBox(ctx, null)).items).toEqual([]);
    expect((await getRank(ctx, 'a')).me?.authorPoints).toBe(0);
  });
});

describe('ニュースの種', () => {
  it('見本の RSS から見出しを取り込み、禁止カテゴリを外し、政治に印を付ける', async () => {
    const { ctx } = makeCtx(START);
    const xml = readFileSync(new URL('../content/news-sample.xml', import.meta.url), 'utf8');
    const r = await importNews(ctx, [{ source: '見本', xml }]);
    expect(r.dropped).toBe(1);
    expect(r.added).toBe(6);
    const seeds = (await listBox(ctx, null)).seeds;
    expect(seeds.map((s) => s.title)).not.toContain('市内で住宅火災 けが人なし');
    expect(seeds.find((s) => s.title.includes('総裁'))?.flag).toBe('politics');
    expect((await importNews(ctx, [{ source: '見本', xml }])).added).toBe(0);
  });
});

describe('感想・数字・招待', () => {
  it('感想は選ぶ式＋ひとことで、数字に出る', async () => {
    const { ctx, clock } = makeCtx('2026-11-11T12:00:00+09:00');
    const id = await scheduleHero(ctx);
    clock.set(START);
    await tick(ctx);
    await placeBet(ctx, who('a'), { odaiId: id, option: 0, stake: 10 });
    await expect(submitFeedback(ctx, 'a', ['存在しない選択'], '', null)).rejects.toBeInstanceOf(GameError);
    const choice = ctx.words.feedbackChoices[0]!;
    await submitFeedback(ctx, 'a', [choice], '第一声のお題が好き', id);
    await logEvent(ctx, 'a', 'share_x', id);
    await expect(logEvent(ctx, 'a', 'hack', id)).rejects.toBeInstanceOf(GameError);
    const m = await getMetrics(ctx);
    expect(JSON.stringify(m)).toContain('第一声のお題が好き');
  });

  it('お試し運用中は、招待コードを入れた人だけが賭けられる', async () => {
    const { ctx, clock } = makeCtx('2026-11-11T12:00:00+09:00', { inviteCodes: ['TV2026'] });
    const id = await scheduleHero(ctx);
    clock.set(START);
    await tick(ctx);
    expect((await getToday(ctx, 'a')).me.needInvite).toBe(true);
    await expect(placeBet(ctx, who('a'), { odaiId: id, option: 0, stake: 10 })).rejects.toThrow('招待');
    await expect(redeemInvite(ctx, 'a', 'nope')).rejects.toBeInstanceOf(GameError);
    await redeemInvite(ctx, 'a', 'TV2026');
    await placeBet(ctx, who('a'), { odaiId: id, option: 0, stake: 10 });
    expect((await getToday(ctx, 'a')).me.needInvite).toBe(false);
  });
});

describe('仲間内ルームと連続的中', () => {
  it('部屋の前回の結果が見え、続けて当てると連続的中が伸びる', async () => {
    const { ctx, clock } = makeCtx('2026-11-11T12:00:00+09:00');
    const code = await createRoom(ctx, 'a');
    await joinRoom(ctx, 'b', code);
    const days = [
      ['2026-11-12', '2026-11-12T18:00:00+09:00'],
      ['2026-11-13', '2026-11-13T18:00:00+09:00'],
    ] as const;
    for (const [date, close] of days) {
      clock.set(new Date(publishAtFor(date) - 3 * 3600_000).toISOString());
      const id = await scheduleHero(ctx, date, close);
      clock.set(new Date(publishAtFor(date) + 60_000).toISOString());
      await tick(ctx);
      await placeBet(ctx, who('a'), { odaiId: id, option: 0, stake: 100 });
      await placeBet(ctx, who('b'), { odaiId: id, option: 1, stake: 100 });
      clock.set(new Date(Date.parse(close) + 60_000).toISOString());
      await tick(ctx);
      await confirmResult(ctx, id, 0, '公式記録で確認');
    }
    const room = await getRoom(ctx, 'b', code);
    expect(JSON.stringify(room)).toContain('"hits":1');
    expect((await ctx.db.get<{ streak: number }>("SELECT streak FROM player WHERE id = 'a'"))?.streak).toBe(2);
  });
});
