/**
 * 引退したときの、本物のプレイヤーの中での着と人数（D342）を残し、カードとシェアの説明文に出す。
 */
import { describe, expect, it, vi } from 'vitest';
import { browser, season, setup } from './kamo-kit.ts';

// 3人ぶん引退まで走る（ゴーストと比べるので1人数秒）
vi.setConfig({ testTimeout: 60_000 });

/** 引退の記録の返事のうち、このテストで見るところ。 */
interface RunReply {
  id: number;
  rank_place: number | null;
  rank_total: number | null;
}

describe('本物の人数での順位（D342）', () => {
  it('3人目の引退は、3人の中の着を残し、着地ページの説明文に「3人中 △位」を出す', async () => {
    const s = setup();
    const players = [
      ['203.0.113.5', 'ナラビ'],
      ['198.51.100.7', 'ツヅキ'],
      ['192.0.2.9', 'オワリ'],
    ] as const;
    const rows: RunReply[] = [];
    for (const [ip, name] of players) {
      const { run } = await season(s, browser(s.app, ip), { name });
      rows.push((await (await run()).json()) as RunReply);
    }
    // 1人目と2人目は、本物の人数が少ないので出さないが、着と人数は残す
    expect(rows[0]).toMatchObject({ rank_place: 1, rank_total: 1 });
    const third = rows[2]!;
    expect(third.rank_total).toBe(3);
    expect(third.rank_place).toBeGreaterThanOrEqual(1);
    expect(third.rank_place).toBeLessThanOrEqual(3);
    const html = await (await browser(s.app)(`/k/${third.id}`)).text();
    expect(html).toContain(`3人中 ${third.rank_place}位`);
    expect(html).not.toContain('上位');
  });
});
