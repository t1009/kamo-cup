/**
 * 20戦目で G1 を勝ったカモが、サーバーでも21戦目の KAMO CUP を走れること（決まりの版30。D432）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { planCards, planChoices } from '../src/core/duckplan.ts';
import { hasKamoCupTicket, newCareer, type Career } from '../src/core/duckrace.ts';
import { LAST_CUP_RULES, rulesFrom } from '../src/core/duckrules.ts';
import { playTurn, type TurnChoice } from '../src/core/duckturn.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { QUIZ, setup } from './kamo-kit.ts';

const DAY = rulesFrom(LAST_CUP_RULES);
/** この日の卵を順番にきたえて G1 に挑むと、20戦目ではじめて G1 を勝つ端末。レースの決まりを変えて外れたら、番号を1から順に nextTurn で走らせて探し直す（100羽に1羽ほど）。 */
const PLAYER = 'c'.padStart(32, '0');

/** 区間を順番にきたえ、G1 に出られたら挑む選び方の、次の1戦。 */
function nextTurn(c: Career, key: string): TurnChoice {
  const cup = hasKamoCupTicket(c);
  const count = c.races.length;
  const cards = planChoices(c, planCards(c, key, cup));
  const drills = cards.filter((x) => x.plan === 'drill');
  const drill = drills[count % Math.max(1, drills.length)];
  const g1 = cards.find((x) => x.race.grade === 'kessho');
  const card = (cup || count === 0 ? undefined : (g1 ?? drill)) ?? cards[0]!;
  return { plan: card.plan, option: card.option, training: card.training, food: card.food, ...(count > 0 ? { tactic: 'jizai' } : {}) };
}

describe('20戦目で G1 を勝ったカモの、21戦目（サーバー）', () => {
  it('まだ引退していないと答え、KAMO CUP を受け付け、走ったら引退にして記録に残す', async () => {
    const s = setup();
    s.clock.set(`${DAY}T10:00:00+09:00`);
    const headers = { 'content-type': 'application/json', cookie: `kc_pid=${PLAYER}` };
    const get = async (): Promise<{ finished: boolean }> => (await (await s.app.request('/api/kamo/season', { headers })).json()) as { finished: boolean };
    const post = async (path: string, body: unknown): Promise<number> =>
      (await s.app.request(path, { method: 'POST', headers, body: JSON.stringify(body) })).status;
    const key = await kamoKey('salt', PLAYER);
    let c: Career = { ...newCareer(DAY, key), name: 'だんご' };
    const turns: TurnChoice[] = [];
    /** 1戦を、手元とサーバーの両方で走らせる。 */
    const race = async (): Promise<void> => {
      const turn = nextTurn(c, key);
      expect(await post('/api/kamo/season/slot', { kind: 'free' })).toBe(200);
      expect(await post('/api/kamo/season/turn', { week: DAY, name: c.name, turn })).toBe(200);
      turns.push(turn);
      c = playTurn(c, key, turn).career;
    };
    for (let k = 0; k < 20; k++) await race();
    expect(c.races.at(-1), '20戦目の G1 の1着が外れた（PLAYER を探し直す）').toMatchObject({ stage: 'kessho', place: 1 });
    expect((await get()).finished).toBe(false);
    await race();
    expect(c.races.at(-1)!.cup).toBe(0);
    expect(c.stage).toBe('retired');
    expect((await get()).finished).toBe(true);
    expect(await post('/api/kamo/run', { date: DAY, eggNo: 0, name: c.name, turns, quiz: QUIZ })).toBe(200);
    const saved = await s.ctx.db.get<{ strip: string }>('SELECT strip FROM kamo_run WHERE player_id = ?', PLAYER);
    const strip = JSON.parse(saved!.strip) as { cup?: number }[];
    expect([strip.length, strip.at(-1)!.cup]).toEqual([21, 0]);
  });
});
