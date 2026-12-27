/**
 * 着順のわけ（D392。持ち主の「ステータスと結果がよくわからんのよね」）のテスト。
 * カモの力・今日の調子・作戦とペースが、出走したカモの中でどうだったかと、まとめの1行。
 */
import { describe, expect, it } from 'vitest';
import {
  coursesFor,
  nextField,
  newCareer,
  raceOptions,
  simulateRace,
  type Ability,
  type Course,
  type Entrant,
  type RaceResult,
  type Tactic,
  type Training,
} from '../src/core/duckrace.ts';
import { placeReason } from '../src/core/duckreason.ts';
import { PLAN_TIPS, REASON_WORDS, STRONG_HEAD, TIP } from '../src/core/duckreasonwords.ts';
import { rulesFrom } from '../src/core/duckrules.ts';
import { placeRowsHtml, placeSummaryHtml } from '../src/web/duck/reason-view.ts';
import { EN } from '../src/web/duck/strings-en.ts';

/** 陸と水が同じ長さのコース。 */
const COURSE = coursesFor(rulesFrom(14)).find((c) => c.segments.length === 2 && c.segments.every((g) => g.kind !== 'fly'))!;
const RIVAL_POWER = [3, 4, 5, 6, 7];

/** 陸・水の力と調子だけを決めたカモ。 */
const duck = (over: { power: number; cond: number; fly?: number; tactic?: Tactic; me?: boolean; weather?: Ability['weather'] }): Entrant => ({
  name: 'd',
  lane: 1,
  look: 0,
  ability: { run: over.power, swim: over.power, fly: over.fly ?? 1, stamina: 5, quirk: 'majime', weather: over.weather ?? 'kaze' },
  cond: over.cond,
  swing: 0,
  tactic: over.tactic ?? 'jizai',
  ...(over.me ? { isPlayer: true } : {}),
});
/** 相手5羽（力 3〜7・調子 -0.2〜+0.2）と自分の出走表。 */
const field = (mine: { power: number; cond: number; fly?: number; tactic?: Tactic; weather?: Ability['weather'] }): Entrant[] => [
  duck({ ...mine, me: true }),
  ...RIVAL_POWER.map((power, i) => duck({ power, cond: (i - 2) / 10 })),
];
/** 自分が place 着の結果（ペースと出来事だけ入れたもの）。 */
const result = (place: number, over: Partial<RaceResult> = {}): Pick<RaceResult, 'order' | 'pace' | 'effects' | 'events'> => {
  const order = [1, 2, 3, 4, 5];
  order.splice(place - 1, 0, 0);
  return { order, pace: 'mid', effects: [], events: [], ...over };
};
/** 自分が place 着だったときの、着順のわけ。 */
const reason = (mine: Parameters<typeof field>[0], place: number, over: Partial<RaceResult> = {}, course: Course = COURSE) =>
  placeReason(field(mine), result(place, over), 0, course, 'hare');

/** 調子 0.25 のカモが、そのうち polish だけ仕上げでもらっていたときの、まとめ。 */
const said = (power: number, place: number, polish: number) =>
  placeReason(field({ power, cond: 0.25 }), result(place), 0, COURSE, 'hare', null, { polish }).fact;

/** 力も調子もまんなかのカモが、tactic で pace のレースを走ったときの、作戦の見立て。 */
const level = (tactic: Tactic, pace: RaceResult['pace']) => reason({ ...MID, tactic }, 3, { pace }).tactic;

const STRONG = { power: 9, cond: 0 };
/** 力のあるカモが4着に負けたときの、くわしいほうのわけ（種が 1）。 */
const detail = (over: Partial<RaceResult>, tactic: Tactic): string =>
  placeReason(field({ ...STRONG, tactic }), result(4, over), 0, COURSE, 'hare', null, { seed: 1 }).fact;
const MID = { power: 5.5, cond: 0.05 };
const WEAK = { power: 2, cond: 0 };

