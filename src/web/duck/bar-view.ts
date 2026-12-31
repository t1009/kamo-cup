/**
 * 上の帯（D440）: 1段（44px）に、ロゴか画面の題・pt・音・メニュー。前は、ロゴと音の段・言葉と説明と pt の段の2つで、画面の6分の1を使っていた。
 * BGM・効果音・言葉・説明・トップへは、メニューの中にしまう。はじめての人には、言葉の切りかえを帯に出し、pt と説明は出さない（D386）。
 */
import { esc, px } from '../ui.ts';
import { enPunct, lang, setLang, t as tr } from './i18n.ts';
import { musicEnabled, soundOn, toggleMusic, toggleSe } from './sound.ts';
import { remember } from './store.ts';

/** 上の帯に出すもの。 */
export interface BarState {
  /** 画面の題（出走前・作戦・結果。ないときは、ロゴ）。 */
  title?: string;
  /** 手もちの pt（まだ読めていなければ null）。 */
  pt: number | null;
  /** まだ一度も走っていない人か。 */
  fresh: boolean;
  /** 日付を変えて試しているか。 */
  trial: boolean;
}

/** 覚えておけない端末で、説明を消したか（開いているあいだだけ）。 */
let guideOff = false;
/** 画面の説明（D230）を出すか（端末に覚える。はじめは出す）。 */
export function guideOn(): boolean {
  try {
    return (localStorage.getItem('kamo_guide') ?? (guideOff ? '0' : '1')) !== '0';
  } catch {
    return !guideOff;
  }
}

/** 画面の説明の1行（クマのひとこと。メニューの「説明」で消せる。D230）。いつも描き、OFF のときは body の印（no-guide）で隠す（切りかえても画面を描き直さない）。ja は日本語の文（英語は辞書から）。 */
export const guide = (ja: string): string => `<div class="guide-line" data-guide>${px('kuma', 1)}<span>${tr(ja)}</span></div>`;

/** BGM のボタンの中身（音符のドット絵。切っているときは灰色。D195）。 */
const musicIcon = (): string => `${px('icon-ongaku', 2, { gray: !musicEnabled() })}<span>BGM ${musicEnabled() ? 'ON' : 'OFF'}</span>`;
/** 効果音のボタンの中身（スピーカーのドット絵。切っているときは、音の波のないスピーカー。D195）。 */
const seIcon = (): string => `${px(soundOn() ? 'icon-oto' : 'icon-oto-nashi', 2)}<span>${tr('効果音')} ${soundOn() ? 'ON' : 'OFF'}</span>`;
/** 説明のボタンの中身。 */
const guideIcon = (): string => `${px('kuma', 1)}<span>${tr('説明')} ${guideOn() ? 'ON' : 'OFF'}</span>`;
/** どちらかの音が入っているか。 */
const anySound = (): boolean => musicEnabled() || soundOn();
/** 帯の音のボタンの絵。 */
const speaker = (): string => px(anySound() ? 'icon-oto' : 'icon-oto-nashi', 2);

/** 画面の題（「4戦目　未勝利戦」。レースの番号を大きく）。 */
function titleHtml(title: string): string {
  const [head, ...rest] = title.split('　');
  const text = rest.length > 0 ? `<b>${esc(head)}</b><span>　${esc(rest.join('　'))}</span>` : `<span>${esc(title)}</span>`;
  return `<div role="heading" aria-level="1" class="res-head bar-title dot">${enPunct(text)}</div>`;
}

/** 上の帯（HTML）。 */
export function barHtml({ title, pt, fresh, trial }: BarState): string {
  const other = lang === 'en' ? 'ja' : 'en';
  const language = `<button class="bar-item dot" data-lang-top lang="${other}" aria-label="${lang === 'en' ? '日本語にする' : 'Switch to English'}">${px('icon-chikyu', 2)}<span>${lang === 'en' ? '日本語' : 'English'}</span></button>`;
  const logo = `<button class="kc-home" data-logo-home aria-label="${tr('トップへ')}"><img class="kc-logo" src="/kamo-cup-header.png" alt="KAMO CUP" width="152" height="42"></button>`;
  const purse = `<button class="bar-pt dot${pt === null ? ' hide' : ''}" data-pt-bar aria-label="${tr('お店')}">${px('icon-coin', 2)}<span data-pt-bar-n>${pt === null ? '' : pt.toLocaleString()}</span><span class="bar-unit">pt</span></button>`;
  const quick = `<button class="bar-btn" data-sound aria-label="${tr('音')}" aria-pressed="${String(anySound())}">${speaker()}</button>`;
  const menu = [
    `<button class="bar-item dot" data-bgm aria-pressed="${String(musicEnabled())}">${musicIcon()}</button>`,
    `<button class="bar-item dot" data-se aria-pressed="${String(soundOn())}">${seIcon()}</button>`,
    fresh ? '' : language,
    fresh ? '' : `<button class="bar-item dot" data-guide-toggle aria-pressed="${String(guideOn())}">${guideIcon()}</button>`,
    title ? `<button class="bar-item dot" data-logo-home>${px('tamago', 1)}<span>${tr('トップへ')}</span></button>` : '',
  ];
  return `<header class="top topbar">${title ? titleHtml(title) : logo}<span class="bar-right">${trial ? tr('<span class="pt dot">試作</span>') : ''}${fresh ? language : purse + quick}<button class="bar-btn" popovertarget="bar-menu" data-menu aria-label="${tr('メニュー')}"><span class="bar-lines" aria-hidden="true"><i></i><i></i><i></i></span></button></span></header><div id="bar-menu" class="bar-menu" popover>${menu.join('')}</div>`;
}

/** 上の帯のボタンを、動くようにする。 */
export function bindBar(root: HTMLElement, act: { home: () => void; shop: () => void }): void {
  const [music, effects, both, guideButton] = ['[data-bgm]', '[data-se]', '[data-sound]', '[data-guide-toggle]'].map((x) =>
    root.querySelector<HTMLButtonElement>(x),
  );
  const refresh = (): void => {
    for (const [button, on, body] of [
      [music, musicEnabled(), musicIcon()],
      [effects, soundOn(), seIcon()],
      [both, anySound(), speaker()],
      [guideButton, guideOn(), guideIcon()],
    ] as const) {
      if (!button) continue;
      button.setAttribute('aria-pressed', String(on));
      button.innerHTML = body;
    }
  };
  root.querySelector('[data-logo-home]')?.addEventListener('click', () => act.home());
  root.querySelector('[data-pt-bar]')?.addEventListener('click', () => act.shop());
  root.querySelector('[data-lang-top]')?.addEventListener('click', () => setLang(lang === 'en' ? 'ja' : 'en'));
  music?.addEventListener('click', () => {
    toggleMusic();
    refresh();
  });
  effects?.addEventListener('click', () => {
    toggleSe();
    refresh();
  });
  // 帯の音のボタンは、両方いっしょに入れたり切ったりする
  both?.addEventListener('click', () => {
    const on = !anySound();
    if (musicEnabled() !== on) toggleMusic();
    if (soundOn() !== on) toggleSe();
    refresh();
  });
  // 画面の説明の ON/OFF（D230）
  guideButton?.addEventListener('click', () => {
    guideOff = guideOn();
    remember('kamo_guide', guideOff ? '0' : '1');
    document.body.classList.toggle('no-guide', !guideOn());
    refresh();
  });
}

/** 帯の題をかえる（作戦を選ぶところで、レースの名前に）。 */
export function setBarTitle(root: HTMLElement, title: string): void {
  const now = root.querySelector('.bar-title');
  if (now) now.outerHTML = titleHtml(title);
}
