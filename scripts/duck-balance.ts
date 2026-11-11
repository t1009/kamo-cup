/**
 * カモのレースの釣り合いを測る（開発用）。今日の卵を何日分か取り、2,000羽ずつ現役生活を走らせて、
 * 未勝利で引退する割合・決勝に出る割合・優勝の割合・平均の戦数・1レースの長さを出す。
 * 使い方: tsx scripts/duck-balance.ts [相手の強さ maiden,yosen,junkessho,kessho]
 */
import { advance, newCareer, raceOptions, runOnce, OPPONENT_LEVEL, TICKS_PER_SEC, type Training } from '../src/core/duckrace.ts';

const arg = process.argv[2];
if (arg) {
  const [m, y, j, k] = arg.split(',').map(Number);
  Object.assign(OPPONENT_LEVEL, { maiden: m, yosen: y, junkessho: j, kessho: k });
}
const ts: Training[] = ['run', 'swim', 'fly', 'rest'];
const N = 2000;
const total = { mishori: 0, final: 0, win: 0, races: 0 };
const dates = ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17'];
for (const date of dates) {
  let mishori = 0;
  let final = 0;
  let win = 0;
  let races = 0;
  let ticks = 0;
  let recorded = 0;
  for (let i = 0; i < N; i++) {
    let c = newCareer(date, `p${i}`);
    let k = 0;
    while (c.stage !== 'retired') {
      const t = ts[(i + k++) % 4]!;
      const rec = i < 30;
      const opts = raceOptions(c, `p${i}`);
      const one = runOnce(c, `p${i}`, t, opts[(i + k) % opts.length], rec);
      const res = one.result;
      if (rec) {
        ticks += res.track.length;
        recorded++;
      }
      const me = one.me;
      const place = one.place;
      if (c.stage === 'kessho') {
        final++;
        if (place === 1) win++;
      }
      c = advance(c, { stage: c.stage, place, training: t, splits: res.splits[me]! });
    }
    if (c.endReason === 'mishori') mishori++;
    races += c.races.length;
  }
  const egg = newCareer(date, 'x').ability;
  process.stdout.write(
    `${date} 卵(陸${egg.run} 水${egg.swim} 空${egg.fly} 持久${egg.stamina} ${egg.quirk} ${egg.weather})  未勝利で引退 ${pc(mishori)}  決勝 ${pc(final)}  優勝 ${pc(win)}  平均 ${(races / N).toFixed(1)}戦  1レース ${(ticks / recorded / TICKS_PER_SEC).toFixed(1)}秒\n`,
  );
  total.mishori += mishori;
  total.final += final;
  total.win += win;
  total.races += races;
}
const all = N * dates.length;
process.stdout.write(`平均: 未勝利で引退 ${((total.mishori / all) * 100).toFixed(1)}%  決勝 ${((total.final / all) * 100).toFixed(1)}%  優勝 ${((total.win / all) * 100).toFixed(1)}%  ${(total.races / all).toFixed(1)}戦\n`);

function pc(x: number): string {
  return `${((x / N) * 100).toFixed(1)}%`.padStart(6);
}
