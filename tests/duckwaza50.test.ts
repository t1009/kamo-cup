/**
 * わざを50種類に（D372。持ち主の「もうちょっと置いてほしい。50種類くらいで、よく出るわざ・稀に出るわざ」）のテスト。
 * 版11（12/21 の卵）から。前の日の卵は、前の10種類のまま同じに再現する。
 */
import { describe, expect, it } from 'vitest';
import {
  ALL_COURSES,
  VARIED_COURSES,
  hashSeed,
  learnWaza,
  newCareer,
  nextField,
  simulateRace,
  WAZA50_RULES,
  type Career,
  type RaceRecord,
} from '../src/core/duckrace.ts';
import {
  WAZA,
  WAZA_NAME,
  WAZA_NOTE,
  WAZA_RANK,
  WAZA_V1,
  WAZA_LEARN,
  KOTSU_ONLY,
  FLASH_ONLY,
  wazaScene,
  wazaCondOf,
  wazaCondV11,
  isOldWaza,
  wazaCardOf,
  swimFlyEdge,
  type Waza,
  type WazaCondContext,
  type WazaFacts,
  type WazaTick,
} from '../src/core/duckwaza.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { screenPick } from '../scripts/story-plan.ts';
import { EN } from '../src/web/duck/strings-en.ts';
import { pageHtml } from '../src/web/duck/pages.ts';
import { missingChars } from '../src/pixel/text.ts';
import { dayBeforeRules, rulesFrom } from '../src/core/duckrules.ts';

/** 版11の日（12/21 の卵。D373 で 12/07 から 12/14、D374 で 12/21 に変えた）と、その前の日。 */
const V11 = rulesFrom(11);
const V10 = dayBeforeRules(11);

/** どの条件も満たさない、ふつうの1戦の事実（over で変えたいところだけ上書きする）。 */
const facts = (over: Partial<WazaFacts>): WazaFacts => ({
  place: 4,
  size: 6,
  margin: 1,
  photo: false,
  weather: 'hare',
  going: 'ryo',
  pace: 'mid',
  stage: 'maiden',
  careerStage: 'maiden',
  upClass: false,
  cup: false,
  front: false,
  closer: false,
  low: false,
  firstRank: 3,
  lastRank: 3,
  firstBest: false,
  lastBest: false,
  ranks: { run: 4, swim: 4, fly: 4 },
  segs: ['run', 'swim', 'fly'],
  prevPlaces: [],
  prevBad: false,
  prevStages: [],
  wonWeathers: [],
  wits: 0,
  amegirai: false,
  ...over,
});

/** 事実 f で条件を満たすわざ。 */
const can = (f: WazaFacts): Waza[] => WAZA.filter((w) => WAZA_LEARN[w]?.(f) === true);

/** どの場面にも当たらない、レースの1 tick（over で変えたいところだけ上書きする）。 */
const tick = (over: Partial<WazaTick>): WazaTick => ({
  weather: 'hare',
  favWeather: 'hare',
  going: 'ryo',
  pace: 'mid',
  sec: 'run',
  prevSec: null,
  justIn: false,
  phase: 'early',
  lead: false,
  second: false,
  back: false,
  duel: false,
  draft: false,
  alone: false,
  rail: false,
  side: false,
  size: 6,
  lastLeg: false,
  ...over,
});

describe('50種類のわざ（D372）', () => {
  it('50種類。名前は重ならず、よく出る16・ときどき16・めったに出ない12・まぼろし6', () => {
    expect(WAZA).toHaveLength(50);
    expect(new Set(WAZA.map((w) => WAZA_NAME[w])).size).toBe(50);
    const n = (r: string) => WAZA.filter((w) => WAZA_RANK[w] === r).length;
    expect([n('common'), n('uncommon'), n('rare'), n('legend')]).toEqual([16, 16, 12, 6]);
    // 前の10種類は、前と同じ並びで先頭に
    expect(WAZA.slice(0, WAZA_V1.length)).toEqual([...WAZA_V1]);
  });

  it('どのわざにも覚え方がある（レースの出来事・調教のコツ・ひらめきだけ、のどれか1つ）', () => {
    for (const w of WAZA) {
      const ways = [WAZA_LEARN[w] !== undefined, KOTSU_ONLY.includes(w), FLASH_ONLY.includes(w)].filter(Boolean).length;
      expect(ways, w).toBe(1);
    }
  });

  it('名前と説明は、カードのドット文字で描け、英語の辞書にあり、「馬」の字を使わない', () => {
    expect(missingChars(WAZA.map((w) => WAZA_NAME[w]).join(''))).toEqual([]);
    expect(WAZA.flatMap((w) => [WAZA_NAME[w], WAZA_NOTE[w]]).filter((x) => !(x in EN))).toEqual([]);
    expect(WAZA.flatMap((w) => [WAZA_NAME[w], WAZA_NOTE[w]]).filter((x) => x.includes('馬'))).toEqual([]);
    expect(Object.values(EN).filter((x) => /horse/i.test(x))).toEqual([]);
  });
});

