/**
 * 実況の選び直し（D459。src/core/duckcast.ts）のテスト。辛口レビューの「山場の3秒で、実況が別のレースをしゃべっている」。
 */
import { describe, expect, it } from 'vitest';
import { castEvents, type CastEvent } from '../src/core/duckcast.ts';
import { SLOT } from '../src/core/duckslots.ts';
import { openingLine, ownGoal, storyOf, winAfter, type RunStory } from '../src/core/duckstory.ts';
import * as talk from '../src/core/ducktalk.ts';
import { toEnglish } from '../src/web/duck/trx.ts';
import {
  courseLength,
  newCareer,
  nextField,
  raceOptions,
  rulesOf,
  simulateRace,
  type EffectKind,
  type RaceEvent,
  type RaceResult,
} from '../src/core/duckrace.ts';

/** 見本のレースの長さ（m）と、1 tick の時刻の数。先頭は1 tick に1m 進む。 */
const LEN = 100;
/** 1つ下の着順が、ゴールするまでの時刻の数（1だと、タイムの表では同じタイムになる）。 */
const GOAL_STEP = 2;
/** 出走表（2番が自分のカモ）。 */
const FIELD = [
  { lane: 1, name: 'アオ' },
  { lane: 2, name: 'ジブン', isPlayer: true },
  { lane: 3, name: 'ミドリ' },
  { lane: 4, name: 'キイロ' },
  { lane: 5, name: 'シロ' },
];

/** 見本のレース。rows は [先頭の進み（m）, 各カモの先頭との差（m）]。その進みから次の行までは、その差のまま。 */
function race(rows: readonly (readonly [number, readonly number[]])[], order: readonly number[], events: RaceEvent[] = []): RaceResult {
  const track = Array.from({ length: LEN + 1 }, (_, tick) => {
    const row = rows.findLast(([from]) => from <= tick)!;
    return row[1].map((behind) => tick - behind);
  });
  const finish = FIELD.map((_, i) => LEN + order.indexOf(i) * GOAL_STEP);
  return { track, lat: [], order: [...order], finish, splits: [], table: [], events, effects: [], obstacles: [] };
}
/** 実況の1行（i は、だれの話か）。 */
const line = (tick: number, text: string, more: Partial<RaceEvent> = {}): RaceEvent => ({ tick, who: 'kuma', text, ...more });
/** 選び直した実況の文。 */
const said = (result: RaceResult): string[] => castEvents(result, FIELD, LEN, 1).map((event) => event.text);

/** はじめから並びが変わらないレース（1番・2番・3番・4番・5番の順。3m ずつ）。 */
const calm = [[0, [0, 6, 9, 12, 15]]] as const;

describe('直線では、争いと関係のない行を言わない', () => {
  it('ほかのカモのひとことは、直線の前だけ', () => {
    const talk = [line(40, '4番 キイロ、抜かれて火がついた！', { i: 3, hap: 'fire' }), line(80, '5番 シロ、いつもどおりの、安定した走り', { i: 4 })];
    expect(said(race(calm, [0, 1, 2, 3, 4], talk))).toContain('4番 キイロ、抜かれて火がついた！');
    expect(said(race(calm, [0, 1, 2, 3, 4], talk))).not.toContain('5番 シロ、いつもどおりの、安定した走り');
  });

  it('線の手前（最後の1割）では、ほかのカモのハプニングを言わない（写真判定のあいだ、3着の話をしていた）', () => {
    const talk = [line(95, '1番 アオ、抜かれて火がついた！', { i: 0, hap: 'fire' })];
    expect(said(race(calm, [0, 1, 2, 3, 4], talk))).not.toContain(talk[0]!.text);
  });

  it('自分のカモのひとことと、前のほうのカモが転んだ行は、直線でも言う', () => {
    const talk = [line(74, '2番 ジブン、競り合いで粘る！', { i: 1 }), line(84, '1番 アオ、石につまずいて、ころん！', { i: 0, hap: 'trip' })];
    expect(said(race(calm, [0, 1, 2, 3, 4], talk))).toEqual(expect.arrayContaining(talk.map((event) => event.text)));
  });

  it('スタートとゴールの行は、いつも残る', () => {
    const talk = [line(0, 'スタート！'), line(LEN, '1番 アオ、1着でゴール！')];
    expect(said(race(calm, [0, 1, 2, 3, 4], talk))).toEqual(expect.arrayContaining(['スタート！', '1番 アオ、1着でゴール！']));
  });
});

