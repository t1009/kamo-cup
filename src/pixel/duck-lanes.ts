/**
 * 作戦の絵（後ろから・まんなか・前へ の3列）の、カモの並べ方（D445）。
 * いちばん混んだ列でも重ならない大きさを1つ決め、みんなを同じ大きさで並べる。長さは画面の px。ただし、コースの上のはし（TRACKS・track）と VERGE は、ほかの絵のドット（1ドットは `FINE` px）。
 */

/** 作戦の絵の細かさ: ほかの絵の1ドット（2px）を、縦も横もいくつに分けるか。 */
export const FINE = 2;
/** カモの絵の1辺（ドット。帽子もふくむ）。 */
const BIRD = 16;
/** カモの1ドットの大きさ（大きいほうから試す）。 */
const SCALES = [4, 3, 2] as const;
/** コースの上のはしの高さ（空と柵が見える高さと、混んだときの低い高さ。ほかの絵のドット）。 */
const TRACKS = [20, 10] as const;
/** 柵の足もとから、土のコースが始まるまで（ほかの絵のドット）。 */
export const VERGE = 4;
/** いちばん奥のカモの足が、コースの上のはしから入る深さと、いちばん手前のカモの足もとの余白。 */
const STEP_IN = 8;
const FOOT = 4;
/** 並びごとの、左右へのずらし方（あいた幅に対する割合。左寄りと右寄りを、かわるがわる）。 */
const LEANS = [1 / 5, 4 / 5];
/** 相手が1羽だけの列で、その相手がいる深さ（いちばん奥が 0、手前が 1）。 */
const FAR = 0.45;
/** 自分の頭の上の、赤い印の高さ。 */
export const MARK = 8;

/** 絵の大きさ。 */
interface Size {
  width: number;
  height: number;
}
/** みんなの大きさ（scale は1ドットの px）と、コースの上のはし（track）。 */
export interface LaneLayout {
  scale: number;
  track: number;
}

/** 1つの列に、横に何羽・縦に何列、重ならずに入るか（start は、いちばん奥の列の上のはし）。 */
function roomOf(
  { width, height }: Size,
  { scale, track }: LaneLayout,
): { size: number; inner: number; start: number; depth: number; across: number; rows: number } {
  const size = BIRD * scale;
  const inner = Math.floor(width / 3) - 2;
  const start = Math.max(0, (track + VERGE) * FINE + STEP_IN - size);
  const depth = height - FOOT - start;
  return { size, inner, start, depth, across: Math.floor(inner / size), rows: Math.max(1, Math.floor((depth - MARK) / size)) };
}

/** いちばん混む列に most 羽いるときの、みんなの大きさ（重ならない中で、いちばん大きく。入りきらなければ、いちばん小さく）。 */
export function laneLayout(most: number, size: Size): LaneLayout {
  const all = SCALES.flatMap((scale) => TRACKS.map((track) => ({ scale, track })));
  const fits = all.find((layout) => {
    const { across, rows } = roomOf(size, layout);
    return across * rows >= most;
  });
  return fits ?? all.at(-1)!;
}

/** カモの count 羽を、何羽ずつの横の並びに分けるか（奥から順に）。2羽ずつを目安にし、半端は奥を少なくして、手前の自分がひとりにならないようにする。 */
function rowsOf(count: number, across: number, maxRows: number): number[] {
  const rows = Math.max(Math.ceil(count / across), Math.min(Math.ceil(count / 2), maxRows));
  return Array.from({ length: rows }, (_, row) => Math.floor((count + row) / rows));
}

/** 横の並びのあいだの長さ（left は、並びを除いた残り）。入りきらないとき（残りが負）は、負の長さで均等に重ね、奥と手前のはしは守る。 */
const betweenOf = (left: number, rows: number): number => (left < 0 ? left / Math.max(1, rows - 1) : left / rows);

/** 相手1羽と自分の場所。並べると列のはしに寄るので、相手は列のまんなかあたり、自分はそのすぐ手前に、少しだけ横へずらす（D446）。 */
function pairPlaces(left: number, { size, inner, start, depth }: { size: number; inner: number; start: number; depth: number }): { x: number; y: number }[] {
  const lean = Math.min((inner - size) / 2, size / 4);
  const middle = left + (inner - size) / 2;
  const near = start + depth - size;
  const far = Math.min(start + (depth - size) * FAR, near - size - MARK);
  return [
    { x: Math.floor(middle - lean), y: Math.floor(far) },
    { x: Math.floor(middle + lean), y: near },
  ];
}

/** カモの count 羽を、side の列（0 が後ろ・1 がまんなか・2 が前）に、奥から手前へ並べる場所。最後の1羽が、いちばん手前。 */
export function lanePlaces(count: number, side: number, area: Size, layout: LaneLayout): { x: number; y: number }[] {
  const { size, inner, start, depth, across, rows: maxRows } = roomOf(area, layout);
  const left = Math.floor((area.width / 3) * side) + 1;
  if (count === 2 && maxRows > 1) return pairPlaces(left, { size, inner, start, depth });
  const rows = rowsOf(count, across, maxRows);
  const free = depth - rows.length * size;
  // いちばん手前の並びの上には、自分の赤い印の分を空ける。残りは、並びのあいだに同じだけ分ける
  const spare = Math.max(0, Math.min(MARK, free));
  const between = betweenOf(free - spare, rows.length);
  const drop = Math.max(0, Math.min(between / 2, size / 4));
  return rows.flatMap((here, row) => {
    const top = start + Math.max(0, between / 2) + row * (size + between) + (row === rows.length - 1 ? spare : 0);
    const gap = Math.floor((inner - here * size) / here);
    // 横一列にそろわないように、並びごとに左右へ、1羽おきに手前へずらす。ひとりの並びは、列のまんなか
    const lean = here === 1 ? 1 / 2 : LEANS[(row + side) % 2]!;
    const shift = Math.floor(gap * lean);
    return Array.from({ length: here }, (_, k) => ({ x: left + shift + k * (size + gap), y: Math.floor(top + ((here - k) % 2) * drop) }));
  });
}
