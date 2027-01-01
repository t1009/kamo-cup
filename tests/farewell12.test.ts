/**
 * お別れの言葉の直し（D459 の8周目・9周目）のテスト。
 * 「同じ日の話を2回している」「7・8・6で3回続いているのに、なぜそこで引退しなかったのか」。
 */
import { describe, expect, it } from 'vitest';
import { careerMemories } from '../src/core/duckending.ts';
import { crownedNow, retireReasons } from '../src/core/duckfarewell.ts';
import { newCareer, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { memoryText } from '../src/web/duck/ending-view.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

/** その格の1戦。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'run', splits: [1, 1, 1], ...more });
/** 引退したカモ（版35の日）。 */
const retired = (races: RaceRecord[], more: Partial<Career> = {}): Career => ({ ...newCareer('2027-01-02', 'bye'), races, stage: 'retired', ...more });
/** 思い出の文。 */
const lines = (races: RaceRecord[]): string[] => careerMemories(retired(races)).map((memory) => memoryText(memory, null));

describe('デビュー戦の勝ち', () => {
  it('勝ち方まで1行で言い、「1戦目は…」と、もう一度言わない', () => {
    const said = lines([rec('maiden', 1, { margin: 0.01 }), rec('yosen', 7), rec('yosen', 6)]);
    expect(said[0]).toBe('デビュー戦を、くちばし差で勝った！');
    expect(said.filter((text) => text.includes('1戦目'))).toEqual([]);
    expect(lines([rec('maiden', 1, { margin: 0.1 }), rec('yosen', 7)])[0]).toBe('デビュー戦で、いきなり1着！');
  });
});

describe('はじめての勝ち', () => {
  it('勝ち方まで1行で言い、同じ日の話を、もう1行でしない', () => {
    const said = lines([rec('maiden', 5), rec('maiden', 4), rec('maiden', 6), rec('maiden', 1, { margin: 0.01 }), rec('yosen', 7)]);
    expect(said).toContain('3戦勝てずに、4戦目でついに1着。くちばし差だった');
    expect(said.filter((text) => text.includes('4戦目'))).toHaveLength(1);
  });
});

describe('結びの行', () => {
  it('ふつうの成績の結びも、カモごとにちがう言い方をする（「どのカモも『よく走りきった』」）', () => {
    const ends = [5, 6, 7].map((count) =>
      lines([rec('maiden', 1, { margin: 0.1 }), rec('maiden', 1, { margin: 0.1 }), ...Array.from({ length: count }, () => rec('yosen', 7))]).at(-1)!,
    );
    expect(new Set(ends.map((text) => text.replace(/^\d+戦\d+勝。/, ''))).size).toBe(3);
  });
});

/** 重賞を勝ったところまで。 */
const won = [rec('maiden', 1), rec('yosen', 1), rec('junkessho', 1)];
/** 強い時期を過ぎて、4着以下が3回続いたカモの、引退のわけ。 */
const worn = (races: RaceRecord[]): string[] => retireReasons(retired([...won, ...races], { outRun: 3 }));

describe('引退のわけ', () => {
  it('最後の大舞台を走ったカモにも、わけを言う', () => {
    expect(retireReasons(retired([...won, rec('kessho', 1), rec('kessho', 7, { cup: 0 })]))).toEqual(['KAMO CUP を走ったので、これで引退です']);
  });

  it('挑んだ負けをはさんで続いていたら、数えていないことを言う。はさんでいなければ言わない', () => {
    const plain = retired([...won, rec('junkessho', 7), rec('junkessho', 6)]);
    expect(retireReasons(plain)).toEqual(['6着以下が2回続いたので、このレースで引退です']);
    const dared = retired([...won, rec('junkessho', 7), rec('g2', 8, { plan: 'up' }), rec('junkessho', 6)]);
    expect(retireReasons(dared)).toEqual(['6着以下が2回続いたので、このレースで引退です', '格上や G1 に挑んだ負けは、続きに数えていません']);
  });

  it('4着以下の続きなら、挑んで4着・5着だった負けのことも言う。引退と関係のない昔の挑戦では言わない', () => {
    const dared = worn([rec('junkessho', 4), rec('g2', 5, { plan: 'up' }), rec('junkessho', 5), rec('junkessho', 4)]);
    expect(dared[0]).toMatch(/^4着以下が3回続いた/);
    expect(dared).toHaveLength(2);
    const old = worn([rec('junkessho', 7), rec('g2', 8, { plan: 'up' }), rec('junkessho', 1), rec('junkessho', 4), rec('junkessho', 5), rec('junkessho', 4)]);
    expect(old).toHaveLength(1);
  });

  it('自分で引退を決めたカモには、わけがない', () => {
    expect(retireReasons(retired([...won, rec('junkessho', 2)]))).toEqual([]);
  });
});

describe('最後の1戦で優勝したか', () => {
  it('KAMO CUP の1着だけが優勝。負けた日と、G1 を勝ったカモがふつうのレースで引退した日は、優勝ではない（わけを出す）', () => {
    const kanso = { endReason: 'kanso' } as const;
    expect(crownedNow(retired([...won, rec('kessho', 1), rec('kessho', 1, { cup: 0 })], kanso))).toBe(true);
    expect(crownedNow(retired([...won, rec('kessho', 1), rec('kessho', 7, { cup: 0 })], kanso))).toBe(false);
    expect(crownedNow(retired([...won, rec('kessho', 1), rec('junkessho', 1)], kanso))).toBe(false);
    expect(crownedNow(retired([...won, rec('kessho', 1)], { stage: 'kessho' }))).toBe(false);
  });
});

describe('英語', () => {
  it('天気と、作戦を忘れた行が、ふつうの英語になる', () => {
    expect(toEnglish('晴れの海辺コース。6羽のゲートが開いた！')).toBe('Sunny skies over the Seaside Course. The gates open for 6 ducks!');
  });
});