describe('絵と食いちがう行を言わない', () => {
  it('先頭のカモに「前が詰まった」と言わない', () => {
    const talk = [line(30, '2番 ジブン、前が詰まった！ 外へ切りかえる！', { i: 1 })];
    expect(said(race([[0, [3, 0, 6, 9, 12]]], [1, 0, 2, 3, 4], talk))).not.toContain(talk[0]!.text);
    expect(said(race(calm, [0, 1, 2, 3, 4], talk))).toContain(talk[0]!.text);
  });

  it('順位が上がっていないのに「後ろから一気に追いこんでくる」と言わない', () => {
    const talk = [line(64, '2番 ジブン、後ろから一気に追いこんでくる！', { i: 1, trait: 'oikomi' })];
    expect(said(race(calm, [0, 1, 2, 3, 4], talk))).not.toContain(talk[0]!.text);
    const rising = [
      [0, [0, 12, 3, 6, 9]],
      [55, [0, 2, 3, 6, 9]],
    ] as const;
    expect(said(race(rising, [0, 1, 2, 3, 4], talk))).toContain(talk[0]!.text);
  });

  it('「好位から抜け出しにかかる」は、そのあと順位を上げたときだけ', () => {
    const talk = [line(70, '2番 ジブン、好位から抜け出しにかかる！', { i: 1 })];
    expect(said(race(calm, [0, 2, 3, 1, 4], talk))).not.toContain(talk[0]!.text);
    expect(said(race(calm, [1, 0, 2, 3, 4], talk))).toContain(talk[0]!.text);
  });
});

/** 直線で足した行。 */
const turnsOf = (result: RaceResult): CastEvent[] => castEvents(result, FIELD, LEN, 1).filter((event) => event.cue === 'turn');

describe('直線で、そのときの順位を見て言う', () => {
  it('自分のカモがまとめてかわしたら、抜いた数と、いまの順位を言う', () => {
    const rows = [
      [0, [0, 12, 3, 6, 9]],
      [70, [1, 0, 3, 6, 9]],
    ] as const;
    expect(turnsOf(race(rows, [1, 0, 2, 3, 4]))[0]!.text).toMatch(/^2番 ジブン、4羽.+先頭！$/);
  });

  it('自分のカモが下がったら、だれにかわされたかを言う。着順の数は言わない（帯の「5番手」とずれて「どっちだよ」と言われた）', () => {
    const rows = [
      [0, [0, 1, 6, 9, 12]],
      [70, [0, 10, 2, 4, 12]],
    ] as const;
    const [turn] = turnsOf(race(rows, [0, 2, 3, 1, 4]));
    expect(turn!.text).toMatch(/3番 ミドリ/);
    expect(turn!.text).toMatch(/2番 ジブン.*(かわされ|下がって)/);
    expect(turn!.text).not.toMatch(/番手/);
  });

  it('先頭の2羽が並んだら、2羽の名前を言う', () => {
    const rows = [
      [0, [0, 9, 3, 12, 15]],
      [85, [0, 9, 0.5, 12, 15]],
    ] as const;
    expect(turnsOf(race(rows, [2, 0, 1, 3, 4]))[1]!.text).toMatch(/1番 アオ.*3番 ミドリ|3番 ミドリ.*1番 アオ/);
  });

  it('先頭にいた自分のカモが抜かれたら、だれにかわされたかを言う（抜かれて離される場面で「並んだ！」と言っていた）', () => {
    const rows = [
      [0, [2, 0, 6, 9, 12]],
      [70, [0, 0.8, 6, 9, 12]],
    ] as const;
    expect(turnsOf(race(rows, [0, 1, 2, 3, 4]))[0]!.text).toMatch(/2番 ジブン、1番 アオにかわされた/);
  });

  it('「並んだ」と言うのは、うしろのカモが差をつめたときだけ', () => {
    const rows = [
      [0, [0, 0.2, 6, 9, 12]],
      [70, [0, 0.9, 6, 9, 12]],
    ] as const;
    for (const turn of turnsOf(race(rows, [0, 1, 2, 3, 4]))) expect(turn.text).not.toContain('並んだ');
  });

  it('動きがなければ、前にいる自分のカモか、先頭の話をする', () => {
    expect(turnsOf(race(calm, [0, 1, 2, 3, 4]))[0]!.text).toMatch(/2番 ジブン.*(前を追う|伸びるか)/);
    expect(turnsOf(race([[0, [0, 20, 9, 12, 15]]], [0, 2, 3, 4, 1]))[0]!.text).toMatch(/先頭は1番 アオ/);
  });
});

