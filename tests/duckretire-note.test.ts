/**
 * 最後のレースの結果の画面に、引退したことと理由を出す（D218）。
 * 持ち主の「F5を押すと引退しちゃった」: 未勝利戦の7戦目などで引退が決まっても、結果の画面は「1着まで あと〇秒」と「次へ」だけで、
 * 開き直して初めて引退が分かった。結果の画面で、このレースで引退したことと、その理由を伝える。
 */
import { describe, expect, it } from 'vitest';
import { GROWTH, SEASON_RACES, advance, newCareer, retireNote, growthOf, type Career, type RaceRecord } from '../src/core/duckrace.ts';

/** 1戦の記録（格と着順だけ）。 */
const rec = (stage: RaceRecord['stage'], place: number): RaceRecord => ({ stage, place, training: 'run', splits: [1, 1, 1] });

/** 着順を順に走らせる。 */
function run(c: Career, list: readonly RaceRecord[]): Career {
  return list.reduce((a, r) => advance(a, r), c);
}

describe('引退の理由のひとこと', () => {
  it('まだ走れるカモには、ひとことがない', () => {
    const c = run(newCareer('2026-11-21', 'r1'), [rec('maiden', 3)]);
    expect(c.stage).toBe('maiden');
    expect(retireNote(c)).toBe('');
  });

  it('未勝利戦を7戦で勝てなかった', () => {
    const c = run(
      newCareer('2026-11-21', 'r2'),
      Array.from({ length: SEASON_RACES }, () => rec('maiden', 4)),
    );
    expect(c.stage).toBe('retired');
    expect(retireNote(c)).toBe(`未勝利戦を${SEASON_RACES}戦で勝てなかったので、このレースで引退です`);
  });

  it('L で4着以下が続いた', () => {
    const c = run(newCareer('2026-11-21', 'r3'), [rec('maiden', 1), rec('yosen', 5), rec('yosen', 6), rec('yosen', 4)]);
    expect(c.stage).toBe('retired');
    expect(retireNote(c)).toBe('4着以下が続いたので、このレースで引退です');
  });

  it('成長の型の戦数で衰えきった（版2）', () => {
    let c: Career = newCareer('2026-11-21', 'r4');
    c = run(c, [rec('maiden', 1), rec('yosen', 1)]);
    const life = GROWTH[growthOf(c)].life;
    // 重賞で2着・3着をかわるがわる（4着以下が続かない）
    while (c.stage !== 'retired') c = advance(c, rec(c.stage === 'kessho' ? 'kessho' : 'junkessho', c.races.length % 2 ? 2 : 3));
    expect(c.races.length).toBe(life);
    expect(retireNote(c)).toBe('力を出しきって衰えたので、このレースで引退です');
  });

  it('自分で引退させたカモ（closeSeason）には、レースの理由を出さない', () => {
    const c = run(newCareer('2026-11-21', 'r5'), [rec('maiden', 3)]);
    expect(retireNote({ ...c, stage: 'retired', endReason: 'mishori' })).toBe('');
  });

  it('版1の日: 1日10戦に届いた', () => {
    let c: Career = newCareer('2026-11-14', 'r6');
    // L で2着・3着をかわるがわる（勝ち上がらず、4着以下も続かない）
    c = run(c, [rec('maiden', 1)]);
    while (c.stage !== 'retired') c = advance(c, rec('yosen', c.races.length % 2 ? 2 : 3));
    expect(c.races.length).toBe(10);
    expect(retireNote(c)).toBe('今日走れる10戦に届いたので、このレースで引退です');
  });
});
