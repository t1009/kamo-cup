/**
 * 出走前のエサの札と、効き目の印（速・伸・気・信の矢印。D163・D158・D242）。D387 で main.ts から分けた。
 */
import {
  BASE_FOODS,
  BIG_FOOD_RULES,
  FOOD_MERIT,
  rulesOf,
  type SpecialFood,
  FOOD_LABEL,
  NEW_FOODS_V3,
  foodAvailable,
  isBaseFood,
  type Career,
  type Food,
  type Weather,
} from '../../core/duckrace.ts';
import { arrowHtml } from './arrow.ts';
import { t as tr } from './i18n.ts';

/** 効き目の並び（速＝今日の速さ・伸＝能力の伸び・気＝やる気・信＝信頼。数は矢印の数、マイナスは下がる。D163・D196）。 */
export type Fx = ['速' | '伸' | '気' | '信', number][];

/** 効き目の印（「速」「伸」と、上がる・下がるの矢印の絵。D420）。 */
export function fxHtml(fx: Fx): string {
  return fx
    .filter(([, v]) => v !== 0)
    .map(([k, v]) => `<i class="${v > 0 ? 'up' : 'down'}">${tr(k)}${arrowHtml(v)}</i>`)
    .join('');
}

/** エサの効き目（好物と分かっているなら気↑、続けすぎは気↓。とくべつなエサは一長一短。D163）。 */
export function foodFx(f: Food, loved: boolean, streak: number, rules: number): Fx {
  if (streak >= 2) return [['気', -1]];
  if (isBaseFood(f)) return loved ? [['気', 1]] : [];
  // 好物と分かっているとくべつなエサ（版5。D277）は、やる気も上がる
  const sp = specialFx(f, rules);
  return loved && !sp.some(([k]) => k === '気') ? [['気', 1], ...sp] : sp;
}

/** 木の実（版12）の「伸」の矢印の数（ぜんぶの区間が伸びるので、いちばん多い）。 */
const GROW_ALL_MARKS = 3;
/** とくべつなエサの効き目（一長一短）。 */
function specialFx(f: SpecialFood, rules: number): Fx {
  if (rules >= BIG_FOOD_RULES) {
    // 版12（D388）: ケーキは調子がとてもよくなり、氷のかけらは速くなる。木の実は、ぜんぶの区間が伸びる
    if (f === 'cake')
      return [
        ['気', 1],
        ['速', 2],
      ];
    if (f === 'okayu') return [['気', 2]];
    // 氷のかけらは、作戦しだいで速くも遅くもなるので、矢印は出さない（札の「差し・追い込みに効く」だけ）
    if (f === 'koori') return [];
    if (f === 'cider')
      return [
        ['気', 1],
        ['速', 1],
        ['伸', -1],
      ];
    if (f === 'kinomi') return [['伸', GROW_ALL_MARKS]];
  }
  const SP: Record<SpecialFood, Fx> = {
    cider: [
      ['気', 1],
      ['伸', -1],
    ],
    okayu: [['気', 1]],
    cake: [
      ['気', 1],
      ['速', 1],
    ],
    gochiso: [['速', 2]],
    protein: [
      ['伸', 2],
      ['速', -1],
    ],
    donguri: [['速', 1]],
    hachimitsu: [['速', 1]],
    koori: [['速', -1]],
    kinomi: [['伸', 1]],
  };
  return SP[f];
}

/**
 * 出走前に出すエサ（D158）: いつもの3つとサイダー、その場で出るとくべつなエサ（おかゆ・お祝いケーキ）。pt のエサは D207 で外した。
 * 版3の日（D242）は、どんぐり・木の実と、天気しだいのはちみつ湯（雨）・氷のかけら（晴れ）も（天気が合わなければ押せない札で出す）。
 */
export function foodChoices(c: Career): Food[] {
  const list: Food[] = [...BASE_FOODS, 'cider'];
  for (const f of ['okayu', 'cake'] as const) if (foodAvailable(c, f)) list.push(f);
  for (const f of NEW_FOODS_V3) if (foodAvailable(c, f, 'ame') || foodAvailable(c, f, 'hare')) list.push(f);
  return list;
}

/** エサの札（その場の条件で選べないなら押せない）。 */
export function foodChip(c: Career, f: Food, enabled: boolean, fx = '', weather?: Weather): string {
  // locked: 選べないエサ（その場の条件）。レースを選ぶ前に押せないだけのときは locked にしない
  const locked = !foodAvailable(c, f, weather);
  // とくべつなエサは、いいことを札にいつも出す（版12。D388。持ち主の「あんまりつかわないエサのメリットが見えない」）
  const merit = !isBaseFood(f) && rulesOf(c) >= BIG_FOOD_RULES ? `<span class="merit">${tr(FOOD_MERIT[f])}</span>` : '';
  const mark = fx ? `<span class="fx">${fx}</span>` : '';
  return `<button class="chip big${isBaseFood(f) ? '' : ' special'}" data-f="${f}" aria-pressed="false" ${enabled && !locked ? '' : 'disabled'}${locked ? ' data-locked="1"' : ''}>${tr(FOOD_LABEL[f])}${mark}${merit}</button>`;
}
