/**
 * KAMO CUP は、出走権をとったカモの最後の1戦（D227）のテスト。持ち主の声（2026-11-21）:
 * 「21時の回そのものをやめる」「KAMOCUPはレジェンドCPUとかで埋めてください。KAMOCUPに出走権を獲得しました→出走→引退という流れ」。
 * 決まりの版3から。G1 を勝つと出走権 → KAMO CUP（10羽立て。人のカモが足りない枠はレジェンドのカモ）→ 走ったら引退。出るかは選べる（D257。tests/duckkamocupask.test.ts）。
 */
import { describe, expect, it } from 'vitest';
import { LEGEND_NAMES, advance, hasKamoCupTicket, newCareer, nextField, raceOptions, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { KAMO_CUP_FIELD } from '../src/core/duckfield.ts';
import { sgDay } from '../src/core/duckcup.ts';
import { careerHead } from '../src/core/duckturn.ts';
import { missingChars } from '../src/pixel/text.ts';

const V3 = '2026-11-23';
const V2 = '2026-11-21';

/** そのクラスの1戦の記録。 */
const rec = (stage: Stage, place: number, extra: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1], ...extra });

/** G1 を勝ったカモ（未勝利 → 重賞 → G1 を勝つ）。 */
function g1Winner(date: string, key: string): Career {
  const c: Career = { ...newCareer(date, key), name: 'テスト' };
  return { ...c, stage: 'kessho', peak: 3, races: [rec('maiden', 1), rec('junkessho', 1), rec('kessho', 1)] };
}

describe('KAMO CUP の出走権（D227）', () => {
  it('G1 を勝つと出走権。まだ勝っていない・版2の日は、出走権がない', () => {
    expect(hasKamoCupTicket(g1Winner(V3, 'k1'))).toBe(true);
    const notYet: Career = { ...g1Winner(V3, 'k2'), races: [rec('maiden', 1), rec('junkessho', 1), rec('kessho', 2)] };
    expect(hasKamoCupTicket(notYet)).toBe(false);
    expect(hasKamoCupTicket(g1Winner(V2, 'k3'))).toBe(false);
  });

  it('出走権のあるカモの1つ目の札は KAMO CUP（ほかの札も選べる。D257）', () => {
    const opts = raceOptions(g1Winner(V3, 'k4'), 'k4');
    expect(opts[0]!.cup).toBe(0);
    expect(opts[0]!.grade).toBe('kessho');
  });

  it('KAMO CUP は10羽立て。人のカモが足りない枠は、レジェンドのカモ', () => {
    const c = g1Winner(V3, 'k5');
    const { field } = nextField(c, 'k5', 'run', raceOptions(c, 'k5')[0]);
    expect(KAMO_CUP_FIELD).toBe(10);
    expect(field).toHaveLength(KAMO_CUP_FIELD);
    const others = field.filter((e) => !e.isPlayer);
    for (const e of others) expect(LEGEND_NAMES).toContain(e.name);
    expect(new Set(others.map((e) => e.name)).size).toBe(others.length);
    // 人のカモ（自動マッチングの相手）がいれば、その枠は人のカモ
    const rival = { name: 'ほかの人', ability: others[0]!.ability, cond: 0, look: 3, owner: 'となりのたぬき', tactic: 'jizai' as const };
    const withRival = nextField(c, 'k5', 'run', raceOptions(c, 'k5')[0], 0, 'jizai', [rival]).field;
    expect(withRival.some((e) => e.name === 'ほかの人')).toBe(true);
    expect(withRival).toHaveLength(KAMO_CUP_FIELD);
  });

  it('レジェンドのカモの名前は9羽以上・重ならない・カードに描ける', () => {
    expect(LEGEND_NAMES.length).toBeGreaterThanOrEqual(KAMO_CUP_FIELD - 1);
    expect(new Set(LEGEND_NAMES).size).toBe(LEGEND_NAMES.length);
    for (const n of LEGEND_NAMES) expect(missingChars(n), n).toEqual([]);
  });

  it('KAMO CUP を走ったら引退。勝てば「KAMO CUP 優勝」、負けたら3着以内だけ「KAMO CUP 〇着」、4着以下は「G1 優勝」（D423）', () => {
    const won = advance(g1Winner(V3, 'k6'), rec('kessho', 1, { cup: 0 }));
    expect(won.stage).toBe('retired');
    expect(won.endReason).toBe('kanso');
    expect(careerHead(won)).toBe('KAMO CUP 優勝');
    const lost = advance(g1Winner(V3, 'k7'), rec('kessho', 4, { cup: 0 }));
    expect(lost.stage).toBe('retired');
    expect(careerHead(lost)).toBe('G1 優勝');
    expect(careerHead(advance(g1Winner(V3, 'k7'), rec('kessho', 3, { cup: 0 })))).toBe('KAMO CUP 3着');
  });

  it('版3の日は、10羽そろうのを待つ KAMO CUP（SG）の決まりではない', () => {
    expect(sgDay(V2)).toBe(true);
    expect(sgDay(V3)).toBe(false);
  });
});