describe('自分のカモのゴール', () => {
  it('1着でなければ、線を越えたときに着順を言う。1着なら、ゴールの行だけ', () => {
    const second = castEvents(race(calm, [0, 1, 2, 3, 4]), FIELD, LEN, 1).at(-1)!;
    expect([second.text, second.cue, second.tick]).toEqual(['2番 ジブン、2着でゴール！', 'own', LEN + GOAL_STEP]);
    expect(said(race(calm, [1, 0, 2, 3, 4])).some((text) => text.includes('着でゴール'))).toBe(false);
  });

  it('4着から下は、勝ちと同じ「！」の調子で言わない（「3.5秒離された最下位に、勝ちと同じ『！』」）', () => {
    expect(said(race(calm, [0, 2, 3, 4, 1])).at(-1)).toBe('2番 ジブン、5着でゴール');
  });

  it('自分のカモが勝ったら、ゴールの行で喜ぶ（よその子の勝ちと同じ文で「自分の勝ちに聞こえない」）', () => {
    const won = [line(LEN, '2番 ジブン、1着でゴール！')];
    expect(said(race(calm, [1, 0, 2, 3, 4], won)).at(-1)).toBe('やった！ 2番 ジブン、1着でゴール！');
    const lost = [line(LEN, '1番 アオ、1着でゴール！')];
    expect(said(race(calm, [0, 1, 2, 3, 4], lost))).toContain('1番 アオ、1着でゴール！');
  });
});

/** 自分のカモの空のタイムが mine 秒の、タイムの表。 */
const flyTimes = (mine: number): number[][] => [18.5, mine, 18.6, 18.7, 18.8].map((seconds) => [0, 0, seconds]);
/** その話で選び直した実況の文。 */
const told = (result: RaceResult, story: RunStory): string[] => castEvents(result, FIELD, LEN, 1, story).map((event) => event.text);
/** その話での、さいごの行（自分のカモのゴール）。 */
const goal = (result: RaceResult, story: RunStory): string | undefined => told(result, story).at(-1);
/** そのカモの、途中のハプニングの絵を足したレース。 */
const withHap = (result: RaceResult, i: number, kind: EffectKind): RaceResult => ({ ...result, effects: [{ i, kind, from: 20, to: 30 }] });

