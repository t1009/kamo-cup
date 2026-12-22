/**
 * 出走前のエサと調教の札の「使いどき」と、選んだときの効き目の1行（D360）。見立ては src/core/duckpreptip.ts が決め、ここは文と札の印だけ。
 * 持ち主の「使い時に感じて、書いてあげるといい。効果を教えてあげるべき」。
 */
import {
  foodTip,
  shownFoods,
  sectionMeters,
  trainAdvice,
  type ReadState,
  trainTip,
  type AdviceWhy,
  type FoodTip,
  type FoodWhy,
  type TipContext,
  type TrainWhy,
} from '../../core/duckpreptip.ts';
import {
  FOOD_LABEL,
  FOOD_LIKE_RULES,
  FOOD_SECTION,
  isBaseFood,
  KIOKURE_CURE_PLACE,
  type Motivation,
  type RaceOption,
  SECTION_LABEL,
  SECTIONS,
  foodNote,
  growIn,
  growPercent,
  TRAINING_LABEL,
  type Food,
  type Section,
  type Training,
} from '../../core/duckrace.ts';
import { enPunct, t as tr } from './i18n.ts';

/** エサの見立ての理由の文（{p} はすねる見こみの何割）。 */
export const FOOD_WHY: Record<FoodWhy, string> = {
  dislike: 'きらいなエサ。食べると、やる気が下がる',
  sulk: '同じエサが続いている。{p}割ですねて、やる気が下がる',
  love: '好物。やる気が1段上がる',
  okayu: 'やる気が下がっている。おかゆで1段もどす',
  okayuFull: 'やる気が下がっている。おかゆで、ふつうまで戻る',
  cake: '勝ったあと。やる気と調子が上がる',
  rainy: '雨のレース。体があたたまって、雨に強くなる',
  sunny: '晴れのレース。差し・追い込みで行くなら、よく決まる',
  graded: '強い相手がそろう重賞。最後の区間でばてない',
  restGrow: 'ひと休みの日でも、木の実なら、ぜんぶの区間が伸びる',
  ciderLift: '好物がまだ分からないので、やる気を上げるならサイダー',
  ciderBridge: '好物が続いて、すねそう。つなぎにサイダーで、やる気を上げる',
  growNow: 'やる気は絶好調で、もう上がらない。いまは伸ばすときに',
  batekuse: 'ばてぐせに：木の実で走りこむと、直るかも',
  kiokure: '気おくれに：どんぐりで{n}着までに入ると、直るかも',
  amegirai: '雨ぎらいに：雨の日のはちみつ湯で、直るかも',
  yosomi: 'よそ見ぐせに：ひと休みの日の氷のかけらで、直るかも',
  match: '調教とそろって、伸びが{x}',
};

/** 調教の見立ての理由の文（{s} は区間・{len} は長さ m）。 */
export const TRAIN_WHY: Record<TrainWhy, string> = {
  repeat: '前と同じ調教。あきて、やる気が1段下がる',
  rest: '今日のレースの調子が上がり、やる気も1段上がる。能力は伸びない',
  fureai: '信頼が上がり、読みメモが増える。今日の速さと伸びはない',
  deokure: '出遅れぐせに：ふれあうと、人に慣れて直る。信頼も上がる',
  long: '{s}がいちばん長い（{len}m）。今日のレースでいちばん効き、{s}が少し伸びる',
  some: '{s}は{len}m。今日のレースで少し効き、{s}が少し伸びる',
  none: '今日のコースに{s}はない。今日の速さは変わらず、{s}が少し伸びるだけ',
};

/** いつものエサと調教がそろったときの伸び（「60%UP」）。 */
const matchPercent = (rules: number): string => growPercent(growIn(rules, 'aona', 'run'));

/** エサの見立ての理由の1行（理由がなければ空）。 */
function foodWhyText(tip: FoodTip, rules: number): string {
  return tip.why ? tr(FOOD_WHY[tip.why], { p: tip.tenths ?? 0, x: matchPercent(rules), n: KIOKURE_CURE_PLACE }) : '';
}