describe('レースの出来事で覚えるわざの条件（D372）', () => {
  it('ふつうの1戦では、どのわざの条件も満たさない', () => {
    expect(can(facts({}))).toEqual([]);
  });

  it('よく出るわざ: 天気・コースの状態・作戦・区間の速さ', () => {
    expect(can(facts({ place: 3 }))).toEqual([]);
    expect(can(facts({ place: 3, weather: 'ame' }))).toEqual(['amekosha']);
    expect(can(facts({ place: 3, weather: 'ame', amegirai: true }))).toEqual([]);
    expect(can(facts({ place: 3, weather: 'kaze' }))).toEqual(['kazeyomi']);
    expect(can(facts({ place: 3, weather: 'hare', size: 6 }))).toEqual([]);
    expect(can(facts({ place: 2, weather: 'hare' }))).not.toContain('hidamari');
    expect(can(facts({ place: 1, weather: 'hare' }))).toContain('hidamari');
    expect(can(facts({ place: 3, going: 'omo' }))).toEqual(['dorokko']);
    expect(can(facts({ place: 3, closer: true }))).toEqual(['kazeyoke']);
    expect(can(facts({ place: 3, front: true }))).toEqual(['uchimawari']);
    expect(can(facts({ place: 3, ranks: { run: 2, swim: 3, fly: 1 } }))).toEqual(['nakadarumi']);
    expect(can(facts({ place: 3, segs: ['run', 'swim', 'run', 'fly'] }))).toEqual(['norikae']);
    expect(can(facts({ place: 2 }))).toEqual(['kuyashi']);
    expect(can(facts({ place: 3, firstRank: 5 }))).toEqual(['ushirokara']);
    expect(can(facts({ lastBest: true }))).toEqual(['suashi']);
    expect(can(facts({ firstBest: true }))).toEqual(['dash']);
    expect(can(facts({ place: 1, firstBest: true, firstRank: 1 }))).toEqual(expect.arrayContaining(['dash', 'nigeashi']));
  });

  it('ときどき出るわざ: 頭数・区間の組・ペース・大差・まくり・着順の上げ', () => {
    expect(can(facts({ place: 1, size: 8 }))).toContain('nigiyaka');
    expect(can(facts({ place: 3, ranks: { run: 3, swim: 1, fly: 1 } }))).toContain('tobitachi');
    expect(can(facts({ place: 3, ranks: { run: 1, swim: 3, fly: 1 } }))).toContain('chakuchi');
    expect(can(facts({ place: 1, pace: 'slow' }))).toContain('nonbiri');
    expect(can(facts({ place: 1, pace: 'high' }))).toContain('highpace');
    expect(can(facts({ place: 3, weather: 'ame', going: 'omo' }))).toContain('doshaburi');
    expect(can(facts({ place: 3, weather: 'ame', going: 'yayaomo' }))).toContain('doshaburi');
    expect(can(facts({ place: 3, weather: 'ame', going: 'ryo' }))).not.toContain('doshaburi');
    expect(can(facts({ place: 1, margin: 1.2 }))).toContain('hitoritabi');
    expect(can(facts({ place: 1, firstRank: 4 }))).toContain('makuri');
    expect(can(facts({ place: 2, prevPlaces: [6] }))).toContain('makenki');
    expect(can(facts({ place: 1, margin: 0.3 }))).toContain('serikachi');
    expect(can(facts({ place: 2, prevBad: true }))).toContain('okiagari');
    expect(can(facts({ stage: 'kessho' }))).toContain('oobutai');
  });

  it('めったに出ないわざ: 大逆転・写真判定・すべての区間で1位・嵐・虹・逆境・格上・3連勝・反撃・カワセミ・無敗・水陸', () => {
    expect(can(facts({ place: 1, firstRank: 6, size: 6 }))).toContain('oomakuri');
    expect(can(facts({ place: 1, firstRank: 5, size: 6 }))).not.toContain('oomakuri');
    expect(can(facts({ place: 1, photo: true, margin: 0.05 }))).toContain('kuchibashi');
    expect(can(facts({ place: 1, ranks: { run: 1, swim: 1, fly: 1 } }))).toContain('sanbyoshi');
    expect(can(facts({ place: 1, weather: 'kaze', ranks: { run: 3, swim: 3, fly: 1 } }))).toContain('arashi');
    expect(can(facts({ place: 1, weather: 'kaze', wonWeathers: ['hare', 'ame'] }))).toContain('niji');
    expect(can(facts({ place: 1, weather: 'kaze', wonWeathers: ['hare'] }))).not.toContain('niji');
    expect(can(facts({ place: 1, low: true }))).toContain('gyakkyo');
    expect(can(facts({ place: 1, upClass: true }))).toContain('bankuruwase');
    expect(can(facts({ place: 1, prevPlaces: [1, 1] }))).toContain('kirifuda');
    expect(can(facts({ place: 1, prevPlaces: [5, 4] }))).toContain('noroshi');
    const kingfisher = { place: 1, margin: 1.2, segs: ['run', 'swim', 'fly'] as WazaFacts['segs'], ranks: { run: 3, swim: 1, fly: 1 } };
    expect(can(facts(kingfisher))).toContain('kawasemi');
    expect(can(facts({ ...kingfisher, segs: ['swim', 'run', 'fly'] }))).not.toContain('kawasemi');
    expect(can(facts({ ...kingfisher, margin: 0.5 }))).not.toContain('kawasemi');
    expect(can(facts({ place: 1, careerStage: 'yosen', prevPlaces: [1] }))).toContain('muhai');
    expect(can(facts({ place: 1, careerStage: 'yosen', prevPlaces: [2, 1] }))).not.toContain('muhai');
    expect(can(facts({ place: 1, segs: ['run', 'swim'], ranks: { run: 1, swim: 1, fly: 0 } }))).toContain('suiriku');
  });

  it('コースの形が要るわざは、ほんとうのコースで覚えられる（カワセミ飛び・乗りかえ上手）', () => {
    const kinds = [...ALL_COURSES, ...VARIED_COURSES].map((c) => c.segments.map((g) => g.kind));
    expect(kinds.some((s) => swimFlyEdge(s))).toBe(true);
    expect(kinds.some((s) => s.length >= 4)).toBe(true);
  });

  it('まぼろしのわざ: G1 の大差・遅咲きの重賞勝ち・かしこい G1 勝ち・いなずま・KAMO CUP の写真判定', () => {
    expect(can(facts({ place: 1, stage: 'kessho', margin: 1.1 }))).toContain('densetsu');
    expect(can(facts({ place: 1, stage: 'junkessho', prevStages: ['maiden', 'maiden', 'maiden', 'maiden', 'maiden', 'yosen'] }))).toContain('fushicho');
    expect(can(facts({ place: 1, stage: 'junkessho', prevStages: ['maiden', 'yosen'] }))).not.toContain('fushicho');
    expect(can(facts({ place: 1, stage: 'kessho', wits: 2, margin: 0.5 }))).toContain('meikyo');
    expect(can(facts({ place: 1, firstBest: true, margin: 2.1 }))).toContain('inazuma');
    expect(can(facts({ place: 1, cup: true, photo: true, margin: 0.05 }))).toContain('kinkuchi');
    expect(can(facts({ place: 1, cup: false, photo: true, margin: 0.05 }))).not.toContain('kinkuchi');
  });
});