describe('言ったことと、絵が食いちがわない（5周目）', () => {
  it('空が速かったのに「体が重くて、なかなか高く飛べない」と言わない', () => {
    const heavyLine = [line(20, '2番 ジブン、体が重くて、なかなか高く飛べない', { i: 1, stat: 'weight', dir: 1, who: 'kitsune' })];
    const base = race(calm, [0, 1, 2, 3, 4], heavyLine);
    const fly = (mine: number) => ({ ...base, splits: [9, mine, 8, 7, 6].map((seconds) => [0, 0, seconds]) });
    const heavy = new Set(talk.TALK_HEAVY.map((say) => say('2番 ジブン')));
    expect(said(fly(5)).filter((text) => heavy.has(text))).toEqual([]);
    expect(said(fly(10)).filter((text) => heavy.has(text))).toHaveLength(1);
  });

  it('空からはじまるコースの、スタートと同時の行も確かめる。速さは、あれば細かいタイムでくらべる（10周目。9番目なのに「空ですいすい！」）', () => {
    const light = line(12, '2番 ジブン、体が軽くて、空ですいすい！', { i: 1, stat: 'weight', dir: -1 });
    const base = { ...race(calm, [0, 1, 2, 3, 4], [line(0, 'スタート！'), light]), splits: [3.1, 3.1, 3.1, 3.1, 3.1].map((seconds) => [0, 0, seconds]) };
    expect(said({ ...base, table: flyTimes(18.9) })).not.toContain(light.text);
    expect(said({ ...base, table: flyTimes(18.1) })).toContain(light.text);
  });

  it('「ためた力で伸びる」は、そのすぐあと（画面でおよそ2秒）に順位を上げるか、差をつめるときだけ', () => {
    const talk = [line(71, '2番 ジブン、ためた力で、ぐんと伸びる！', { i: 1 })];
    expect(said(race(calm, [0, 2, 3, 1, 4], talk))).not.toContain(talk[0]!.text);
    const risen = [
      [0, [0, 5, 3, 6, 9]],
      [82, [0, 2, 3, 6, 9]],
    ] as const;
    expect(said(race(risen, [0, 1, 2, 3, 4], talk))).toContain(talk[0]!.text);
  });

  it('先頭のカモに「抜かれて火がついた」と言わない', () => {
    const talk = [line(40, '1番 アオ、抜かれて火がついた！', { i: 0, trait: 'makezugirai', hap: 'fire' })];
    expect(said(race(calm, [0, 1, 2, 3, 4], talk))).not.toContain(talk[0]!.text);
  });

  it('このあと下がるカモを「前を追う」とあおらない。つらい行のすぐあとも', () => {
    for (const turn of turnsOf(race(calm, [0, 2, 3, 1, 4]))) expect(turn.text).not.toMatch(/2番 ジブン/);
    const tired = [line(70, '2番 ジブン、競り合いで、ひるんでしまった……', { i: 1, who: 'kitsune', stat: 'grit', dir: -1 })];
    expect(turnsOf(race(calm, [0, 1, 2, 3, 4], tired))[0]!.text).not.toMatch(/2番 ジブン/);
  });

  it('すぐ先頭に立つカモに「前が詰まった」と言わない', () => {
    const rows = [
      [0, [0, 2, 6, 9, 12]],
      [34, [2, 0, 6, 9, 12]],
    ] as const;
    const talk = [line(30, '2番 ジブン、前が詰まった！ 外へ切りかえる！', { i: 1 })];
    expect(said(race(rows, [1, 0, 2, 3, 4], talk))).not.toContain(talk[0]!.text);
  });
});

