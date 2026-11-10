import { describe, expect, it } from 'vitest';
import {
  adoptBox,
  createRoom,
  getAdmin,
  getDiary,
  getRank,
  getResult,
  getRoom,
  getToday,
  getVerify,
  joinRoom,
  judgeSpecial,
  listBox,
  makeNameplate,
  placeBet,
  reportBox,
  submitBox,
  tick,
  voteBox,
  GameError,
} from '../src/server/game.ts';
import { verifyCommit } from '../src/core/commit.ts';
import { makeCtx, who } from './helpers.ts';

// 2026-11-10（火）の昼。締切は今夜21時。
const START = '2026-11-10T12:00:00+09:00';

describe('出題と受付', () => {
  it('最初の見回りで、今日のお題が受付中になり、先の分が作り置きされる', async () => {
    const { ctx } = makeCtx(START);
    await tick(ctx);
    const t = await getToday(ctx, null);
    expect(t.odai).not.toBeNull();
    expect(t.odai!.date).toBe('2026-11-10');
    expect(t.odai!.kind).toBe('village');
    expect(t.odai!.closeAt).toBe('2026-11-10T12:00:00.000Z');
    expect(t.odai!.commitHash).toMatch(/^[0-9a-f]{64}$/);
    const n = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM odai');
    expect(n?.n).toBe(3);
  });

  it('受付中のお題の応答に、結果・種・確率を含めない', async () => {
    const { ctx } = makeCtx(START);
    await tick(ctx);
    const t = await getToday(ctx, null);
    const text = JSON.stringify(t);
    const row = await ctx.db.get<{ seed: string; secret: string }>('SELECT seed, secret FROM odai WHERE id = ?', t.odai!.id);
    expect(text).not.toContain(row!.seed);
    expect(text).not.toContain('outcome');
    expect(text).not.toContain('probs');
    expect(text).not.toContain('moods');
  });

  it('日曜は日曜特番になる', async () => {
    const { ctx } = makeCtx('2026-11-14T22:00:00+09:00'); // 土曜の夜 → 受付中は日曜のお題
    await tick(ctx);
    const t = await getToday(ctx, null);
    expect(t.odai!.date).toBe('2026-11-15');
    expect(t.odai!.kind).toBe('special');
    expect(t.odai!.judgeMethod).toContain('気象庁');
    expect(t.odai!.commitHash).toBeNull();
  });
});

describe('賭ける', () => {
  it('1人1回だけ。不正な値と締切後は断る', async () => {
    const { ctx, clock } = makeCtx(START);
    await tick(ctx);
    const id = (await getToday(ctx, null)).odai!.id;
    await placeBet(ctx, who('a'), { odaiId: id, option: 1, stake: 80, reason: 'ただの勘' });
    await expect(placeBet(ctx, who('a'), { odaiId: id, option: 0, stake: 10 })).rejects.toThrow('もう賭けています');
    await expect(placeBet(ctx, who('b'), { odaiId: id, option: 5, stake: 10 })).rejects.toThrow('選択肢');
    await expect(placeBet(ctx, who('b'), { odaiId: id, option: 0, stake: 15 })).rejects.toThrow('10個単位');
    await expect(placeBet(ctx, who('b'), { odaiId: id, option: 0, stake: 200 })).rejects.toThrow('100個まで');
    await expect(placeBet(ctx, who('b'), { odaiId: id, option: 0, stake: 10, reason: '自由入力' })).rejects.toThrow('理屈ふだ');
    const t = await getToday(ctx, 'a');
    expect(t.odai!.mine).toEqual({ option: 1, stake: 80, reason: 'ただの勘' });
    expect(t.odai!.participants).toBe(1);
    clock.set('2026-11-10T21:00:01+09:00');
    await expect(placeBet(ctx, who('c'), { odaiId: id, option: 0, stake: 10 })).rejects.toBeInstanceOf(GameError);
  });

  it('霧が出たらオッズを返さない', async () => {
    const { ctx, clock } = makeCtx(START);
    await tick(ctx);
    expect((await getToday(ctx, null)).odai!.odds).not.toBeNull();
    clock.set('2026-11-10T20:00:00+09:00');
    const t = await getToday(ctx, null);
    expect(t.odai!.fog).toBe(true);
    expect(t.odai!.odds).toBeNull();
    expect(t.odai!.shares).toBeNull();
  });
});

