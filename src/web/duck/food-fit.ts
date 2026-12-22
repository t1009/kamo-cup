/**
 * エサと調教の組み合わせの文: 調教に合うエサの1行（D333）と、エサをあげたあとの「何がよくなったか」の1行（D388）。main.ts から分けた。
 * 伸びの大きさは src/core/duckfood.ts の foodGrow（サーバーと同じ数）。
 */
import {
  BASE_FOODS,
  BIG_FOOD_RULES,
  FOOD_LABEL,
  FOOD_MERIT,
  TRAINING_LABEL,
  foodGrow,
  growPercent,
  isBaseFood,
  trainedSection,
  type BaseFood,
  type Food,
  type Training,
} from '../../core/duckrace.ts';
import { rulesFor } from '../../core/duckrules.ts';
import { enPunct, t as tr } from './i18n.ts';

/** 選んだ区間の調教に、伸びが大きくなるいつものエサ（版5から。なければ null）。date は卵の日。 */
export function fitFood(date: string, t: Training | null): BaseFood | null {
  return t ? (BASE_FOODS.find((f) => foodGrow(date, f, t) > 1) ?? null) : null;
}

/** 調教とエサの名前と伸び（文に入れる値）。 */
const pairOf = (date: string, t: Training, f: Food): { t: string; f: string; x: string } => ({
  t: tr(TRAINING_LABEL[t]),
  f: tr(FOOD_LABEL[f]),
  x: growPercent(foodGrow(date, f, t)),
});

/** 調教に合うエサの1行（合うエサがなければ空）。 */
export function foodFitLine(date: string, training: Training | null): string {
  const fit = fitFood(date, training);
  return training && fit ? enPunct(tr('{t}に合うエサ：{f}（調教の伸び {x}）', pairOf(date, training, fit))) : '';
}

/** あげたとくべつなエサの、いいことの1行（版12から。D388。いつものエサなら空）。 */
function meritLine(date: string, f: Food): string {
  return !isBaseFood(f) && rulesFor(date) >= BIG_FOOD_RULES ? `<br><span class="spark dot">＋ ${tr(FOOD_MERIT[f])}</span>` : '';
}

/** エサをあげたあとの、とくべつなエサのいいことと、調教の伸びの1行（伸びは区間の調教の日だけ）。 */
export function foodGrowLine(date: string, f: Food, training: Training | null): string {
  const merit = meritLine(date, f);
  if (!training || !trainedSection(training)) return merit;
  const rate = foodGrow(date, f, training);
  const pair = pairOf(date, training, f);
  if (rate > 1 && isBaseFood(f)) return `<br><span class="spark dot">${tr('＋ {f}と{t}がそろって、調教の伸び {x}', pair)}</span>`;
  if (rate !== 1)
    return `${merit}<br><span class="spark dot${rate < 1 ? ' down' : ''}">${tr(rate > 1 ? '＋ 調教の伸び {x}' : '－ 調教の伸び {x}', pair)}</span>`;
  const fit = fitFood(date, training);
  return merit || (fit ? `<br><span class="small muted">${tr('{t}に合うのは{f}（調教の伸び {x}）', pairOf(date, training, fit))}</span>` : '');
}
