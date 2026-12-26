/**
 * 負けたわけの種類（D400。持ち主の「負けたわけの理由とか、バリエーションは豊富にしてほしい」）のテスト。
 * そのレースで本当に起きたことから選ぶ。ほかの行（作戦とペース）と食いちがわない。
 */
import { describe, expect, it } from 'vitest';
import { newCareer, nextField, raceOptions, simulateRace, type Course, type Entrant, type RaceResult, type Weather } from '../src/core/duckrace.ts';
import { placeReason, type ReasonMore } from '../src/core/duckreason.ts';
import { REASON_WORDS, STRONG_HEAD, vary } from '../src/core/duckreasonwords.ts';
import { raceStories } from '../src/core/duckracestory.ts';
import { PLAN_EFFECT } from '../src/core/duckplanrules.ts';
import { rulesFrom } from '../src/core/duckrules.ts';
import { placeRowsHtml, placeSummaryHtml } from '../src/web/duck/reason-view.ts';
import { EN } from '../src/web/duck/strings-en.ts';

/** 陸 → 水 のコース。 */
const COURSE = {
  segments: [
    { kind: 'run' as const, len: 60 },
    { kind: 'swim' as const, len: 60 },
  ],
};
/** 自分（0番）・アオ介（1番）・ほか4羽の、陸と水のタイム。 */
const table = (me: [number, number], rival: [number, number]): number[][] => [[...me, 0], [...rival, 0], ...Array.from({ length: 4 }, () => [14, 14, 0])];
/** 起きたことの文。 */
const stories = (me: [number, number], rival: [number, number]): string[] => {
  const times = table(me, rival);
  const total = (i: number): number => times[i]![0]! + times[i]![1]!;
  const order = times.map((_, i) => i).toSorted((a, b) => total(a) - total(b));
  return raceStories({ table: times, order }, 0, COURSE, ['わたし', 'アオ介', 'a', 'b', 'c', 'd']).map(({ text, words }) =>
    text.replaceAll(/\{(\w+)\}/g, (_, key: string) => (words as Record<string, string>)[key] ?? ''),
  );
};

/** 本当のレースを走らせて、わけを作る。 */
function races(
  count: number,
  more: (k: number) => ReasonMore,
): { reason: ReturnType<typeof placeReason>; place: number; field: Entrant[]; raced: RaceResult; course: Course; weather: Weather }[] {
  return Array.from({ length: count }, (_, k) => {
    const key = `s${String(k)}`;
    const egg = newCareer(rulesFrom(19), key);
    const power = 3 + (k % 7);
    const c = {
      ...egg,
      ability: { ...egg.ability, run: power, swim: power, fly: power },
      races: [{ stage: 'maiden' as const, place: 1, training: 'run' as const, splits: [] }],
    };
    const option = raceOptions(c, key)[0]!;
    const { field } = nextField(
      c,
      key,
      'run',
      option,
      more(k).drilled ? PLAN_EFFECT.drill.cond : 0,
      (['nige', 'oikomi', 'jizai', 'senko', 'sashi'] as const)[k % 5],
    );
    const raced = simulateRace(field, option.seed, option.course, option.weather, false, option.going ?? 'ryo', 19);
    const me = field.findIndex((x) => x.isPlayer);
    return {
      reason: placeReason(field, raced, me, option.course, option.weather, 'run', more(k)),
      place: raced.order.indexOf(me) + 1,
      field,
      raced,
      course: option.course,
      weather: option.weather,
    };
  });
}

describe('レースで起きたこと（D400）', () => {
  it('最後の区間の手前まで先頭なら、抜かれたと言う', () => {
    expect(stories([10, 14], [11, 12])).toContain('水の手前までは先頭だった。最後に抜かれた');
  });
  it('最後の区間で順位を大きく上げたら、追い上げたと言う', () => {
    expect(stories([15, 10], [11, 12])).toContain('最後の水で追い上げたが、届かなかった');
  });
  it('勝ったカモにいちばん離された区間と、その差を言う', () => {
    expect(stories([12, 13.5], [11.8, 12])).toContain('水の区間で、アオ介に1.5秒離された');
  });
  it('わずかな差なら、わずかだと言う', () => {
    expect(stories([12, 12.1], [12, 12])).toContain('アオ介まで、あと0.1秒だった');
  });
  it('0.1秒より小さい差は「あと0.0秒」と言わない', () => {
    expect(stories([12, 12.04], [12, 12])).toContain('アオ介とほとんど同時。くちばしの差だった');
    expect(stories([12, 12.04], [12, 12]).join(' ')).not.toContain('0.0秒');
  });
  it('最後の区間で順位を大きく下げたら、落としたと言う', () => {
    const times = [
      [12, 15, 0],
      [11, 12, 0],
      [13, 12, 0],
      [13, 12.5, 0],
      [14, 14, 0],
    ];
    const told = raceStories({ table: times, order: [1, 2, 3, 0, 4] }, 0, COURSE, ['わたし', 'アオ介', 'a', 'b', 'c']);
    expect(told.map((x) => x.text)).toContain('最後の{s}で、順位を落とした');
  });
  it('勝ったときは、何も言わない', () => {
    expect(stories([10, 10], [12, 12])).toEqual([]);
  });
});