describe('覚えるわざ（版11と、それより前の版）', () => {
  /** どの前の10種類の条件も満たす1戦。 */
  const rich: RaceRecord = { stage: 'kessho', place: 1, training: 'run', splits: [1, 1, 1], weather: 'ame', lastBest: true, firstBest: true, margin: 0.1 };

  it('版10までは、前の10種類からしか覚えない', () => {
    for (let i = 0; i < 300; i++) for (const w of learnWaza(newCareer(V10, `v10-${String(i)}`, 0), rich)) expect(isOldWaza(w)).toBe(true);
  });

  it('版11は、新しいわざも覚える', () => {
    const got = new Set<Waza>();
    for (let i = 0; i < 300; i++) for (const w of learnWaza(newCareer(V11, `v11-${String(i)}`, 0), rich)) got.add(w);
    expect([...got].some((w) => !isOldWaza(w))).toBe(true);
  });
});

describe('新しいわざの効き目（場面でだけ速い）', () => {
  /** わざごとの、効く場面の1 tick。 */
  const SCENE: Partial<Record<Waza, Partial<WazaTick>>> = {
    hidamari: { weather: 'hare' },
    dorokko: { going: 'omo', sec: 'run' },
    kazeyoke: { draft: true },
    nakadarumi: { phase: 'mid' },
    uchimawari: { rail: true },
    norikae: { justIn: true },
    kuyashi: { second: true, phase: 'final' },
    ushirokara: { back: true, phase: 'late' },
    nigeashi: { lead: true },
    nigiyaka: { size: 10 },
    tobitachi: { sec: 'fly', justIn: true },
    chakuchi: { sec: 'run', prevSec: 'fly', justIn: true },
    nonbiri: { pace: 'slow' },
    highpace: { pace: 'high' },
    doshaburi: { weather: 'ame', going: 'omo' },
    kyakuryoku: { sec: 'run', phase: 'late' },
    moguri: { sec: 'swim', draft: true },
    kakku: { sec: 'fly', phase: 'late' },
    meiso: { phase: 'start' },
    hitoritabi: { lead: true, alone: true },
    makuri: { back: true, phase: 'mid' },
    makenki: { side: true },
    oomakuri: { back: true, lastLeg: true },
    kuchibashi: { duel: true, phase: 'final' },
    sanbyoshi: {},
    arashi: { weather: 'kaze', sec: 'fly' },
    niji: { weather: 'ame', favWeather: 'hare' },
    kirifuda: { lead: true, phase: 'late' },
    kawasemi: { sec: 'fly', prevSec: 'swim', justIn: true },
    suiriku: { sec: 'swim' },
    fushicho: { back: true, phase: 'late' },
    meikyo: { phase: 'late' },
    inazuma: { phase: 'start' },
    nagareboshi: { phase: 'final' },
    kinkuchi: { duel: true, phase: 'final' },
  };
  /** 場面で効くわざ（調子で効くわざは別）。 */
  const speedWaza = WAZA.filter((w) => !isOldWaza(w) && wazaCondOf(w) === null);

  it('レースの中で効くわざは、どれも効く場面がある', () => {
    for (const w of speedWaza) expect(SCENE[w], w).toBeDefined();
  });

  it('効く場面では速く、ほかの場面ではいつもの速さ（いつも効く三拍子は、場面の効き目より小さい）', () => {
    for (const w of speedWaza) {
      const on = wazaScene(w, tick(SCENE[w] ?? {}));
      expect(on, w).toBeGreaterThan(0);
      if (w !== 'sanbyoshi') expect(wazaScene(w, tick({ weather: 'ame', favWeather: 'ame', sec: 'fly' })), w).toBe(0);
    }
    expect(wazaScene('sanbyoshi', tick({}))).toBeLessThan(wazaScene('kuchibashi', tick({ duel: true, phase: 'final' })));
  });

  it('めったに出ないわざほど、効く場面での効き目が大きい（強さの倍率が 1 のわざで比べる。D373）', () => {
    expect(wazaScene('uchimawari', tick({ rail: true }))).toBeLessThan(wazaScene('highpace', tick({ pace: 'high' })));
    expect(wazaScene('highpace', tick({ pace: 'high' }))).toBeLessThan(wazaScene('kuchibashi', tick({ duel: true, phase: 'final' })));
    expect(wazaScene('kuchibashi', tick({ duel: true, phase: 'final' }))).toBeLessThan(wazaScene('nagareboshi', tick({ phase: 'final' })));
  });

  it('調子で効くわざ（逆境の星・番狂わせ・反撃ののろし・無敗の誇り・伝説の羽ばたき）は、その場面で調子が上がる', () => {
    const base: WazaCondContext = { graded: false, gradedRace: false, g1: false, up: false, notHigh: false, prevPlaces: [] };
    expect(wazaCondOf('gyakkyo')?.({ ...base, notHigh: true })).toBe(true);
    expect(wazaCondOf('gyakkyo')?.(base)).toBe(false);
    expect(wazaCondOf('bankuruwase')?.({ ...base, up: true })).toBe(true);
    expect(wazaCondOf('noroshi')?.({ ...base, prevPlaces: [1, 4, 5] })).toBe(true);
    expect(wazaCondOf('noroshi')?.({ ...base, prevPlaces: [4, 1] })).toBe(false);
    expect(wazaCondOf('muhai')?.({ ...base, graded: true })).toBe(true);
    expect(wazaCondOf('densetsu')?.({ ...base, g1: true })).toBe(true);
    expect(wazaCondOf('densetsu')?.(base)).toBe(false);
    expect(wazaCondOf('hidamari')).toBeNull();
  });
});

