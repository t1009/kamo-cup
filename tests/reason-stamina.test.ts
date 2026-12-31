/**
 * 着順のわけ: 出遅れとスタミナ（D427。持ち主の「なんでこんなことがおこったんですか？」）のテスト。
 * 空の区間が1位だったのに「スタートで置いていかれた」と言い、ほんとうのわけ（最後の陸で、スタミナの差で離された）を言わなかったレースを、そのまま使う。
 */
import { describe, expect, it } from 'vitest';
import type { Course, Entrant, RaceResult } from '../src/core/duckrace.ts';
import { placeReason } from '../src/core/duckreason.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

/** 渡り鳥コース 180m（空 → 陸）。 */
const COURSE: Course = {
  id: 'watari',
  name: '渡り鳥コース',
  segments: [
    { kind: 'fly', len: 90 },
    { kind: 'run', len: 90 },
  ],
} as unknown as Course;
/** 1番から8番の、空と陸のタイム（秒）。2番が自分（若葉）。 */
const TIMES = [
  [19.7, 14.6],
  [18.4, 16.2],
  [20.7, 15.2],
  [19.2, 14.3],
  [19.4, 15.8],
  [19.4, 14.9],
  [19.9, 16.2],
  [19.5, 14.1],
] as const;
/** 自分の添字と、着順。 */
const ME = 1;
const ORDER = [3, 7, 5, 0, 1, 4, 2, 6];

/** 原っぱかけっこ 120m（陸だけ）。 */
const ONE_SECTION: Course = { ...COURSE, id: 'hara', name: '原っぱかけっこ', segments: [{ kind: 'run', len: 120 }] };
/** そのレースの着順のわけに要ること。stamina は自分のスタミナ（相手は 9）、sky・land は自分の空と陸のタイム、seed は言い方を選ぶ種、left は自分に残った力（0〜1）、power は自分の空と陸の力（相手は 7）。 */
interface Asked {
  stamina?: number;
  sky?: number;
  land?: number;
  seed?: number;
  left?: number;
  course?: Course;
  order?: number[];
  tactic?: string;
  power?: number;
}
/** そのレースの着順のわけ。 */
function why({ stamina = 6, sky = 18.4, land = 16.2, seed = 0, left = 0.08, course = COURSE, order = ORDER, tactic = 'senko', power = 8 }: Asked): string {
  const field = TIMES.map((_, i) => ({
    name: `カモ${String(i)}`,
    look: i,
    lane: i + 1,
    cond: i === ME ? 0.1 : 0,
    tactic: i === ME ? tactic : 'jizai',
    ability: { run: i === ME ? power : 7, swim: 5, fly: i === ME ? power : 7, stamina: i === ME ? stamina : 9, quirk: 'majime', weather: 'kaze' },
  })) as unknown as Entrant[];
  const table = TIMES.map(([fly, run], i) => (i === ME ? [land, 0, sky] : [run, 0, fly]));
  const events: RaceResult['events'] = [{ tick: 3, who: 'kitsune', i: ME, text: '2番 若葉、出遅れた！ まだ寝ぼけてる？' }];
  const staminaLeft = TIMES.map(() => left);
  const { fact, words } = placeReason(field, { order, pace: 'slow', effects: [], events, table, staminaLeft }, ME, course, 'ame', null, { seed });
  return fact.replace('{s}', words.s ?? '');
}

describe('出遅れとスタミナ（D427）', () => {
  it('はじめの区間が速かったら、出遅れのせいにしない', () => {
    for (let seed = 0; seed < 12; seed++) expect(why({ seed })).not.toMatch(/出遅れ|スタートで/);
  });
  it('はじめの区間が遅く、差のほとんどがそこでついたら、今までどおり出遅れのせい', () => {
    expect(why({ sky: 21, land: 15.2 })).toMatch(/出遅れ|スタートで/);
  });
  it('スタミナが相手よりずっと低く、最後の区間が遅かったら、そのことを言う', () => {
    expect(why({})).toContain('最後の陸で、スタミナの差が出た');
    expect(toEnglish('最後の{s}で、スタミナの差が出た')).toContain('stamina');
  });
  it('スタミナが相手と同じくらいなら、スタミナの差とは言わない', () => {
    for (let seed = 0; seed < 12; seed++) expect(why({ stamina: 8.5, seed })).not.toContain('スタミナの差');
  });
  it('区間が1つのコースでは、区間のタイムで決めない（2着でも出遅れのせい。「最後の」と言わない）', () => {
    const order = [3, ME, 7, 5, 0, 4, 2, 6];
    expect(why({ course: ONE_SECTION, order, land: 14.2 })).toMatch(/出遅れ|スタートで/);
    for (let seed = 0; seed < 12; seed++) expect(why({ course: ONE_SECTION, tactic: 'sashi', power: 6, seed })).not.toContain('スタミナの差');
  });
  it('力が残ったまま負けたら、スタミナの差とは言わない（くわしくの行と食いちがう）', () => {
    expect(why({ tactic: 'sashi', power: 6 })).toContain('スタミナの差');
    for (let seed = 0; seed < 12; seed++) expect(why({ tactic: 'sashi', power: 6, left: 0.3, seed })).not.toContain('スタミナの差');
  });
});
