/**
 * 出走前の3枚の札（決まりの版19。D397。決まりは src/core/duckplan.ts）の見せ方。
 * 選ぶ前に、勝ちやすさ（目盛り1本。D451）・勝ったら何がもらえるか・どの区間が伸びるか・負けたらどうなるかを、札に1行ずつ出す。
 */
import type { CardGain, PlanCard } from '../../core/duckplan.ts';
import type { Plan } from '../../core/duckplanrules.ts';
import { AIM_RULES } from '../../core/duckrules.ts';
import type { Practice } from '../../core/duckpractice.ts';
import { staminaAfter } from '../../core/duckstamina.ts';
import { WIN_BARS } from '../../core/duckwinrate.ts';
import { SECTION_LABEL, TACTIC_LABEL, isFront, rulesOf, type Career, type Entrant, type Section, type Tactic } from '../../core/duckrace.ts';
import { esc, px } from '../ui.ts';
import { aimButtonsHtml, chanceAt, goalStripHtml, growLevel, growMeter, type Goal } from './goal-view.ts';
import { starsHtml } from './nest-view.ts';
import type { Mate } from './mate.ts';
import { tiredNote } from './tired-view.ts';
import { t as tr } from './i18n.ts';

/** 札の名前。 */
const PLAN_NAME: Record<Plan, string> = { win: '勝ちにいく', drill: 'きたえる', up: '格上に挑む' };
/** 札の名前。G1 の札は、格上でも、もう出られるカモでも「G1 に挑む」（D410）。挑めるのがあと1回なら「最後の G1」（D455）。 */
function planName({ plan, race }: PlanCard, tries: number | null): string {
  if (plan !== 'up' || race.grade !== 'kessho') return tr(PLAN_NAME[plan]);
  return tries === 1 ? tr('最後の G1') : tr('G1 に挑む');
}
/** 札の絵（assets/sprites/）。 */
const PLAN_ICON: Record<Plan, string> = { win: 'star', drill: 'tanren', up: 'trophy' };
/** 札の絵の倍率。 */
const ICON_SCALE = 3;
/** 札1枚に出す、main.ts が作る部品。 */
export interface CardParts {
  card: PlanCard;
  gain: CardGain;
  /** 「勝ちやすさ」の目盛り（1〜5。duckwinrate.ts。札が1枚だけの日は、なし）。 */
  bars?: number | null;
  /** この札で抜けると言う、いまの疲れの数（0〜4。走ったら引退する1戦では 0。D447）。 */
  fatigue?: number;
  /** 格の札（HTML）と、コースの帯・長さ・天気（HTML）。レースの名前は、札を選んだあとに、上の帯に出す（D440）。 */
  head: string;
  course: string;
  /** 予告のあるチャンスの日か（「勝ちにいく」と「格上に挑む」。版31。D434）。 */
  told?: boolean;
  /** 今日の強敵の1行（HTML。G1 の札だけ。D399）。 */
  favorite: string;
  /** 「〇着以下なら引退」（HTML。引退にならないか、どの札も同じで上の絵に出すなら空）。 */
  risk: string;
}

/** 勝ったときのごほうびの1行（日本語の文字。何もなければ空）。 */
export function gainText({ card, gain }: Pick<CardParts, 'card' | 'gain'>): string {
  if (gain.prize !== null) return tr('勝つと優勝！ 賞金 {n} pt', { n: gain.prize.toLocaleString() });
  if (gain.run !== null) return tr('勝つと G1 {n}連勝！', { n: gain.run });
  if (gain.ticket !== null) return tr('勝つと {cup} の出走権', { cup: gain.ticket });
  if (gain.to === 'kessho') return gain.within === 2 ? tr('2着までに入ると、G1 へ') : tr('勝つと、すぐ G1 へ');
  if (gain.to === 'junkessho') return card.race.grade === 'yosen' ? tr('勝つと L をとばして重賞へ') : tr('勝つと重賞へ');
  if (gain.to === 'yosen') return tr('勝つと、次のクラス L へ');
  return gain.left === null ? tr('勝つと賞金') : tr('勝つと、G1 まで あと{n}', { n: gain.left });
}

/**
 * 「〇着以下なら引退」（HTML）を、上の絵に1回だけ出す分（warn）と、札に残す分（own）に分ける（D441）。
 * どの札にも予告があるとき、半分より多い札で同じ文を上に出し、それとちがう札（20戦目の「G1 に挑む」）にだけ残す。
 */