describe('締切・集計・結果', () => {
  async function playDay(n: number) {
    const { ctx, clock } = makeCtx(START);
    await tick(ctx);
    const id = (await getToday(ctx, null)).odai!.id;
    for (let i = 0; i < n; i++) await placeBet(ctx, who(`p${i}`), { odaiId: id, option: i % 3, stake: 100 });
    clock.set('2026-11-10T21:00:00+09:00');
    const r = await tick(ctx);
    return { ctx, clock, id, r };
  }

  it('21時の見回りで精算し、次のお題が受付中になる', async () => {
    const { ctx, id, r } = await playDay(12);
    expect(r.settled).toEqual([id]);
    const t = await getToday(ctx, null);
    expect(t.odai!.id).toBe(id + 1);
    expect(t.lastSettledId).toBe(id);
    const res = await getResult(ctx, id, 'p0');
    expect(res.status).toBe('settled');
    if (res.status !== 'settled' || !('humanCount' in res)) throw new Error('settled ではない');
    expect(res.humanCount).toBe(12);
    expect(res.hitCount).toBe(4);
    expect(res.mine).not.toBeNull();
    expect(res.mine!.headline).toBe('当てたのは 12人中 4人');
    expect(res.diary.length).toBeGreaterThan(0);
  });

  it('配当の合計は、山（参加者＋呼び水のうち当たり以外）と合う', async () => {
    const { ctx, id } = await playDay(9);
    const rows = await ctx.db.all<{ payout: number; stake: number; option: number }>('SELECT payout, stake, option FROM bet WHERE odai_id = ?', id);
    const o = await ctx.db.get<{ outcome: number }>('SELECT outcome FROM odai WHERE id = ?', id);
    const pool = rows.reduce((s, r) => s + r.stake, 0) + 300;
    const win = rows.filter((r) => r.option === o!.outcome).reduce((s, r) => s + r.stake, 0) + 100;
    const paid = rows.reduce((s, r) => s + r.payout, 0);
    expect(paid).toBeLessThanOrEqual(Math.floor((pool * (win - 100)) / win));
    expect(paid).toBeGreaterThan(Math.floor((pool * (win - 100)) / win) - rows.length);
  });

  it('発表後は種を公開し、ハッシュで検証できる', async () => {
    const { ctx, id } = await playDay(3);
    const v = await getVerify(ctx, id);
    expect(await verifyCommit(v.commitHash!, v.seed!, id, v.outcome!)).toBe(true);
  });

  it('発表前は検証の種を出さない', async () => {
    const { ctx } = makeCtx(START);
    await tick(ctx);
    const id = (await getToday(ctx, null)).odai!.id;
    await expect(getVerify(ctx, id)).rejects.toThrow();
  });

  it('連続的中が数えられ、参加しなかった日は途切れる', async () => {
    const { ctx, clock } = makeCtx(START);
    await tick(ctx);
    for (let day = 0; day < 3; day++) {
      const id = (await getToday(ctx, null)).odai!.id;
      const outcome = (await ctx.db.get<{ outcome: number }>('SELECT outcome FROM odai WHERE id = ?', id))!.outcome;
      await placeBet(ctx, who('ace'), { odaiId: id, option: outcome, stake: 100 });
      if (day < 2) await placeBet(ctx, who('lazy'), { odaiId: id, option: outcome, stake: 100 });
      clock.add(24 * 3600e3);
      clock.set(`2026-11-1${day}T21:00:00+09:00`);
      await tick(ctx);
    }
    const p = await ctx.db.all<{ id: string; streak: number; best_streak: number }>('SELECT id, streak, best_streak FROM player ORDER BY id');
    expect(p.find((x) => x.id === 'ace')?.streak).toBe(3);
    expect(p.find((x) => x.id === 'lazy')?.streak).toBe(0);
    expect(p.find((x) => x.id === 'lazy')?.best_streak).toBe(2);
  });

  it('同じ回線・同じ端末から別の選択肢に賭けた札は、人数に入れない', async () => {
    const { ctx, clock } = makeCtx(START);
    await tick(ctx);
    const id = (await getToday(ctx, null)).odai!.id;
    for (let i = 0; i < 10; i++) await placeBet(ctx, who(`p${i}`), { odaiId: id, option: 0, stake: 100 });
    for (let k = 0; k < 3; k++) await placeBet(ctx, who(`s${k}`, 'same-net'), { odaiId: id, option: k, stake: 100 });
    clock.set('2026-11-10T21:00:00+09:00');
    await tick(ctx);
    const res = await getResult(ctx, id, 's0');
    if (!('humanCount' in res)) throw new Error('settled ではない');
    expect(res.humanCount).toBe(10);
    const sybilRows = await ctx.db.all<{ countable: number }>("SELECT countable FROM bet WHERE player_id LIKE 's%'");
    expect(sybilRows.every((r) => r.countable === 0)).toBe(true);
    const ss = await ctx.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM season_score WHERE player_id LIKE 's%'");
    expect(ss?.n).toBe(0);
  });
});

