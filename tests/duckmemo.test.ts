/**
 * 読みメモとふりかえり（src/core/duckmemo.ts）のテスト。手がかりから得意・苦手を読み、合うコースやおすすめの調教を出すことを確かめる。
 */
import { describe, expect, it } from 'vitest';
import { optionFit, raceReview, readMemo, recommendedTraining, sectionRanks, TRUST_MAX } from '../src/core/duckmemo.ts';
import { COURSES, newCareer, nextField, simulateRace, type Course } from '../src/core/duckrace.ts';

const ike = COURSES.find((c) => c.id === 'ike')!;
const yosui = COURSES.find((c) => c.id === 'yosui')!;
const saka = COURSES.find((c) => c.id === 'saka')!;

describe('読みメモ', () => {
  it('手がかりがないうちは「？」', () => {
    const m = readMemo([], TRUST_MAX);
    expect(m.sections.swim.grade).toBe('？');
    expect(optionFit(m, { course: ike, weather: 'hare', seed: 1 }).label).toBe('まだ分からない');
  });

  it('信頼が0のうちは、合いそうかの代わりに「ふれあうで信頼を1にすると出る」と知らせる（D363）', () => {
    const clues = [{ feel: { section: 'swim' as const, mark: '◎' as const }, sectionRanks: [6, 1, 5] }, { sectionRanks: [5, 1, 0] }];
    expect(optionFit(readMemo(clues, 0), { course: yosui, weather: 'hare', seed: 1 })).toMatchObject({
      label: 'まだ分からない',
      why: 'ふれあうで信頼を1にすると出る',
    });
    expect(optionFit(readMemo([], TRUST_MAX), { course: ike, weather: 'hare', seed: 1 }).why).toBe('まだ手がかりが少ない');
  });

  it('区間の得意・苦手も1戦では決めない（2戦ぶんの手がかりがそろってから。D194: ネタばれが早すぎた）', () => {
    // 1戦目: 調教の手ごたえ ◎ と区間の順位がそろっても、まだ「？」（手がかりそのものはメモに残る）
    const one = readMemo([{ feel: { section: 'swim', mark: '◎' }, sectionRanks: [6, 1, 5] }], TRUST_MAX);
    for (const s of ['run', 'swim', 'fly'] as const) expect(one.sections[s].grade).toBe('？');
    expect(one.sections.swim.notes.length).toBeGreaterThan(0);
    // 2戦目で、2戦とも手がかりのある区間に印がつく
    const two = readMemo([{ feel: { section: 'swim', mark: '◎' }, sectionRanks: [6, 1, 5] }, { sectionRanks: [5, 1, 0] }], TRUST_MAX);
    expect(two.sections.swim.grade).toBe('◎');
    expect(two.sections.run.grade).toBe('△');
    // 空は1戦ぶんしか手がかりがない（2戦目のコースに空がなかった）ので、まだ「？」
    expect(two.sections.fly.grade).toBe('？');
  });

  it('天気は1戦では決めない', () => {
    expect(readMemo([{ weather: 'ame', place: 1 }], TRUST_MAX).weather.ame.grade).toBe('？');
  });

  it('調教の手ごたえ・区間の順位・好物から、得意と苦手をまとめる', () => {
    const m = readMemo(
      [
        { feel: { section: 'swim', mark: '◎' }, sectionRanks: [5, 1, 4], weather: 'ame', place: 2 },
        { loveSection: 'swim', sectionRanks: [6, 2, 0], weather: 'hare', place: 5 },
        { sectionRanks: [5, 1, 3], weather: 'ame', place: 1 },
        { sectionRanks: [6, 2, 4], weather: 'hare', place: 6 },
      ],
      TRUST_MAX,
    );
    expect(m.sections.swim.grade).toBe('◎');
    expect(m.sections.run.grade).toBe('△');
    expect(m.weather.ame.grade).toBe('◎');
    expect(m.weather.hare.grade).toBe('△');
    expect(m.sections.swim.notes.length).toBeGreaterThan(0);
  });

  it('水が得意なら、水の長いコースが「合いそう」、陸の長いコースは「合わなさそう」', () => {
    const m = readMemo([{ feel: { section: 'swim', mark: '◎' }, sectionRanks: [6, 1, 5] }, { sectionRanks: [5, 1, 5] }], TRUST_MAX);
    expect(optionFit(m, { course: yosui, weather: 'hare', seed: 1 }).label).toBe('合いそう');
    expect(optionFit(m, { course: saka, weather: 'hare', seed: 1 }).label).toBe('合わなさそう');
  });

  it('いちばん長い区間が並ぶコースの理由は、並ぶ区間の名前とメモを出す（2区間のコースで「3つの区間が同じ長さ」と出さない。D390）', () => {
    const pair: Course = {
      id: 'x',
      name: 'x',
      note: '',
      segments: [
        { kind: 'run', len: 60 },
        { kind: 'swim', len: 60 },
      ],
    };
    const m = readMemo([{ feel: { section: 'swim', mark: '◎' }, sectionRanks: [6, 1, 5] }, { sectionRanks: [5, 1, 5] }], TRUST_MAX);
    const why = optionFit(m, { course: pair, weather: 'hare', seed: 1 }).why;
    expect(why).toMatch(/^陸（メモ .）と水（メモ .）が同じ長さ、晴れ（メモ .）$/);
    expect(optionFit(m, { course: ike, weather: 'hare', seed: 1 }).why).toMatch(/^3つの区間が同じ長さ、/);
  });

  it('おすすめの調教は、そのコースでいちばん長い区間', () => {
    expect(recommendedTraining(yosui)).toBe('swim');
    expect(recommendedTraining(saka)).toBe('run');
    expect(recommendedTraining(ike)).toBeNull();
  });
});

