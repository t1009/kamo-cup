/**
 * 巣の卵（決まりの版18。D396。決まりは src/core/ducknest.ts）の見せ方: 出走前と今日のカモの「次の卵」の帯・星がついたときの知らせ・
 * 引退したあとの「巣に入りました」の欄・卵の画面の「割る卵を選ぶ」。
 */
import { nestEggOf, starsOf, type NestEgg, type Stars } from '../../core/ducknest.ts';
import { runsIn } from '../../core/duckgoal.ts';
import { SECTION_LABEL, type Career, type Course, type RaceRecord, type Section } from '../../core/duckrace.ts';
import { esc, px } from '../ui.ts';
import { dayGoalHtml } from './goal-view.ts';
import { t as tr } from './i18n.ts';

/** 卵の星の数のいちばん上。 */
const STARS_MAX = 3;
/** 次の星のとり方（いまの星の数ごと）。 */
const NEXT_STAR: Record<0 | 1 | 2, string> = { 0: '重賞を勝つ', 1: 'G1 を勝つ', 2: 'KAMO DERBY か KAMO CUP で優勝' };
/** 卵の名前。 */
const EGG_NAME: Record<Section, string> = { run: '陸の卵', swim: '水の卵', fly: '空の卵' };
/** もらった卵の絵の倍率。 */
const EGG_SCALE = 3;
/** ふつうの卵の絵。 */
const PLAIN_EGG = 'tamago';

/** 卵の絵の名前（assets/sprites/）。 */
export const eggSprite = (egg: NestEgg | null): string => (egg ? `${PLAIN_EGG}-${egg.section}` : PLAIN_EGG);
/** 卵の名前（「水の卵」）。 */
const eggName = (egg: NestEgg | null): string => tr(egg ? EGG_NAME[egg.section] : 'ふつうの卵');

/** 星の絵（まだの星は灰色）。 */
export const starsHtml = (stars: number, scale = 1): string =>
  `<span class="egg-stars" role="img" aria-label="${tr('星')} ${String(stars)}/${String(STARS_MAX)}">${Array.from({ length: STARS_MAX }, (_, k) => px('star', scale, { gray: k >= stars })).join('')}</span>`;

/** 「次の卵・いまの星・次の星のとり方」の帯。区間は、引退するまで「？」（読み当ての答えになるので）。 */
export function nestStripHtml(races: readonly RaceRecord[]): string {
  const stars = starsOf(races);
  const next = stars === STARS_MAX ? tr('星はこれでいっぱい') : tr('次の星：{x}', { x: tr(NEXT_STAR[stars]) });
  return `<div class="nest-strip" data-nest-strip="${String(stars)}">${px(PLAIN_EGG, 1)}<span class="dot">${tr('次の卵')}</span>${starsHtml(stars)}<span class="small">${next}</span></div>`;
}

/** このレースで次の卵に星がついたときの知らせ（ついていなければ空）。 */
export function starNewsHtml(before: readonly RaceRecord[], after: readonly RaceRecord[]): string {
  const [was, now] = [starsOf(before), starsOf(after)];
  if (now <= was) return '';
  const text = was === 0 ? tr('引退すると残る卵から、強いカモが生まれます') : tr('引退すると残る卵から、もっと強いカモが生まれます');
  return `<div class="waza-new" data-star-news><span class="dot">${tr('次の卵に星がついた！')}</span> ${starsHtml(now, 2)}<div class="small">${text}</div></div>`;
}

/** 星の数ごとの、強さのひとこと。 */
const STAR_POWER: Record<Stars, string> = {
  0: '重賞を勝つと、星がついて強く生まれます',
  1: '星1つぶん、少し強く生まれます',
  2: '星2つぶん、強く生まれます',
  3: '星3つぶん、いちばん強く生まれます',
};

/** 引退したあとの「水の卵が巣に入りました」の欄（D408。次の卵ですぐ使える）。 */
export function nestGainHtml(c: Career, nextStreak: number, duckPicture: string): string {
  const egg = nestEggOf(0, c);
  const sure = tr('{s}がいちばん得意なカモが、かならず生まれます。{power}', {
    s: tr(SECTION_LABEL[egg.section]),
    power: egg.stars === 0 ? '' : tr(STAR_POWER[egg.stars]),
  });
  // 星のない卵では、灰色の星と「重賞を勝つと」を見せない（もらった形見に、足りないものを説明していた。D459）
  const text = egg.stars === 0 ? sure.trim() : `${starsHtml(egg.stars)} ${sure}`;
  return `<section class="frame tomorrow-egg" data-tomorrow data-nest-gain="${egg.section}"><div class="tomorrow-pic">${duckPicture}${px(eggSprite(egg), EGG_SCALE)}</div><div>
    <b class="dot">${tr('{egg}が巣に入りました', { egg: eggName(egg) })}</b>
    <div class="small hit">${tr('次の卵を割るとき、すぐ使えます')}</div>
    <div class="small">${text}</div>
    <div class="small hit">${tr('明日も走ると、連続{n}日', { n: nextStreak })}</div></div></section>${dayGoalHtml('tomorrow', c.date)}`;
}

