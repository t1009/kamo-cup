/**
 * KAMO CUP は SG（D264。持ち主の「KAMOCUPはSG扱いにしてください。G1ってカードなってませんかね」）のテスト。
 * KAMO CUP の戦は、記録の格は G1（kessho）のまま（再現と賞金はそのまま）で、見せる札だけ「SG」にする。
 * 引退の記録（strip）に KAMO CUP の戦かどうかを残し、引退カードの戦績の札も「SG」にする。
 */
import { describe, expect, it } from 'vitest';
import { stageLabel } from '../src/pixel/kamo-card.ts';
import { stripOf } from '../src/server/kamo.ts';
import type { RaceRecord } from '../src/core/duckrace.ts';

/** その格の1戦の記録。 */
const rec = (stage: RaceRecord['stage'], place: number, extra: Partial<RaceRecord> = {}): RaceRecord => ({
  stage,
  place,
  training: 'rest',
  splits: [1, 1, 1],
  ...extra,
});

describe('KAMO CUP は SG（D264）', () => {
  it('引退カードの戦績の札: KAMO CUP の戦は「SG」、ふつうの G1 は「G1」', () => {
    expect(stageLabel({ stage: 'kessho', place: 1, cup: 0 }, false)).toBe('SG');
    expect(stageLabel({ stage: 'kessho', place: 1, cup: 0 }, true)).toBe('SG');
    expect(stageLabel({ stage: 'kessho', place: 1 }, false)).toBe('G1');
    expect(stageLabel({ stage: 'maiden', place: 3 }, false)).toBe('未');
  });

  it('引退の記録（strip）に、KAMO CUP の戦かどうかを残す', () => {
    const strip = JSON.parse(stripOf([rec('maiden', 1), rec('kessho', 1, { title: 3 }), rec('kessho', 1, { cup: 0 })])) as { stage: string; cup?: number }[];
    expect(strip[1]!.cup).toBeUndefined();
    expect(strip[2]!.cup).toBe(0);
    expect(strip[2]!.stage).toBe('kessho');
  });
});
