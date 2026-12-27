/**
 * 「競走ガモに生まれたら」（D430）の画面: 名前を入れて押す → 30秒の一生 → 結果のカード → X で見せる・KAMO CUP へ。
 * 一生は端末の中で走らせる。サーバーに送るのは、開いた・見終わったなどの人数の数えだけ（数えに名前は入れない。リンクには入る）。
 */
import wordsJson from '../../../content/words.json';
import { checkDuckName } from '../../core/duckname.ts';
import { liveOut, type LifeSeed } from '../../core/life.ts';
import { LIFE_PATH, LIFE_ROUND_MAX, lifePath, readLifeLink } from '../../core/lifelink.ts';
import { sentenceOf, storyOf } from '../../core/lifestory.ts';
import { renderLifeCard } from '../../pixel/life-card.ts';
import { drawFilm, FILM_AT, filmOf, LIFE_TITLE, type LifeFilm } from '../../pixel/life-film.ts';
import { FILM_H_MAX, FILM_H_MIN } from '../../pixel/life-scene.ts';
import { PALETTE_KEYS, type Raster } from '../../pixel/raster.ts';
import { missingChars } from '../../pixel/text.ts';
import { count } from '../duck/count.ts';
import { loadFontsOnce } from '../duck/fonts.ts';
import { bgm, musicEnabled, play, soundOn, toggleMusic, toggleSe } from '../duck/sound.ts';
import { postUrl } from '../duck/post-url.ts';
import { COLORS } from '../ui.ts';
import { cuesOf } from './cues.ts';

/** 名前を入れずに押した人のカモの名前。 */
const DEFAULT_NAMES = ['だんご', 'つくね', 'しらたま', 'きなこ', 'まめた', 'わらび', 'ぽんず', 'むぎ', 'おはぎ', 'もなか'] as const;
/** 映像の下に残す、ボタンの高さ（ピクセル）。 */
const CONTROLS_PX = 48;
/** 映像の1コマの長さ（ミリ秒。30コマ／秒）。 */
const FRAME_MS = 33;
/** 1コマで進める長さの上限（ミリ秒）。ほかのタブを見ているあいだは、映像を止めておく。 */
const STEP_MAX_MS = 100;
const SECOND_MS = 1000;
/** 色（#rrggbb）を読むときの、16進と、色ごとのずらし（ビット）。 */
const HEX = 16;
const BYTE = 0xff;
const SHIFT = { green: 8, blue: 16 } as const;
const OPAQUE = 0xff_00_00_00;

/** 目印（data-〇〇）のついた部品を取る。なければ、ページの作りまちがい。 */
function part<E extends HTMLElement>(name: string, kind: new () => E): E {
  const element = document.querySelector(`[data-${CSS.escape(name)}]`);
  if (!(element instanceof kind)) throw new Error(`life.html に data-${name} がありません`);
  return element;
}

const form = part('form', HTMLFormElement);
const note = part('note', HTMLElement);
const resultNote = part('result-note', HTMLElement);
const screen = part('screen', HTMLCanvasElement);
const card = part('card', HTMLCanvasElement);
const soundButton = part('sound', HTMLButtonElement);

/** 色の番号ごとの、キャンバスの画素の値（ABGR）。 */
const INKS = PALETTE_KEYS.map((key) => {
  const rgb = Number.parseInt(COLORS[key]!.slice(1), HEX);
  return (OPAQUE | ((rgb & BYTE) << SHIFT.blue) | (rgb & (BYTE << SHIFT.green)) | (rgb >> SHIFT.blue)) >>> 0;
});

/** 画素の板を、キャンバスに写す。 */
function put(canvas: HTMLCanvasElement, r: Raster): void {
  if (canvas.width !== r.w || canvas.height !== r.h) {
    canvas.width = r.w;
    canvas.height = r.h;
  }
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(r.w, r.h);
  const pixels = new Uint32Array(image.data.buffer);
  for (const [k, ink] of r.data.entries()) pixels[k] = INKS[ink]!;
  context.putImageData(image, 0, 0);
}

/** 画面を切りかえる。 */
function show(view: 'top' | 'film' | 'result'): void {
  for (const section of document.querySelectorAll<HTMLElement>('[data-view]')) section.hidden = section.dataset.view !== view;
  window.scrollTo(0, 0);
}

/** いま見ている一生と、流している映像を止める印。 */
let current: LifeFilm | undefined;
let stopFilm: (() => void) | undefined;

/** シェアする文（アドレスは別に渡す）。 */
const shareText = (film: LifeFilm): string =>
  `${sentenceOf(film.life.name, film.story)}でした（約${film.story.oneIn.toLocaleString('ja-JP')}羽に1羽）\n#${LIFE_TITLE}`;
/** その一生のリンク。 */
const shareUrl = (film: LifeFilm): string => location.origin + lifePath(film.life.name, film.life.round);

/** 結果のカードを出す。 */
function showResult(film: LifeFilm): void {
  stopFilm?.();
  bgm(null);
  put(card, renderLifeCard(film.life, film.story, LIFE_TITLE));
  const sentence = sentenceOf(film.life.name, film.story);
  const heading = part('sentence', HTMLElement);
  heading.textContent = `${sentence}でした`;
  card.setAttribute('aria-label', `${sentence}。約${String(film.story.oneIn)}羽に1羽`);
  part('after', HTMLElement).textContent = `${String(film.life.career.races.length)}戦${String(film.story.wins)}勝。その後、${film.story.after.join('')}`;
  part('post', HTMLAnchorElement).href = postUrl(shareText(film), shareUrl(film));
  resultNote.textContent = '';
  // 開き直しても、アドレスをそのまま貼っても、同じ一生になるように
  history.replaceState(null, '', lifePath(film.life.name, film.life.round));
  show('result');
  heading.focus({ preventScroll: true });
  count('life_end');
}

