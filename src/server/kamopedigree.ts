/**
 * 3代の血統表（D142。kamo.ts から分けた。版18からの巣の卵（D396）には、血統表がない）。
 */
import type { Lineage, Parent } from '../core/duckrace.ts';
import type { GameCtx as GameContext } from './ctx.ts';

/** 3代の血統表（今週の卵の父母と、その父母の名前）。D142 */
export interface Pedigree {
  sire?: { name: string; look: number; sire?: string; dam?: string };
  dam?: { name: string; look: number; sire?: string; dam?: string };
}
/** 父母の記録をたどって血統表を作る（親の記録がないときは null。名物のカモは祖父母を載せない）。 */
export async function pedigreeOf(ctx: GameContext, lineage: Lineage | undefined): Promise<Pedigree | null> {
  if (!lineage || lineage.nest) return null;
  const nameOf = async (id: number | null): Promise<string | undefined> =>
    id === null ? undefined : (await ctx.db.get<{ name: string }>('SELECT name FROM kamo_run WHERE id = ?', id))?.name;
  const one = async (p: Parent | undefined) => {
    if (!p) return;
    // 名物のカモには、親の記録がない
    if (p.id < 0) return { name: p.name, look: p.look };
    const r = await ctx.db.get<{ sire: number | null; dam: number | null }>('SELECT sire, dam FROM kamo_run WHERE id = ?', p.id);
    const s = await nameOf(r?.sire ?? null);
    const d = await nameOf(r?.dam ?? null);
    return { name: p.name, look: p.look, ...(s ? { sire: s } : {}), ...(d ? { dam: d } : {}) };
  };
  const sire = await one(lineage.sire);
  const dam = await one(lineage.dam);
  return { ...(sire ? { sire } : {}), ...(dam ? { dam } : {}) };
}
