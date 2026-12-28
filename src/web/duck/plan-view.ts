/**
 * 出走前の3枚の札（決まりの版19。D397。決まりは src/core/duckplan.ts）と、作戦の3つのボタンの見せ方。
 * 選ぶ前に、勝ったら何がもらえるか・どの区間が伸びるか・負けたらどうなるかを、札に1行ずつ出す。
 */
import type { CardGain, PlanCard, TacticChoice } from '../../core/duckplan.ts';
import type { Plan } from '../../core/duckplanrules.ts';
import { AIM_RULES } from '../../core/duckrules.ts';
import type { Practice } from '../../core/duckpractice.ts';
import { staminaAfter } from '../../core/duckstamina.ts';
import { SECTION_LABEL, TACTIC_LABEL, isFront, rulesOf, type Career, type Entrant, type Section, type Tactic } from '../../core/duckrace.ts';
import { esc, px } from '../ui.ts';
import { aimButtonsHtml, chanceAt, goalStripHtml, growLevel, growMeter, type Goal } from './goal-view.ts';
import { starsHtml } from './nest-view.ts';
import { toldNote } from './luck-view.ts';
import type { Mate } from './mate.ts';
import { t as tr } from './i18n.ts';

/** 札の名前。 */
const PLAN_NAME: Record<Plan, string> = { win: '勝ちにいく', drill: 'きたえる', up: '格上に挑む' };
/** 札の名前。G1 の札は、格上でも、もう出られるカモでも「G1 に挑む」（D410）。 */
const planName = ({ plan, race }: PlanCard): string => tr(plan === 'up' && race.grade === 'kessho' ? 'G1 に挑む' : PLAN_NAME[plan]);
/** 札の絵（assets/sprites/）。 */
const PLAN_ICON: Record<Plan, string> = { win: 'star', drill: 'tanren', up: 'trophy' };
/** 「きたえる」の札の、引きかえのひとこと（疲れて、勝つ見こみがどれだけ下がるか）。 */
const TIRED_NOTE: Record<CardGain['tired'], string> = {
  little: '疲れて、少し負けやすい',
  half: '疲れて、勝つ見こみは半分くらい',
  below: '疲れて、勝つ見こみは半分以下',
};
/** 札の、よいことと引きかえのひとこと。D429）。 */
function planNote({ card: { plan }, gain: { tired }, best }: CardParts): string {
  if (plan === 'drill') return tr(TIRED_NOTE[tired]);
  if (plan === 'up') return tr('相手が強い');
  return best ? tr('3枚の中で、いちばん勝ちやすい') : '';
}

