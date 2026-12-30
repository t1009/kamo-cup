/**
 * 版31（D434・D435）の画面の部品のテスト: チャンスの札・選んだあとの知らせ・ゴールのあとのふりかえり・3枚をくらべた「合いそう」・相手の並びの盤。
 * うれしい裏切りなので、選ぶ前には何も見せない・同じカモに同じ文を続けて出さないことを確かめる。
 */
import { describe, expect, it } from 'vitest';
import { planEvent } from '../src/core/duckluck.ts';
import type { Memo } from '../src/core/duckmemo.ts';
import type { PlanCard, TacticChoice } from '../src/core/duckplan.ts';
import type { Plan } from '../src/core/duckplanrules.ts';
import { newCareer, practiceOf, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { DERBY_CUP } from '../src/core/duckyoung.ts';
import { dayBeforeRules, rulesFrom, SIDE_RULES } from '../src/core/duckrules.ts';
import { tipsFor } from '../src/web/duck/ads.ts';
import { EN } from '../src/web/duck/strings-en.ts';
import { cardFits } from '../src/web/duck/fit-view.ts';
import { howPlan } from '../src/web/duck/how-plan.ts';
import { eventPart, hiddenHtml, isTold, luckNews, luckyFeel } from '../src/web/duck/luck-view.ts';
import { paceHintHtml } from '../src/web/duck/pace-hint.ts';
import { planCardsHtml, tacticButtonsHtml, type CardParts } from '../src/web/duck/plan-view.ts';
import { leanLine, sideBoardHtml, stageRivals } from '../src/web/duck/side-view.ts';

const DAY = rulesFrom(SIDE_RULES);
const BEFORE = dayBeforeRules(SIDE_RULES);
const PLANS: readonly Plan[] = ['win', 'drill', 'up'];

/** 1戦の記録（3着）。 */
const rec = (more: Partial<RaceRecord> = {}): RaceRecord => ({ stage: 'yosen', place: 3, training: 'run', splits: [], plan: 'drill', ...more });
/** races を走ってきた、k 番目のカモ。 */
function duck(k: number, races: RaceRecord[] = [rec(), rec(), rec()], day = DAY): Career {
  const c = newCareer(day, `view-${String(k)}`);
  return { ...c, name: 'モナカ', stage: 'yosen', ability: { ...c.ability, run: 4 }, races };
}
/** その札で「陸」を練習したときに、出来事 event が起きるカモ。 */
const find = (event: string, plan: Plan): Career =>
  Array.from({ length: 4000 }, (_, k) => duck(k)).find((c) => planEvent(c, practiceOf(c), { plan, training: 'run' }) === event)!;

/** 選んだ札（「陸」を練習。cup は、走ったら引退する最後の1戦の番号）。 */
const chosen = (plan: Plan, cup?: number): PlanCard =>
  ({ plan, training: 'run', race: { grade: 'yosen', ...(cup === undefined ? {} : { cup }) } }) as unknown as PlanCard;
/** 札1枚に出す部品。 */
const parts = (plan: Plan, more: Partial<CardParts> = {}): CardParts => ({
  card: { plan, race: { grade: 'yosen' }, training: 'run' } as unknown as PlanCard,
  gain: { to: null, left: null, within: null, run: null, ticket: null, star: null, prize: null, stamina: false, tired: 'half' },
  head: '',
  course: '',
  fit: '',
  favorite: '',
  risk: '',
  ...more,
});

describe('予告のあるチャンスの札', () => {
  it('チャンスの札と、よいことのひとことと、大きな伸びが出る。いつもの日は出ない', () => {
    const told = planCardsHtml([parts('win', { told: true })], null);
    expect(told).toContain('data-chance="told"');
    expect(told).toContain('<span class="pc-note">勝ちやすくて、ぐんと伸びる</span>');
    expect(told).toContain('data-grow="4"');
    const plain = planCardsHtml([parts('win', { told: false })], null);
    expect(plain).not.toContain('data-chance');
    expect(plain).not.toContain('data-grow="4"');
    expect(planCardsHtml([parts('up', { told: true })], null)).toContain('負けても伸びる');
  });
});

describe('起きないことは、画面でも言わない', () => {
  it('最後の1戦（KAMO DERBY・KAMO CUP）の札には、チャンスも知らせも出さない', () => {
    expect(isTold(find('told', 'win'), chosen('win'))).toBe(true);
    for (const event of ['told', 'hidden'] as const)
      for (const cup of [0, DERBY_CUP]) {
        const c = find(event, 'win');
        expect(isTold(c, chosen('win', cup))).toBe(false);
        expect(hiddenHtml(c, chosen('win', cup), 'run')).toBe('');
        expect(luckyFeel(c, chosen('win', cup), 'run', 'いつも')).toBe('いつも');
      }
  });
  it('もう上限の近くまで伸びた区間の札には、チャンスを出さない', () => {
    const c = find('told', 'win');
    expect(isTold({ ...c, ability: { ...c.ability, run: 9.5 } }, chosen('win'))).toBe(false);
  });
});

describe('札を選んだあとの知らせ', () => {
  it('隠れたチャンスは、どの札でも知らせる。大化けは、ゴールのあとまで言わない', () => {
    for (const plan of PLANS) {
      expect(hiddenHtml(find('hidden', plan), chosen(plan), 'run'), plan).toContain('data-hidden');
      expect(hiddenHtml(find('bake', plan), chosen(plan), 'run'), plan).toBe('');
      expect(luckyFeel(find('bake', plan), chosen(plan), 'run', 'いつも'), plan).toBe('いつも');
      expect(luckyFeel(find('hidden', plan), chosen(plan), 'run', 'いつも'), plan).toBe('陸がぐんと伸びた！');
    }
    expect(hiddenHtml(find('hidden', 'win'), null, 'run')).toBe('');
  });
  it('同じカモには、3回までちがう文が出る', () => {
    for (const plan of PLANS) {
      const c = find('hidden', plan);
      // 出来事が起きる日は変えず（戦数は同じ）、前に起きた回数だけを変える
      const texts = [0, 1, 2].map((had) =>
        hiddenHtml({ ...c, races: c.races.map((r, k) => (k < had ? { ...r, plan, lucky: 'hidden' } : { ...r, plan })) }, chosen(plan), 'run'),
      );
      expect(new Set(texts).size, plan).toBe(3);
      expect(texts.join(''), plan).not.toMatch(/\{\w+\}|undefined/);
    }
  });
});

describe('ゴールのあとのふりかえり', () => {
  it('大化けは、着順といっしょに言う', () => {
    expect(luckNews(rec({ bake: true, place: 1, firstRank: 5 }), false)).toContain('陸が何倍も伸びて、そのまま勝ちきった');
    expect(luckNews(rec({ bake: true, place: 2, firstRank: 6 }), false)).toContain('6番手から2着まで来た');
    expect(luckNews(rec({ bake: true, place: 5, firstRank: 2 }), false)).toContain('今日の走りは届かなくても');
    expect(luckNews(rec(), false)).toBe('');
  });
  it('チャンスは、伸びが残ることも言う。引退したら、これからの話はしない', () => {
    expect(luckNews(rec({ lucky: 'told', place: 1 }), false)).toContain('次のレースからも残る');
    expect(luckNews(rec({ lucky: 'told', place: 1 }), true)).not.toContain('次のレースからも残る');
  });
  it('「くわしく」の今日の出来には、速さが変わった出来事だけを入れる', () => {
    expect(eventPart(rec({ bake: true }))).toBe('bake');
    expect(eventPart(rec({ lucky: 'told', plan: 'win' }))).toBe('light');
    expect(eventPart(rec({ lucky: 'hidden', plan: 'drill' }))).toBe('practice');
    expect(eventPart(rec({ lucky: 'hidden', plan: 'up' }))).toBe('fire');
    expect(eventPart(rec({ lucky: 'told', plan: 'up' }))).toBeUndefined();
    expect(eventPart(rec())).toBeUndefined();
  });
});

/** 区間1つだけのコースの札。 */
const card = (plan: Plan, kind: string): PlanCard => ({ plan, race: { weather: 'hare', course: { segments: [{ kind, len: 120 }] } } }) as unknown as PlanCard;
/** 陸 land・水 0・空 -1 と読めたメモ。 */
const memo = (land: number): Memo =>
  ({ sections: { run: { average: land }, swim: { average: 0 }, fly: { average: -1 } }, weather: { hare: { grade: '？' } } }) as unknown as Memo;
/** 札（HTML）の字だけ。 */
const words = (tag: string): string => tag.slice(tag.indexOf('>') + 1, tag.lastIndexOf('<'));

describe('3枚をくらべた「合いそう」', () => {
  it('1枚だけ「いちばん合う」。「勝ちにいく」が合わなそうな日は、いちばん勝ちやすいと言わない', () => {
    const good = cardFits({ date: DAY }, [card('win', 'run'), card('drill', 'swim'), card('up', 'fly')], memo(1));
    expect(good.tags.map((x) => words(x))).toEqual(['いちばん合う', 'ふつう', '合わなそう']);
    expect(good.best).toBe(true);
    expect(cardFits({ date: DAY }, [card('win', 'fly'), card('drill', 'swim'), card('up', 'run')], memo(1)).best).toBe(false);
  });
  it('区間の順がちがうだけのコースには、同じ言葉を出す（小数の誤差で変えない）', () => {
    const parts = [
      { kind: 'run', len: 80 },
      { kind: 'swim', len: 80 },
      { kind: 'fly', len: 80 },
    ];
    const course = (segments: typeof parts, plan: Plan): PlanCard => ({ plan, race: { weather: 'hare', course: { segments } } }) as unknown as PlanCard;
    const uneven = {
      sections: { run: { average: -1 }, swim: { average: -0.4 }, fly: { average: 1 } },
      weather: { hare: { grade: '？' } },
    } as unknown as Memo;
    const cards = [course(parts, 'win'), course(parts.toReversed(), 'drill'), course([{ kind: 'fly', len: 240 }], 'up')];
    const [forward, back] = cardFits({ date: DAY }, cards, uneven).tags;
    expect(forward).toBe(back);
    expect(forward).toContain('合わなそう');
  });
  it('どれも同じなら、札は出さない', () => {
    expect(cardFits({ date: DAY }, [card('win', 'run'), card('drill', 'run'), card('up', 'run')], memo(1)).tags).toEqual(['', '', '']);
  });
});

describe('相手の並びの盤', () => {
  const CHOICES: readonly TacticChoice[] = [
    { side: 'front', tactic: 'senko' },
    { side: 'middle', tactic: 'jizai' },
    { side: 'back', tactic: 'sashi' },
  ];
  const RIVALS = ['nige', 'senko', undefined, 'jizai', 'oikomi'] as const;

  it('相手の数を、絵と同じ順（左から 後ろ・まんなか・前）に出す。版30までの卵には出さない', () => {
    const board = sideBoardHtml(duck(1), RIVALS);
    expect([...board.matchAll(/data-rivals="(\w+)" data-count="(\d)"/g)].map((x) => [x[1], x[2]])).toEqual([
      ['back', '1'],
      ['middle', '2'],
      ['front', '2'],
    ]);
    expect(board).toContain('aria-label="後ろから 1羽"');
    expect(sideBoardHtml(duck(1, [], BEFORE), RIVALS)).toBe('');
    const buttons = [...tacticButtonsHtml(CHOICES, board).matchAll(/data-side="(\w+)"/g)].map((x) => x[1]);
    expect(buttons).toEqual(['back', 'middle', 'front']);
  });
  it('絵に並べるのは相手だけ。右へ走るので、前のカモは右はしの列（2）', () => {
    const field = [...RIVALS, 'senko' as const].map((tactic, k) => ({ isPlayer: k === RIVALS.length, look: 10 + k, lane: k + 1, tactic }));
    expect(stageRivals(field).map((x) => x.side)).toEqual([2, 2, 1, 1, 0]);
  });
  it('性格の向きは、走らせて分かったら言い切り、見えた性格からの見こみなら「かも」をつける', () => {
    const ran = (suits: 1 | 0 | -1): string => leanLine(duck(1, [rec({ clues: { ran: { side: 'back', suits } } })]));
    expect(leanLine(duck(1))).toContain('data-lean="unknown"');
    expect(leanLine(duck(1, [], BEFORE))).toBe('');
    expect(ran(1)).toContain('data-lean="back"');
    expect(ran(-1)).toContain('data-lean="front"');
    expect(ran(0)).toContain('data-lean="either"');
    expect(ran(-1)).not.toContain('かも');
    const guess = leanLine(duck(1, [rec({ clues: { traits: ['oikomi'] } })]));
    expect(guess).toContain('data-lean="back"');
    expect(guess).toContain('後ろが好きかも');
  });
  it('ボタンのひとことは決まりだけ。予想ペースと有利な作戦（答え）は言わない', () => {
    const board = sideBoardHtml(duck(1), RIVALS);
    expect(tacticButtonsHtml(CHOICES, board)).toContain('前が空くほど、残りやすい');
    expect(tacticButtonsHtml(CHOICES)).toContain('先に行って、逃げ切る');
    const course = { id: 'x', name: '', note: '', segments: [{ kind: 'run', len: 200 }] } as unknown as Parameters<typeof paceHintHtml>[2];
    expect(paceHintHtml([], SIDE_RULES, course)).not.toContain('予想ペース');
    expect(paceHintHtml([], SIDE_RULES, course)).toContain('長いコースは、後ろが少し届きやすい');
  });
});

describe('遊び方の説明', () => {
  it('ひとやすみのコツは、その日の決まりで成り立つものだけ', () => {
    expect(tipsFor(BEFORE).join('')).toContain('先頭のすぐ後ろ');
    expect(tipsFor(DAY).join('')).not.toContain('先頭のすぐ後ろ');
    expect(tipsFor(DAY).join('')).toContain('性格');
    expect(tipsFor(DAY).filter((x) => !(x in EN))).toEqual([]);
  });
  it.each([true, false])('その日の決まりに合わせる（英語 %s）', (en) => {
    const [now, old] = [howPlan(en, SIDE_RULES), howPlan(en, SIDE_RULES - 1)];
    for (const text of [now, old]) expect(text).not.toMatch(/@[A-Z]+@/);
    expect(now).toContain(en ? 'personality' : 'あなたのカモの性格');
    expect(now).not.toContain(en ? 'Runaway' : '大逃げ');
    expect(old).toContain(en ? 'Runaway' : '大逃げ');
  });
});
