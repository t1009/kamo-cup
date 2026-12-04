/**
 * 出走前の「使いどき」と効き目（D360。src/core/duckpreptip.ts）。
 * 持ち主の声（2026-12-04）:「得意なエサ×調教を繰り返してばかりで全然勝てない。特殊餌をあげる理由が分からない」
 * 「使い時に感じて、書いてあげるといいんじゃないかな？ 効果を教えてあげるべき」。
 * エサと調教の札に、いまが使いどきか（use）・やめたほうがよいか（warn）と、その理由（why）を出す。
 */
import { describe, expect, it } from 'vitest';
import { foodTip, trainTip, type TipContext } from '../src/core/duckpreptip.ts';
import { COURSES, type Course, type RaceOption } from '../src/core/duckrace.ts';

/** 陸・水・空の長さを決めたコース。 */
const course = (run: number, swim: number, fly: number): Course => ({
  ...COURSES[0]!,
  segments: [
    ...(run ? [{ kind: 'run' as const, len: run }] : []),
    ...(swim ? [{ kind: 'swim' as const, len: swim }] : []),
    ...(fly ? [{ kind: 'fly' as const, len: fly }] : []),
  ],
});
/** そのコースの晴れのレース（extra で天気・コースの状態を変える）。 */
const option = (c: Course, extra: Partial<RaceOption> = {}): RaceOption => ({ course: c, weather: 'hare', seed: 1, ...extra });
/** ふつうの出走前（決まりの版5から・やる気ふつう・エサはまだ・好物は分からない・くせなし）。 */
const base: TipContext = {
  likeRules: true,
  motivation: 0,
  history: [],
  loved: new Set(),
  disliked: new Set(),
  training: null,
  kuse: [],
  option: option(course(200, 100, 100)),
};

