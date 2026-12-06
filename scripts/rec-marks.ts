/**
 * 録画（scripts/duck-video.ts の KEEP_RAW=1 の raw/session.json）の時刻の読み方（D346。ロング動画・ショート・Remotion の材料で同じものを使う）。
 * コマには、ブラウザが描いた時刻（t）と届いた時刻（w）がある。見どころの印は手元の時計（w と同じ時計）で残している。
 * ほかのモジュールを読み込まない（テストからも読める）。
 */

/** 録画のコマ（t はブラウザが描いた時刻、w は届いた時刻。どちらも秒）。 */
export interface RecFrame {
  file: string;
  t: number;
  w: number;
}

/** 見どころの印（名前と、手元の時計の秒）。 */
export interface RecMark {
  name: string;
  w: number;
}

/** 手元の時計からコマの時刻（ブラウザの時計）へのずれ（秒。コマごとのずれの平均。コマがなければ 0）。 */
export function clockOffset(frames: readonly RecFrame[]): number {
  if (frames.length === 0) return 0;
  return frames.reduce((sum, f) => sum + (f.t - f.w), 0) / frames.length;
}

/** 印（name の at 番目。負の数は後ろから）の、コマの時刻（秒）に plus 秒足したところ。 */
export function markTime(frames: readonly RecFrame[], marks: readonly RecMark[], name: string, at = 0, plus = 0): number {
  const mark = marks.filter((m) => m.name === name).at(at);
  if (!mark) throw new Error(`見どころの印がありません: ${name}（${at}番目）`);
  return mark.w + clockOffset(frames) + plus;
}

/** その時刻に画面に出ていたコマ（その時刻より前で、いちばん新しいもの。はじめより前なら最初のコマ）。 */
export function frameAt(frames: readonly RecFrame[], t: number): string {
  let file = frames[0]?.file ?? '';
  for (const f of frames) {
    if (f.t > t) break;
    file = f.file;
  }
  return file;
}

/** コマの時刻 start（秒）から fps で数えた count コマの時刻を、手元の時計（印や自分のカモの記録と同じ物差し）にもどす（D359）。 */
export function localTimes(frames: readonly RecFrame[], start: number, count: number, fps: number): number[] {
  const off = clockOffset(frames);
  return Array.from({ length: count }, (_, k) => start + k / fps - off);
}

/**
 * コマ（ロング動画の材料）を、届いた時刻どおりの長さで並べ、全体を sec 秒にそろえる（足りなければ最後のコマをのばす）。
 * 録画のコマの時刻はたまに前後する（0.044秒の次が 0.028秒）ので、時刻の順に並べなおしてから数える（前は、そこで止めて前の画面をのばしていた。D371）。
 */
export function fitFrames(frames: { file: string; t: number }[], sec: number): { file: string; sec: number }[] {
  const sorted = frames.toSorted((a, b) => a.t - b.t);
  const out: { file: string; sec: number }[] = [];
  let used = 0;
  for (const [i, f] of sorted.entries()) {
    if (used >= sec) break;
    const next = sorted[i + 1];
    const take = Math.min(next ? next.t - f.t : sec - used, sec - used);
    // 同じ時刻のコマは、あとのコマだけを出す
    if (take <= 0) continue;
    out.push({ file: f.file, sec: take });
    used += take;
  }
  const last = out.at(-1);
  if (last && used < sec) last.sec += sec - used;
  return out;
}

/** 録画の倍率（CSS の1画素を、録画の何画素で撮るか。D351）と、録画のコマの大きさ（画素。CSS の 360×640 の3倍）。 */
export const REC_SCALE = 3;
/**
 * ゴールの印をとる実況の行（1着のゴールの言いまわし。src/core/ducktalk.ts）。前は「ゴールイン」だけでも合い、CPU のカモの名前「ゴールイン」で
 * スタートの実況にも印が立った（6回目のレビュー）ので、「先頭でゴールイン！」まで見る（名前に「！」は入らない）。
 */
export const GOAL_TALK = /1着|先頭でゴールイン！/;
export const REC_FRAME = { w: 1080, h: 1920 };

/** レースの絵の場所（CSS）。 */
export interface RecRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** レース中の自分のカモの場所（手元の時計の秒と、レースの絵の画素。scripts/shorts-kit.ts の sampleMine）。 */
export interface RecMine {
  w: number;
  x: number;
  y: number;
}

/** 録画の記録（raw/session.json）: コマ・見どころの印・レースの絵の場所・自分のカモの場所。 */
export interface RecSession {
  frames: RecFrame[];
  marks: RecMark[];
  raceRect?: RecRect | null;
  /** レースごとの絵の場所（スタートした時刻（手元の時計の秒）と場所。題名が2行になるなどで、レースごとに高さがずれる。D365）。 */
  raceRects?: { w: number; rect: RecRect }[];
  mine?: RecMine[];
}

/** 印（name の at 番目）のときのレースの絵の場所: その印より前にスタートした、いちばん新しいレースのもの。レースごとの記録がなければ raceRect。 */
export function raceRectFor(session: RecSession, name: string, at = 0): RecRect | null {
  const mark = session.marks.filter((m) => m.name === name).at(at);
  let rect: RecRect | null = null;
  for (const r of session.raceRects ?? []) if (mark && r.w <= mark.w) rect = r.rect;
  return rect ?? session.raceRect ?? null;
}
