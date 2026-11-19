/** KAMO CUP の画面の共通部品（パレット・エスケープ・ドット絵のアイコン）。 */
import { PALETTES, SPRITES } from '../generated/art.ts';
import { spriteToSvg } from '../pixel/svg.ts';

/** 画面のパレット（色の定義は assets/palettes.json の1か所だけ）。 */
export const COLORS = PALETTES.jikkyo!.colors;

/** パレットを CSS 変数にする。 */
export function applyPalette(): void {
  for (const [k, v] of Object.entries(COLORS)) document.documentElement.style.setProperty(`--${k}`, v);
}

/** HTML に入れる文字のエスケープ。 */
export function esc(s: string | number | null | undefined): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/**
 * ドット絵の SVG。
 * @param on 'dark' のとき線を白に（暗い背景の上の線だけのアイコン用）
 */
export function px(id: string, scale = 3, opts: { on?: 'dark' | 'cream'; flip?: boolean; title?: string; gray?: boolean } = {}): string {
  const s = SPRITES[id];
  if (!s) return '';
  const override: Record<string, string> = {};
  if (opts.on === 'dark') override.ink = 'white';
  if (opts.on === 'cream') override.ink = 'cream';
  if (opts.gray) Object.assign(override, { bark: 'dusk', wood: 'dusk', orange: 'stone', yellow: 'stone', red: 'stone', ink: 'night' });
  return `<span class="px">${spriteToSvg(s, COLORS, scale, { flip: opts.flip, override, title: opts.title ?? s.name })}</span>`;
}