describe('同じ文ばかりにしない（5周目）', () => {
  it('ほかのカモの「安定した走り」は言わない。同じ性格の行は、1レースに1回だけ', () => {
    const talk = [
      line(20, '5番 シロ、いつもどおりの、安定した走り', { i: 4, trait: 'majime' }),
      line(34, '4番 キイロ、抜かれて火がついた！', { i: 3, trait: 'makezugirai', hap: 'fire' }),
      line(44, '5番 シロ、抜かれて火がついた！', { i: 4, trait: 'makezugirai', hap: 'fire' }),
    ];
    // 30 の手前で4番が、40 の手前で5番が抜かれる（抜かれていないカモの「火がついた」は、言わない。D460）
    const passed = [
      [0, [0, 12, 13, 5, 6]],
      [25, [0, 12, 13, 7, 5]],
      [35, [0, 12, 13, 7, 8]],
    ] as const;
    expect(said(race(passed, [0, 1, 2, 3, 4], talk)).filter((text) => text.includes('、いつも') || text.includes('火が'))).toEqual([talk[1]!.text]);
  });

  it('自分のカモの様子は、はじめに1つ、まんなかで1つまで（2秒で3つ言って「重いの、元気なの？」）', () => {
    const talk = [5, 10, 15, 45, 50].map((tick) => line(tick, `2番 ジブン、様子${String(tick)}`, { i: 1, stat: 'temper', dir: 1 }));
    expect(said(race(calm, [0, 1, 2, 3, 4], talk)).filter((text) => text.includes('様子'))).toEqual([talk[0]!.text, talk[3]!.text]);
  });

  it('先頭に立った行が出たばかりなら、直線で「先頭に立った」をもう一度言わない', () => {
    const rows = [
      [0, [0, 9, 3, 12, 15]],
      [70, [4, 9, 0, 12, 15]],
    ] as const;
    const again = /先頭に立った|うばった|替わった|先頭へ|ぐいっと/;
    // 先頭が替わった行は、絵の順位から作る（計算が出した行は使わない。D460）
    const lead = [line(71, '3番 ミドリ、するすると先頭へ！')];
    expect(said(race(rows, [2, 0, 1, 3, 4], lead)).filter((text) => again.test(text))).toHaveLength(1);
  });

  it('自分のカモでも、先頭に立ったことは2度言わない', () => {
    const rows = [
      [0, [0, 3, 6, 9, 12]],
      [70, [3, 0, 6, 9, 12]],
    ] as const;
    const texts = turnsOf(race(rows, [1, 0, 2, 3, 4])).map((event) => event.text);
    expect(texts[0]).toMatch(/2番 ジブン.*先頭/);
    expect(texts.slice(1).join('')).not.toMatch(/うばった|替わった|先頭へ|ぐいっと|先頭に立った/);
  });

  it('下がる行が2つつづくとき、同じ言いまわしにしない（「〇〇が来た！ マンゴーは下がっていく」が2回つづいた）', () => {
    const rows = [
      [0, [6, 0.5, 0, 9, 12]],
      [70, [0, 9, 1, 2, 12]],
    ] as const;
    const falling = [...rows, [85, [0, 20, 1, 2, 3]]] as const;
    for (let seed = 1; seed < 9; seed++) {
      const texts = castEvents(race(falling, [0, 2, 3, 4, 1]), FIELD, LEN, seed).filter((event) => event.cue === 'turn');
      expect(
        new Set(texts.map((event) => event.text.replaceAll(/\d番 (?:アオ|ジブン|ミドリ|キイロ|シロ)/g, ''))).size,
        texts.map((event) => event.text).join('／'),
      ).toBe(texts.length);
    }
  });

  it('ペースの行は、先頭のカモの名前を入れて言いかえる', () => {
    const text = said(race(calm, [0, 1, 2, 3, 4], [line(35, talk.PACE_TALK.slow)]));
    expect(text).not.toContain(talk.PACE_TALK.slow);
    expect(text.some((x) => x.includes('1番 アオ') && /ゆっくり|ゆったり|のんびり/.test(x))).toBe(true);
  });
});

describe('いちばん叫ぶところを落とさない（5周目）', () => {
  it('線の手前で自分のカモが先頭に立ったら、そう言う（「並んだ！」のまま写真判定になっていた）', () => {
    const rows = [
      [0, [0, 3, 6, 9, 12]],
      [93, [0.5, 0, 6, 9, 12]],
    ] as const;
    expect(turnsOf(race(rows, [0, 1, 2, 3, 4])).at(-1)!.text).toMatch(/2番 ジブン.*先頭/);
  });

  it('うしろから上がってきたカモの名前を、ゴールの前に呼ぶ（勝ったカモの名前が、ゴールで初めて出ていた）', () => {
    const rows = [
      [0, [0, 15, 3, 6, 12]],
      [80, [0, 15, 3, 6, 2]],
    ] as const;
    expect(turnsOf(race(rows, [4, 0, 2, 3, 1]))[1]!.text).toMatch(/5番 シロ/);
  });
});

