/**
 * ドット絵（文字の格子）を SVG に変換する。
 * 1ピクセル = 1単位の <rect>。横に同じ色が続く部分は1つの <rect> にまとめる。
 * 拡大は整数倍だけ。表示側では image-rendering: pixelated / shape-rendering: crispEdges を使う。
 */

/** 1枚のドット絵のデータ（assets/sprites/*.json と同じ形）。 */
export interface Sprite {
  name: string;
  note?: string;
  /** 文字 → パレットのキー（null は透明）。 */
  legend: Record<string, string | null>;
  rows: string[];
}

/** パレットのキー → 色（#rrggbb）。 */
export type Colors = Record<string, string>;

/** ドット絵の幅と高さ。 */
export function spriteSize(s: Sprite): { w: number; h: number } {
  return { w: s.rows[0]?.length ?? 0, h: s.rows.length };
}

/**
 * ドット絵のデータが正しいかを確かめる。
 * @returns 問題の一覧（空なら問題なし）
 */
export function validateSprite(id: string, s: Sprite, paletteKeys: readonly string[]): string[] {
  const errs: string[] = [];
  const w = s.rows[0]?.length ?? 0;
  if (w === 0) errs.push(`${id}: rows が空です`);
  s.rows.forEach((row, y) => {
    if ([...row].length !== w) errs.push(`${id}: ${y}行目の幅が ${[...row].length}（1行目は ${w}）`);
    for (const ch of row) {
      if (!(ch in s.legend)) errs.push(`${id}: ${y}行目の文字「${ch}」が legend にありません`);
    }
  });
  for (const [ch, key] of Object.entries(s.legend)) {
    if (key !== null && !paletteKeys.includes(key)) errs.push(`${id}: legend「${ch}」のキー ${key} がパレットにありません`);
  }
  return errs;
}

/**
 * ドット絵の中身（<rect> の列）を作る。座標はドット単位。
 * @param flip 左右反転するか
 * @param override キー → 別のキー（色替え用）
 */
export function spriteRects(s: Sprite, colors: Colors, flip = false, override: Record<string, string> = {}): string {
  const { w } = spriteSize(s);
  const parts: string[] = [];
  s.rows.forEach((rowStr, y) => {
    const row = flip ? [...rowStr].reverse() : [...rowStr];
    let x = 0;
    while (x < w) {
      const ch = row[x] ?? '.';
      let key = s.legend[ch] ?? null;
      if (key && override[key]) key = override[key] ?? key;
      let run = 1;
      while (x + run < w && row[x + run] === ch) run++;
      if (key) {
        const fill = colors[key];
        if (fill) parts.push(`<rect x="${x}" y="${y}" width="${run}" height="1" fill="${fill}"/>`);
      }
      x += run;
    }
  });
  return parts.join('');
}

/**
 * ドット絵を SVG 文字列にする。
 * @param scale 拡大の倍率（整数）
 */
export function spriteToSvg(
  s: Sprite,
  colors: Colors,
  scale = 4,
  opts: { flip?: boolean; title?: string; override?: Record<string, string> } = {},
): string {
  if (!Number.isInteger(scale) || scale < 1) throw new Error('scale は1以上の整数にしてください');
  const { w, h } = spriteSize(s);
  const title = opts.title ?? s.name;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" ` +
    `shape-rendering="crispEdges" role="img" aria-label="${escapeAttr(title)}">` +
    spriteRects(s, colors, opts.flip, opts.override) +
    `</svg>`
  );
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** 場面の1枚の層。ドット絵か、塗りつぶしの四角。 */
export type SceneLayer =
  | { sprite: Sprite; x: number; y: number; flip?: boolean; override?: Record<string, string> }
  | { rect: [number, number, number, number]; key: string };

/**
 * いくつかのドット絵を重ねて1枚の場面にする（結果発表やシェアカードの絵）。
 * @param w 場面の幅（ドット）
 * @param h 場面の高さ（ドット）
 * @param layers 下から順に重ねる層
 * @param scale 拡大の倍率（整数）
 */
export function sceneToSvg(
  w: number,
  h: number,
  layers: readonly SceneLayer[],
  colors: Colors,
  scale = 4,
  title = '場面',
): string {
  if (!Number.isInteger(scale) || scale < 1) throw new Error('scale は1以上の整数にしてください');
  const body = layers
    .map((l) => {
      if ('rect' in l) {
        const [x, y, rw, rh] = l.rect;
        return `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" fill="${colors[l.key] ?? '#000'}"/>`;
      }
      return `<g transform="translate(${l.x} ${l.y})">${spriteRects(l.sprite, colors, l.flip, l.override)}</g>`;
    })
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" ` +
    `shape-rendering="crispEdges" role="img" aria-label="${escapeAttr(title)}">${body}</svg>`
  );
}

/** すべての色を1色に置き換える override を作る（シルエット用）。 */
export function silhouette(keys: readonly string[], to: string): Record<string, string> {
  return Object.fromEntries(keys.map((k) => [k, to]));
}