/** 力のあるカモに、途中で1つ出来事があって4着だったときのまとめ。 */
const factWith = (effect: Partial<RaceResult['effects'][number]>): string =>
  reason(STRONG, 4, { effects: [{ i: 0, kind: 'gust', from: 5, to: 9, ...effect }] }).fact;
/** 力のあるカモが、出だしで text と実況されて4着だったときのまとめ。 */
const factLate = (text: string): string => reason(STRONG, 4, { events: [{ tick: 1, who: 'kitsune', text, i: 0 }] }).fact;

describe('カモの力・今日の調子（D392）', () => {
  it('力は、コースにある区間だけの速さで、出走したカモの中の何番目か', () => {
    expect(reason(STRONG, 1)).toMatchObject({ size: 6, power: { rank: 1, level: 'good' } });
    expect(reason({ ...WEAK, fly: 10 }, 6).power).toEqual({ rank: 6, level: 'bad' });
    expect(reason(MID, 3).power).toEqual({ rank: 3, level: 'mid' });
  });

  it('調子は、出走前の調子とその日のぶれに、得意な天気の分も足す', () => {
    expect(reason({ power: 5, cond: 0.3 }, 3).form).toEqual({ rank: 1, level: 'good' });
    expect(reason({ power: 5, cond: -0.3 }, 3).form).toEqual({ rank: 6, level: 'bad' });
    const plain = reason({ power: 5, cond: 0.05 }, 3).form.rank;
    expect(reason({ power: 5, cond: 0.05, weather: 'hare' }, 3).form.rank).toBeLessThan(plain);
  });
});

describe('作戦とペース（D392）', () => {
  it('スローは前に行く作戦、ハイは後ろの作戦に合う。自在と平均ペースは「ふつう」', () => {
    expect(level('nige', 'slow')).toBe('good');
    expect(level('nige', 'high')).toBe('bad');
    expect(level('oikomi', 'slow')).toBe('bad');
    expect(level('oikomi', 'high')).toBe('good');
    expect(level('senko', 'mid')).toBe('mid');
    expect(level('jizai', 'high')).toBe('mid');
  });

  it('作戦を忘れたときは、本当に走った作戦で見る', () => {
    const forgot = reason({ ...MID, tactic: 'nige' }, 3, { pace: 'high', forgot: [0], forgotAs: ['oikomi'] });
    expect(forgot).toMatchObject({ ran: 'oikomi', tactic: 'good' });
  });
});