/** エサそのものの効き目（とくべつなエサは一長一短の説明。いつものエサは、好物とそろう調教。そろう調教の伸びは版5から）。 */
function foodEffect(f: Food, rules: number): string {
  if (!isBaseFood(f)) return tr(foodNote(f, rules), { x: growPercent(growIn(rules, f, 'run')) });
  if (rules < FOOD_LIKE_RULES) return tr('好物なら、やる気が上がる');
  const t: Training = FOOD_SECTION[f];
  return tr('好物ならやる気が上がる。{t}といっしょだと、伸びが{x}', { t: tr(TRAINING_LABEL[t]), x: matchPercent(rules) });
}

/** 見立ての色（やめたほうがよい・使いどき・どちらでもない）。 */
function tone(tip: { warn: boolean; use?: boolean }): string {
  if (tip.warn) return 'warn';
  return tip.use ? 'use' : '';
}

/** 選んだエサの1行（見立ての理由と、効き目）。 */
function foodTipHtml(f: Food, tip: FoodTip, rules: number): string {
  const why = foodWhyText(tip, rules);
  const whyLine = why ? `<span class="${tone(tip)}">${why}</span><br>` : '';
  return `<b class="${tip.warn ? 'warn' : 'use'}">${tr(FOOD_LABEL[f])}</b>${tr('：')}${whyLine}<span class="muted">${foodEffect(f, rules)}</span>`;
}

/** まだ選んでいないときの1行（使いどきのとくべつなエサと、その理由。好物は札の印で分かるので出さない）。 */
function foodUseHtml(tips: readonly [Food, FoodTip][], rules: number): string {
  const use = tips.filter(([, tip]) => tip.use && tip.why !== 'love');
  return use.map(([f, tip]) => `<b class="use">${tr('使いどき')}</b> ${tr(FOOD_LABEL[f])}${tr('：')}${foodWhyText(tip, rules)}`).join('<br>');
}

/** エサの札の印の文（きらい・すねる〇割・好物・使いどき。なければ空）。 */
function foodTag(tip: FoodTip, loved: boolean): string {
  if (tip.why === 'dislike') return tr('きらい');
  if (tip.why === 'sulk') return `${tr('すねる')}${String(tip.tenths ?? 0)}${tr('割')}`;
  if (loved) return tr('好物');
  return tip.use ? tr('使いどき') : '';
}

/** エサの札の印（きらい・すねる〇割・好物・使いどき）。 */
function markFoodChip(b: HTMLElement, tip: FoodTip, loved: boolean): void {
  const tag = foodTag(tip, loved);
  if (tag) b.dataset.tag = tag;
  else delete b.dataset.tag;
  b.classList.toggle('risk', tip.warn);
  b.classList.toggle('rec', tip.use);
}

/** 区間の調教か（ひと休み・ふれあうでない）。 */
const isSection = (t: Training): t is Section => (SECTIONS as readonly string[]).includes(t);

/** 選んだ調教の1行。 */
function trainTipHtml(t: Training, context: TipContext, last: Training | null): string {
  const tip = trainTip(t, last, context.option, context.kuse);
  if (!tip.why) return '';
  const s = isSection(t) ? tr(SECTION_LABEL[t]) : '';
  const why = tr(TRAIN_WHY[tip.why], { s, len: tip.len ?? 0 });
  return `<b class="${tip.warn ? 'warn' : 'use'}">${tr(TRAINING_LABEL[t])}</b>${tr('：')}<span class="${tone(tip)}">${why}</span>`;
}

/**
 * いま使うエサの札だけを出す（D388）。「ほかのエサも見る」（data-food-more）を押したあとは、選べるものを全部。天気で押せない札は、いつも出さない。
 */
