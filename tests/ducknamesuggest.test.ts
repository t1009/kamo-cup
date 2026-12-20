/**
 * カモの名前の「ほかの案」を、作り方（パターン）からランダムに組み立てる（D384）のテスト。
 * 持ち主の「ランダム名前が規則正しくなっているので、ちゃんとパターンを用意してランダムで」。
 */
import { describe, expect, it } from 'vitest';
import wordsJson from '../content/words.json';
import { checkDuckName } from '../src/core/duckname.ts';
import { allSuggestNames, suggestName, type NamePattern } from '../src/core/ducknamesuggest.ts';
import { rng } from '../src/core/duckrace.ts';
import { LEGENDS } from '../src/core/ducknames.ts';
import { missingChars } from '../src/pixel/text.ts';

const ng = (wordsJson as { ng: string[] }).ng;
/** 調べる回数（案を出す回数）。 */
const DRAWS = 3000;

/** 決まった種から、案を続けて出す。 */
function draw(seed: number, n: number): { name: string; pattern: NamePattern }[] {
  const rand = rng(seed);
  return Array.from({ length: n }, () => suggestName(rand));
}

describe('名前の「ほかの案」（D384）', () => {
  it('組み立てうる名前は、全部が名前のきまりに合う（8文字まで・カードに描ける・NG ワードなし）', () => {
    for (const n of allSuggestNames()) expect(checkDuckName(n, ng, missingChars), n).toEqual({ ok: true, name: n });
  });

  it('組み立てうる名前に、名物のカモ・レジェンドの名前と、下品に見える言葉はない', () => {
    const legends = new Set(LEGENDS.map((l) => l.name));
    const all = allSuggestNames();
    expect(all.filter((n) => legends.has(n))).toEqual([]);
    expect(all.filter((n) => /エッチ|ビッチ/.test(n))).toEqual([]);
  });

  it('組み立てうる名前に、実在のキャラクター・商品・会社・人の名前と同じものはない（AGENTS.md。既存の作品に似せない）', () => {
    const lookalikes = [
      'プクリン',
      'コロ助',
      'コロスケ',
      'ゴン太',
      'チビ太',
      'チビ丸',
      'ドン兵衛',
      'ピヨリン',
      'フク助',
      'フクスケ',
      'スイッチ',
      'チャプリン',
      'ピコタロウ',
      'ポン太',
      'モフリン',
      'マル子',
      'ゴンスケ',
      'ペンスケ',
      'マメッチ',
      'メメッチ',
      'ミミッチ',
    ];
    const all = new Set(allSuggestNames());
    expect(lookalikes.filter((n) => all.has(n))).toEqual([]);
  });

  it('しっぽの「ッチ」は組み立てに使わない（エッチ・ビッチ・変な形・実在のキャラクターになりやすい）', () => {
    expect(allSuggestNames().filter((n) => n.endsWith('ッチ'))).toEqual([]);
  });

  it('出す案は、どれも組み立てうる名前の中から', () => {
    const all = new Set(allSuggestNames());
    for (const s of draw(1, DRAWS)) expect(all.has(s.name), s.name).toBe(true);
  });

  it('4つの作り方がどれも出て、1つにかたよらない（いちばん多いものでも6割まで）', () => {
    const counts = new Map<NamePattern, number>();
    for (const s of draw(3, DRAWS)) counts.set(s.pattern, (counts.get(s.pattern) ?? 0) + 1);
    expect([...counts.keys()].toSorted((a, b) => a.localeCompare(b))).toEqual(['combo', 'double', 'short-tail', 'word']);
    expect(Math.max(...counts.values()) / DRAWS).toBeLessThan(0.6);
  });

  it('いろいろな名前が出る（3000回で1000通り以上）', () => {
    expect(new Set(draw(4, DRAWS).map((s) => s.name)).size).toBeGreaterThan(1000);
  });

  it('もう見せた名前は出さない', () => {
    const rand = rng(5);
    const shown = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const s = suggestName(rand, shown);
      expect(shown.has(s.name), s.name).toBe(false);
      shown.add(s.name);
    }
  });

  it('種がちがえば、出る順もちがう（決まった順に回らない）', () => {
    const a = draw(6, 20).map((s) => s.name);
    const b = draw(7, 20).map((s) => s.name);
    expect(a).not.toEqual(b);
  });
});