describe('わざのバランス（D373。どのわざも、ほんとうのレースで効く場面がある）', () => {
  it('着地上手は、空から降りたすぐあとと、空の区間でゴールする前で速い（空から陸のコースはない）', () => {
    expect(wazaScene('chakuchi', tick({ sec: 'swim', prevSec: 'fly', justIn: true }))).toBeGreaterThan(0);
    expect(wazaScene('chakuchi', tick({ sec: 'fly', lastLeg: true, phase: 'final' }))).toBeGreaterThan(0);
    expect(wazaScene('chakuchi', tick({ sec: 'fly', phase: 'final' }))).toBe(0);
  });

  it('カワセミ飛びは、水と空の境目のあとの区間のあいだずっと速い', () => {
    expect(wazaScene('kawasemi', tick({ sec: 'fly', prevSec: 'swim' }))).toBeGreaterThan(0);
    expect(wazaScene('kawasemi', tick({ sec: 'run', prevSec: 'swim' }))).toBe(0);
  });

  it('どしゃぶりは、ぬかるんだ日に速く、雨ならもっと速い', () => {
    const muddy = wazaScene('doshaburi', tick({ going: 'yayaomo' }));
    expect(muddy).toBeGreaterThan(0);
    expect(wazaScene('doshaburi', tick({ going: 'omo', weather: 'ame' }))).toBeGreaterThan(muddy);
    expect(wazaScene('doshaburi', tick({ weather: 'ame' }))).toBe(0);
  });

  it('逆境の星は、やる気がふつうでも効く。伝説の羽ばたきは、重賞でも効く（G1 ほどではない）', () => {
    const base: WazaCondContext = { graded: false, gradedRace: false, g1: false, up: false, notHigh: false, prevPlaces: [] };
    expect(wazaCondV11(['gyakkyo'], { ...base, notHigh: true })).toBeGreaterThan(0);
    expect(wazaCondV11(['densetsu'], { ...base, gradedRace: true })).toBeGreaterThan(0);
    expect(wazaCondV11(['densetsu'], { ...base, graded: true })).toBe(0);
    expect(wazaCondV11(['densetsu'], { ...base, gradedRace: true, g1: true })).toBeGreaterThan(wazaCondV11(['densetsu'], { ...base, gradedRace: true }));
  });

  it('版11は、スタートダッシュ（前からのわざ）もスタートで少し速い', () => {
    expect(wazaScene('dash', tick({ phase: 'start' }))).toBeGreaterThan(0);
    expect(wazaScene('dash', tick({ phase: 'mid' }))).toBe(0);
  });

  it('逆境の星は、やる気がふつう（0）のカモの、出走表の調子を上げる。やる気が高いときは上げない', () => {
    const egg = newCareer(V11, 'gyakkyo', 0);
    /** やる気 m で、わざ ws を持つカモの、出走表の自分の調子。 */
    const condOf = (m: Career['motivation'], ws: Waza[]): number =>
      nextField({ ...egg, motivation: m, waza: ws }, 'gyakkyo', 'run').field.find((entrant) => entrant.isPlayer)!.cond;
    expect(condOf(0, ['gyakkyo'])).toBeGreaterThan(condOf(0, []));
    expect(condOf(1, ['gyakkyo'])).toBe(condOf(1, []));
  });

  it('版11は、スタートダッシュで縮まるゴールの時間が、版10より大きい', () => {
    const { field, option } = nextField(newCareer(V11, 'dash-v11', 0), 'dash-v11', 'run');
    const noWaza: Waza[] = [];
    const dashOnly: Waza[] = ['dash'];
    const none = field.map((entrant) => ({ ...entrant, waza: noWaza }));
    const dash = field.map((entrant) => ({ ...entrant, waza: entrant.isPlayer ? dashOnly : noWaza }));
    /** 出走表 f を版 rules で走らせた、ゴールの tick。 */
    const finish = (f: typeof field, rules: number) => simulateRace(f, option.seed, option.course, option.weather, false, 'ryo', rules).finish;
    const me = field.findIndex((entrant) => entrant.isPlayer);
    /** 版 rules で、スタートダッシュを持つと自分のカモのゴールが何 tick 早くなるか（版11は区間の得意の重みも変わる（D374）ので、同じ版どうしでくらべる）。 */
    const gain = (rules: number) => finish(none, rules)[me]! - finish(dash, rules)[me]!;
    expect(gain(WAZA50_RULES)).toBeGreaterThan(gain(WAZA50_RULES - 1));
  });

  it('着地上手が効くコースがある（空のあとに区間があるか、空でゴールする）', () => {
    const kinds = [...ALL_COURSES, ...VARIED_COURSES].map((c) => c.segments.map((g) => g.kind));
    expect(kinds.some((k) => k.at(-1) === 'fly')).toBe(true);
    expect(kinds.some((k) => k.slice(0, -1).includes('fly'))).toBe(true);
  });
});

