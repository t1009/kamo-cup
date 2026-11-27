/**
 * 今日の決勝（みんなのカモ）が「読めば当たる」かを測る（開発用。D101）。
 * 予想のしかたごとに、1着を当てた割合を出す。レースの種は締切まで秘密なので、毎回ちがう種で走らせる。
 * - でたらめ: 6羽から1羽
 * - 記者の◎: 出走表の印の◎
 * - 成績表を読む: 近走の区間の順位から得意を読み、今日のコース（区間の長さ）・天気・ペース（先行の数）に合うカモ
 * - 本当の能力を知っている人（上限の目安）
 * 使い方: tsx scripts/duck-final-read.ts
 */
import { dailyFinal, newspaperMarks, simulateRace, type Entrant, type RaceOption, type Weather } from '../src/core/duckrace.ts';
import { formRead, pastRuns, type PastRun } from '../src/core/duckform.ts';

const N = Number(process.env.N ?? 3000);

/** ペース（先行の数）から見た、作戦の合い方。 */
function paceFit(e: Entrant, field: readonly Entrant[]): number {
  const senko = field.filter((x) => x.tactic === 'senko').length;
  if (e.tactic === 'sashi') return senko >= 3 ? 2 : senko === 2 ? 0.5 : -1;
  if (e.tactic === 'senko') return senko === 1 ? 2 : senko >= 3 ? -1.5 : 0;
  return 0;
}

/** 近走での、その天気の日の着順の平均（走っていなければ null）。 */
function weatherForm(runs: readonly PastRun[], w: Weather): number | null {
  const xs = runs.filter((p) => p.weather === w).map((p) => p.place);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

/** 成績表を読む人の見立て。近走の区間の順位・その天気の着順・ペースから、今日のレースに合う度合いを点にする。 */
function readScore(e: Entrant, runs: readonly PastRun[], o: RaceOption, field: readonly Entrant[]): number {
  const f = formRead(runs);
  let s = 0;
  for (const g of o.course.segments) {
    const r = f[g.kind];
    if (r !== null) s += (3.5 - r) * (g.len / 100);
  }
  const wf = weatherForm(runs, o.weather);
  if (wf !== null) s += (3.5 - wf) * 0.3;
  return s + paceFit(e, field) * 0.6;
}

/** 本当の能力から見た、今日のコース・天気・ペースへの合い方（当たる割合の上限の目安に使う）。 */
function trueScore(e: Entrant, o: RaceOption, field: readonly Entrant[]): number {
  return o.course.segments.reduce((s, g) => s + e.ability[g.kind] * (g.len / 100), 0) + (e.ability.weather === o.weather ? 1 : 0) + paceFit(e, field) * 0.6;
}

const hits = { random: 0, marks: 0, read: 0, oracle: 0 };
for (let k = 0; k < N; k++) {
  const date = new Date(Date.parse('2026-01-01T00:00:00Z') + k * 86_400e3).toISOString().slice(0, 10);
  const { field, option } = dailyFinal(date);
  const seed = (k * 2_654_435_761) >>> 0;
  const res = simulateRace(field, seed, option.course, option.weather);
  const win = res.order[0]!;
  const marks = newspaperMarks(field, option.seed + 7, option.course);
  const forms = field.map((e) => pastRuns(e, date));
  const argmax = (f: (i: number) => number) => field.reduce((b, _, i) => (f(i) > f(b) ? i : b), 0);
  if (k % 6 === win) hits.random++;
  if (marks.indexOf('◎') === win) hits.marks++;
  if (argmax((i) => readScore(field[i]!, forms[i]!, option, field)) === win) hits.read++;
  if (argmax((i) => trueScore(field[i]!, option, field)) === win) hits.oracle++;
}
/** 当てた回数を、走らせた日数に対する割合の文字にする。 */
const pct = (x: number) => `${((x / N) * 100).toFixed(1)}%`;
process.stdout.write(
  `今日の決勝 ${N}日  1着を当てた割合: でたらめ ${pct(hits.random)}  記者の◎ ${pct(hits.marks)}  成績表を読む ${pct(hits.read)}  本当の能力を知っている ${pct(hits.oracle)}\n`,
);