/** 映像を流す（スマホの画面に、語りの帯とボタンまで入る縦の大きさで）。 */
function run(film: LifeFilm): void {
  const height = Math.max(FILM_H_MIN, Math.min(FILM_H_MAX, window.innerHeight - CONTROLS_PX));
  const cues = cuesOf(film);
  let [time, last, wait, handle] = [0, performance.now(), 0, 0];
  stopFilm = () => {
    cancelAnimationFrame(handle);
    stopFilm = undefined;
  };
  const step = (now: number): void => {
    const passed = Math.max(0, Math.min(STEP_MAX_MS, now - last));
    last = now;
    time += passed / SECOND_MS;
    wait += passed;
    while (cues[0] && cues[0].at <= time) play(cues.shift()!.name);
    if (time >= FILM_AT.end) {
      showResult(film);
      return;
    }
    if (wait >= FRAME_MS) {
      wait %= FRAME_MS;
      put(screen, drawFilm(film, time, height));
    }
    handle = requestAnimationFrame(step);
  };
  put(screen, drawFilm(film, 0, height));
  handle = requestAnimationFrame(step);
}

/** その名前と回の一生を始める。 */
function start(seed: LifeSeed): void {
  stopFilm?.();
  current = filmOf(liveOut(seed.name, seed.round));
  count('life_play');
  show('film');
  bgm('race');
  run(current);
}

/** 音のボタンの字を、いまの設定に合わせる。 */
function showSound(): void {
  const on = soundOn() || musicEnabled();
  soundButton.textContent = on ? '音を消す' : '音を出す';
}

/** 音をまとめて入れる・切る（ゲームと同じ設定を使う。BGM と効果音を同じ側にそろえる）。 */
function switchSound(): void {
  const on = !(soundOn() || musicEnabled());
  if (soundOn() !== on) toggleSe();
  if (musicEnabled() !== on) toggleMusic();
  showSound();
}

/** 画面に出ているカードを、PNG の画像として保存する。 */
function saveCard(): void {
  card.toBlob((blob) => {
    if (!blob) {
      resultNote.textContent = '画像を作れませんでした。画面を撮って使ってください';
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'umaretara.png';
    link.click();
    // すぐに片づけると、保存が始まる前に消えることがある
    setTimeout(() => URL.revokeObjectURL(url), SECOND_MS);
  }, 'image/png');
}

/** 文とリンクをコピーする。 */
async function copyText(film: LifeFilm): Promise<void> {
  try {
    await navigator.clipboard.writeText(`${shareText(film)}\n${shareUrl(film)}`);
    resultNote.textContent = 'コピーしました';
  } catch {
    resultNote.textContent = 'コピーできませんでした。アドレス欄のリンクを使ってください';
  }
}

/** 名前の欄を読んで始める（空なら、名前はおまかせ）。 */
function submitName(): void {
  const typed = new FormData(form).get('duck');
  const raw = typeof typed === 'string' ? typed.trim() : '';
  const name = raw || DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)]!;
  const checked = checkDuckName(name, wordsJson.ng, missingChars);
  note.textContent = checked.ok ? '' : checked.reason;
  if (checked.ok) start({ name: checked.name, round: 0 });
}

/** 一生のリンクから来た人に、そのカードを見せる。 */
function showShared(seed: LifeSeed): void {
  const life = liveOut(seed.name, seed.round);
  const story = storyOf(life);
  const canvas = part('shared-card', HTMLCanvasElement);
  put(canvas, renderLifeCard(life, story, LIFE_TITLE));
  canvas.setAttribute('aria-label', `${sentenceOf(seed.name, story)}。約${String(story.oneIn)}羽に1羽`);
  part('egg', HTMLElement).hidden = true;
  part('shared', HTMLElement).hidden = false;
  part('watch', HTMLButtonElement).addEventListener('click', () => start(seed));
}

/** ボタンが押されたときの動きをつける。 */
function listen(): void {
  /** いま見ている一生があるときだけ動く。 */
  const onCurrent = (name: string, action: (film: LifeFilm) => void): void =>
    part(name, HTMLElement).addEventListener('click', () => {
      if (current) action(current);
    });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitName();
  });
  soundButton.addEventListener('click', switchSound);
  onCurrent('skip', showResult);
  onCurrent('post', () => count('life_share'));
  onCurrent('save', () => {
    count('life_share');
    saveCard();
  });
  onCurrent('copy', (film) => {
    count('life_share');
    void copyText(film);
  });
  onCurrent('again', ({ life }) => start({ name: life.name, round: life.round >= LIFE_ROUND_MAX ? 0 : life.round + 1 }));
  part('other', HTMLElement).addEventListener('click', () => {
    part('egg', HTMLElement).hidden = false;
    part('shared', HTMLElement).hidden = true;
    form.reset();
    history.replaceState(null, '', LIFE_PATH);
    show('top');
  });
}

const query = new URLSearchParams(location.search);
const shared = readLifeLink(query.get('n'), query.get('r'), wordsJson.ng, missingChars);
if (shared) showShared(shared);
listen();
showSound();
loadFontsOnce<HTMLLinkElement>(document);
count('life_open');