describe('日曜特番の判定', () => {
  it('締切後は判定待ちになり、運営の判定で精算される', async () => {
    const { ctx, clock } = makeCtx('2026-11-14T22:00:00+09:00');
    await tick(ctx);
    const id = (await getToday(ctx, null)).odai!.id;
    await placeBet(ctx, who('a'), { odaiId: id, option: 2, stake: 50 });
    await placeBet(ctx, who('b'), { odaiId: id, option: 0, stake: 50 });
    clock.set('2026-11-15T21:00:00+09:00');
    const r = await tick(ctx);
    expect(r.judging).toEqual([id]);
    expect((await getResult(ctx, id, 'a')).status).toBe('judging');
    await expect(judgeSpecial(ctx, id, 2, '')).rejects.toThrow('根拠');
    await judgeSpecial(ctx, id, 2, '気象庁 東京 12:00 12.7℃');
    const res = await getResult(ctx, id, 'a');
    if (!('mine' in res)) throw new Error('settled ではない');
    expect(res.mine!.kind).toBe('atari');
    expect(res.judgeNote).toContain('12.7');
    expect((await getAdmin(ctx)).judging).toEqual([]);
  });
});

describe('順位・名札・日誌', () => {
  it('名札は組み合わせから選び、名札のある人だけ順位に載る', async () => {
    const { ctx, clock } = makeCtx(START);
    await tick(ctx);
    const id = (await getToday(ctx, null)).odai!.id;
    await placeBet(ctx, who('a'), { odaiId: id, option: 0, stake: 100 });
    await placeBet(ctx, who('b'), { odaiId: id, option: 1, stake: 100 });
    await expect(makeNameplate(ctx, 'a', 99, 0)).rejects.toThrow();
    expect(await makeNameplate(ctx, 'a', 0, 0)).toBe('三丁目のたぬき');
    clock.set('2026-11-10T21:00:00+09:00');
    await tick(ctx);
    const rank = await getRank(ctx, 'b');
    expect(rank.board.map((r) => r.name)).toEqual(['三丁目のたぬき']);
    expect(rank.me?.hasNameplate).toBe(false);
    expect(rank.me?.title).toBe('見習い予想家');
    const diary = await getDiary(ctx);
    expect(diary.days[0]?.lines.length).toBeGreaterThan(0);
  });
});

