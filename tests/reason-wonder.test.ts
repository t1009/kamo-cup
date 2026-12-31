/**
 * 「やる気は絶好調なのに、今日の調子は8番目」が、うそに見えた（D418。持ち主の「絶好調なのに、調子8位とか出ました」）ことの直しと、覚醒したレースのわけのテスト。
 * やる気と、レースごとの運を分けて言う。画面では、やる気と同じ「調子」の字を使わない。
 */
import { describe, expect, it } from 'vitest';
import { COURSES, type Entrant, type RaceResult } from '../src/core/duckrace.ts';
import { placeReason, type PlaceReason, type ReasonMore } from '../src/core/duckreason.ts';
import { REASON_WORDS } from '../src/core/duckreasonwords.ts';
import { placeRowsHtml, placeSummaryHtml } from '../src/web/duck/reason-view.ts';
import { nextTalk, pushTalk, type TalkQueue } from '../src/web/duck/talkqueue.ts';
import { bakeHtml, surpriseHtml } from '../src/web/duck/wonder-view.ts';
import { growthNews } from '../src/web/duck/practice-view.ts';
import { newCareer, type Career } from '../src/core/duckrace.ts';
import { rulesFrom, WONDER_RULES } from '../src/core/duckrules.ts';
import { bakesIn, isSurprise } from '../src/core/duckwonder.ts';
import type { NestEgg } from '../src/core/ducknest.ts';
import { TALK_AWAKE } from '../src/core/ducktalk.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

const COURSE = COURSES[0]!;
const DAY = rulesFrom(WONDER_RULES);

/** 力 power・調子 cond・その日の運 swing のカモ。 */
const duck = (power: number, cond: number, swing: number, me = false): Entrant => ({
  name: 'd',
  lane: 1,
  look: 0,
  ability: { run: power, swim: power, fly: power, stamina: 5, quirk: 'majime', weather: 'kaze' },
  cond,
  swing,
  tactic: 'jizai',
  ...(me ? { isPlayer: true } : {}),
});
/** 覚醒した1戦で、区間ごとに上がった分。 */
const GREW = { run: 0.4, swim: 0.4, fly: 0.4 };
/** 結果のひとこと（版26の卵。陸を練習して3着）。 */
const news = (marks: { awake?: true; bake?: true }, retired = false, grown = GREW): string =>
  growthNews({ training: 'run', place: 3, ...marks }, retired, WONDER_RULES, grown);
/** 自分（力 power・調子 cond・運 swing）が、同じくらいのカモ5羽と走って place 着だったわけ。 */
function why(mine: { power?: number; cond: number; swing: number }, place: number, more: ReasonMore = {}, effects: RaceResult['effects'] = []): PlaceReason {
  const field = [duck(mine.power ?? 5, mine.cond, mine.swing, true), ...[4, 4.5, 5, 5.5, 6].map((power) => duck(power, 0, 0))];
  const order = [1, 2, 3, 4, 5];
  order.splice(place - 1, 0, 0);
  return placeReason(field, { order, pace: 'mid', effects, events: [] }, 0, COURSE, 'hare', null, more);
}
/** 「くわしく」の、今日の出来の行。 */
const formRow = (r: PlaceReason): string =>
  placeRowsHtml(r, COURSE)
    .split('data-why="')
    .find((x) => x.startsWith('form'))!;

describe('やる気と運を分けて言う（D418）', () => {
  it('絶好調でも運が悪くて負けたら、やる気は十分で、運が悪かったと言う', () => {
    const r = why({ cond: 0.07, swing: -0.25 }, 6, { motivation: 2 });
    expect(r.form.rank).toBe(6);
    expect(r.fact).toBe('やる気は十分だった。今日は運が悪かった');
    expect(formRow(r)).toContain('よかった：やる気（絶好調）');
    expect(formRow(r)).toContain('悪かった：運');
  });

  it('きたえた日は、練習の疲れも悪かったほうに入る', () => {
    const row = formRow(why({ cond: -0.03, swing: 0.2 }, 3, { motivation: 1, tired: -0.1 }));
    expect(row).toContain('よかった：やる気（好調）・運');
    expect(row).toContain('悪かった：練習の疲れ');
  });

  it('エサの分も、よかった・悪かったに入れる（お祝いケーキは、やる気3段ぶん効く）', () => {
    expect(formRow(why({ cond: 0.1, swing: 0 }, 1, { foodCond: 0.1 }))).toContain('よかった：エサ');
    expect(formRow(why({ cond: -0.04, swing: 0 }, 5, { foodCond: -0.04 }))).toContain('悪かった：エサ');
    expect(formRow(why({ cond: 0, swing: 0 }, 3, { foodCond: 0 }))).not.toContain('エサ');
  });

  it('運が悪くないのに下のほうなら、運のせいにしない', () => {
    expect(why({ cond: -0.04, swing: 0 }, 5).fact).toBe('今日は、まわりのカモの出来がよかった');
  });

  it('どれも目立たなければ、ふつうの日と言う', () => {
    expect(formRow(why({ cond: 0, swing: 0 }, 3, { motivation: 0 }))).toContain('とくに変わったことはなし');
  });

  it('わけと次の一手に「調子」と書かない（やる気の「絶好調」とまぎれるので。「この調子で」は別）', () => {
    for (const x of REASON_WORDS) expect(x.replace('この調子で', '')).not.toContain('調子');
    expect(placeRowsHtml(why({ cond: 0, swing: 0 }, 3), COURSE)).not.toContain('調子');
  });
});