describe('エサの使いどき（D360）', () => {
  it('同じエサの3回目は、すねる見こみ（4割）、4回目からは7割を知らせる', () => {
    expect(foodTip('pan', { ...base, history: ['pan', 'pan'] })).toMatchObject({ warn: true, use: false, why: 'sulk', tenths: 4 });
    expect(foodTip('pan', { ...base, history: ['pan', 'pan', 'pan'] })).toMatchObject({ warn: true, why: 'sulk', tenths: 7 });
    expect(foodTip('pan', { ...base, history: ['sakana', 'pan'] }).warn).toBe(false);
  });

  it('きらいと分かっているエサは、やめたほうがよい', () => {
    expect(foodTip('aona', { ...base, disliked: new Set(['aona']) })).toMatchObject({ warn: true, why: 'dislike' });
  });

  it('好物は使いどき。ただ、やる気がもう絶好調なら上がらないので使いどきにしない', () => {
    const ctx = { ...base, loved: new Set(['sakana'] as const) };
    expect(foodTip('sakana', ctx)).toMatchObject({ use: true, why: 'love' });
    expect(foodTip('sakana', { ...ctx, motivation: 2 }).use).toBe(false);
  });

  it('おかゆ（やる気が下がっているときだけ出る）は使いどき', () => {
    expect(foodTip('okayu', { ...base, motivation: -1 })).toMatchObject({ use: true, why: 'okayu' });
  });

  it('お祝いケーキは使いどき（体が重くなる損より、やる気と調子の得が大きい）。やる気が絶好調なら使いどきにしない', () => {
    expect(foodTip('cake', base)).toMatchObject({ use: true, why: 'cake' });
    expect(foodTip('cake', { ...base, option: option(course(200, 100, 100), { going: 'omo' }) })).toMatchObject({ use: true, why: 'cake' });
    expect(foodTip('cake', { ...base, motivation: 2 }).use).toBe(false);
  });

  it('サイダーは、やる気が下がっていて好物が分からないときと、やる気がふつう以下で好物が続いてすねそうなときの使いどき', () => {
    expect(foodTip('cider', { ...base, motivation: -1 })).toMatchObject({ use: true, why: 'ciderLift' });
    // ふつうのやる気で好物が分からないあいだは、いつものエサで好物を読むほうがよい（サイダーは伸びが半分で、好物も分からない）
    expect(foodTip('cider', base).use).toBe(false);
    expect(foodTip('cider', { ...base, loved: new Set(['pan'] as const), history: ['pan', 'pan'] })).toMatchObject({ use: true, why: 'ciderBridge' });
    // 好物を安心してあげられるなら、好物のほうがよい（伸びが半分にならない）
    expect(foodTip('cider', { ...base, loved: new Set(['pan'] as const) }).use).toBe(false);
    expect(foodTip('cider', { ...base, motivation: 1 }).use).toBe(false);
  });

  it('木の実は、やる気が絶好調（上げても変わらない）なら、伸ばす使いどき。ばてぐせのカモが走りこむときも', () => {
    expect(foodTip('kinomi', { ...base, motivation: 2, training: 'swim' })).toMatchObject({ use: true, why: 'growNow' });
    expect(foodTip('kinomi', { ...base, training: 'swim' }).use).toBe(false);
    // ひと休み・ふれあう・まだ調教を決めていないときは、何も伸びないので使いどきにしない
    expect(foodTip('kinomi', { ...base, motivation: 2, training: 'rest' }).use).toBe(false);
    expect(foodTip('kinomi', { ...base, motivation: 2 }).use).toBe(false);
    expect(foodTip('kinomi', { ...base, kuse: ['batekuse'], training: 'run' })).toMatchObject({ use: true, why: 'batekuse' });
    expect(foodTip('kinomi', { ...base, kuse: ['batekuse'], training: 'swim' }).why).not.toBe('batekuse');
  });

  it('くせを直す組み合わせ（どんぐり＝気おくれ・はちみつ湯＝雨ぎらい・氷のかけら＝よそ見ぐせでひと休み）は使いどき', () => {
    expect(foodTip('donguri', { ...base, kuse: ['kiokure'] })).toMatchObject({ use: true, why: 'kiokure' });
    expect(foodTip('hachimitsu', { ...base, kuse: ['amegirai'], option: option(course(200, 100, 100), { weather: 'ame' }) })).toMatchObject({
      use: true,
      why: 'amegirai',
    });
    expect(foodTip('koori', { ...base, kuse: ['yosomi'], training: 'rest' })).toMatchObject({ use: true, why: 'yosomi' });
    expect(foodTip('koori', { ...base, kuse: ['yosomi'], training: 'run' }).use).toBe(false);
  });

  it('いつものエサが調教とそろうと、伸び1.4倍を知らせる（使いどきの印はつけない）', () => {
    expect(foodTip('aona', { ...base, training: 'run' })).toMatchObject({ use: false, warn: false, why: 'match' });
    expect(foodTip('aona', base)).toMatchObject({ use: false, warn: false, why: null });
  });

  it('版4までの卵（エサと調教の組み合わせ・くせが直る決まりがない）には、伸び1.4倍もくせの直り方も出さない', () => {
    const old = { ...base, likeRules: false };
    expect(foodTip('aona', { ...old, training: 'run' }).why).toBeNull();
    expect(foodTip('donguri', { ...old, kuse: ['kiokure'] }).use).toBe(false);
  });
});

describe('調教の効き目（D360）', () => {
  it('前と同じ調教は、あきてやる気が下がるので知らせる', () => {
    expect(trainTip('run', 'run', base.option)).toMatchObject({ warn: true, why: 'repeat' });
  });

  it('いちばん長い区間・コースにある区間・ない区間・ひと休み・ふれあう', () => {
    const o = option(course(200, 100, 0));
    expect(trainTip('run', 'swim', o)).toMatchObject({ warn: false, why: 'long', len: 200 });
    expect(trainTip('swim', null, o)).toMatchObject({ why: 'some', len: 100 });
    expect(trainTip('fly', null, o)).toMatchObject({ why: 'none' });
    expect(trainTip('rest', 'rest', o)).toMatchObject({ warn: false, why: 'rest' });
    expect(trainTip('fureai', null, o)).toMatchObject({ why: 'fureai' });
  });

  it('出遅れぐせのカモは、ふれあうが使いどき（ふれあうと直る）', () => {
    expect(trainTip('fureai', null, base.option, ['deokure'])).toMatchObject({ use: true, why: 'deokure' });
    expect(trainTip('fureai', 'fureai', base.option, ['deokure'])).toMatchObject({ warn: true, why: 'repeat' });
  });
});