describe('まとめの1行（D392）', () => {
  it('負けたわけは、足りなかったものを言う', () => {
    expect(reason({ power: 9, cond: -0.3 }, 4).fact).toBe('力は足りていた。今日は、まわりのカモの出来がよかった');
    expect(reason({ power: 2, cond: -0.3 }, 6).fact).toBe('力も今日の出来も足りなかった');
    expect(reason(WEAK, 5).fact).toBe('まだ力が足りない');
    expect(reason({ ...STRONG, tactic: 'nige' }, 4, { pace: 'high' }).fact).toBe('力はあった。作戦がペースに合わなかった');
    expect(reason(STRONG, 4, { effects: [{ i: 0, kind: 'trip', from: 5, to: 9 }] }).fact).toBe('力はあった。転んだのが響いた');
    // ほかのカモが転んだことは、自分のわけにしない
    expect(reason(STRONG, 4, { effects: [{ i: 2, kind: 'trip', from: 5, to: 9 }] }).fact).not.toContain('転んだ');
  });

  it('勝ったわけは、よかったものを言う', () => {
    expect(reason({ power: 9, cond: 0.3 }, 1).fact).toBe('力も今日の出来も上だった');
    expect(reason(STRONG, 1).fact).toBe('力で勝った');
    expect(reason({ power: 2, cond: 0.3 }, 1).fact).toBe('今日は出来のよさで勝てた');
    // 力が下のほうでも勝つことがある。「まんなか」とは言わない
    expect(reason(WEAK, 1).fact).toBe('運も味方して勝った');
  });

  it('力が足りなくても上位なら、負けたわけにしない', () => {
    expect(reason({ power: 2, cond: 0.3 }, 2).fact).toBe('力は足りなくても、今日の出来のよさで上位に入った');
  });

  it('途中の出来事は、足が止まったものだけをわけにする。追い風の突風は言わない（レビューの指摘）', () => {
    expect(factWith({})).toBe('力はあった。途中で足が止まったのが響いた');
    expect(factWith({ helped: true })).toBe('力は上のほうだった。あと一歩、及ばなかった');
    // 汗は、びくびくしているだけのこともある。飛び立つのをためらったときだけ
    expect(factWith({ kind: 'sweat' })).toBe('力は上のほうだった。あと一歩、及ばなかった');
    expect(factWith({ kind: 'sweat', slowed: true })).toBe('力はあった。途中で足が止まったのが響いた');
  });

  it('出遅れは「途中」と言わない。寝ぼけも、くせのない出遅れも', () => {
    expect(factLate('1番 d、出遅れた！')).toBe('力はあった。出遅れたのが響いた');
    expect(factLate('1番 d、出遅れた！ まだ寝ぼけてる？')).toBe('力はあった。出遅れたのが響いた');
  });

  it('力がまんなかのカモも、転んだら言う（「力はあった」とは言わない）', () => {
    expect(reason(MID, 4, { effects: [{ i: 0, kind: 'trip', from: 5, to: 9 }] }).fact).toBe('転んだのが響いた');
  });

  it('スタミナのふりかえりと、まとめがつながる', () => {
    expect(reason(STRONG, 4, { spentAt: [30], staminaLeft: [0] })).toMatchObject({
      fact: '力はあった。最後にばてた',
      stamina: 'スタミナが切れて、最後にばてた',
    });
    expect(reason(STRONG, 5, { spentAt: [-1], staminaLeft: [0.9], walled: [4] }).fact).toBe('力はあった。前が壁になって抜け出せなかった');
    expect(reason(STRONG, 5, { spentAt: [-1], staminaLeft: [0.9], walled: [0] }).fact).toBe('力はあった。仕掛けが遅れて届かなかった');
  });

  it('種があれば、足が止まったわけ・ペースに合わなかったわけを、くわしく言う（D400）', () => {
    expect(detail({ effects: [{ i: 0, kind: 'maigo', from: 5, to: 9 }] }, 'jizai')).toBe('力はあった。道に迷って、足が止まった');
    expect(detail({ pace: 'high' }, 'nige')).toBe('力はあった。前の争いに加わって、力を使いすぎた');
    expect(detail({ pace: 'slow' }, 'oikomi')).toBe('力はあった。ゆっくりの流れで、前のカモに逃げきられた');
  });

  it('G1 の仕上げのおかげで調子が上のほうになったら、調子のよさではなく、仕上げが効いたと言う（D415）', () => {
    expect([said(9, 1, 0.165), said(5, 1, 0.165), said(1, 2, 0.165)]).toEqual([
      'G1 の仕上げが効いて勝てた',
      'G1 の仕上げが効いて勝てた',
      '力は足りなくても、G1 の仕上げが効いて上位に入った',
    ]);
    // 仕上げがなくても調子が上のほうなら、いつものわけ
    expect([said(9, 1, 0.055), said(5, 1, 0), said(1, 2, 0)]).toEqual([
      '力も今日の出来も上だった',
      '今日は出来のよさで勝てた',
      '力は足りなくても、今日の出来のよさで上位に入った',
    ]);
  });

  it('やる気が低くて出来が悪かったら、やる気の話をする（D400）', () => {
    expect(placeReason(field({ power: 9, cond: -0.5 }), result(4), 0, COURSE, 'hare', null, { motivation: -1 })).toMatchObject({
      fact: 'やる気が低くて、力を出しきれなかった',
      tip: { text: 'やる気は、好物と勝ちで上がる' },
    });
  });

  it('同じ力のカモに負けても、相手の力が上だったとは言わない（D400）', () => {
    const all = field({ power: 7, cond: 0 });
    const facts = [0, 1, 2, 3].map((seed) => placeReason(all, { ...result(2), order: [5, 0, 1, 2, 3, 4] }, 0, COURSE, 'hare', null, { seed }).fact);
    expect(facts.join(' ')).not.toContain('ひとつ上だった');
  });

  it('作戦を忘れて合わなかったときは、選び方のせいにしない。忘れない「自在」をすすめる（D393）', () => {
    const forgot = reason({ ...STRONG, tactic: 'oikomi' }, 4, { pace: 'high', forgot: [0], forgotAs: ['nige'] });
    expect(forgot).toMatchObject({
      tactic: 'bad',
      fact: '力はあった。作戦を忘れて、ペースに合わなかった',
      tip: { text: '「自在」なら、作戦を忘れることがない' },
    });
  });

  it('本当のレースのどの着順でも、着順と食いちがわないまとめが出る。作戦のわけも、出来事のわけも出る', () => {
    const seen = new Set<string>();
    for (let k = 0; k < 400; k++) {
      const key = `r${String(k)}`;
      const egg = newCareer(k % 2 ? '2026-12-24' : rulesFrom(14), key);
      // 2戦目からは作戦を選べる。強くして、重賞も走らせる
      const c = {
        ...egg,
        stage: k % 3 ? ('junkessho' as const) : egg.stage,
        ability: { ...egg.ability, run: 8, swim: 8, fly: 8 },
        races: [{ stage: 'maiden' as const, place: 1, training: 'run' as const, splits: [] }],
      };
      const option = { ...raceOptions(c, key)[0]!, weather: (['hare', 'ame', 'kaze'] as const)[k % 3]! };
      const { field: all } = nextField(c, key, 'run', option, 0, (['nige', 'oikomi', 'oonige'] as const)[k % 3]);
      const raced = simulateRace(all, option.seed, option.course, option.weather, false, option.going ?? 'ryo', k % 2 ? 11 : 14);
      const me = all.findIndex((entrant) => entrant.isPlayer);
      const { fact } = placeReason(all, raced, me, option.course, option.weather);
      seen.add(fact);
      expect(REASON_WORDS).toContain(fact.replace(STRONG_HEAD, ''));
      if (raced.order[0] === me) expect(fact).not.toMatch(/足りない|足りなかった|悪かった|合わなかった|響いた|ばてた|壁|届かなかった/);
      else expect(fact).not.toMatch(/勝った|勝てた/);
      // 追い風に乗ったときだけなら、足が止まったとは言わない
      if (
        raced.events.some((event) => event.hap === 'gust' && event.text.includes(`${all[me]!.name}、風に乗って`)) &&
        !raced.effects.some((x) => x.i === me && x.kind !== 'gust')
      )
        expect(fact).not.toContain('足が止まった');
    }
    for (const cause of ['ペースに合わなかった', '転んだ', '足が止まった', '出遅れた', 'ばてた'])
      expect(
        [...seen].some((x) => x.includes(cause)),
        cause,
      ).toBe(true);
  });
});

