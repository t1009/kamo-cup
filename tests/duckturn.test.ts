/**
 * 1レース分の手順（playTurn）のテスト。画面とサーバーが同じ結果になることの土台。
 */
import { describe, expect, it } from 'vitest';
import { newCareer, raceOptions, type Career } from '../src/core/duckrace.ts';
import { playTurn, prepareTurn, quizHits, validChoice, validQuiz, type TurnChoice } from '../src/core/duckturn.ts';

/** 最後まで同じ方針で走らせる（手順の記録も返す）。 */
function career(key: string, eggNo = 0): { c: Career; log: TurnChoice[] } {
  let c = newCareer('2026-11-13', key, eggNo);
  const log: TurnChoice[] = [];
  const ts = ['run', 'swim', 'fly', 'rest'] as const;
  for (let k = 0; c.stage !== 'retired' && k < 20; k++) {
    const choice: TurnChoice = {
      option: raceOptions(c, key).length - 1,
      training: ts[k % 4]!,
      food: k % 2 ? 'pan' : 'sakana',
      ...(c.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}),
    };
    log.push(choice);
    c = playTurn(c, key, choice).career;
  }
  return { c, log };
}

describe('playTurn', () => {
  it('同じ鍵・同じ手順なら、何度やっても同じ結果（サーバーで再現できる）', () => {
    const a = career('k1');
    let c = newCareer('2026-11-13', 'k1');
    for (const ch of a.log) c = playTurn(c, 'k1', ch).career;
    expect(c).toEqual(a.c);
    expect(c.stage).toBe('retired');
  });

  it('今週の卵は、同じクラス・同じ戦目なら全員おなじレース表（コース・天気・レース名・G2。D116）。レースの種と CPU の相手は人ごと（まねしても同じ結果にならない。D117）', () => {
    const c = newCareer('2026-11-09', 'k1');
    const later: Career = { ...c, stage: 'yosen', races: [{ stage: 'maiden', place: 1, training: 'run', splits: [1, 1, 1] }] };
    const card = (key: string) => raceOptions(later, key).map((o) => [o.course.id, o.weather, o.title, o.grade]);
    expect(card('k1')).toEqual(card('k2'));
    expect(raceOptions(later, 'k1').every((o) => o.title !== undefined)).toBe(true);
    expect(raceOptions(later, 'k1')[0]!.seed).not.toBe(raceOptions(later, 'k2')[0]!.seed);
    const x = playTurn(c, 'k1', { option: 0, training: 'run', food: 'pan' });
    const y = playTurn(c, 'k2', { option: 0, training: 'run', food: 'pan' });
    expect(x.prep.option.course.id).toBe(y.prep.option.course.id);
    expect(x.prep.field.map((e) => e.name)).not.toEqual(y.prep.field.map((e) => e.name));
    const p = newCareer('2026-11-13', 'k1', 1);
    const px = playTurn(p, 'k1', { option: 0, training: 'run', food: 'pan' });
    const py = playTurn(p, 'k2', { option: 0, training: 'run', food: 'pan' });
    expect(px.prep.field.map((e) => e.name)).not.toEqual(py.prep.field.map((e) => e.name));
  });

  it('出走前の表示（prepareTurn）と、走ったときの出走表が同じ', () => {
    const c = newCareer('2026-11-13', 'k3');
    const ch: TurnChoice = { option: 0, training: 'swim', food: 'aona' };
    expect(playTurn(c, 'k3', ch).prep.field).toEqual(prepareTurn(c, 'k3', ch).field);
  });

  it('未勝利戦では作戦を送っても効かない（自在のまま）', () => {
    const c = newCareer('2026-11-13', 'k4');
    const f = playTurn(c, 'k4', { option: 0, training: 'run', food: 'pan', tactic: 'senko' }).prep.field;
    expect(f.find((e) => e.isPlayer)!.tactic).toBe('jizai');
  });
});

describe('受け取った手順の確かめ', () => {
  it('形のおかしい手順は通さない', () => {
    const c = newCareer('2026-11-13', 'k5');
    expect(validChoice(c, 'k5', { option: 0, training: 'run', food: 'pan' })).toBe(true);
    expect(validChoice(c, 'k5', { option: 5, training: 'run', food: 'pan' })).toBe(false);
    expect(validChoice(c, 'k5', { option: 0, training: 'dig', food: 'pan' })).toBe(false);
    expect(validChoice(c, 'k5', { option: 0, training: 'run', food: 'cake' })).toBe(false);
    expect(validChoice(c, 'k5', { option: 0, training: 'run', food: 'pan', tactic: 'zigzag' })).toBe(false);
    expect(validChoice(c, 'k5', null)).toBe(false);
  });

  it('読み当ての数え方', () => {
    const { c } = career('k6');
    const best = (['run', 'swim', 'fly'] as const).reduce((x, y) => (c.ability[y] > c.ability[x] ? y : x));
    expect(quizHits(c, { section: best, weather: c.ability.weather, trait: c.ability.quirk })).toBe(3);
    expect(validQuiz({ section: 'run', weather: 'hare', trait: 'majime' })).toBe(true);
    expect(validQuiz({ section: 'sky', weather: 'hare', trait: 'majime' })).toBe(false);
  });
});
