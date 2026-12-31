/**
 * 疲れ（決まりの版33。D447。持ち主の「疲れがたまるようにもしてほしいし、疲れがなくなるようにもしてほしい」「格上に挑んでも、ちょっとは疲労が抜けるように」）。
 * きたえるとたまり、勝ちにいくと全部、格上に挑むと少し抜ける。疲れているほど、どのレースでも遅い。伸びる量は変えない（伸びを減らすと、いつもの押し方が決まってしまった。D433）。
 * これまでに選んだ札だけで決まるので、新しく覚えておくものはない。数はシミュレーションで決めた。
 */
import { planCond, type Plan } from './duckplanrules.ts';
import { rulesOf, TIRED_RULES } from './duckrules.ts';

/** 疲れの、いちばん多い数。 */
export const TIRED_MAX = 4;
/** きたえるとたまる数と、格上に挑むと抜ける数（勝ちにいくと、全部抜ける）。 */
const DRILL_ADDS = 2;
const UP_RESTS = 1;
/** きたえる日の調子（速さの割合。元気なとき）と、疲れ1つごとに下がる分。前の決まりの「きたえる」は、いつも -0.1。 */
const DRILL_COND = -0.04;
const DRILL_SLOWER = 0.03;
/** ほかの札の日に、疲れ1つごとに下がる調子（速さの割合）。 */
const RUN_SLOWER = 0.02;

/** 疲れを数えるのに見る、1戦の記録。あとの3つは、練習がうまくいった印。 */
interface Ran {
  plan?: Plan;
  bake?: true;
  practice?: string;
  lucky?: string;
}

/** 練習がうまくいった日か。 */
const isLucky = ({ bake, practice, lucky }: Ran): boolean => bake !== undefined || practice !== undefined || lucky !== undefined;

/** 疲れ before のカモが、その札で1戦を走ったあとの疲れ。練習がうまくいった日（lucky）は、たまらない。 */
function tiredNext(before: number, plan: Plan | undefined, lucky: boolean): number {
  if (plan === 'win') return 0;
  if (plan === 'up') return Math.max(0, before - UP_RESTS);
  return plan === 'drill' && !lucky ? Math.min(TIRED_MAX, before + DRILL_ADDS) : before;
}

/** いまの疲れ（0〜4。版32までは、いつも 0）。 */
export function tiredNow(c: { date: string; races: readonly Ran[] }): number {
  if (rulesOf(c) < TIRED_RULES) return 0;
  let level = 0;
  for (const race of c.races) level = tiredNext(level, race.plan, isLucky(race));
  return level;
}

/** 疲れの段（元気・疲れぎみ・くたくた）の、1段の幅。 */
const STEP_WIDTH = 2;
/** 疲れの段: 0 は元気・1 は疲れぎみ・2 はくたくた。 */
export const tiredStep = (level: number): number => Math.ceil(level / STEP_WIDTH);
/** くたくたか（絵の足どりが重くなる）。 */
export const isWorn = (level: number): boolean => tiredStep(level) >= 2;

/** その札で走る日の、疲れの分の調子（版32までは、「きたえる」の日だけ、いつも同じ）。 */
export function tiredCond(c: { date: string; races: readonly Ran[] }, plan: Plan | undefined): number {
  if (rulesOf(c) < TIRED_RULES) return planCond(plan);
  if (!plan) return 0;
  const tired = tiredNow(c);
  return plan === 'drill' ? DRILL_COND - DRILL_SLOWER * tired : 0 - RUN_SLOWER * tired;
}

/** 走った1戦の、疲れのせいで遅かった分（着順のわけに使う）。練習がうまくいった日は、疲れていないので、前から残っていた分だけ。 */
export function tiredCause(c: { date: string; races: readonly Ran[] }, last: Ran | undefined): number {
  const fine = rulesOf(c) >= TIRED_RULES && last?.plan === 'drill' && isLucky(last);
  return fine ? 0 - RUN_SLOWER * tiredNow(c) : tiredCond(c, last?.plan);
}

/** 走ったあとの記録 last から、その1戦のあいだ絵に出した疲れ（c は走る前のカモ。大化けは、ゴールのあとまで分からないので、足さないで見せる）。 */
export const tiredRan = (c: { date: string; races: readonly Ran[] }, last: Ran | undefined): number =>
  tiredToday(c, last?.plan, last?.practice !== undefined || last?.lucky !== undefined);
/** 結果の絵に出す疲れ（大化けも、もう分かっている）。 */
export const tiredEnd = (c: { date: string; races: readonly Ran[] }, last: Ran | undefined): number =>
  tiredToday(c, last?.plan, last !== undefined && isLucky(last));

/** その1戦のあいだ、絵に出す疲れ: きたえる日は、今日たまる分も入れる。ほかの札の日は、走りおわるまで抜けない。lucky は、走る前に、練習がうまくいったと分かっている日か。 */
export function tiredToday(c: { date: string; races: readonly Ran[] }, plan: Plan | undefined, lucky: boolean): number {
  if (rulesOf(c) < TIRED_RULES) return 0;
  const before = tiredNow(c);
  return plan === 'drill' ? tiredNext(before, plan, lucky) : before;
}
