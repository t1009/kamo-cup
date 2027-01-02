/**
 * 肩書きの言葉を増やす・実績を増やす・強敵に先着した記録（版22の卵から。D402）のテスト。
 */
import { describe, expect, it, vi } from 'vitest';
import partsJson from '../assets/kamo/parts.json';
import { careerTitle, TITLE_NOUNS, TITLE_PREFIXES } from '../src/core/ducktitle.ts';
import { NOUNS_22, storiesOf } from '../src/core/ducktitle22.ts';
import { TITLES } from '../src/core/ducktitles.ts';
import { careerStats } from '../src/core/ducktitlestats.ts';
import { closeSeason, newCareer, nextField, raceOptions, type Career, type RaceRecord } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom, YOUNG_RULES } from '../src/core/duckrules.ts';
import { planCards } from '../src/core/duckplan.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { withExtra } from '../src/core/ducklooks.ts';
import { missingChars } from '../src/pixel/text.ts';
import { DERBY_CUP } from '../src/core/duckyoung.ts';

vi.setConfig({ testTimeout: 60_000 });
const DAY = rulesFrom(YOUNG_RULES);
const OLD_DAY = dayBeforeRules(YOUNG_RULES);

/** 1戦ぶんの記録。 */
const race = (stage: RaceRecord['stage'], place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({
  stage,
  place,
  training: 'rest',
  splits: [],
  ...more,
});
/** その記録で引退したカモ。 */
const retired = (races: RaceRecord[], endReason: Career['endReason'] = 'haitai', key = 'title'): Career => ({
  ...newCareer(DAY, key),
  stage: 'retired',
  endReason,
  races,
});
/** 20羽ぶん（名前や見た目がちがうカモ）の、後半の言葉。 */
const nouns = (races: RaceRecord[], endReason: Career['endReason'] = 'haitai'): Set<string> =>
  new Set(Array.from({ length: 40 }, (_, k) => careerTitle(retired(races, endReason, `title${String(k)}`)).noun));

describe('肩書きの後半（版22）', () => {
  it('言葉は100ほど。重ならず、10字まで、英語もある（20字まで。カードに収まる長さ）', () => {
    expect(NOUNS_22.length).toBeGreaterThanOrEqual(95);
    expect(new Set(NOUNS_22.map((n) => n.ja)).size).toBe(NOUNS_22.length);
    expect(NOUNS_22.filter((n) => n.ja.length > 10 || !n.en || n.en.length > 20 || n.ja.includes('馬'))).toEqual([]);
  });

  it('KAMO DERBY・KAMO CUP・G1 で強敵を倒した、のように、起きたことから決まる', () => {
    const up = [race('maiden', 1), race('yosen', 1)];
    expect(nouns([...up, race('kessho', 1, { cup: DERBY_CUP })], 'kanso')).toContain('ダービーガモ');
    expect(storiesOf(retired([...up, race('kessho', 1, { cup: 0 })], 'kanso'))).toEqual(['cup']);
    expect(nouns([...up, race('kessho', 5), race('kessho', 1, { honmei: 1 })])).toContain('強敵を倒したカモ');
    expect(storiesOf(retired([race('maiden', 1, { weather: 'ame' }), race('yosen', 5), race('yosen', 1, { weather: 'ame' })]))).toContain('rain');
    expect(storiesOf(retired([race('maiden', 4), race('yosen', 1, { plan: 'up' })]))).toContain('upset');
  });

  it('起きていないことを言わない（銀メダルは2着だけ・無敗は負けのないカモだけ・二冠は2勝だけ）', () => {
    const up = [race('maiden', 1), race('yosen', 1)];
    expect(nouns([...up, race('kessho', 3)])).not.toContain('G1 の銀メダル');
    expect(nouns([...up, race('kessho', 2)])).toContain('G1 の銀メダル');
    expect(nouns([...up, race('junkessho', 8)])).not.toContain('無敗の新星');
    expect(nouns(up)).toContain('無敗の新星');
    const three = [race('maiden', 2), ...up, race('kessho', 1), race('kessho', 1), race('kessho', 1)];
    expect(nouns(three)).not.toContain('二冠のカモ');
    expect(nouns(three.slice(0, -1))).toContain('二冠のカモ');
  });

  it('どんな戦績のカモにも、1つは当てはまる', () => {
    const cases = [
      [],
      [race('maiden', 9)],
      [race('maiden', 2), race('maiden', 5)],
      [race('maiden', 1)],
      [race('maiden', 1), race('yosen', 4), race('junkessho', 4)],
    ];
    for (const races of cases) for (const end of ['mishori', 'haitai'] as const) expect(storiesOf(retired(races, end)).length).toBeGreaterThan(0);
  });

  it('肩書き・実績・見た目の部品の名前は、どれもカードの字で描ける', () => {
    const parts = [...partsJson.heads, ...partsJson.patterns, ...partsJson.hats].map((part) => part.name);
    const words = [...[...NOUNS_22, ...TITLE_NOUNS, ...TITLE_PREFIXES].flatMap((x) => [x.ja, x.en]), ...TITLES.map((t) => t.name), ...parts];
    expect(missingChars(words.join(''))).toEqual([]);
  });

  it('前の日の卵の肩書きは、前の言葉のまま', () => {
    const old = new Set(TITLE_NOUNS.map((n) => n.ja));
    for (let k = 0; k < 40; k++) {
      const c: Career = {
        ...newCareer(OLD_DAY, `old${String(k)}`),
        stage: 'retired',
        endReason: 'haitai',
        races: [race('maiden', 1), race('yosen', 1), race('g2', 1)],
      };
      expect(old).toContain(careerTitle(c).noun);
    }
  });

  it('走らせたカモの肩書きはカードに収まり、いろいろに分かれる', () => {
    const titles = Array.from({ length: 60 }, (_, k) => {
      let c = newCareer(DAY, `life${String(k)}`);
      while (c.stage !== 'retired') {
        const cards = planCards(c, `life${String(k)}`);
        const { plan, option, training, food } = cards[(k + c.races.length) % cards.length]!;
        c = playTurn(c, `life${String(k)}`, { plan, option, training, food, tactic: 'jizai' }).career;
      }
      return careerTitle(closeSeason(c));
    });
    expect(titles.filter((t) => t.ja.length > 18)).toEqual([]);
    expect(new Set(titles.map((t) => t.noun)).size).toBeGreaterThanOrEqual(20);
  });
});

describe('強敵に先着した記録', () => {
  it('G1 で強敵がいたレースは、先着した強敵の数を残す。前の日のカモには残さない', () => {
    /** G1 を1戦走った記録。 */
    const g1 = (day: string, k: number): { rec: RaceRecord; beaten: number } => {
      const key = `honmei${String(k)}`;
      const egg = newCareer(day, key);
      // 強敵に先着できる強さにして走らせる
      const ability = { ...egg.ability, run: 10, swim: 10, fly: 10, stamina: 10 };
      const c: Career = { ...egg, ability, stage: 'kessho', races: Array.from({ length: 9 }, () => race('junkessho', 2)) };
      const option = raceOptions(c, key)[0]!;
      const { field } = nextField(c, key, 'rest', option);
      const out = playTurn(c, key, { option: 0, training: 'rest', food: 'pan' });
      const after = out.result.order.slice(out.place);
      return { rec: out.career.races.at(-1)!, beaten: after.filter((i) => field[i]!.favorite).length };
    };
    const runs = Array.from({ length: 30 }, (_, k) => g1(DAY, k));
    for (const r of runs) expect(r.rec.honmei).toBe(r.beaten);
    expect(runs.some((r) => r.beaten > 0)).toBe(true);
    expect(g1(OLD_DAY, 1).rec.honmei).toBeUndefined();
  });
});

describe('実績', () => {
  it('いま取れるものが60ほど。はじめから取れているものはない', () => {
    expect(TITLES.filter((t) => !t.retired).length).toBeGreaterThanOrEqual(60);
    expect(TITLES.filter((t) => !t.retired && Object.keys(t.need ?? {}).length === 0)).toEqual([]);
  });

  it('1羽の記録から、KAMO DERBY・格上・強敵・天気・作戦・くちばし差・会心・巣の卵などを数える', () => {
    const s = careerStats([
      retired([
        race('maiden', 1, { weather: 'kaze', tactic: 'nige', margin: 0.01 }),
        race('yosen', 1, { plan: 'up', weather: 'hare', tactic: 'oikomi', boost: true, course: 'harappa' }),
        race('kessho', 1, { plan: 'up', honmei: 2, practice: 'awase' }),
        race('kessho', 1, { cup: DERBY_CUP }),
      ]),
    ]);
    expect(s).toMatchObject({
      derbyWins: 1,
      cupWins: 0,
      upWins: 2,
      upG1Wins: 1,
      honmeiBeats: 2,
      windWins: 1,
      sunWins: 1,
      frontWins: 1,
      closerWins: 1,
      soloWins: 1,
    });
    expect(s).toMatchObject({ photoWins: 1, boosts: 1, awase: 1, nestEggs: 0, longest: 4 });
  });

  it('育てたカモの羽のもようの種類を数える（もようなしは数えない）', () => {
    const looks = [5, withExtra(5, 1), withExtra(9, 1), withExtra(5, 2)];
    expect(careerStats(looks.map((look) => ({ ...retired([]), look }))).patterns).toBe(2);
  });

  it('古い記録（作戦・天気のない1戦）も数えられる', () => {
    expect(careerStats([retired([{ stage: 'maiden', place: 1, training: 'rest', splits: [] }])]).upWins).toBe(0);
    expect(careerStats([]).longest).toBe(0);
  });
});
