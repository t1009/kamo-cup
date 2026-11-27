/**
 * トーナメントの「差し」がどれだけ決まるかを測る（開発用。D100）。
 * トーナメントの出走表を作って走らせ、勝ったカモの作戦の割合、先行の数ごとの作戦別の勝率（1羽あたり）、
 * 勝ったカモが半分・3/4の地点で何番手だったか（後ろから差したか）を出す。
 * 使い方: tsx scripts/duck-sashi.ts
 */
import { newCareer, nextField, raceOptions, simulateRace, RACE_LEN, TACTICS, type Career, type Stage, type Tactic } from '../src/core/duckrace.ts';

const N = Number(process.env.N ?? 3000);
const stages: Stage[] = ['yosen', 'junkessho', 'kessho'];
const wins: Record<Tactic, number> = { oonige: 0, nige: 0, senko: 0, jizai: 0, sashi: 0, oikomi: 0 };
const runs: Record<Tactic, number> = { oonige: 0, nige: 0, senko: 0, jizai: 0, sashi: 0, oikomi: 0 };
// 先行の数ごと（0〜3以上）の、作戦ごとの勝ち・出走
const byPace: { wins: Record<Tactic, number>; runs: Record<Tactic, number> }[] = Array.from({ length: 4 }, () => ({
  wins: { oonige: 0, nige: 0, senko: 0, jizai: 0, sashi: 0, oikomi: 0 },
  runs: { oonige: 0, nige: 0, senko: 0, jizai: 0, sashi: 0, oikomi: 0 },
}));
let races = 0,
  backHalf = 0,
  backQ3 = 0,
  sashiBackWins = 0;
for (let k = 0; k < N; k++) {
  const date = new Date(Date.parse('2026-09-01T00:00:00Z') + (k % 120) * 86_400e3).toISOString().slice(0, 10);
  const key = `sa${k}`;
  const c: Career = { ...newCareer(date, key), stage: stages[k % 3]!, races: [{ stage: 'maiden', place: 1, training: 'rest', splits: [1, 1, 1] }] };
  const tac = TACTICS[k % 3]!;
  const { field, option } = nextField(c, key, 'rest', raceOptions(c, key)[0], 0, tac);
  const res = simulateRace(field, option.seed, option.course, option.weather, true);
  races++;
  const senko = field.filter((e) => e.tactic === 'senko').length;
  const pace = byPace[Math.min(3, senko)]!;
  field.forEach((e) => {
    const t = e.tactic ?? 'jizai';
    runs[t]++;
    pace.runs[t]++;
  });
  const w = res.order[0]!;
  const wt = field[w]!.tactic ?? 'jizai';
  wins[wt]++;
  pace.wins[wt]++;
  const rankAt = (frac: number) => {
    const at = res.track[res.track.findIndex((pos) => Math.max(...pos) >= RACE_LEN * frac)]!;
    return [...at].sort((a, b) => b - a).indexOf(at[w]!) + 1;
  };
  if (rankAt(0.5) >= 4) backHalf++;
  if (rankAt(0.75) >= 4) backQ3++;
  if (wt === 'sashi' && rankAt(0.5) >= 4) sashiBackWins++;
}
/** a を b で割った割合の文字（b が 0 なら -）。 */
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '-');
process.stdout.write(`トーナメント ${races}レース\n`);
process.stdout.write(`勝ったカモの作戦: 先行 ${pct(wins.senko, races)}  差し ${pct(wins.sashi, races)}  自在 ${pct(wins.jizai, races)}\n`);
process.stdout.write(`1羽あたりの勝率: 先行 ${pct(wins.senko, runs.senko)}  差し ${pct(wins.sashi, runs.sashi)}  自在 ${pct(wins.jizai, runs.jizai)}\n`);
byPace.forEach((p, s) =>
  process.stdout.write(
    `  先行が${s}${s === 3 ? '羽以上' : '羽'}: 先行 ${pct(p.wins.senko, p.runs.senko)}  差し ${pct(p.wins.sashi, p.runs.sashi)}  自在 ${pct(p.wins.jizai, p.runs.jizai)}\n`,
  ),
);
process.stdout.write(
  `勝ったカモが半分の地点で4番手以下 ${pct(backHalf, races)}  3/4の地点で4番手以下 ${pct(backQ3, races)}  うち差しで後ろから ${pct(sashiBackWins, races)}\n`,
);
