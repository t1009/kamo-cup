/**
 * 人数の数え（管理の API）の e2e（D387 で kamo-flow.ts から分けた）。
 */
import assert from 'node:assert/strict';
import { BASE, TOKEN, say } from './kit.ts';

/** どこでやめているかの人数（D099）: 2人が卵を割り、2戦目に出て、引退し、着地ページから遊んだ。 */
export async function countsFlow(): Promise<void> {
  const rep = (await (await fetch(`${BASE}/api/admin/kamo/counts?days=30`, { headers: { authorization: `Bearer ${TOKEN}` } })).json()) as {
    counts: Record<string, number>;
    bySource: Record<string, { open: number; hatch: number }>;
  }[];
  // 来た元のしるし（D320）: ?via=itch で開いた人が卵を割った
  const itch = rep.reduce((a, d) => a + (d.bySource.via_itch?.hatch ?? 0), 0);
  assert.ok(itch >= 1, '?via=itch から来て卵を割った人が数えられていない');
  say(`来た元のしるし: itch から卵を割った ${itch} 人`);
  // 時計を何日も進めるので、日ごとの人数を足し合わせる
  const n: Record<string, number> = {};
  for (const d of rep) for (const [k, v] of Object.entries(d.counts)) n[k] = (n[k] ?? 0) + v;
  for (const k of ['open', 'touch', 'hatch', 'race1', 'race2', 'retire', 'land', 'land_play']) assert.ok((n[k] ?? 0) >= 1, `人数が数えられていない: ${k}`);
  say(`人数: ${JSON.stringify(n)}`);
}