/** 走っている途中でやめる人への「明日、このカモの卵が巣に入る」の1行。 */
export const nestLineHtml = (c: Career): string =>
  `<div class="small center tomorrow-line" data-tomorrow-line>${tr('ここでやめても、明日の0時に{name}の卵が巣に入ります', { name: esc(c.name) })}</div>`;

/** 今日のカモの画面の、割った卵の1行。 */
export const nestBornHtml = (egg: NestEgg): string =>
  `${eggName(egg)} ${starsHtml(egg.stars)} <span class="nobr">${tr('{name}が残した卵', { name: esc(egg.name) })}</span>`;

/** サーバーの巣のようす（src/server/kamonest.ts の NestView）。 */
export interface Nest {
  eggs: NestEgg[];
  picked: number | null;
  chosen: boolean;
}

/** 選んだ卵の1行（卵の上に出す）。だれが残した卵かも言う（D454。昨日のカモと、今日の卵がつながって見える）。得意な区間が、この卵の最初の G1 のコース g1 に出ないなら、そのことも言う（D453）。 */
export function eggLine(egg: NestEgg | null, g1: Course): string {
  if (!egg) return tr('ふつうの卵：何が得意かは、走ってのおたのしみ');
  const s = tr(SECTION_LABEL[egg.section]);
  const best = tr('{name}が残した{egg}：{s}がいちばん得意', { name: egg.name, egg: eggName(egg), s });
  return runsIn(g1, egg.section) ? best : `${best}${tr('。でも、最初の G1 に、{s}はない', { s })}`;
}

/** 「割る卵を選ぶ」が、main.ts に頼むこと。 */
export interface NestHooks {
  /** もう割れはじめて、変えられないか。 */
  locked: () => boolean;
  /** 選んでいる卵が変わった（卵の絵を変える）。 */
  show: (egg: NestEgg | null) => void;
  /** 選んだ卵をサーバーに残す（残せなければ、その理由で失敗する）。 */
  save: (egg: NestEgg | null) => Promise<void>;
}

/**
 * 卵の画面の「割る卵を選ぶ」。はじめは、まだ選んでいなければ、星のいちばん多い卵。残せなかったら、理由を出して、最後に残せた卵の表示に戻す。
 * @param box 欄を入れるところ
 * @param line 選んだ卵の1行を入れるところ
 * @param nest 巣の卵と、これから割る卵の最初の G1 のコース
 */
export function showNest(box: HTMLElement, line: HTMLElement | null, nest: Nest & { g1: Course }, hooks: NestHooks): void {
  if (nest.eggs.length === 0) {
    if (line) line.textContent = tr('カモが引退すると、得意が決まった卵が巣に残ります');
    return;
  }
  const choices: (NestEgg | null)[] = [...nest.eggs, null];
  const button = (egg: NestEgg | null, k: number): string => {
    const note = egg ? tr('{name}が残した卵', { name: esc(egg.name) }) : tr('得意はおたのしみ');
    return `<button type="button" class="nest-egg" data-nest-egg="${String(k)}" aria-pressed="false">${px(eggSprite(egg), 2)}<b class="dot">${eggName(egg)}</b>${egg ? starsHtml(egg.stars) : ''}<span class="owner">${note}</span></button>`;
  };
  box.innerHTML = `<section class="frame nest-box" data-nest><h2>${tr('割る卵を選ぶ')}</h2><div class="nest-list">${choices.map((egg, k) => button(egg, k)).join('')}</div>
    <div class="small muted">${tr('使った卵は、巣からなくなります。えらべるのは、星の多い順に3つ')}</div>
    <div class="small err" data-nest-err></div></section>`;
  const buttons = [...box.querySelectorAll<HTMLButtonElement>('[data-nest-egg]')];
  const show = (k: number): void => {
    const egg = choices[k] ?? null;
    for (const [n, b] of buttons.entries()) b.setAttribute('aria-pressed', String(n === k));
    if (line) line.textContent = eggLine(egg, nest.g1);
    hooks.show(egg);
  };
  // サーバーに残っている卵（まだ選んでいなければ、ふつうの卵と同じ）と、いちばん新しく押したもの
  const index = (id: number | null): number => choices.findIndex((egg) => (egg?.id ?? null) === id);
  let saved = Math.max(0, index(nest.picked));
  let latest = 0;
  const choose = async (k: number): Promise<void> => {
    if (hooks.locked()) return;
    const mine = ++latest;
    show(k);
    let message = '';
    try {
      await hooks.save(choices[k] ?? null);
      saved = k;
    } catch (error) {
      message = (error as Error).message;
    }
    // もう次を押していたら、表示はそちらに任せる
    if (mine !== latest) return;
    box.querySelector('[data-nest-err]')!.textContent = message;
    if (message) show(saved);
  };
  for (const [k, b] of buttons.entries()) b.addEventListener('click', () => void choose(k));
  void choose(nest.chosen ? saved : 0);
}
