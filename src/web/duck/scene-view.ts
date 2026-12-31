/**
 * 出走前・作戦・結果の画面の上に出す、自分のカモの絵（D440。絵は src/pixel/duck-stage.ts）を画面に置き、動かす。
 * 絵の下には、名前・戦績・クラスの道（未 → L → 重賞 → G1）の1行。負けたときの空は、負け方で変える。
 */
import type { Memo } from '../../core/duckmemo.ts';
import { classIndex, SECTIONS, type Career, type Motivation, type Section, type Stage } from '../../core/duckrace.ts';
import { drawStage, type EndSky, type StageShot } from '../../pixel/duck-stage.ts';
import { Raster } from '../../pixel/raster.ts';
import { putRaster } from '../raster-canvas.ts';
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';
import { PREP_PLAY_MS } from './timing.ts';

/** 絵の1ドットの大きさ（px）。 */
const SCALE = 2;
/** 絵の高さ（ドット）の、いちばん低い・いちばん高い。 */
const LOW = 56;
const HIGH = 108;
/** 結果の絵の、いちばん低い高さ（ドット。着順・2行のひとこと・タイムが重なって入る）。 */
const END_LOW = 76;
/** 絵の横幅の、いちばん狭い（ドット。まだ幅が分からないとき）。 */
const NARROW = 160;
/** 1コマの長さ（ミリ秒。10コマ／秒）。 */
const FRAME_MS = 100;
const SECOND_MS = 1000;
/** 動きを減らす設定の人に見せる、止まった絵の時刻（秒）。 */
const STILL_SEC = 0.3;

/** 惜しい負けにする、1着との差（1着のタイムに対する割合。負けの3回に1回ほど）。 */
const CLOSE_GAP = 0.02;
/** 大きく離された負けにする差（負けの5回に1回ほど）。 */
const ROUT_GAP = 0.08;

/** 結果の空（gap は1着との秒の差、winner は1着のタイム）: 惜しい負けは夕焼け、ふつうの負けは曇り、大きく離されたときだけ雨。 */
export function endSky(place: number, gap: number, winner: number): EndSky {
  if (place === 1) return 'won';
  if (place === 2 || gap <= winner * CLOSE_GAP) return 'dusk';
  return gap >= winner * ROUT_GAP ? 'rain' : 'cloud';
}

/** 絵の高さ（ドット）: 画面の高さから、下に続くもの（rest。px）を引いた残り。 */
export const sceneHeight = (screen: number, rest: number, scale: number, kind: StageShot['kind'] = 'home'): number =>
  Math.max(kind === 'end' ? END_LOW : LOW, Math.min(HIGH, Math.floor((screen - rest) / scale)));

/** いちばん得意な区間が読めたときの、カモのひとこと。 */
const BEST_SURE: Record<Section, string> = { run: '陸なら、まかせて！', swim: '水なら、まかせて！', fly: '空なら、まかせて！' };
const BEST_MAYBE: Record<Section, string> = { run: '陸、得意かも！', swim: '水、得意かも！', fly: '空、得意かも！' };
/** やる気ごとの、カモのひとこと（低いほうから順に）。 */
const MOOD_SAY = ['きょうは、ねむい…', 'ちょっと、だるいな', 'いつでも、いけるよ', '走りたいな！', 'いまなら、勝てる！'];
/** いちばん低いやる気（-2）を、0番目にする足し算。 */
const MOOD_FIRST = 2;

/** やる気（-2〜+2）を、焚き火の大きさ（1〜5）にする足し算。 */
export const MOOD_HEAT = 3;

/** 出走前の、カモのひとこと（日本語。走りから読めたことか、やる気。隠れている答えは言わない）。 */
export function bubbleText(memo: Memo, motivation: Motivation, first: boolean): string {
  if (first) return 'はじめてのレース！';
  const best = SECTIONS.find((s) => memo.sections[s].grade === '◎');
  if (best) return (memo.sections[best].sure ? BEST_SURE : BEST_MAYBE)[best];
  return MOOD_SAY[motivation + MOOD_FIRST]!;
}

/** クラスの道の、4つの名前。 */
const ROAD = ['未', 'L', '重賞', 'G1'];
/** クラスの道（いまのクラスに印。通ってきたクラスは色を変える）。 */
export function roadHtml(stage: Stage): string {
  const at = classIndex(stage);
  const step = (name: string, k: number): string => {
    if (k === at) return `<span class="now" aria-current="step">${tr(name)}</span>`;
    return `<span class="${k < at ? 'done' : 'far'}">${tr(name)}</span>`;
  };
  return `<span class="road" role="img" aria-label="${tr('いまのクラス')} ${tr(ROAD[at] ?? '')}">${ROAD.map((name, k) => step(name, k)).join('<i></i>')}</span>`;
}