describe('ふりかえり', () => {
  it('区間ごとの順位を6羽の中で出し、得意・苦手と調教のヒントを言葉にする', () => {
    const c = newCareer('2026-11-12', 'a');
    const { field, option } = nextField(c, 'a', 'fly', { course: yosui, weather: 'ame', seed: 99 });
    const res = simulateRace(field, option.seed, yosui, 'ame');
    const me = field.findIndex((e) => e.isPlayer);
    const ranks = sectionRanks(res, me, yosui);
    expect(ranks.every((r) => r >= 1 && r <= 6)).toBe(true);
    const lines = raceReview(field, res, me, yosui, 'ame', 'fly');
    expect(lines.some((l) => l.includes('いちばん長い水を調教すると'))).toBe(true);
  });
});

describe('コツの日に教わった苦手（D393）', () => {
  it('信頼がなくても、教わった区間は「苦手」とメモに残る。ほかの区間は、まだ「？」', () => {
    const now = readMemo([{}], 0, 'run');
    expect(now.sections.run.grade).toBe('△');
    expect(now.sections.run.notes).toEqual(['2戦目の前、陸が苦手と分かった']);
    expect(now.sections.swim.grade).toBe('？');
  });

  it('走ったあとも残る。何戦目の前に分かったかも書く', () => {
    const later = readMemo([{}, { weak: 'fly' }, {}], 0);
    expect(later.sections.fly.grade).toBe('△');
    expect(later.sections.fly.notes).toEqual(['2戦目の前、空が苦手と分かった']);
  });

  it('教わった日にその区間を鍛えたら、もう「苦手」と言い切らない（34%は、いちばん得意な区間になる）', () => {
    const m = readMemo([{}, { weak: 'fly', feel: { section: 'fly', mark: '△' } }], 0);
    expect(m.sections.fly.grade).toBe('？');
    expect(m.sections.fly.notes[0]).toBe('2戦目の前、空が苦手と分かり、鍛えた');
    expect(readMemo([{}, { weak: 'fly', feel: { section: 'run', mark: '○' } }], 0).sections.fly.grade).toBe('△');
  });

  it('前に教わって鍛えなかった区間も、あとのコツの日に鍛えたら、「苦手」と言い切らない', () => {
    const drilled = { weak: 'run' as const, feel: { section: 'run' as const, mark: '○' as const } };
    expect(readMemo([{}, { weak: 'run' }, drilled], 0).sections.run.grade).toBe('？');
    expect(readMemo([{}, drilled, { weak: 'run' }], 0).sections.run.grade).toBe('△');
  });

  it('鍛えて、信頼も上がれば、そのあとの手がかりで印が変わる', () => {
    const good = { feel: { section: 'run' as const, mark: '◎' as const }, sectionRanks: [1, 0, 0] };
    expect(readMemo([{ weak: 'run' }, good, good, good], TRUST_MAX).sections.run.grade).not.toBe('△');
  });
});
