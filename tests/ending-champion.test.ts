/**
 * 勝って引退するカモのお別れ（D459。辛口レビュー4周目）のテスト。10人中9人が「全勝で優勝したカモと、8着で終わったカモの式が同じ」。
 */
import { describe, expect, it } from 'vitest';
import { careerMemories, farewellHead, farewellSky, shownHead, type Memory } from '../src/core/duckending.ts';
import { classIndex, growthOf, newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { DERBY_CUP } from '../src/core/duckyoung.ts';
import { memoryText } from '../src/web/duck/ending-view.ts';

/** その格の1戦。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'run', splits: [1, 1, 1], ...more });
/** その戦績のカモ。 */
const duck = (races: RaceRecord[], base: Career = newCareer('2027-01-02', 'champion')): Career => ({ ...base, races });
/** その戦績のカモの思い出。 */
const memories = (races: RaceRecord[], base?: Career): Memory[] => careerMemories(duck(races, base));
/** 思い出の種類のならび。 */
const keys = (races: RaceRecord[], base?: Career) => memories(races, base).map((m) => m.key);

/** 結びの言い方。 */
const closing = (races: RaceRecord[]) => memories(races).at(-1)!.closing;

/** 未勝利から G1 まで、つづけて勝つ3戦。 */
const RISE = [rec('maiden', 1), rec('yosen', 1), rec('junkessho', 1, { title: 2 })];
/** くちばし差の G1 の勝ち。 */
const G1_WIN = rec('kessho', 1, { title: 3, margin: 0.01 });
/** 出だしでおくれて差し切った KAMO DERBY。 */
const DERBY_WIN = rec('kessho', 1, { cup: DERBY_CUP, margin: 0.1, firstRank: 8 });
/** 惜しかった KAMO CUP の2着。 */
const CUP_SECOND = rec('kessho', 2, { cup: 0, margin: 0.06, gap: 0.3 });

describe('最後の大舞台', () => {
  it('KAMO CUP・KAMO DERBY を走ったカモは、結びの前に、その話をする（「最後の一戦を語らない引退式があるか」）', () => {
    const lines = memories([...RISE, G1_WIN, CUP_SECOND]);
    expect(lines.at(-2)).toMatchObject({ key: 'final', place: 2, cup: 0 });
    expect(memoryText(lines.at(-2)!, null)).toBe('最後の KAMO CUP は2着。1着まで、あと0.3秒だった');
    const won = memories([...RISE, G1_WIN, DERBY_WIN]).at(-2)!;
    expect(memoryText(won, null)).toBe('最後の KAMO DERBY は、出だしでおくれながら差し切って優勝！');
  });

  it('大きく離された着順なら、差は言わない', () => {
    const far = memories([...RISE, G1_WIN, rec('kessho', 9, { cup: 0, margin: 0.8, gap: 4.6 })]).at(-2)!;
    expect(memoryText(far, null)).toBe('最後の KAMO CUP は9着。強い相手と走りきった');
  });
});

describe('G1 の勝ち', () => {
  it('同じ G1 の勝ちを、2行で言わない。レースの名前と勝ち方を、1行で言う', () => {
    const lines = memories([...RISE, G1_WIN]);
    // 負けなしは結びで言うので、連勝も言わない
    expect(lines.map((m) => m.key)).toEqual(['debutWin', 'climb', 'g1win', 'races']);
    expect(
      memoryText(
        lines.find((m) => m.key === 'g1win')!,
        null,
      ),
    ).toMatch(/（G1）を、くちばし差で勝った！ 頂点に立った$/);
  });

  it('G1 を勝ったカモに「いちばん強くなるのは、まだこれからだった」と言わない（喜びに水をさす）', () => {
    const base = Array.from({ length: 50 }, (_, k) => newCareer('2027-01-02', `late-${String(k)}`)).find((c) => growthOf(c) === 'bansei')!;
    expect(keys([rec('maiden', 3)], base)).toContain('notYet');
    expect(keys([...RISE, G1_WIN], base)).not.toContain('notYet');
  });

  it('走っていない G1 を、かけ上がったと言わない（G2 で2着に入ってクラスだけ上がり、G1 に出ないまま引退したカモ）', () => {
    const climb = memories([...RISE, rec('g2', 1), rec('g2', 8), rec('g2', 9)]).find((m) => m.key === 'climb')!;
    expect(climb.labels).not.toContain('G1');
  });
});

describe('結びと、式の場所', () => {
  it('優勝して終わったカモ・負けなしのカモは、G1 を勝って最後に負けたカモと、結びを変える', () => {
    expect(closing([...RISE, G1_WIN, CUP_SECOND])).toBe('top');
    expect(closing([rec('maiden', 3), ...RISE, G1_WIN, DERBY_WIN])).toBe('crown');
    expect(closing([...RISE, G1_WIN, DERBY_WIN])).toBe('perfect');
  });

  it('2連勝は、わざわざ言わない（「付け足しにしか見えない」）', () => {
    expect(keys([rec('maiden', 3), rec('maiden', 1), rec('yosen', 1), rec('junkessho', 5)])).not.toContain('streak');
  });

  it('G1 を勝ったカモは表彰台で、ほかのカモは夕焼けで送る', () => {
    expect(farewellSky(duck([...RISE, G1_WIN, CUP_SECOND]))).toBe('won');
    expect(farewellSky(duck([rec('maiden', 4), rec('maiden', 1)]))).toBe('won');
    expect(farewellSky(duck([...RISE, rec('kessho', 2)]))).toBe('dusk');
  });

  it('いちばん大きな勝ちを、絵の上に出す（優勝・G1・重賞。なければ出さない）', () => {
    expect(farewellHead({ ...duck([...RISE, G1_WIN, DERBY_WIN]), endReason: 'kanso' })).toBe('KAMO DERBY 優勝');
    expect(farewellHead(duck([...RISE, G1_WIN, CUP_SECOND]))).toBe('G1 優勝');
    expect(farewellHead(duck([...RISE, rec('kessho', 2)]))).toBe('G3 勝ち');
    expect(farewellHead(duck([rec('maiden', 4)]))).toBeNull();
  });

  it('引退カードの成績の札と、同じ言葉にする（お別れは「G2 勝ち」、次のカードは「G1 2着」だった。「ボタン1つで看板が変わる」）', () => {
    const second = { ...duck([...RISE, rec('kessho', 2)]), peak: classIndex('kessho') };
    expect(shownHead(second)).toBe('G1 2着');
    expect(farewellHead(second)).toBe('G1 2着');
    // G1 を勝ったカモは、そのあとの大舞台の着順より、G1 の優勝を言う
    const champion = { ...duck([...RISE, G1_WIN, CUP_SECOND]), endReason: 'kanso' as const };
    expect(shownHead(champion)).toBe('G1 優勝');
    expect(farewellHead(champion)).toBe('G1 優勝');
  });
});
