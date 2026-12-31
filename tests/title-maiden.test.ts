/** 実績「未勝利脱出」（D454）。格上挑戦で L を走っただけの、0勝のカモには出さない（引退カードの「未勝利のまま引退」と食いちがう）。 */
import { describe, expect, it } from 'vitest';
import { titleStats } from '../src/server/kamotitles.ts';
import { makeCtx as makeContext } from './helpers.ts';

/** 着順の帯 strip で引退したカモが1羽いる人の、「未勝利脱出」の数。 */
async function reached(strip: { stage: string; place: number }[]): Promise<number> {
  const { ctx: context } = makeContext('2027-01-02T10:00:00+09:00');
  await context.db.run(
    `INSERT INTO kamo_run (player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at)
     VALUES ('p1', 'n', '2027-01-02', 0, 'ガー子', 1, 0, '', 'mishori', ?, 0, 0, 0, '[]', '2027-01-02T01:00:00Z')`,
    JSON.stringify(strip),
  );
  return (await titleStats(context, 'p1')).reachedL;
}

describe('実績「未勝利脱出」', () => {
  it('格上の L を走っても、勝っていなければ数えない', async () => {
    expect(
      await reached([
        { stage: 'maiden', place: 3 },
        { stage: 'yosen', place: 5 },
        { stage: 'maiden', place: 4 },
      ]),
    ).toBe(0);
  });
  it('1勝すれば数える', async () => {
    expect(
      await reached([
        { stage: 'maiden', place: 1 },
        { stage: 'yosen', place: 5 },
      ]),
    ).toBe(1);
  });
});
