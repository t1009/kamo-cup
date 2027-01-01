/**
 * 実況の行を、読める間をあけて置く（D460 の2周目）。画面に出すときだけ使う。
 * 前は、行をぜんぶ流して、近すぎるときは画面のほうで待たせていた。待っているあいだに順位が変わり、もうすんだ追い抜きを、あとから順に言っていた。
 * 近い行どうしは大事なほうだけを残すので、残った行は、起きたその時に出る。
 */

/** 1行を読むのに要る間（tick。画面で、およそ1.2秒）。 */
export const SLOT = 9;

/** 大事な行から順に置き、もう置いた行に近い行は捨てる。大事さが同じなら、先に起きたほうを残す。返すのは時刻の順。 */
export function spread<T extends { tick: number }>(lines: readonly T[], worth: (line: T) => number): T[] {
  const placed: T[] = [];
  for (const line of lines.toSorted((a, b) => worth(b) - worth(a) || a.tick - b.tick)) {
    if (placed.every((other) => Math.abs(other.tick - line.tick) >= SLOT)) placed.push(line);
  }
  return placed.toSorted((a, b) => a.tick - b.tick);
}
