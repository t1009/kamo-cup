/**
 * レースの見せ場（D229。配信者が実況したくなる・切り抜きたくなる瞬間）のテスト。
 * 後ろから勝った「大逆転」と、自分のカモの「KAMO CUP 優勝」を、ゴールのときにカットインで見せる。
 */
import { describe, expect, it } from 'vitest';
import { COMEBACK_AT, COMEBACK_RANK, raceHighlight } from '../src/core/duckhighlight.ts';
import { RACE_LEN, type RaceResult } from '../src/core/duckrace.ts';

/** 6羽のレース。progress[i] は、先頭が COMEBACK_AT まで来たときの、i 番の位置（0〜1）。order は着順。 */
function race(progress: readonly number[], order: readonly number[]): RaceResult {
  const n = progress.length;
  const ticks = 100;
  const atTick = 70;
  const track = Array.from({ length: ticks }, (_, t) =>
    progress.map((p, i) => {
      // atTick までは、その位置に向かってまっすぐ。そのあとは着順どおりにゴールへ
      if (t <= atTick) return (p * RACE_LEN * t) / atTick;
      const rank = order.indexOf(i);
      return p * RACE_LEN + ((RACE_LEN * (1 + (n - rank) * 0.01) - p * RACE_LEN) * (t - atTick)) / (ticks - atTick);
    }),
  );
  return { track, lat: [], order: [...order], finish: order.map(() => ticks), splits: [], table: [], events: [], effects: [], obstacles: [] };
}

describe('レースの見せ場（D229）', () => {
  it(`先頭が ${COMEBACK_AT * 100}% のところで ${COMEBACK_RANK}番手より後ろにいたカモが勝つと「大逆転」`, () => {
    // 5番のカモ（添字4）は、そのとき最後から2番目
    const r = race([COMEBACK_AT, 0.65, 0.6, 0.55, 0.5, 0.45], [4, 0, 1, 2, 3, 5]);
    expect(raceHighlight(r, -1, false)).toBe('comeback');
  });

  it('前のほうにいたカモが勝つのは、大逆転ではない', () => {
    const r = race([COMEBACK_AT, 0.65, 0.6, 0.55, 0.5, 0.45], [1, 0, 2, 3, 4, 5]);
    expect(raceHighlight(r, -1, false)).toBeNull();
  });

  it('自分のカモが KAMO CUP を勝つと「KAMO CUP 優勝」（大逆転より先）', () => {
    const r = race([COMEBACK_AT, 0.65, 0.6, 0.55, 0.5, 0.45], [4, 0, 1, 2, 3, 5]);
    expect(raceHighlight(r, 4, true)).toBe('kamocup');
  });

  it('自分のカモが出ているレースでは、よその子の大逆転は出さない（D459。辛口レビューの「うちの子かと思ったら、知らない6番。ぬか喜び」）', () => {
    const r = race([COMEBACK_AT, 0.65, 0.6, 0.55, 0.5, 0.45], [4, 0, 1, 2, 3, 5]);
    expect(raceHighlight(r, 1, true)).toBeNull();
    expect(raceHighlight(r, 1, false)).toBeNull();
    expect(raceHighlight(r, 4, false)).toBe('comeback');
  });

  it('位置の記録がないレースは、見せ場なし（KAMO CUP 優勝はある）', () => {
    const r = { ...race([COMEBACK_AT, 0.6, 0.5, 0.4, 0.3, 0.2], [4, 0, 1, 2, 3, 5]), track: [] };
    expect(raceHighlight(r, -1, false)).toBeNull();
    expect(raceHighlight(r, 4, true)).toBe('kamocup');
  });
});
