/**
 * 並びの終わりに、同じものが何回続いているか（D360。エサのすねる計算・出走前の使いどき・エサの札で同じものを使う）。
 */

/** list の終わりから数えて、x が何回続いているか。 */
export function tailRun<T>(list: readonly T[], x: T): number {
  let n = 0;
  for (let k = list.length - 1; k >= 0 && list[k] === x; k--) n++;
  return n;
}
