/**
 * お別れの山場（D459 の10周目）のテスト。「どの行も同じ大きさの白い字で、山がない」「G1 に3回挑んだ話が1行もない」「最後の1戦は0.3秒差の2着だったのに、ひとことも無い」。
 */
import { describe, expect, it } from 'vitest';
import { brightest, careerMemories, type Memory } from '../src/core/duckending.ts';
import { newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { memoryText } from '../src/web/duck/ending-view.ts';

/** その格の1戦。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'run', splits: [1, 1, 1], ...more });
/** その戦績のカモ。 */
const duck = (races: RaceRecord[]): Career => ({ ...newCareer('2027-01-02', 'peak'), races });
/** 思い出の文。 */
const lines = (races: RaceRecord[]): string[] => careerMemories(duck(races)).map((memory) => memoryText(memory, null));
/** いちばん光る行（何戦目か）。 */
const peak = (races: RaceRecord[]): Pick<Memory, 'key' | 'n'> | undefined => brightest(duck(races));

/** 未勝利・L・重賞を勝ったところまで。 */
const RISE = [rec('maiden', 3), rec('maiden', 1, { margin: 0.1 }), rec('yosen', 1, { margin: 0.1 }), rec('junkessho', 1, { margin: 0.01, title: 2 })];

describe('いちばん光る行', () => {
  it('最後の大舞台の勝ち → G1 の勝ち → いちばん上のクラスの勝ちの順に選び、何戦目かを持つ', () => {
    const g1 = rec('kessho', 1, { margin: 0.1, title: 1 });
    expect(peak([...RISE, g1, rec('kessho', 12, { cup: 0, margin: 1 })])).toMatchObject({ key: 'g1win', n: 5 });
    expect(peak([...RISE, g1, rec('kessho', 1, { cup: 0, margin: 0.1 })])).toMatchObject({ key: 'final', n: 6 });
    expect(peak([...RISE, rec('g2', 7)])).toMatchObject({ n: 4 });
  });

  it('1勝のカモは、はじめての勝ち。勝てなかったカモは、光る行がない', () => {
    expect(peak([rec('maiden', 4), rec('maiden', 1), rec('yosen', 6)])).toMatchObject({ key: 'firstWin', n: 2 });
    expect(peak([rec('maiden', 1), rec('yosen', 6)])).toMatchObject({ key: 'debutWin', n: 1 });
    expect(peak([rec('maiden', 4), rec('maiden', 2)])).toBeUndefined();
  });
});

describe('言い落としていた話', () => {
  it('勝てなかった G1 は、惜しくなくても、挑んだ数と着順を言う', () => {
    const far = (place: number) => rec('kessho', place, { margin: 1.2 });
    expect(lines([...RISE, far(8), far(7), far(10)])).toContain('G1 に3回挑んだ。8着・7着・10着');
    expect(lines([...RISE, far(8)])).toContain('G1 に挑んで8着。大きな舞台だった');
    expect(lines([...RISE, rec('kessho', 1, { margin: 0.1 }), far(8)]).join('')).not.toMatch(/挑んだ/);
  });

  it('最後の1戦が2着・3着なら、そのことを言う（4着以下や、ほかの行で言った日なら、言わない）', () => {
    const last = rec('yosen', 2, { margin: 0.05, gap: 0.3, title: 1 });
    const said = lines([rec('maiden', 1, { margin: 0.1 }), rec('yosen', 6), last]);
    expect(said.at(-2)).toMatch(/^最後の .+ は2着。1着まで、あと0\.3秒だった$/);
    expect(lines([rec('maiden', 4), rec('maiden', 3, { margin: 0.05, gap: 0.3 })]).at(-2)).toBe('最後の1戦は3着。1着まで、あと0.3秒だった');
    expect(lines([rec('maiden', 1), rec('yosen', 4, { margin: 0.05 })]).join('')).not.toMatch(/最後の/);
    expect(lines([rec('maiden', 1), rec('yosen', 2, { margin: 0.01 })]).join('')).not.toMatch(/最後の/);
  });

  it('昇級したり、わざを覚えたりした次の1戦が最後でも、その惜しい2着を言う', () => {
    const last = rec('yosen', 2, { margin: 0.05, gap: 0.3, title: 1 });
    expect(lines([rec('maiden', 4), rec('maiden', 1), last]).join('')).toMatch(/最後の .+ は2着/);
    expect(lines([rec('maiden', 1), rec('yosen', 6), { ...last, learned: ['dash'] }]).join('')).toMatch(/最後の .+ は2着/);
  });

  it('覚醒しても勝てなかった日は、「すごい力を見せた」とほめず、着順を言う', () => {
    expect(lines([rec('maiden', 1), rec('junkessho', 6, { awake: true, title: 1 })]).join('')).toMatch(/で覚醒した。その日は6着/);
  });
});

describe('行の数', () => {
  it('話すことが多いカモには、昇級・わざの行を言わない（「事務連絡」に見えた）', () => {
    const busy = [...RISE, rec('g2', 1, { margin: 2, learned: ['dash'] }), rec('kessho', 1, { margin: 0.1 }), rec('kessho', 6, { cup: 0, margin: 1 })];
    const keys = careerMemories(duck(busy)).map((memory) => memory.key);
    expect(keys).not.toContain('climb');
    expect(keys).not.toContain('waza');
    expect(keys.length).toBeLessThanOrEqual(7);
  });

  it('クラスが上がったのは、そのクラスをはじめて走った日でなく、上がった日で数える（結果の「G1へ昇級！」と1戦ずれていた）', () => {
    expect(lines([rec('maiden', 1), rec('yosen', 1), rec('junkessho', 5)])).toContain('2戦で、L・重賞のクラスへ上がった');
  });
});
