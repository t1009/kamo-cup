/**
 * どの札でも起きる、うれしい出来事（決まりの版31。D434。持ち主の「ワンパターンにならないように」「予告付きチャンスの頻度を下げて、予告なしでもチャンスや大化けが出るのがいい」）。
 * - told（予告のあるチャンス）: 「勝ちにいく」か「格上に挑む」の札に、選ぶ前から出る
 * - hidden（予告のないチャンス）: 札を選んだあとに分かる。どの札でも同じ見込みなので、選ぶ前に迷わせない
 * - bake（大化け）: ゴールのあとに分かる。練習した区間が何倍も伸びる
 * 「きたえる」の予告（コツの日・併せ鴨）は duckpractice.ts。どれも1日に1つだけで、悪いことは起きない。
 * 数はシミュレーションで決めた（docs/sample/d434）。duckrace.ts から読むので、ここからは読み込まない。
 */
import { SECTIONS, type Section } from './duckcourse.ts';
import type { Plan } from './duckplanrules.ts';
import { practiceGrow, type Practice } from './duckpractice.ts';
import { rulesOf, SIDE_RULES } from './duckrules.ts';
import { BAKE, roll, type Duck, type WonderMarks } from './duckwonder.ts';

/**
 * 起きる見込み: practice は「きたえる」の予告、told は「勝ちにいく」と「格上に挑む」の予告（それぞれ）、hidden と bake は選んだあと。
 * 練習する区間の能力が below をこえていたら、何も起きない（上限で切れて、伸びていないのに「ぐんと伸びた」と言うことになる。大化けは、もっと伸びるので BAKE.below）。
 * toldAfter 戦を走ってから予告が、1戦を走ってから予告のない出来事が起きる。
 */
export const LUCK = { practice: 0.05, told: 0.05, toldAfter: 2, hidden: 0.1, bake: 0.05, below: 8.5 } as const;
/** 今日の出来事。 */
export type PlanEvent = 'told' | 'hidden' | 'bake';
/** 出来事と札ごとの、伸びの倍率。 */
const GROW: Record<PlanEvent, Record<Plan, number>> = {
  told: { win: 5, drill: 1, up: 5 },
  hidden: { win: 5, drill: 5, up: 5 },
  bake: { win: 7, drill: 4, up: 7 },
};
/** 出来事と札ごとの、その日の調子（速さの割合。きたえた疲れは -0.1。版33からは、疲れの数で -0.04〜-0.16）。 */
const COND: Record<PlanEvent, Record<Plan, number>> = {
  told: { win: 0.12, drill: 0, up: 0 },
  hidden: { win: 0.12, drill: 0.18, up: 0.18 },
  bake: { win: 0.25, drill: 0.25, up: 0.25 },
};

/** 予告のあるチャンスの札（なければ null。区間が上限に近いときの確かめは planEvent）。practice は、その日の「きたえる」の予告。 */
export function luckOf(c: Duck, practice: Practice | null): 'win' | 'up' | null {
  if (rulesOf(c) < SIDE_RULES || practice || c.races.length < LUCK.toldAfter) return null;
  const x = roll('luck', c);
  if (x < LUCK.told) return 'win';
  return x < LUCK.told * 2 ? 'up' : null;
}

/** 札を選んだら、何が起きるか（c は走る前のカモ。何も起きなければ null）。1戦目と、走ったら引退する最後の1戦では起きない。 */
export function planEvent(
  c: Duck & { ability: Record<Section, number> },
  practice: Practice | null,
  race: { plan?: Plan; cup?: number; training: string },
): PlanEvent | null {
  const { plan, cup, training } = race;
  const section = SECTIONS.find((s) => s === training);
  if (rulesOf(c) < SIDE_RULES || !plan || cup !== undefined || c.races.length === 0) return null;
  if (!section || c.ability[section] > LUCK.below) return null;
  const told = luckOf(c, practice);
  if (told === plan) return 'told';
  if (!practice && !told && roll('hidden', c) < LUCK.hidden) return 'hidden';
  const practiced = plan === 'drill' && practiceGrow(practice, training) > 1;
  if (practiced || c.ability[section] > BAKE.below) return null;
  return roll('bake', c) < LUCK.bake ? 'bake' : null;
}

/** 出来事での、伸びの倍率。 */
export const eventGrow = (event: PlanEvent | null, plan: Plan | undefined): number => (event && plan ? GROW[event][plan] : 1);
/** 出来事での、その日の調子。 */
export const eventCond = (event: PlanEvent | null, plan: Plan | undefined): number => (event && plan ? COND[event][plan] : 0);
/** 記録に残す印。 */
export function eventMarks(event: PlanEvent | null): Pick<WonderMarks, 'bake' | 'lucky'> {
  if (!event) return {};
  return event === 'bake' ? { bake: true } : { lucky: event };
}