function showFoods(root: ParentNode, context: TipContext, pressed: string | undefined): ReadonlySet<Food> {
  const chips = [...root.querySelectorAll<HTMLElement>('[data-f]')];
  const usable = chips.filter((b) => b.dataset.locked !== '1').map((b) => b.dataset.f as Food);
  const more = root.querySelector<HTMLElement>('[data-food-more]');
  const shown = more?.dataset.open === '1' ? new Set(usable) : shownFoods(usable, context);
  for (const b of chips) b.hidden = !shown.has(b.dataset.f as Food) && b.dataset.f !== pressed;
  // 決めたあと（ほかの札が押せなくなった）は隠す。札を押して説明を読んでいるあいだは、まだ開ける
  const decided = pressed !== undefined && chips.some((b) => b.dataset.f !== pressed && b.dataset.locked !== '1' && b.hasAttribute('disabled'));
  if (more) more.hidden = decided || shown.size === usable.length;
  return shown;
}

/**
 * エサの札（data-f）すべてに印をつけ、エサと調教の1行（data-food-tip・data-train-tip）を書き直す（D360）。
 * 押している札があればその札の理由と効き目、なければ使いどきのとくべつなエサ。レースや調教が変わるたびに呼ぶ（押したあとに変わっても古い文が残らない）。
 * 天気で押せない札（data-locked）は見立てない。
 */
export function refreshTips(root: ParentNode, context: TipContext, last: Training | null): void {
  const tips = [...root.querySelectorAll<HTMLElement>('[data-f]')].map((b): [Food, FoodTip] => {
    const f = b.dataset.f as Food;
    const tip: FoodTip = b.dataset.locked === '1' ? { use: false, warn: false, why: null } : foodTip(f, context);
    markFoodChip(b, tip, context.loved.has(f));
    return [f, tip];
  });
  const pressed = root.querySelector<HTMLElement>('[data-f][aria-pressed="true"]')?.dataset.f;
  const shown = showFoods(root, context, pressed);
  const picked = tips.find(([f]) => f === pressed);
  const foodLine = root.querySelector('[data-food-tip]');
  if (foodLine)
    foodLine.innerHTML = enPunct(
      picked
        ? foodTipHtml(picked[0], picked[1], context.rules)
        : foodUseHtml(
            tips.filter(([f]) => shown.has(f)),
            context.rules,
          ),
    );
  const t = root.querySelector<HTMLElement>('[data-t][aria-pressed="true"]')?.dataset.t as Training | undefined;
  const trainLine = root.querySelector('[data-train-tip]');
  if (trainLine) trainLine.innerHTML = enPunct(t ? trainTipHtml(t, context, last) : '');
}

/** 調教のおすすめの理由の文（D362。{t} は調教・{s} は区間・{len} は長さ m・{ties} は同じ長さで並ぶ区間）。 */
export const ADVICE_WHY: Record<AdviceWhy, string> = {
  long: '{t}（{s}がいちばん長い {len}m。今日のレースでいちばん効く）',
  even: '{t}（いちばん長い区間が同じ長さで並ぶ（{ties}）。どれを選んでも今日の効き目は同じ）',
  repeatRest: 'ひと休み（いちばん長い{s}の{t}は前と同じで、あきる。やる気がふつうなので、休ませてやる気を上げる）',
  repeatKeep: '{t}（前と同じだが、やる気が好調以上なので、あきても続けてよい）',
  low: 'ひと休み（やる気が下がっている。休ませて、調子とやる気を上げる）',
  trust: 'ふれあう（信頼が1になると、読みメモに区間の得意・苦手と、レースの「合いそう」が出る。今日の速さと伸びはないので、軽いレースのうちに）',
};

/** 調教を選ぶ前の「おすすめ」の1行（D362。おまかせも同じものを選ぶ）。 */
export function trainAdviceHtml(option: RaceOption, last: Training | null, motivation: Motivation, read?: ReadState): string {
  const a = trainAdvice(option, last, motivation, read);
  // 前と同じでひと休みをすすめるときは、前の調教（いちばん長い区間）のことを書く
  const about = a.why === 'repeatRest' && last ? last : a.pick;
  const s = isSection(about) ? tr(SECTION_LABEL[about]) : '';
  const ties = (a.ties ?? []).map((k) => tr(SECTION_LABEL[k])).join(tr('・'));
  return `<b>${tr('おすすめ')}</b> ${tr(ADVICE_WHY[a.why], { t: tr(TRAINING_LABEL[about]), s, len: sectionMeters(option, about), ties })}`;
}
