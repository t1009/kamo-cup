import templatesJson from '../content/templates.json';
import wordsJson from '../content/words.json';
import { openNodeDb } from '../src/server/db-node.ts';
import { createOdai, getToday, makeNameplate, type GameCtx, type Words } from '../src/server/game.ts';
import type { Template } from '../src/core/templates.ts';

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

export const TEMPLATES = (templatesJson as unknown as { templates: Template[] }).templates;
export const WORDS = wordsJson as unknown as Words;

/** メモリ上の DB と、手で進める時計で GameCtx を作る。 */
export function makeCtx(startIso: string, over: Partial<GameCtx> = {}): { ctx: GameCtx; clock: Clock } {
  const clock = new Clock(Date.parse(startIso));
  const db = openNodeDb(':memory:', new URL('../migrations', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const ctx: GameCtx = { db, templates: TEMPLATES, words: WORDS, now: clock.now, aheadDays: 2, minRankDays: 1, ...over };
  return { ctx, clock };
}

export const who = (id: string, net = `net-${id}`) => ({ playerId: id, deviceId: `dev-${id}`, networkKey: net });

/**
 * 11月12日（木）の「ヒーローインタビューの第一声」を予約する。公開 11/11 21:00、締切 11/12 18:00。
 * @returns お題の番号
 */
export async function scheduleHero(ctx: GameCtx, date = '2026-11-12', close = '2026-11-12T18:00:00+09:00'): Promise<number> {
  return createOdai(ctx, { date, templateId: 'hero-first', values: { match: '日本シリーズ第3戦' }, closeAt: new Date(Date.parse(close)).toISOString(), eventLabel: '18:00 試合開始' });
}

/** 受付中のお題の番号（いちばん早く締め切るもの）。 */
export async function openId(ctx: GameCtx): Promise<number> {
  const t = await getToday(ctx, null);
  const o = t.open[0];
  if (!o) throw new Error('受付中のお題がない');
  return o.id;
}

/** 名札を作る（報告やお題箱に必要）。 */
export async function plate(ctx: GameCtx, id: string, i = 0): Promise<void> {
  await makeNameplate(ctx, id, i % 10, (i * 3) % 10);
}
