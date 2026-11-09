import villageJson from '../content/village.json';
import stockJson from '../content/odai-stock.json';
import wordsJson from '../content/words.json';
import { openNodeDb } from '../src/server/db-node.ts';
import type { GameCtx, StockItem, Words } from '../src/server/game.ts';
import type { VillageData } from '../src/core/village.ts';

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

/** メモリ上の DB と、手で進める時計で GameCtx を作る。 */
export function makeCtx(startIso: string, over: Partial<GameCtx> = {}): { ctx: GameCtx; clock: Clock } {
  const clock = new Clock(Date.parse(startIso));
  const db = openNodeDb(':memory:', new URL('../migrations', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const ctx: GameCtx = {
    db,
    village: villageJson as unknown as VillageData,
    stock: (stockJson as { items: StockItem[] }).items,
    words: wordsJson as unknown as Words,
    now: clock.now,
    aheadDays: 3,
    minRankDays: 1,
    ...over,
  };
  return { ctx, clock };
}

export const who = (id: string, net = `net-${id}`) => ({ playerId: id, deviceId: `dev-${id}`, networkKey: net });