describe('引退の記録からカードのわざ（D372）', () => {
  it('わざの名前と段を取り出し、くせと知らない字は飛ばす', () => {
    const got = wazaCardOf(JSON.stringify(['dash', 'kuse:yosomi', 'kinkuchi', 'nanika', 3]), (s) => `<${s}>`);
    expect(got).toEqual({ waza: ['<スタートダッシュ>', '<金のくちばし>'], wazaRank: ['common', 'legend'] });
    expect(wazaCardOf(null, (s) => s)).toEqual({ waza: [], wazaRank: [] });
    expect(wazaCardOf('{"a":1}', (s) => s)).toEqual({ waza: [], wazaRank: [] });
  });
});

describe('めったに出ないわざは、効いたときに実況が名前を呼ぶ（D372）', () => {
  it('版11の自分のカモが「三拍子」を持っていると、実況に名前が出る。版10の日は出ない（前のレースを変えない）', () => {
    const c = newCareer(V11, 'talk-waza', 0);
    const { field, option } = nextField(c, 'talk-waza', 'run');
    const rare: Waza[] = ['sanbyoshi'];
    const mine = field.map((entry) => (entry.isPlayer ? { ...entry, waza: rare } : entry));
    const said = (rules: number) =>
      simulateRace(mine, option.seed, option.course, option.weather, false, 'ryo', rules).events.some((event) => event.text.includes('わざ「三拍子」'));
    expect(said(WAZA50_RULES)).toBe(true);
    expect(said(WAZA50_RULES - 1)).toBe(false);
  });
});