describe('わけの種類（D400）', () => {
  it('負けたわけの種類が多い（300レースで25とおり以上）。同じカモが続けて負けても、同じ文ばかりにならない', () => {
    const lost = races(300, (k) => ({ seed: k })).filter((x) => x.place > 1);
    const texts = new Set(lost.map((x) => vary(x.reason.fact, x.reason.seed)));
    expect(texts.size).toBeGreaterThanOrEqual(25);
  });

  it('作戦がペースに合ったのに、仕掛けや流れのせいにしない。負けたのに勝ったとも言わない', () => {
    for (const { reason, place } of races(400, (k) => ({ seed: k }))) {
      const text = vary(reason.fact, reason.seed);
      expect(text).not.toMatch(/流れが向かなかった/);
      if (reason.tactic === 'good' && place > 1) expect(text).not.toMatch(/仕掛け|ばて|壁|作戦|足が残って|ふさが|ゴールが来た/);
      // 「くわしく」の作戦の行の中でも、「合った」と、うまくいかなかった話を並べない（調子や力が悪かったカモも）
      if (reason.tactic === 'good') expect(reason.stamina).not.toMatch(/ばてた|届かなかった|残ってしまった/);
      if (place > 1) expect(text).not.toMatch(/勝った|勝てた|勝ちを拾った/);
    }
  });

  it('きたえた日に調子が悪くて負けたら、疲れのせいだと言い、次の一手は「勝ちにいく」', () => {
    const lost = races(400, (k) => ({ seed: k, drilled: true })).filter((x) => x.place > 1 && x.reason.form.level === 'bad' && x.reason.power.level !== 'bad');
    // 疲れた分をもどしても調子が悪いままなら、疲れのせいではない
    const rested = (x: (typeof lost)[number]) =>
      placeReason(
        x.field.map((d) => (d.isPlayer ? { ...d, cond: d.cond - PLAN_EFFECT.drill.cond } : d)),
        x.raced,
        x.field.findIndex((d) => d.isPlayer),
        x.course,
        x.weather,
      ).form.level;
    const tired = lost.filter((x) => rested(x) !== 'bad');
    expect(tired.length).toBeGreaterThan(5);
    expect(tired.length).toBeLessThan(lost.length);
    for (const x of lost) expect(x.reason.fact === 'きたえた疲れが残っていた', x.reason.fact).toBe(tired.includes(x));
    for (const { reason } of tired) expect(reason.tip?.text).toBe('疲れは今日だけ。次は「勝ちにいく」');
  });

  it('わけを選ぶ種がひとまわりしても、言いかえは変わる（どの言い方も、どの候補の番でも出る）', () => {
    for (const round of [2, 3, 4]) {
      const said = new Set(Array.from({ length: 60 }, (_, k) => vary('力も調子も、まんなかくらいだった', k * round)));
      expect(said.size, `${String(round)}つの候補`).toBe(2);
    }
  });

  it('次の一手は、どの札で走った人にも合う（「次も勝ちにいく」と言わない）', () => {
    expect(REASON_WORDS.filter((x) => x.includes('次も'))).toEqual([]);
  });

  it('どの文にも、言いかえにも、英語がある', () => {
    expect(REASON_WORDS.filter((x) => EN[x] === undefined)).toEqual([]);
    expect(EN[STRONG_HEAD]).toBeTruthy();
  });

  it('相手の名前は、そのまま HTML に入れない', () => {
    const [{ reason }] = races(1, () => ({})) as [ReturnType<typeof races>[number]];
    const html = placeSummaryHtml({ ...reason, fact: '{name}の力が、ひとつ上だった', words: { name: '<b>x' } }, { place: '3着', retired: false });
    expect(html).toContain('&lt;b&gt;x');
  });

  it('はじめに見せるのは、わけの1行と次の一手だけ。3つの行は「くわしく」に分ける', () => {
    const lost = races(20, () => ({})).find((x) => x.place > 1)!;
    const summary = placeSummaryHtml(lost.reason, { place: '3着', retired: false });
    expect(summary).toContain('data-why-tip');
    expect(summary).not.toContain('data-why=');
    expect(placeRowsHtml(lost.reason, raceOptions(newCareer(rulesFrom(19), 'x'), 'x')[0]!.course, true).match(/data-why=/g)).toHaveLength(3);
  });
});
