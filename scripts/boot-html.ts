/**
 * 読み込み中の画面（duck.html と life.html）に、ゲームの色とドット絵の卵を入れる（D386。vite.config.ts が組み立てのときに呼ぶ）。
 * 前は、JavaScript が動くまで色が決まらず、黒い画面に字だけが出ていた。色と絵はゲームと同じデータから入れるので、二重に持たない。
 */
import { buildSync } from 'esbuild';
import { PALETTES, SPRITES } from '../src/generated/art.ts';
import { spriteToSvg } from '../src/pixel/svg.ts';
import { EGG_SCALE } from '../src/web/duck/egg-scale.ts';

/** 色の指定を差しこむ場所のしるし（head の中）。 */
const COLORS_MARK = '<!--BOOT_COLORS-->';
/** 卵の絵を差しこむ場所のしるし（.boot の中）。 */
const EGG_MARK = '<!--BOOT_EGG-->';

/** しるしを中身に置きかえる。しるしがなければ止める（卵や色がないまま本番に出さない）。 */
function fill(html: string, mark: string, content: string): string {
  if (!html.includes(mark)) throw new Error(`HTML に ${mark} がありません`);
  return html.replace(mark, () => content);
}

/** 画面のファイルが見つからないときに1回だけ開き直す script（src/web/reload-once.ts。画面の本体より先に動くよう、HTML にじかに書く。D436）。 */
function reloadScript(): string {
  const { outputFiles } = buildSync({ entryPoints: ['src/web/reload-once.ts'], bundle: true, format: 'iife', minify: true, target: 'es2022', write: false });
  return `<script>${outputFiles[0]!.text.trim()}</script>`;
}

/** 画面の HTML（duck.html・life.html）に、ゲームの色（CSS の変数）・1回だけ開き直す script・ドット絵の卵を入れて返す。 */
export function fillBootHtml(html: string): string {
  const colors = PALETTES.jikkyo!.colors;
  const variables = Object.entries(colors)
    .map(([name, color]) => `--${name}:${color}`)
    .join(';');
  const egg = `<div class="boot-egg" aria-hidden="true">${spriteToSvg(SPRITES.tamago!, colors, EGG_SCALE)}</div>`;
  return fill(fill(html, COLORS_MARK, `<style>:root{${variables}}</style>${reloadScript()}`), EGG_MARK, egg);
}