describe('覚醒したレースのわけ（D418）', () => {
  const awoke: RaceResult['effects'] = [{ i: 0, kind: 'awake', from: 50, to: 2000 }];

  it('勝っても負けても、覚醒のことを言う', () => {
    expect(why({ cond: 0, swing: 0 }, 1, {}, awoke).fact).toBe('覚醒して、まとめて抜き去った');
    const lost = why({ cond: 0, swing: 0 }, 2, {}, awoke);
    expect(lost.fact).toBe('覚醒して追い上げたが、あと少し届かなかった');
    expect(placeSummaryHtml(lost, { place: '2着', retired: false, planned: true })).toContain('data-why-tip');
  });

  it('覚醒しても下のほうの着順なら、「あと少し」と言わない', () => {
    expect(why({ cond: 0, swing: 0 }, 3, {}, awoke).fact).toContain('あと少し');
    for (const place of [4, 5, 6]) expect(why({ cond: 0, swing: 0 }, place, {}, awoke).fact).toBe('覚醒したが、前が遠すぎた');
  });

  it('ほかのカモの覚醒は、自分のわけにしない', () => {
    expect(why({ cond: 0, swing: 0 }, 1, {}, [{ i: 3, kind: 'awake', from: 50, to: 2000 }]).fact).not.toContain('覚醒');
  });
});

/** k 番目の、1戦走ったカモ。 */
const at = (k: number): Career => ({ ...newCareer(DAY, `bake-${String(k)}`), races: [{ stage: 'maiden', place: 5, training: 'run', splits: [] }] });

/** 水をきたえたら、大化けするカモか。 */
const bakes = (c: Career): boolean => bakesIn(c, { training: 'swim' });

describe('裏切りの知らせ（D418）', () => {
  it('覚醒の実況は、待っている行を追いこして、すぐ出る', () => {
    let q: TalkQueue = { wait: [], lastAt: -Infinity };
    q = pushTalk(q, { html: 'a', key: true }, 0);
    q = nextTalk(q, 0).q;
    q = pushTalk(q, { html: 'b', key: true }, 10);
    q = pushTalk(q, { html: 'awake', key: true, first: true }, 20);
    expect(nextTalk(q, 20).show?.html).toBe('awake');
  });

  it('大化けは、「きたえる」で本当に大化けするときだけ出す', () => {
    const ducks = Array.from({ length: 300 }, (_, k) => at(k));
    const hit = ducks.find((c) => bakes(c))!;
    expect(bakeHtml(hit, 'drill', 'swim')).toContain('水が、ふつうの何倍も伸びた');
    expect(bakeHtml(hit, 'win', 'swim')).toBe('');
    expect(bakeHtml(hit, 'drill', null)).toBe('');
    expect(
      bakeHtml(
        ducks.find((c) => !bakes(c))!,
        'drill',
        'swim',
      ),
    ).toBe('');
  });

  it('びっくり卵は、生まれた画面で知らせる', () => {
    const eggs = Array.from({ length: 100 }, (_, id): NestEgg => ({ id, name: 'モナカ', look: 1, section: 'swim', stars: 0 }));
    const born = (nest: NestEgg): string => surpriseHtml(newCareer(DAY, 'k', 1, { nest }));
    expect(born(eggs.find((x) => isSurprise(x, DAY, 1))!)).toContain('とんでもない子が生まれた');
    expect(born(eggs.find((x) => !isSurprise(x, DAY, 1))!)).toBe('');
    expect(surpriseHtml(newCareer(DAY, 'k'))).toBe('');
  });

  it('結果の画面でも、覚醒と大化けをふりかえる', () => {
    // 練習や昇級の分もふくむので、「この1戦で」と言う。衰えはじめたカモは次の1戦からまた衰えるので、「引退まで残る」とは言わない（D448）
    expect(news({ awake: true })).toContain('この1戦で、これだけ伸びた');
    expect(news({ awake: true })).not.toContain('引退まで残る');
    expect(news({ bake: true })).toContain('陸が、ふつうの何倍も伸びた');
    expect(news({})).toBe('');
  });

  it('覚醒で伸びた区間を、メーターで見せる。伸びていない区間には出さない（D448）', () => {
    const shown = (grown: typeof GREW): string[] => [...news({ awake: true }, false, grown).matchAll(/data-awake-grow="(\w+)"/g)].map((x) => x[1]!);
    expect(shown(GREW)).toEqual(['run', 'swim', 'fly']);
    expect(shown({ ...GREW, swim: 0 })).toEqual(['run', 'fly']);
    // どこも伸びなかったら、伸びたとは言わない
    expect(news({ awake: true }, false, { run: 0, swim: -0.4, fly: 0 })).not.toMatch(/伸びた|data-awake-grow/);
    // メーターは5段まで
    expect(news({ awake: true }, false, { ...GREW, run: 9 })).toContain('5/5');
    expect(news({ awake: true }, true)).not.toContain('data-awake-grow');
  });

  it('引退が決まったレースの覚醒では、これからの話をしない', () => {
    const text = news({ awake: true }, true);
    expect(text).toContain('覚醒した！');
    expect(text).not.toContain('引退まで残る');
  });

  it('覚醒の実況は、名前をつけても英語の文になる', () => {
    expect(toEnglish(`3番 Quacky、${TALK_AWAKE}`)).toBe("#3 Quacky has a flash in its eyes…! It's awakening!");
  });
});