describe('仲間内ルーム', () => {
  it('部屋を作って招待し、前回の部屋の結果が見える', async () => {
    const { ctx, clock } = makeCtx(START);
    await tick(ctx);
    const code = await createRoom(ctx, 'a');
    await joinRoom(ctx, 'b', code);
    await joinRoom(ctx, 'b', code);
    const id = (await getToday(ctx, null)).odai!.id;
    await placeBet(ctx, who('a'), { odaiId: id, option: 0, stake: 100 });
    let room = await getRoom(ctx, 'a', code);
    expect(room.members.map((m) => m.betToday)).toEqual([true, false]);
    expect(room.members[0]!.last).toBeNull();
    clock.set('2026-11-10T21:00:00+09:00');
    await tick(ctx);
    room = await getRoom(ctx, 'b', code);
    expect(room.last?.id).toBe(id);
    expect(room.last?.players).toBe(1);
    expect(room.isMember).toBe(true);
    await expect(joinRoom(ctx, 'z', 'nope')).rejects.toThrow('見つかりません');
  });
});

describe('お題箱', () => {
  const good = {
    title: '月曜の正午、福岡の気温の小数点以下は？',
    options: ['0〜3', '4〜6', '7〜9'],
    judgeMethod: '気象庁のアメダス「福岡」の月曜12時の気温を見る',
    resultAt: '2026-11-16T12:10:00+09:00',
    genre: '天気',
  };

  it('名札がないと出せない。ふるいを通れば並び、落ちれば理由が返る', async () => {
    const { ctx } = makeCtx(START);
    await tick(ctx);
    await expect(submitBox(ctx, 'a', good)).rejects.toThrow('名札');
    await makeNameplate(ctx, 'a', 1, 1);
    const ok = await submitBox(ctx, 'a', good);
    expect(ok.ok).toBe(true);
    const ng = await submitBox(ctx, 'a', { ...good, title: '明日の選挙で投票率は何%になる？' });
    expect(ng.ok).toBe(false);
    const list = await listBox(ctx, null);
    expect(list.items.map((i) => i.title)).toEqual([good.title]);
  });

  it('投票は1人1票、同じ回線は1票に数え、自分のお題には入れられない', async () => {
    const { ctx } = makeCtx(START);
    await tick(ctx);
    await makeNameplate(ctx, 'a', 1, 1);
    const { id } = await submitBox(ctx, 'a', good);
    await expect(voteBox(ctx, who('a'), id)).rejects.toThrow('自分');
    await voteBox(ctx, who('b', 'home'), id);
    await voteBox(ctx, who('b', 'home'), id);
    await voteBox(ctx, who('c', 'home'), id);
    await voteBox(ctx, who('d', 'office'), id);
    const list = await listBox(ctx, 'b');
    expect(list.items[0]?.votes).toBe(2);
    expect(list.items[0]?.voted).toBe(true);
  });

  it('通報が3件で隠れる', async () => {
    const { ctx } = makeCtx(START);
    await tick(ctx);
    await makeNameplate(ctx, 'a', 1, 1);
    const { id } = await submitBox(ctx, 'a', good);
    for (const p of ['x', 'y', 'y', 'z']) await reportBox(ctx, who(p), id);
    expect((await listBox(ctx, null)).items).toEqual([]);
    expect((await getAdmin(ctx)).hidden.map((h) => h.id)).toEqual([id]);
  });

  it('採用すると、公開前の日曜特番が差し替わり、出題者の名前が出る', async () => {
    const { ctx } = makeCtx(START, { aheadDays: 7 });
    await tick(ctx);
    await makeNameplate(ctx, 'a', 2, 3);
    const { id } = await submitBox(ctx, 'a', good);
    const admin = await getAdmin(ctx);
    expect(admin.sundays[0]?.date).toBe('2026-11-15');
    const odaiId = await adoptBox(ctx, id, '2026-11-15');
    const row = await ctx.db.get<{ title: string; author_name: string }>('SELECT title, author_name FROM odai WHERE id = ?', odaiId);
    expect(row?.title).toBe(good.title);
    expect(row?.author_name).toBe('パン屋の裏の旅人');
    expect((await listBox(ctx, null)).items[0]?.status).toBe('adopted');
  });
});