describe('そのカモの話をする（5周目の「8冊とも、最後のページが同じ文でした」）', () => {
  const plain: RunStory = { run: 3, wins: 1 };
  const last: RunStory = { run: 9, wins: 4, last: 'KAMO DERBY' };
  const start = [line(0, '海辺コースは雨。5羽がいっせいにスタート！')];

  it('最後の大舞台・はじめての G1・まだ勝ちのないカモは、スタートで言う。ほかの日は、コースと天気のまま', () => {
    const first = (story: RunStory) => told(race(calm, [0, 1, 2, 3, 4], start), story)[0];
    expect(first(last)).toBe('2番 ジブン、最後のレース。9戦目の KAMO DERBY、スタート！');
    expect(first({ run: 7, wins: 2, firstG1: true })).toBe('2番 ジブン、はじめての G1。いざ、スタート！');
    expect(first({ run: 8, wins: 0 })).toBe('2番 ジブン、8戦目。はじめての1勝をめざして、スタート！');
    expect(first({ run: 2, wins: 0 })).toBe(start[0]!.text);
    expect(first(plain)).toBe(start[0]!.text);
  });

  it('ゴールの一言に、そのレースで起きたことを入れる', () => {
    expect(goal(race(calm, [0, 2, 3, 4, 1]), last)).toBe('2番 ジブン、KAMO DERBY は5着。最後まで走りきった！');
    expect(goal(race(calm, [0, 2, 1, 3, 4]), { run: 8, wins: 0 })).toBe('2番 ジブン、3着！ はじめての1勝まで、あと少し！');
    expect(goal(race(calm, [0, 2, 3, 4, 1]), { run: 8, wins: 0 })).toBe('2番 ジブン、5着。はじめての1勝に、とどかなかった');
    expect(goal(withHap(race(calm, [0, 2, 1, 3, 4]), 1, 'trip'), plain)).toBe('2番 ジブン、ころんでも3着！');
    const tie = race(calm, [0, 1, 2, 3, 4]);
    tie.finish[1] = tie.finish[0]! + 0.05;
    expect(goal(tie, plain)).toBe('2番 ジブン、1着と同じタイムの2着！');
    // 結果の画面に「1着まで あと0.1秒」と出る差なら、同じタイムと言わない（10周目。日本語でも英語でも、すぐあとの画面と食いちがっていた）
    tie.finish[1] = tie.finish[0]! + 0.3;
    expect(goal(tie, plain)).not.toMatch(/同じタイム/);
  });

  it('途中でハプニングがあったカモが勝ったら、そのことも言う（「パンくずの話をしろよ」）', () => {
    const won = [line(LEN, '1番 アオ、くちばしの差で1着！')];
    expect(told(withHap(race(calm, [0, 1, 2, 3, 4], won), 0, 'pan'), plain)).toContain('1番 アオ、パンくずに寄り道しても1着！');
    const mine = [line(LEN, '2番 ジブン、1着でゴール！')];
    expect(told(withHap(race(calm, [1, 0, 2, 3, 4], mine), 1, 'slip'), plain).at(-1)).toBe('やった！ 2番 ジブン、すべっても1着！');
  });

  it('成績の記録から、そのカモの話を作る（wins は、このレースの前まで）', () => {
    const races = [
      { place: 1, stage: 'maiden' as const },
      { place: 1, stage: 'kessho' as const },
    ];
    expect(storyOf(races, '黄金大賞')).toEqual({ run: 2, wins: 1, firstG1: true });
    expect(storyOf([...races, { place: 3, stage: 'kessho' as const }], '黄金大賞')).toEqual({ run: 3, wins: 2 });
    expect(storyOf([...races, { place: 3, stage: 'kessho' as const, cup: 1 }], 'KAMO CUP')).toEqual({ run: 3, wins: 2, last: 'KAMO CUP' });
  });
});

describe('だれの話か', () => {
  it('水たまり・突風の行に、そのカモの番号を足す（自分のカモなら、すぐ出して寄れるように）', () => {
    const result = { ...race(calm, [0, 1, 2, 3, 4], [line(20, '2番 ジブン、水たまりでつるっと！', { hap: 'slip' })]) };
    result.effects.push({ i: 1, kind: 'slip', from: 20, to: 30 });
    expect(castEvents(result, FIELD, LEN, 1).find((event) => event.hap === 'slip')?.i).toBe(1);
  });
});

describe('写真判定のひとこと', () => {
  it('争っている2羽の番号だけを、番号の順に言う', () => {
    expect(talk.TALK_PHOTO([7, 1])).toBe('1番か、7番か……！');
  });
});

