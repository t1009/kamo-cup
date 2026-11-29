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