export function splitRisks(risks: readonly string[]): { warn: string; own: string[] } {
  const usual = risks.find((x) => risks.filter((y) => y === x).length > risks.length / 2);
  const warn = usual !== undefined && risks.every(Boolean) ? usual : '';
  return { warn, own: risks.map((x) => (x === warn ? '' : x)) };
}

/** 予告のあるチャンスの日の、伸びのメーターの段（「きたえる」のチャンスと同じ。倍率は5倍でも、もう得意な区間は伸びにくいので、実際に伸びる量は「きたえる」のふつうの日（2段）とチャンスの日（4段）のあいだの上のほう。D434）。 */
const TOLD_LEVEL = 4;
/** 伸びる区間。「勝ちにいく」と「格上に挑む」は、いつも同じ伸びなので、棒を出さずに文で言う（勝ちやすさの目盛りとまぎれた。D454）。 */
function growHtml({ card, told = false }: CardParts, chance: boolean): string {
  // 「きたえる」がここに来るのは、版24までの卵だけ（版25からは、区間のボタンに出す）
  const level = told ? TOLD_LEVEL : growLevel(card.plan, chance, AIM_RULES - 1);
  const text = tr(told ? '{s}が大きく伸びる' : '{s}が伸びる', { s: tr(SECTION_LABEL[card.training]) });
  if (card.plan !== 'drill') return `<span class="pc-grow" data-grow="${String(level)}">${text}</span>`;
  return `<span class="pc-grow" data-grow="${String(level)}"><b class="dot">＋${tr(SECTION_LABEL[card.training])}</b>${growMeter(level, 2)}</span>`;
}

/** 「勝ちやすさ」の目盛り（5つ。D451）。 */
function barsHtml(bars: number): string {
  const pips = Array.from({ length: WIN_BARS }, (_, k) => `<i${k < bars ? ' class="on"' : ''}></i>`).join('');
  const label = tr('勝ちやすさ {n}/{max}', { n: bars, max: WIN_BARS });
  return `<span class="pc-win" role="img" aria-label="${label}" data-win-bars="${String(bars)}"><span class="small">${tr('勝ちやすさ')}</span><span class="pc-bars">${pips}</span></span>`;
}

/** 札1枚。版25からの「きたえる」（goal があるとき。D415）は、中の区間のボタンを押すので、札そのものは押せない。 */
function cardHtml(parts: CardParts, event: Practice | null, goal: Goal | null): string {
  const { card, gain, head, course, bars, favorite, risk, fatigue = 0, told = false } = parts;
  const chance = event !== null && card.plan === 'drill';
  const star =
    gain.star === null ? '' : `<span class="nobr pc-star">${px('tamago', 1)}<span class="pc-hidden">${tr('次の卵に')}</span>${starsHtml(gain.star)}</span>`;
  const aims = card.plan === 'drill' && goal ? aimButtonsHtml(event, goal) : '';
  const kind = told ? 'told' : chance && (!aims || event.kind === 'awase') && event.kind;
  const tag = kind ? `<span class="tag yellow dot" data-chance="${kind}">${tr('チャンス')}</span>` : '';
  const rest = tiredNote(card.plan, fatigue);
  const restHtml = rest ? `<span class="pc-note">${tr(rest)}</span>` : '';
  // 強敵のいる G1 の札は、疲れのかわりに名前（1行に入れる。D441）
  const notes = aims ? favorite : growHtml(parts, chance) + (favorite || restHtml);
  const [open, close] = aims ? ['div', 'div'] : ['button type="button"', 'button'];
  return `<${open} class="plan-card ${card.plan}" data-plan="${card.plan}">
    <span class="pc-icon">${px(PLAN_ICON[card.plan], ICON_SCALE)}</span><span class="pc-body"><span class="pc-head"><b class="dot">${planName(card, goal?.tries ?? null)}</b>${tag}${bars ? barsHtml(bars) : ''}</span>
    <span class="pc-race">${head}${course}</span>${aims}
    <span class="pc-gain"><span class="dot" data-gain>${gainText(parts)}</span>${star}${aims ? restHtml : ''}</span>
    <span class="pc-notes small">${notes}</span>${risk}</span></${close}>`;
}

