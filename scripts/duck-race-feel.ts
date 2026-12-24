/**
 * レースの手ざわりを測る（開発用）: 1着のタイム、1・2着の差、半分の地点の先頭が勝つ割合、勝ったカモが半分で4番手以下だった割合（逆転）、
 * 自分のカモが半分で4番手以下から1着になった割合。でたらめに選ぶ人と、読めた人（本当の能力を知っている）で比べる。
 * 秒は計算の秒（画面の時計は、その6倍。D389）。
 * 使い方: tsx scripts/duck-race-feel.ts
 */
import { bestSection, newCareer, raceOptions, RACE_LEN, TICKS_PER_SEC, type Career, type Food, type RaceOption } from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';
const F: Food[] = ['pan', 'sakana', 'aona'];
/** 読めた人の選び方（本当の能力を知っている）: 得意が長く、得意な区間が最後のコース。差しは先行が多いとき。 */
function pick(c: Career, opts: RaceOption[], read: boolean): number {
  if (!read) return Math.floor(Math.random() * opts.length);
  const a = c.ability;
  const best = bestSection(a);
  const score = (o: RaceOption) =>
    o.course.segments.reduce((s, g) => s + a[g.kind] * g.len, 0) / 100 +
    (o.weather === a.weather ? 1.5 : 0) +
    (o.course.segments[o.course.segments.length - 1]!.kind === best ? 1 : 0);
  return opts.indexOf(opts.reduce((x, o) => (score(o) > score(x) ? o : x)));
}
for (const read of [false, true]) {
  let races = 0,
    secSum = 0,
    gapSum = 0,
    half = 0,
    winnerBack = 0,
    playerBack = 0,
    playerBackWin = 0;
  for (let k = 0; k < 500; k++) {
    const key = `rp${k}`;
    const d = new Date(Date.parse('2026-10-01T00:00:00Z') + (k % 90) * 86_400e3).toISOString().slice(0, 10);
    let c = newCareer(d, key);
    for (let r = 0; c.stage !== 'retired'; r++) {
      const opts = raceOptions(c, key);
      const o = pick(c, opts, read);
      const t = read ? opts[o]!.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind : (['run', 'swim', 'fly', 'rest'] as const)[r % 4]!;
      const out = playTurn(c, key, { option: o, training: t, food: F[r % 3]!, ...(c.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}) }, true);
      const res = out.result;
      const win = res.order[0]!;
      races++;
      secSum += res.finish[win]! / TICKS_PER_SEC;
      gapSum += (res.finish[res.order[1]!]! - res.finish[win]!) / TICKS_PER_SEC;
      const halfT = res.track.findIndex((pos) => Math.max(...pos) >= RACE_LEN / 2);
      const at = res.track[halfT]!;
      const rankAt = (i: number) => [...at].sort((x, y) => y - x).indexOf(at[i]!) + 1;
      if (rankAt(win) === 1) half++;
      if (rankAt(win) >= 4) winnerBack++;
      if (rankAt(out.me) >= 4) {
        playerBack++;
        if (out.place === 1) playerBackWin++;
      }
      c = out.career;
    }
  }
  const pct = (x: number, n = races) => `${((x / n) * 100).toFixed(1)}%`;
  process.stdout.write(
    `${read ? '読めた人' : 'でたらめ'}: レース ${races}  1着のタイム平均 ${(secSum / races).toFixed(1)}秒  1・2着の差 ${(gapSum / races).toFixed(2)}秒  半分の先頭が勝つ ${pct(half)}  勝ったカモが半分で4番手以下 ${pct(winnerBack)}  自分が半分で4番手以下→1着 ${playerBackWin}/${playerBack}（${pct(playerBackWin, playerBack)}）\n`,
  );
}