describe('版10までの卵は、わざを50種類にする前と同じに育つ（D372）', () => {
  /** わざを50種類にする前（0822c5b）のコードで、おまかせで引退まで育てた40羽の指紋（卵の日ごと）。 */
  const BEFORE: Record<string, number> = { '2026-11-21': 3_939_742_493, '2026-12-01': 4_125_452_641, '2026-12-06': 1_779_714_628 };
  /** 1日あたりの羽数と、1羽のレースの数の上限。 */
  const DUCKS = 40;
  const MAX_TURNS = 40;

  it.each(Object.keys(BEFORE))('%s の卵', (day) => {
    let fingerprint = '';
    for (let k = 0; k < DUCKS; k++) {
      const key = `fp-${String(k)}`;
      let c = newCareer(day, key);
      for (let t = 0; c.stage !== 'retired' && t < MAX_TURNS; t++) c = playTurn(c, key, screenPick(c, key)).career;
      fingerprint += JSON.stringify([c.stage, c.waza, c.kotsu, c.races.map((r) => [r.place, r.splits, r.margin, r.learned])]);
    }
    expect(hashSeed(fingerprint)).toBe(BEFORE[day]);
  });
});

describe('遊び方の「わざ」の文は、決まりの版に合わせる（D373）', () => {
  it('版11の日は「50種類」と書き、それより前の日は書かない（日本語・英語）', () => {
    expect(pageHtml('how', '', '', false, V11)).toContain('50種類');
    expect(pageHtml('how', '', '', false, V10)).not.toContain('50種類');
    expect(pageHtml('how', '', '', true, V11)).toContain('There are 50');
    expect(pageHtml('how', '', '', true, V10)).not.toContain('There are 50');
  });
});