describe('英語の画面', () => {
  it('直線とゴールの言いまわしが、どれも英語になる', () => {
    const [a, b] = ['3番 モナカ', '12番 クルリ'] as const;
    const lines = [
      ...talk.TALK_SURGE.flatMap((say) => [say(a, 4, 1), say(a, 3, 5)]),
      ...[talk.TALK_LEAP, talk.TALK_HOLD, talk.TALK_FRONT, talk.TALK_KOUI].flatMap((pool) => pool.map((say) => say(a))),
      ...[talk.TALK_PUSH, talk.TALK_RISE, ...Object.values(talk.TALK_FLOW)].flatMap((pool) => pool.map((say) => say(a))),
      ...[talk.TALK_PASSED, talk.TALK_DROP].flatMap((pool) => pool.map((say) => say(a, b))),
      ...[talk.TALK_DUEL, talk.TALK_CLOSE_IN].flatMap((pool) => pool.map((say) => say(a, b))),
      talk.TALK_OWN_GOAL(a, 2),
      talk.TALK_OWN_GOAL(a, 7),
      talk.TALK_PHOTO([1, 7]),
      ...[
        { run: 9, wins: 4, last: 'KAMO DERBY' },
        { run: 7, wins: 2, firstG1: true },
        { run: 8, wins: 0 },
      ].flatMap((story) => [openingLine(a, story) ?? '', ownGoal({ name: a, place: 2, story }), ownGoal({ name: a, place: 5, story })]),
      ownGoal({ name: a, place: 2, tie: true }),
      ...(['trip', 'slip', 'pan', 'maigo'] as const).flatMap((hap) => [ownGoal({ name: a, place: 3, hap }), talk.TALK_MY_WIN(winAfter(a, hap))]),
      ...Object.values(talk.TALK_GOAL).flatMap((pool) => pool.map((say) => talk.TALK_MY_WIN(say(a)))),
    ];
    for (const text of lines) expect(toEnglish(text).replace('モナカ', '').replace('クルリ', ''), text).not.toMatch(/[ぁ-んァ-ヶ一-龠]/);
  });
});

/** 直線に入ったとみなす、先頭の進み。 */
const STRAIGHT = 0.76;
/** 本物の計算で走らせるレースの数。 */
const REAL = 40;

describe('本物のレースで', () => {
  it('直線の行は、自分のカモか前の3羽の話だけ。足した行の順位は、そのときの順位と合う', () => {
    for (let k = 0; k < REAL; k++) {
      const key = `cast-${String(k)}`;
      const career = newCareer('2027-01-02', key);
      const options = raceOptions(career, key);
      const option = options[k % options.length]!;
      const { field } = nextField(career, key, 'run', option);
      const result = simulateRace(field, option.seed, option.course, option.weather, true, 'ryo', rulesOf(career));
      const me = field.findIndex((duck) => duck.isPlayer);
      const metres = courseLength(option.course);
      const goal = Math.ceil(Math.min(...result.finish));
      const events = castEvents(result, field, metres, option.seed);
      const turns = events.filter((event) => event.cue === 'turn');
      // 行と行のあいだは、読めるだけあける（D460）
      const running = events.filter((event) => event.tick < goal).map((event) => event.tick);
      for (const [nth, tick] of running.slice(1).entries()) expect(tick - running[nth]!).toBeGreaterThanOrEqual(SLOT);
      const straight = result.track.findIndex((row) => Math.max(...row) >= metres * STRAIGHT);
      for (const turn of turns) {
        const row = result.track[turn.tick]!;
        const place = row.filter((at) => at > row[turn.i!]!).length + 1;
        const told = /(?<!\d)(\d{1,2})番手/.exec(turn.text);
        if (told) expect(Number(told[1])).toBe(place);
      }
      for (const event of events.filter((x) => x.tick > straight && x.tick < goal && x.i !== me)) {
        const row = result.track[event.tick]!;
        expect(row.filter((at) => at > row[event.i!]!).length, event.text).toBeLessThanOrEqual(2);
      }
    }
  });
});
