/**
 * 並びの終わりに、同じもの（条件に合うもの）が何回続いているか（D360。エサのすねる計算・出走前の使いどき・エサの札・引退の続き（D377）で同じものを使う）。
 */

/** list の終わりから数えて、x が何回続いているか。 */
export function tailRun<T>(list: readonly T[], x: T): number {
  return tailRunBy(list, (y) => y === x);
}

/** list の終わりから数えて、条件に合うものが何回続いているか（引退の、4着以下・6着以下の続き。D377）。 */
export function tailRunBy<T>(list: readonly T[], ok: (x: T) => boolean): number {
  let n = 0;
  for (let k = list.length - 1; k >= 0 && ok(list[k]!); k--) n++;
  return n;
}