/** 3枚の札（版25からは、上に「今日の G1」の帯。goal は、版24までの卵と、最後の1戦では null）。 */
export const planCardsHtml = (cards: readonly CardParts[], event: Practice | null, goal: Goal | null = null): string =>
  `${goal ? goalStripHtml(goal) : ''}<div class="plan-cards" data-plans>${cards.map((x) => cardHtml(x, event, goal)).join('')}</div>`;

/** 札（きたえるは、中の区間）を1つ押したら、ほかの札をしまって choose に渡す。1回だけ。 */
export function bindPlans(root: HTMLElement, choose: (plan: string, aim?: Section) => void): void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('button[data-plan], [data-aim]')];
  for (const button of buttons)
    button.addEventListener('click', () => {
      const card = button.closest<HTMLElement>('[data-plan]')!;
      for (const x of root.querySelectorAll('[data-plan]')) x.classList.toggle('simple-hide', x !== card);
      for (const x of buttons) x.disabled = true;
      if (button.dataset.aim) button.setAttribute('aria-pressed', 'true');
      choose(card.dataset.plan!, button.dataset.aim as Section | undefined);
    });
}

/** 調教のあとのひとこと（どの札で、どの出来事だったか）。 */
export function planFeel(plan: Plan | undefined, s: Section, event: Practice | null, mate: Mate | null): string {
  const section = tr(SECTION_LABEL[s]);
  if (!plan) return tr('{s}が少し身についた', { s: section });
  if (plan !== 'drill') return tr('{s}が少し伸びた', { s: section });
  if (!event || !chanceAt(event, s)) return tr('{s}が大きく伸びた！', { s: section });
  return event.kind === 'kotsu'
    ? tr('コツをつかんだ！ {s}がぐんと伸びた', { s: section })
    : tr('{name}と競り合って、{s}がぐんと伸びた', { name: esc(mate?.name ?? ''), s: section });
}

/** スタミナがつく札なら、練習のあとの「スタミナもついた」（HTML。つかなければ空。D428）。 */
export const staminaNews = (c: Career, plan: Plan | undefined): string =>
  staminaAfter(rulesOf(c), c.ability.stamina, plan) > c.ability.stamina ? `<br><span class="spark dot">＋ ${tr('スタミナもついた')}</span>` : '';

/** 出走表がそろったら、次に選ぶところを見せる: 出走表と作戦の板がある画面の上（D440・D443）。前の日までの決まりのカモは、作戦の欄か「出走！」。 */
export function showChoice(goButton: HTMLElement): void {
  if (document.querySelector('[data-sides]')) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  (document.querySelector('[data-tac]')?.closest('section') ?? goButton).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/** 出走表の、相手の作戦の札（前め・中ほど・後ろめ）。 */
function sideLabel(tactic: Tactic | undefined): string {
  if (isFront(tactic)) return tr('前め');
  return tactic === undefined || tactic === 'jizai' ? tr('中ほど') : tr('後ろめ');
}

/** 出走表の作戦のマス。3枚の札の日（planned）は前め・中ほど・後ろめで、自分は出走のときに決める。 */
export function tacticCell(entrant: Pick<Entrant, 'isPlayer' | 'tactic'>, planned: boolean): string {
  if (!planned) return tr(TACTIC_LABEL[entrant.tactic ?? 'jizai']);
  return entrant.isPlayer ? '？' : sideLabel(entrant.tactic);
}

/** 出走前の、クマの案内（日本語の文字。guide() が訳す）。 */
export function planGuide(cards: number, first: boolean): string {
  if (cards > 1) return '札を1枚選ぶ → どこを走るか選ぶ → 走る！';
  return first ? '「出走！」で、はじめてのレースへ' : '札をタップ → どこを走るか選ぶ → 走る！';
}

/** 札を出さないときの、大きなボタン（3枚の札の日の1戦目と、前の日までの「おまかせで出走」）。 */
export function autoBoxHtml(planned: boolean, simple: boolean): string {
  const note = simple ? tr('おすすめのレース・調教・エサで、そのまま走ります') : tr('おすすめのレース・調教・エサで、そのまま走ります。自分で選ぶときは下から');
  return `<div class="auto-pick adv"><button class="go dot" data-auto>${planned ? tr('出走！') : tr('おまかせで出走')}</button><span class="small muted">${planned ? '' : note}</span></div>`;
}
