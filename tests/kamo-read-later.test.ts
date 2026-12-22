/**
 * 読み当てを、あとからする（D387）のテスト: 日が変わったカモは、読み当てをしなくても引退の記録になり、今日の卵の親になる。読み当ては、そのあとで1回だけ答えられる。
 */
import { describe, expect, it, vi } from 'vitest';
import { quizHits } from '../src/core/duckturn.ts';
import type { TurnChoice } from '../src/core/duckturn.ts';
import type { Career } from '../src/core/duckrace.ts';
import { QUIZ, browser, setup } from './kamo-kit.ts';

vi.setConfig({ testTimeout: 60_000 });

const TURN: TurnChoice = { option: 0, training: 'run', food: 'pan' };

interface SeasonLast {
  last: { week: string; eggNo: number; name: string; turns: TurnChoice[]; runId: number | null } | null;
}

/** 1戦だけ走って、次の日の朝になったところ。 */
async function nextMorning() {
  const s = setup();
  s.clock.set('2026-12-22T10:00:00+09:00'); // 自分で引退させられる決まりの日
  const b = browser(s.app);
  const { today } = (await (await b('/api/kamo/me')).json()) as { today: string };
  expect((await b('/api/kamo/season/slot', { kind: 'free' })).status).toBe(200);
  expect((await b('/api/kamo/season/turn', { week: today, name: 'ガー子', turn: TURN })).status).toBe(200);
  const run = (quiz: unknown, extra = {}) => b('/api/kamo/run', { date: today, eggNo: 0, name: 'ガー子', turns: [TURN], quiz, ...extra });
  const last = async () => ((await (await b('/api/kamo/season')).json()) as SeasonLast).last;
  const tomorrow = () => s.clock.set(new Date(Date.parse(`${today}T07:00:00+09:00`) + 86_400e3).toISOString());
  return { s, b, today, run, last, tomorrow };
}

describe('読み当てを、あとからする（D387）', () => {
  it('その日のうちは、読み当てなしでは引退の記録にできない', async () => {
    const g = await nextMorning();
    expect((await g.run(null)).status).toBe(400);
    // 自分で引退させたカモも、その日は読み当てをしてから
    expect((await g.run(null, { retire: true })).status).toBe(400);
  });

  it('日が変わったカモは、読み当てなしで引退の記録になり、今日の卵の親になる', async () => {
    const g = await nextMorning();
    g.tomorrow();
    expect((await g.last())?.runId).toBeNull();
    const response = await g.run(null);
    expect(response.status).toBe(200);
    const { id } = (await response.json()) as { id: number };
    const parents = (await (await g.b('/api/kamo/parents')).json()) as { candidates: { id: number }[] };
    expect(parents.candidates.map((x) => x.id)).toEqual([id]);
    // 読み当てがまだなので、昨日のカモはまだ見える（記録の番号つき）
    expect((await g.last())?.runId).toBe(id);
  });

  it('あとから1回だけ答えられる。答えたら、昨日のカモは出ない。答えを変えても、はじめの答えのまま', async () => {
    const g = await nextMorning();
    g.tomorrow();
    const { id } = (await (await g.run(null)).json()) as { id: number };
    expect((await g.run({ section: 'sky' })).status).toBe(400);
    const row = (await (await g.run(QUIZ)).json()) as { id: number; read_hits: number };
    const duck = await g.s.ctx.db.get<{ duck: string }>('SELECT duck FROM kamo_run WHERE id = ?', id);
    const career = JSON.parse(duck!.duck) as Career;
    expect(row).toMatchObject({ id, read_hits: quizHits(career, QUIZ) });
    expect(await g.last()).toBeNull();
    const all = { section: 'run', weather: career.ability.weather, trait: career.ability.quirk };
    expect(((await (await g.run(all)).json()) as { read_hits: number }).read_hits).toBe(row.read_hits);
  });

  it('読み当ての前は、記録にもカードの絵にも答えを出さない。絵は、答えたあとからキャッシュさせる', async () => {
    const g = await nextMorning();
    g.tomorrow();
    const { id } = (await (await g.run(null)).json()) as { id: number };
    const card = async () => ({
      answer: ((await (await g.b(`/api/kamo/run/${String(id)}`)).json()) as { answer?: unknown }).answer,
      cache: (await g.b(`/og/k/${String(id)}.png`)).headers.get('cache-control'),
    });
    expect(await card()).toEqual({ answer: undefined, cache: 'no-store' });
    expect((await g.run(QUIZ)).status).toBe(200);
    const after = await card();
    expect(after.answer).toBeDefined();
    expect(after.cache).toMatch(/immutable/);
  });
});