/** 絵の下の1行: 名前・戦績・クラスの道。 */
export function whoHtml(c: Pick<Career, 'name' | 'races'>, stage: Stage): string {
  const wins = c.races.filter((x) => x.place === 1).length;
  const record = c.races.length > 0 ? `<span class="who-rec">${tr('{n}戦{w}勝', { n: c.races.length, w: wins })}</span>` : '';
  return `<div class="who-line dot" data-who><b>${esc(c.name)}</b>${record}${roadHtml(stage)}</div>`;
}

/** カモの絵の枠。label は読み上げる言葉、over は絵に重ねるもの（HTML）。 */
export const stageHtml = (label: string, over: string): string =>
  `<div class="stage-box" data-stage><canvas data-stage-canvas role="img" aria-label="${esc(label)}"></canvas>${over}</div>`;
/** カモのふきだし。 */
export const bubbleHtml = (text: string): string => `<div class="bubble dot" data-bubble>${tr(text)}</div>`;

/** 引退の予告のふきだし（warn は、予告の HTML）。やる気が変わっても、言葉をかえない（D441）。 */
export const warnBubbleHtml = (warn: string): string => `<div class="bubble dot" data-bubble data-warn>${warn}</div>`;

/** カモのふきだしの言葉をかえる（練習やごはんで、やる気が変わったとき）。 */
export function setBubble(root: HTMLElement, text: string): void {
  const bubble = root.querySelector('[data-bubble]:not([data-warn])');
  if (bubble) bubble.textContent = tr(text);
}

/** 動いているカモの絵。 */
export interface StagePlayer {
  /** 場面をかえる。 */
  show(shot: StageShot): void;
  /** 場面を少しのあいだ（time ミリ秒）見せてから done（絵をタップしたら、すぐ）。 */
  play(shot: StageShot, done: () => void, time?: number): void;
  /** 場面はそのままで time（ミリ秒）待ってから、done を呼ぶ（タップすると、すぐ進む）。 */
  wait(done: () => void, time: number): void;
  /** 高さを決める（last まで画面に入るように。under は、画面の下にとまるボタンなどの高さ。px）。 */
  fit(last: Element | null, under?: number): void;
  stop(): void;
}

/** カモの絵を動かしはじめる。look は、いまの見た目（着せ替えは、あとから読めることがある）。 */
export function startStage(root: HTMLElement, look: () => number, first: StageShot): StagePlayer {
  const box = root.querySelector<HTMLElement>('[data-stage]')!;
  const canvas = box.querySelector<HTMLCanvasElement>('canvas')!;
  let r = new Raster(NARROW, HIGH);
  let shot = first;
  let since = performance.now();
  let playing: ReturnType<typeof setTimeout> | undefined;
  let skip: (() => void) | undefined;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock = (): number => (performance.now() - since) / SECOND_MS;
  const draw = (): void => {
    putRaster(canvas, drawStage(r, shot, look(), still ? STILL_SEC : clock()));
  };
  /** 絵の大きさを決める。1ドットは、いつもちょうど SCALE px（はんぱな幅は少し広く描き、はしは枠で切る）。 */
  const size = (height: number): void => {
    r = new Raster(Math.max(NARROW, Math.ceil(box.clientWidth / SCALE)), height);
    canvas.style.inlineSize = `${String(r.w * SCALE)}px`;
    draw();
  };
  /** 見せている途中の場面を、知らせずにやめる。 */
  const quit = (): void => {
    globalThis.clearTimeout(playing);
    if (skip) canvas.removeEventListener('click', skip);
    skip = undefined;
  };
  const show = (next: StageShot): void => {
    // 作戦の絵で列をかえたら、景色はそのまま、自分だけが動く（D443。動きを減らす設定の人には、動いたあとの絵）
    if (next.kind === 'lanes' && shot.kind === 'lanes') shot = still ? next : { ...next, walk: { from: shot.mine, start: clock() } };
    else [shot, since] = [next, performance.now()];
    box.dataset.shot = next.kind;
    draw();
  };
  const timer = globalThis.setInterval(draw, FRAME_MS);
  const watch = new ResizeObserver(() => {
    size(r.h);
  });
  size(HIGH);
  watch.observe(box);
  show(first);
  const wait = (done: () => void, time: number): void => {
    quit();
    skip = (): void => {
      quit();
      done();
    };
    playing = globalThis.setTimeout(skip, time);
    canvas.addEventListener('click', skip);
  };
  return {
    show,
    wait,
    play(next, done, time = PREP_PLAY_MS) {
      show(next);
      wait(done, time);
    },
    fit(last, under = 0) {
      if (!last) return;
      const rest = last.getBoundingClientRect().bottom + globalThis.scrollY - box.getBoundingClientRect().height + under;
      size(sceneHeight(globalThis.innerHeight, rest, SCALE, shot.kind));
    },
    stop() {
      globalThis.clearInterval(timer);
      watch.disconnect();
      quit();
    },
  };
}
