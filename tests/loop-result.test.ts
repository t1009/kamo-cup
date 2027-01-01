/**
 * 結果の画面で、選んだことの答え合わせと、次につながることを言う（D454。レビューの「選んだ位置が結果のどこにも出ない」「運が4戦続く」「線が途中まで隠れている」）。
 */
import { describe, expect, it } from 'vitest';
import type { PlaceReason } from '../src/core/duckreason.ts';
import { TIP } from '../src/core/duckreasonwords.ts';
import { newCareer, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { g1Closer } from '../src/web/duck/closer-view.ts';
import { placeSummaryHtml } from '../src/web/duck/reason-view.ts';
import { outCountText } from '../src/web/duck/status.ts';

/** 着順のわけ（見せ方に使うところだけ）。 */
const reason = (more: Partial<PlaceReason> = {}): PlaceReason =>
  ({ fact: '転んだのが響いた', words: {}, seed: 0, sided: true, ran: 'jizai', tip: { text: TIP.accident }, ...more }) as PlaceReason;
/** 画面の見せ方。 */
const view = { place: '4着', retired: false, planned: true };

describe('どこを走ったか', () => {
  it.each([
    ['senko', '前へ行った'],
    ['jizai', 'まんなかを走った'],
    ['sashi', '後ろから行った'],
  ] as const)('%s: 見出しの横に「%s」', (ran, said) => {
    expect(placeSummaryHtml(reason({ ran }), view)).toContain(said);
  });
  it('作戦を忘れた日は、そのことも言う。わけの1行で言ったなら、くり返さない', () => {
    expect(placeSummaryHtml(reason({ forgot: true }), view)).toContain('作戦を忘れて、まんなかを走った');
    expect(placeSummaryHtml(reason({ forgot: true, fact: '作戦を忘れて、ペースに合わなかった' }), view).match(/作戦を忘れて/g)).toHaveLength(1);
  });
  it('選ばない1戦目と、読み合いのない前の決まりでは出さない', () => {
    expect(placeSummaryHtml(reason({ debut: true }), view)).not.toContain('data-ran');
    expect(placeSummaryHtml(reason({ sided: false }), view)).not.toContain('data-ran');
  });
});

/** その着順と、1着との差（計算の秒）の1戦。 */
const run = (stage: RaceRecord['stage'], place: number, margin = 0.1): RaceRecord => ({ stage, place, margin, training: 'run', splits: [] });
/** その記録のカモ。 */
const duck = (races: RaceRecord[], more: Partial<Career> = {}): Career => ({ ...newCareer('2027-01-02', 'loop'), stage: 'kessho', races, ...more });

describe('G1 の1着に近づいた', () => {
  it('前のいちばん惜しかった G1 より差がちぢんだら、その秒を言う', () => {
    expect(g1Closer(duck([run('kessho', 6, 0.3), run('g2', 3, 0.01), run('kessho', 4, 0.1)]))).toMatch(/^G1 の1着に、前より \d\.\d秒 近づいた$/);
  });
  it('はじめての G1・ちぢんでいない・勝った・G1 でない・記録がないときは、言わない', () => {
    expect(g1Closer(duck([run('kessho', 4, 0.1)]))).toBe('');
    // 大きく離された日は、前より近くても、近づいたとは言わない（D460。「3.9秒も離されて『近づいた』」）
    expect(g1Closer(duck([run('kessho', 8, 0.9), run('kessho', 7, 0.65)]))).toBe('');
    expect(g1Closer(duck([run('kessho', 4, 0.1), run('kessho', 5, 0.3)]))).toBe('');
    expect(g1Closer(duck([run('kessho', 1, 0.1), run('kessho', 5, 0.3)]))).toBe('');
    expect(g1Closer(duck([run('kessho', 4, 0.3), run('kessho', 1, 0.1)]))).toBe('');
    expect(g1Closer(duck([run('kessho', 4, 0.3), run('g2', 2, 0.1)]))).toBe('');
    expect(g1Closer(duck([{ ...run('kessho', 4), margin: undefined }, run('kessho', 4, 0.1)]))).toBe('');
  });
  it('近づいた日は、運の話のかわりに言う。ほかの一手なら、ならべて言う', () => {
    const closer = 'G1 の1着に、前より 0.4秒 近づいた';
    const luck = placeSummaryHtml(reason(), { ...view, closer });
    expect(luck).toContain(closer);
    expect(luck).not.toContain('data-why-tip');
    const both = placeSummaryHtml(reason({ tip: { text: TIP.suitFront } }), { ...view, closer });
    expect(both).toContain(closer);
    expect(both).toContain('data-why-tip');
  });
});

/** 重賞のクラスのカモ（G1 のクラスは、挑める回数で決まるので数えない。D455）。 */
const graded = (races: RaceRecord[], more: Partial<Career> = {}): Career => duck(races, { stage: 'junkessho', ...more });

describe('引退の線を、数えはじめから見せる', () => {
  it('4着以下の1回目に、あと何回で引退かを言う（数えるのは強い時期を過ぎてからなので、「1回」と言うと着順の並びと食いちがう）', () => {
    expect(outCountText(graded([run('g2', 4)], { outRun: 1 }), null)).toBe('4着以下が、あと2回続くと引退');
  });
  it('G1 のクラスでは、4着以下を数えない（D455）', () => {
    expect(outCountText(duck([run('g2', 4)], { outRun: 1 }), null)).toBe('');
  });
  it('6着以下の予告が出る日にも、4着以下を数えはじめたことを言う（次で急に「次も4着以下なら」と言わない）', () => {
    expect(outCountText(graded([run('g2', 6)], { outRun: 1 }), { kind: 'lose', from: 6 })).toBe('4着以下が、あと2回続くと引退');
    expect(outCountText(graded([run('g2', 6)], { outRun: 1 }), { kind: 'last' })).toBe('');
  });
  it('次で引退になりうる日（別の1行が出る）・数えていない日・引退した日は、言わない', () => {
    expect(outCountText(graded([run('g2', 4)], { outRun: 2 }), { kind: 'lose', from: 4 })).toBe('');
    expect(outCountText(graded([run('g2', 4)], { outRun: 0 }), null)).toBe('');
    expect(outCountText(graded([run('g2', 4)], { outRun: 1, stage: 'retired' }), null)).toBe('');
    // 続いても引退しないクラス
    expect(outCountText(graded([run('maiden', 4)], { outRun: 1, stage: 'maiden' }), null)).toBe('');
  });
});
