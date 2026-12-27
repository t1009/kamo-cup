/**
 * 引退カードの、着順の帯（D419 で作り直した。前は1戦ずつのマスの下に小さくクラスを書いていて、20戦も走ると数字がマスにぎゅうぎゅうで、クラスも読めなかった）。
 * 続けて走った同じクラスの戦を1つのかたまりにし、はじめにクラスの札（色つき）、そのあとに着順を並べる。1段に入らなければ2段にする。
 */
import type { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';

/** 1戦の着順と、クラスの札の字。 */
export interface StripRace {
  label: string;
  place: number;
}
/** 帯に並べる1マス（クラスの札か、着順）。x は左はし。row は段（0 から）。 */
export interface StripCell {
  text: string;
  chip: boolean;
  x: number;
  row: number;
  width: number;
}
/** 帯のマスの大きさ。 */
export interface StripSize {
  /** マスの高さと、字の倍率。 */
  height: number;
  scale: number;
  /** 着順のマスの幅・クラスの札の字の左右のすきま・かたまりとかたまりのあいだ・段のあいだ。 */
  cell: number;
  pad: number;
  gap: number;
  lineGap: number;
}

/** 字の高さ（倍率をかける前のドット）。 */
const GLYPH = 16;
/** マスのふちの太さ（画素）。 */
const EDGE = 4;

/** 着順のマスの、地と字の色（1着は金・2着はクリーム・3着は木、ほかは暗い地に。字はクリームで、縮んでも読めるように）。 */
const PLACE_TONE: Readonly<Record<number, readonly [string, string]>> = { 1: ['yellow', 'ink'], 2: ['cream', 'ink'], 3: ['wood', 'ink'] };
const OTHER_TONE = ['dusk', 'cream'] as const;
/** クラスの札の、地と字の色。 */
const CLASS_TONE: Readonly<Record<string, readonly [string, string]>> = {
  L: ['moss', 'white'],
  G3: ['sea', 'white'],
  G2: ['bark', 'white'],
  G1: ['red', 'white'],
  SG: ['orange', 'ink'],
};
const MAIDEN_TONE = ['stone', 'ink'] as const;

/** 続けて走った同じクラスの戦を、1つにまとめる。 */
export function groupRaces(races: readonly StripRace[]): { label: string; places: number[] }[] {
  const groups: { label: string; places: number[] }[] = [];
  for (const { label, place } of races) {
    const last = groups.at(-1);
    if (last?.label === label) last.places.push(place);
    else groups.push({ label, places: [place] });
  }
  return groups;
}

/** 札の字は、着順の字より1つ小さく（字の倍率）。 */
const chipScale = (size: StripSize): number => Math.max(1, size.scale - 1);

/** マスを左から並べる（段の終わりで、かたまりが続くときは、次の段のはじめにもクラスの札を書く）。 */
export function layStrip(races: readonly StripRace[], width: number, size: StripSize): { cells: StripCell[]; rows: number } {
  const cells: StripCell[] = [];
  let x = 0;
  let row = 0;
  for (const { label, places } of groupRaces(races)) {
    const chipWidth = textWidth(label) * chipScale(size) + size.pad * 2;
    let open = false;
    for (const place of places) {
      if (x > 0 && x + (open ? 0 : chipWidth) + size.cell > width) {
        row++;
        x = 0;
        open = false;
      }
      if (!open) {
        cells.push({ text: label, chip: true, x, row, width: chipWidth });
        x += chipWidth;
        open = true;
      }
      cells.push({ text: String(place), chip: false, x, row, width: size.cell });
      x += size.cell;
    }
    x += size.gap;
  }
  return { cells, rows: row + 1 };
}

/** 大きいほうから試して、決めた段の数に入るもの（どれも入らなければ、いちばん小さいもの）。 */
export function fitStrip(races: readonly StripRace[], width: number, sizes: readonly (StripSize & { rows: number })[]): StripSize {
  return sizes.find((size) => layStrip(races, width, size).rows <= size.rows) ?? sizes.at(-1)!;
}

/** 帯を描く（box の中の、上下の真ん中に。center なら左右も真ん中に）。 */
export function drawStrip(
  r: Raster,
  races: readonly StripRace[],
  box: { x: number; y: number; width: number; height: number },
  size: StripSize,
  center = false,
): void {
  const { cells, rows } = layStrip(races, box.width, size);
  const line = size.height + size.lineGap;
  const top = box.y + Math.round((box.height - rows * line + size.lineGap) / 2);
  const ends = Array.from({ length: rows }, (_, row) => Math.max(...cells.filter((cell) => cell.row === row).map((cell) => cell.x + cell.width)));
  for (const cell of cells) {
    const left = box.x + (center ? Math.round((box.width - ends[cell.row]!) / 2) : 0) + cell.x;
    const y = top + cell.row * line;
    const [ground, ink] = cell.chip ? (CLASS_TONE[cell.text] ?? MAIDEN_TONE) : (PLACE_TONE[Number(cell.text)] ?? OTHER_TONE);
    r.rect(left, y, cell.width, size.height, 'ink');
    // 札は左のはしまで塗り、着順のマスとつながって見えるようにする
    r.rect(left + (cell.chip ? EDGE : 0), y + EDGE, cell.width - (cell.chip ? EDGE : 0) - EDGE, size.height - EDGE * 2, ground);
    const wide = textWidth(cell.text);
    const scale = cell.chip ? chipScale(size) : Math.min(size.scale, Math.max(1, Math.floor((cell.width - EDGE * 2) / wide)));
    drawText(
      r,
      cell.text,
      left + Math.round((cell.width - EDGE - wide * scale) / 2) + (cell.chip ? EDGE / 2 : 0),
      y + Math.round((size.height - GLYPH * scale) / 2),
      ink,
      scale,
    );
  }
}
