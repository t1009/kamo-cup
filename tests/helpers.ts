/** テストの共通部品（メモリ上の DB と、手で進める時計）。 */
import wordsJson from '../content/words.json';
import { openNodeDb } from '../src/server/db-node.ts';
import type { GameCtx, Words } from '../src/server/ctx.ts';

/** テスト用の時計（手で進める）。 */
export class Clock {
  constructor(public t: number) {}
  now = () => this.t;
  set(iso: string) {
    this.t = Date.parse(iso);
  }
  add(ms: number) {
    this.t += ms;
  }
}

export const WORDS = wordsJson as unknown as Words;

/** テストのブラウザが受け取った答え（状態と、読んだ JSON）。 */
export interface Reply<T> {
  status: number;
  json: T;
}

/** メモリ上の DB と、手で進める時計で GameCtx を作る。 */
export function makeCtx(startIso: string, over: Partial<GameCtx> = {}): { ctx: GameCtx; clock: Clock } {
  const clock = new Clock(Date.parse(startIso));
  const db = openNodeDb(':memory:', new URL('../migrations', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const ctx: GameCtx = { db, words: WORDS, now: clock.now, ...over };
  return { ctx, clock };
}