/** 札1枚に出す、main.ts が作る部品。 */
export interface CardParts {
  card: PlanCard;
  gain: CardGain;
  /** 「勝ちにいく」が、3枚の中でいちばん勝ちやすいか（winsMost。D429）。 */
  best?: boolean;
  /** 格の札とレース名・コース・天気（HTML）。 */
  head: string;
  course: string;
  /** 予告のあるチャンスの日か（「勝ちにいく」と「格上に挑む」。版31。D434）。 */
  told?: boolean;
  /** 合いそうの札（HTML。1戦目は空）。 */
  fit: string;
  /** 今日の強敵の1行（HTML。G1 の札だけ。D399）。 */
  favorite: string;
  /** 「〇着以下なら引退」（HTML。引退にならないなら空）。 */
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

/** 突発の出来事（コツの日・併せ鴨。D388）の、きたえるの札のひとこと。 */
function chanceText(event: Practice, s: Section, mate: Mate | null): string {
  return event.kind === 'kotsu'
    ? tr('{s}のコツをつかみそう！', { s: tr(SECTION_LABEL[s]) })
    : tr('先輩の{name}が、いっしょに練習！', { name: esc(mate?.name ?? '') });
}

/** 予告のあるチャンスの日の、伸びのメーターの段（「きたえる」のチャンスと同じ）。倍率は5倍でも、もう得意な区間は伸びにくいので、実際に伸びる量は「きたえる」のふつうの日（2段）とチャンスの日（4段）のあいだの上のほう。D434）。 */
const TOLD_LEVEL = 4;
/** 伸びる区間と、その大きさのメーター。 */
function growHtml(card: PlanCard, chance: boolean, told: boolean): string {
  // 「きたえる」がここに来るのは、版24までの卵だけ（版25からは、区間のボタンに出す）
  const level = told ? TOLD_LEVEL : growLevel(card.plan, chance, AIM_RULES - 1);
  return `<span class="pc-grow" data-grow="${String(level)}">${tr('伸びる')} <b class="dot">${tr(SECTION_LABEL[card.training])}</b>${growMeter(level, 2)}</span>`;
}

/** 札1枚。版25からの「きたえる」（goal があるとき。D415）は、中の区間のボタンを押すので、札そのものは押せない。 */
function cardHtml(parts: CardParts, event: Practice | null, mate: Mate | null, goal: Goal | null): string {
  const { card, gain, head, course, fit, favorite, risk, told = false } = parts;
  const chance = event !== null && card.plan === 'drill';
  const star = gain.star === null ? '' : `<span class="nobr pc-star">${tr('次の卵に')}${starsHtml(gain.star)}</span>`;
  // チャンスの日も、疲れて負けやすいのは同じ（前はチャンスの文と入れかわって、見えなかった。D400）
  const news = told && card.plan !== 'drill' ? toldNote(card.plan) : '';
  const notes = [chance ? chanceText(event, card.training, mate) : news, gain.stamina ? tr('スタミナもつく') : '', planNote(parts)].map(
    (x) => x && `<span class="pc-note">${x}</span>`,
  );
  const aims = card.plan === 'drill' && goal ? aimButtonsHtml(goal, event) : '';
  const kind = told ? 'told' : chance && (!aims || event.kind === 'awase') && event.kind;
  const tag = kind ? `<span class="tag yellow dot" data-chance="${kind}">${tr('チャンス')}</span>` : '';
  const [open, close] = aims ? ['div', 'div'] : ['button type="button"', 'button'];
  return `<${open} class="plan-card ${card.plan}" data-plan="${card.plan}">
    <span class="pc-head">${px(PLAN_ICON[card.plan], 2)}<b class="dot">${planName(card)}</b>${tag}${fit}</span>
    <span class="pc-race">${head}</span>${course}
    <span class="pc-gain dot" data-gain>${gainText(parts)}${star}</span>
    ${aims}<span class="pc-foot small">${aims ? '' : growHtml(card, chance, told)}${notes.join('')}</span>${favorite}${risk}</${close}>`;
}

/** 3枚の札（版25からは、上に「今日の G1」の帯。goal は、版24までの卵と、最後の1戦では null）。 */
export const planCardsHtml = (cards: readonly CardParts[], event: Practice | null, mate: Mate | null, goal: Goal | null = null): string =>
  `${goal ? goalStripHtml(goal) : ''}<div class="plan-cards" data-plans>${cards.map((x) => cardHtml(x, event, mate, goal)).join('')}</div>`;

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

/** 作戦のボタンの名前。 */
const SIDE_NAME: Record<TacticChoice['side'], string> = { front: '前へ', middle: 'まんなか', back: '後ろから' };
/** 作戦のボタンのひとこと。 */
const SIDE_NOTE: Record<TacticChoice['side'], string> = { front: '先に行って、逃げ切る', middle: '流れに合わせる', back: '力をためて、最後に抜く' };

/** 版31（D435）の、作戦のボタンのひとこと。どんなときに合うかの決まりだけを言い、今日の答えは言わない。 */
const SIDE_RULE: Record<TacticChoice['side'], string> = {
  front: '前が空くほど、残りやすい',
  middle: '得も損もしない',
  back: '前が混むほど、届きやすい',
};

/** 作戦の3つのボタン（押すと出走）。大逃げは、条件がそろったときだけ「チャンス」で足す。出走表の下に置き、画面の下にとめる（D400）。board は、版31からの相手の並び（side-view.ts）。 */
export function tacticButtonsHtml(choices: readonly TacticChoice[], board = ''): string {
  const notes = board ? SIDE_RULE : SIDE_NOTE;
  const button = ({ side, tactic }: TacticChoice): string => {
    const dash = tactic === 'oonige';
    const tag = dash ? `<span class="tag yellow dot">${tr('チャンス')}</span>` : '';
    return `<button type="button" class="chip big tac-btn${dash ? ' dash' : ''}" data-side="${dash ? 'dash' : side}" data-tactic="${tactic}">${tag}<b class="dot">${dash ? tr('大逃げ') : tr(SIDE_NAME[side])}</b><span class="tac-plain">${dash ? tr('いまなら、はじめから飛ばして残せそう') : tr(notes[side])}</span></button>`;
  };
  return `<section class="frame step-box now" data-sides><h2>${tr('どこを走る？（押すと出走）')}</h2>${board}<div class="sides">${choices.map((x) => button(x)).join('')}</div></section>`;
}

/** 出走表がそろったら、次に選ぶところを見せる。3枚の札の日（planned）は、作戦のボタンが画面の下にとまっているので、出走表の頭（D400）。 */
export function showChoice(goButton: HTMLElement, planned: boolean): void {
  const entries = planned ? document.querySelector('[data-entries]') : null;
  const target = entries ?? document.querySelector('[data-tac]')?.closest('section') ?? goButton;
  target.scrollIntoView({ block: entries ? 'start' : 'nearest', behavior: 'smooth' });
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
  if (cards > 1) return '札を1枚選ぶ → 作戦を1つ選ぶ → 出走！';
  return first ? '「出走！」で、はじめてのレースへ' : '札をタップ → 作戦を1つ選ぶ → 出走！';
}

/** 札を出さないときの、大きなボタン（3枚の札の日の1戦目と、前の日までの「おまかせで出走」）。 */
export function autoBoxHtml(planned: boolean, simple: boolean): string {
  const note = simple ? tr('おすすめのレース・調教・エサで、そのまま走ります') : tr('おすすめのレース・調教・エサで、そのまま走ります。自分で選ぶときは下から');
  return `<div class="auto-pick adv"><button class="go dot" data-auto>${planned ? tr('出走！') : tr('おまかせで出走')}</button><span class="small muted">${planned ? '' : note}</span></div>`;
}