/** 6羽の区間のタイム。自分（0番目）が rank 位になる。 */
const timesAt = (rank: number): number[] => [10, ...Array.from({ length: 5 }, (_, i) => (i + 1 < rank ? 9 : 11))];
/** 陸 land 位・水 water 位で走った、力の足りないカモの次の一手。 */
const next = (land: number, water: number, training: Training | null) => {
  const [run, swim] = [timesAt(land), timesAt(water)];
  const splits = run.map((x, i) => [x, swim[i]!, 0]);
  return placeReason(field(WEAK), { ...result(5), splits }, 0, COURSE, 'hare', training).tip;
};

describe('次の一手（D393。10組のレビューの「わけは分かったが、次に何をすればいいか決められない」）', () => {
  it('力が足りなければ、いちばん遅かった区間と、それを伸ばす調教を1つだけ名指しする', () => {
    expect(next(3, 6, 'run')).toEqual({ text: '遅かったのは{s}（{n}位）。次は{t}で伸ばそう', section: 'swim', rank: 6 });
    expect(next(5, 2, null)).toMatchObject({ section: 'run', rank: 5 });
  });

  it('その区間をいま鍛えたばかりなら、同じ調教は続けない（あきる）。その区間が短いコースへ', () => {
    expect(next(3, 6, 'swim')).toEqual({ text: '遅かったのは{s}（{n}位）。次は、{s}が短いか、ないコースへ', section: 'swim', rank: 6 });
  });

  it('転んだ・出遅れたなど、運のわけなら、育て方は変えなくていいと言う', () => {
    const keep = { text: 'ハプニングは、どのカモにもときどき起きる。育て方はこのままで' };
    expect(reason(STRONG, 4, { effects: [{ i: 0, kind: 'trip', from: 5, to: 9 }] }).tip).toEqual(keep);
    expect(reason(STRONG, 4, { events: [{ tick: 1, who: 'kitsune', text: '1番 d、出遅れた！', i: 0 }] }).tip).toEqual(keep);
  });

  it('負けたときは、いつも次の一手がある。勝ったときは言わない', () => {
    for (const mine of [STRONG, MID, WEAK, { power: 9, cond: -0.3 }, { power: 2, cond: -0.3 }]) {
      expect(reason(mine, 4).tip, JSON.stringify(mine)).toBeDefined();
      expect(reason(mine, 1).tip).toBeUndefined();
    }
    for (const over of [
      { spentAt: [30], staminaLeft: [0] },
      { spentAt: [-1], staminaLeft: [0.9], walled: [4] },
    ]) {
      expect(reason({ ...STRONG, tactic: 'nige' }, 4, over).tip).toBeDefined();
      expect(reason({ ...STRONG, tactic: 'sashi' }, 4, over).tip).toBeDefined();
    }
  });
});

