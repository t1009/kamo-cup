/**
 * 初めての人の最初の画面の上で流す映像（D438）: 1羽の一生（src/pixel/top-film.ts）を2倍で3回映し、下に字幕を出す。音は出さない。
 * 字幕は絵に描かず HTML の字にする（字の絵のデータは大きく、最初の画面が遅くなる。英語にも変えられる）。
 */
import { Raster } from '../../pixel/raster.ts';
import { drawTopFilm, sceneAt, secondsShown, TOP_FILM_H, TOP_FILM_ROUNDS, TOP_FILM_SEC, TOP_STILL_SEC, type TopScene } from '../../pixel/top-film.ts';
import { putRaster } from '../raster-canvas.ts';
import { t as tr } from './i18n.ts';
import { topWhat } from './top-view.ts';

/** 拡大の倍率（狭い画面の出走と同じ2倍）。 */
export const TOP_DEMO_SCALE = 2;
/** 1コマの長さ（ミリ秒。20コマ／秒）。 */
const FRAME_MS = 50;
const SECOND_MS = 1000;

/** 場面ごとの字幕。 */
export const TOP_WORDS: Readonly<Record<TopScene, string>> = {
  egg: '卵が、1つ',
  born: 'うまれた！',
  run: '陸をきたえる',
  swim: '水をきたえる',
  fly: '空をきたえる',
  race: 'G1 に出走！',
  ahead: '差した！',
  win: 'G1 で1着！',
};

/** 映像の枠（width は、絵の横幅のドット）。 */
export function topDemoHtml(width: number): string {
  const wide = `width:${width * TOP_DEMO_SCALE}px`;
  const label = tr('カモが卵からかえり、きたえて、G1 を勝つまでの映像');
  return `<div class="demo-race"><canvas data-demo-race width="${width}" height="${TOP_FILM_H}" style="${wide};height:${TOP_FILM_H * TOP_DEMO_SCALE}px" aria-label="${label}" role="img"></canvas><div class="demo-words dot" style="${wide}" data-demo-words aria-hidden="true"></div><div class="center demo-what">${topWhat()}</div></div>`;
}

/** 止めるものがないときの、止める関数。 */
const nothing = (): void => {
  // 止めるものがない
};

/** 映像を流す（動きを減らす設定の人には、1着の場面の止まった絵）。返り値は止める関数（画面をかえたとき）。 */
export function startTopDemo(root: HTMLElement): () => void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-demo-race]');
  const words = root.querySelector<HTMLElement>('[data-demo-words]');
  if (!canvas || !words) return nothing;
  const r = new Raster(canvas.width, canvas.height);
  const show = (seconds: number): void => {
    drawTopFilm(r, seconds);
    putRaster(canvas, r);
    const { name } = sceneAt(seconds);
    if (words.dataset.scene === name) return;
    words.dataset.scene = name;
    words.textContent = tr(TOP_WORDS[name]);
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    show(TOP_STILL_SEC);
    return nothing;
  }
  const start = performance.now();
  let [request, shown] = [0, -1];
  const tick = (now: number): void => {
    const frame = Math.max(0, Math.floor((now - start) / FRAME_MS));
    const seconds = (frame * FRAME_MS) / SECOND_MS;
    if (frame !== shown) show(secondsShown(seconds));
    shown = frame;
    if (seconds < TOP_FILM_ROUNDS * TOP_FILM_SEC) request = requestAnimationFrame(tick);
  };
  tick(start);
  return () => cancelAnimationFrame(request);
}
