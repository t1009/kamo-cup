/**
 * 育ててつくスタミナを減らし、20戦目で G1 を勝ったら KAMO CUP の1戦だけ走れる決まり（決まりの版30。D432）のテスト。
 * 持ち主の声（2026-12-28）:「ちょっと難易度下がっちゃったんかな」「20戦目でG1を勝っても強制引退ってつらいね」。
 */
import { describe, expect, it } from 'vitest';
import {
  advance,
  closeSeason,
  dayRaceCap,
  hasKamoCupTicket,
  kamoCupOnly,
  newCareer,
  raceOptions,
  retireNote,
  retireRisk,
  type Career,
  type RaceRecord,
  type Stage,
} from '../src/core/duckrace.ts';
import { LAST_CUP_RULES, dayBeforeRules, rulesFor, rulesFrom } from '../src/core/duckrules.ts';
import { staminaAfter } from '../src/core/duckstamina.ts';
import { pageHtml } from '../src/web/duck/pages.ts';

const DAY = rulesFrom(LAST_CUP_RULES);
const OLD_DAY = dayBeforeRules(LAST_CUP_RULES);
const BEFORE = LAST_CUP_RULES - 1;
const KEY = 'last-cup-key';

/** その格・着順の1戦。 */
const rec = (stage: Stage, place: number, extra: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'rest', splits: [1, 1, 1], ...extra });
/** G1 のクラスで、G1 を勝てないまま19戦を走ったカモ。 */
const beforeLast = (day = DAY): Career => ({
  ...newCareer(day, KEY),
  name: 'だんご',
  stage: 'kessho',
  peak: 3,
  races: [rec('maiden', 1), rec('yosen', 1), rec('junkessho', 1), ...Array.from({ length: 16 }, () => rec('kessho', 2))],
});

/** その決まりの版で、「きたえる」「格上に挑む」「勝ちにいく」の1戦ごとにつくスタミナ。 */
const gains = (rules: number): number[] => (['drill', 'up', 'win'] as const).map((plan) => Number((staminaAfter(rules, 6, plan) - 6).toFixed(2)));

describe('育ててつくスタミナ（版30）', () => {
  it('2026-12-30 の卵から', () => {
    expect(rulesFor('2026-12-29')).toBe(BEFORE);
    expect(rulesFor('2026-12-30')).toBe(LAST_CUP_RULES);
  });
  it('「きたえる」も「格上に挑む」も 0.15。「勝ちにいく」ではつかない。前の卵は 0.3 と 0.2 のまま', () => {
    expect(gains(LAST_CUP_RULES)).toEqual([0.15, 0.15, 0]);
    expect(gains(BEFORE)).toEqual([0.3, 0.2, 0]);
  });
});

describe('20戦目で G1 を勝ったら、KAMO CUP の1戦だけ走れる（版30）', () => {
  it('引退せずに出走権がもらえて、次は KAMO CUP だけ。走ったら引退', () => {
    const won = advance(beforeLast(), rec('kessho', 1));
    expect(won.races).toHaveLength(20);
    expect(won.stage).toBe('kessho');
    expect(hasKamoCupTicket(won)).toBe(true);
    expect(kamoCupOnly(won)).toBe(true);
    expect(raceOptions(won, KEY).map((x) => x.cup)).toEqual([0]);
    expect(retireRisk(won, 'kessho')).toEqual({ kind: 'last' });
    const after = advance(won, rec('kessho', 1, { cup: 0 }));
    expect([after.stage, after.endReason, after.races.length]).toEqual(['retired', 'kanso', 21]);
  });
  it('KAMO CUP に出ずに引退したら、自分で決めた引退なので、理由のひとことは出さない', () => {
    const left = closeSeason(advance(beforeLast(), rec('kessho', 1)));
    expect([left.stage, left.endReason]).toEqual(['retired', 'kanso']);
    expect(retireNote(left)).toBe('');
  });
  it('勝てなければ、G2・G3 を勝っても、今までどおり20戦で引退', () => {
    for (const last of [rec('kessho', 2), rec('g2', 1), rec('junkessho', 1)]) {
      const done = advance(beforeLast(), last);
      expect(done.stage).toBe('retired');
      expect(retireNote(done)).toBe('今日走れる20戦に届いたので、このレースで引退です');
    }
  });
  it('走る前の知らせは、G1 なら「勝てなければ引退」、ほかの格なら「最後のレース」', () => {
    expect(retireRisk(beforeLast(), 'kessho')).toEqual({ kind: 'lose', from: 2 });
    expect(retireRisk(beforeLast(), 'g2')).toEqual({ kind: 'last' });
  });
  it('サーバーが数える1日の上限も、KAMO CUP の分だけ1戦多い', () => {
    expect(dayRaceCap(DAY)).toBe(21);
    expect(dayRaceCap(OLD_DAY)).toBe(20);
  });
  it('前の日の卵は、前のまま（20戦目で G1 を勝っても引退）', () => {
    expect(advance(beforeLast(OLD_DAY), rec('kessho', 1)).stage).toBe('retired');
  });
  it('遊び方に書いてある（日本語と英語）。前の決まりの卵には書かない', () => {
    for (const [en, line] of [
      [false, '20戦目で G1 を勝ったら'],
      [true, 'winning a G1 in race 20'],
    ] as const) {
      expect(pageHtml('how', '', '', en, DAY)).toContain(line);
      expect(pageHtml('how', '', '', en, OLD_DAY)).not.toContain(line);
    }
  });
});