describe('画面（D392）', () => {
  it('4つの行（版29からスタミナも。D428）と、まとめの1行。引退したカモには「次は」のすすめを出さない', () => {
    const r = reason({ power: 2, cond: -0.3, tactic: 'nige' }, 6);
    const html = placeSummaryHtml(r, { place: '6着', retired: false }) + placeRowsHtml(r, COURSE);
    expect(html).toContain('6着のわけ');
    expect(html.match(/data-why=/g)).toHaveLength(4);
    expect(html).toContain('6番目');
    expect(html).toContain('data-why-tip');
    expect(placeSummaryHtml(r, { place: '6着', retired: true })).not.toContain('data-why-tip');
  });

  it('次の一手は、区間と調教の名前を入れて出す（D393）', () => {
    const r = { ...reason(WEAK, 5), tip: { text: '遅かったのは{s}（{n}位）。次は{t}で伸ばそう', section: 'swim' as const, rank: 6 } };
    expect(placeSummaryHtml(r, { place: '5着', retired: false })).toContain('遅かったのは水（6位）。次は泳ぎこみで伸ばそう');
  });

  it('競馬を知らない人にも分かる言葉で書く（D393。「自在」「ハイ」「脚を余した」が分からない）', () => {
    const html = placeRowsHtml(reason({ ...MID, tactic: 'jizai' }, 5, { pace: 'high', spentAt: [-1], staminaLeft: [0.9] }), COURSE);
    expect(html).toContain('自在（おまかせ）で走った');
    expect(html).toContain('速い流れ（ハイペース）');
    expect(html).not.toMatch(/脚を余|ペースは「/);
  });
});

describe('3枚の札の日の、次の一手（D397）', () => {
  it('なくなった調教選びと作戦の名前を言わず、札とボタンの名前で言う', () => {
    const words = Object.values(TIP).map((x) => PLAN_TIPS[x] ?? x);
    for (const x of words) expect(x).not.toMatch(/\{t\}|自在|先行|作戦も/);
    expect(words.join('')).toContain('「きたえる」');
    expect(words.join('')).toContain('「まんなか」');
    for (const x of Object.values(PLAN_TIPS)) expect(EN[x], x).toBeTruthy();
  });
});
