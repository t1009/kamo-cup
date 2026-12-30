/**
 * クラスごとの距離とコースの形（D390。決まりの版14）のテスト。
 * 持ち主の「未勝利を60mと120mを中心にして、L重賞で120m～180m中心にして、KAMOCUPを240mにしたほうがバランスいい」「コース形態は重賞までは2種類。KAMOCUPは80mずつの3区間で」。
 * KAMO CUP を500mにする版13（D389）は、始まる前にこの形（版14）へ置きかえた。
 */
import { describe, expect, it } from 'vitest';
import {
  SECTIONS,
  courseById,
  courseLength,
  coursesFor,
  kamoCupCoursesFor,
  lengthTip,
  newCareer,
  nextField,
  predictPace,
  raceOptions,
  simulateRace,
  type Career,
  type Course,
  type RaceOption,
  type Stage,
} from '../src/core/duckrace.ts';
import { paceLength } from '../src/core/duckcourse.ts';
import { weekEvent } from '../src/core/duckevent.ts';
import { recommendedTraining } from '../src/core/duckmemo.ts';
import { KAMO_CUP_FIELD } from '../src/core/duckfield.ts';
import { dayBeforeRules, rulesFor, rulesFrom } from '../src/core/duckrules.ts';
import { YOUNG_RACES } from '../src/core/duckyoung.ts';
import { pageHtml } from '../src/web/duck/pages.ts';
import { EN } from '../src/web/duck/strings-en.ts';

const V14 = rulesFrom(14);
const BEFORE = dayBeforeRules(14);
/** KAMO CUP の区間の長さと全長（m）。 */
const CUP_LEG = 80;
const CUP_LEN = 240;
const KEYS = Array.from({ length: 60 }, (_, k) => `course14-${String(k)}`);
const DEBUT = { stage: 'maiden', place: 3, training: 'rest', splits: [1, 1, 1] } satisfies Career['races'][number];

/** 2区間のコース（版22（D402）で同じ日から足した、1区間だけのコースは tests/young22.test.ts）。 */
const pairsFor = (stage: Stage): Course[] => coursesFor(V14, stage).filter((c) => c.segments.length > 1);

/** そのクラスのカモ（2戦目。eggNo 1 は、人ごとのレース表）。 */
const duckAt = (date: string, key: string, stage: Stage, place = 3): Career => ({
  ...newCareer(date, key, 1),
  stage,
  races: [{ ...DEBUT, stage: stage === 'retired' ? 'maiden' : stage, place }],
});
/** そのクラスの札に出た距離。 */
const lengthsOf = (stage: Stage): number[] =>
  [
    ...new Set(
      KEYS.flatMap((key) =>
        raceOptions(duckAt(V14, key, stage), key)
          // 格上のレース（版19の札）は、上のクラスの距離
          .filter((o) => !o.up)
          .map((o) => courseLength(o.course)),
      ),
    ),
  ].toSorted((a, b) => a - b);
/** G1 を勝って、9戦走ったカモ。 */
function veteran(date: string, key: string): Career {
  const c = duckAt(date, key, 'kessho', 1);
  return { ...c, races: Array.from({ length: YOUNG_RACES + 1 }, () => c.races[0]!) };
}
/** その日の KAMO CUP の札（1つ目）と、いつもの札。 */
function cards(date: string, key: string): { cup: RaceOption; others: RaceOption[] } {
  // KAMO DERBY（8戦目まで。D402）ではなく KAMO CUP になる、9戦走ったカモ
  const [cup, ...others] = raceOptions(veteran(date, key), key);
  expect(cup!.cup).toBe(0);
  return { cup: cup!, others };
}

describe('いつものレースの距離（版14。D390）', () => {
  it('未勝利戦は 60m と 120m、L・重賞・G1 は 120m と 180m', () => {
    expect(lengthsOf('maiden')).toEqual([60, 120]);
    for (const stage of ['yosen', 'junkessho', 'kessho'] as const) expect(lengthsOf(stage), stage).toEqual([120, 180]);
  });

  it('1戦目（未勝利戦）も 60m か 120m', () => {
    for (const key of KEYS) expect([60, 120]).toContain(courseLength(raceOptions(newCareer(V14, key), key)[0]!.course));
  });

  it('区間は2つで、同じ長さ。陸・水・空の順番の6通りが、どの距離にもある（得意で損をしない）', () => {
    for (const stage of ['maiden', 'yosen'] as const) {
      const pool = pairsFor(stage);
      for (const c of pool) {
        expect(c.segments).toHaveLength(2);
        expect(c.segments[0]!.len).toBe(c.segments[1]!.len);
      }
      for (const total of new Set(pool.map((c) => courseLength(c)))) {
        const orders = pool.filter((c) => courseLength(c) === total).map((c) => c.segments.map((g) => g.kind).join('>'));
        expect(orders).toHaveLength(6);
        expect(new Set(orders).size).toBe(6);
      }
    }
  });

  it('前の日までのコースは変わらない（クラスでも変わらない）', () => {
    expect(rulesFor(BEFORE)).toBeLessThan(14);
    for (const stage of ['maiden', 'yosen', 'kessho'] as const) expect(coursesFor(BEFORE, stage)).toBe(coursesFor(BEFORE));
    expect(kamoCupCoursesFor(BEFORE)).toBe(coursesFor(BEFORE));
    for (const key of KEYS) expect(coursesFor(BEFORE)).toContain(cards(BEFORE, key).cup.course);
  });

  it('名前の番号で引け、英語の名前と説明がある。前のコースの番号とぶつからない', () => {
    const all = [...coursesFor(V14, 'maiden'), ...coursesFor(V14, 'yosen'), ...kamoCupCoursesFor(V14)];
    for (const c of all) {
      expect(courseById(c.id)).toBe(c);
      expect(EN[c.name], c.name).toBeTruthy();
      expect(EN[c.note], c.note).toBeTruthy();
    }
    const old = new Set(coursesFor(BEFORE).map((c) => c.id));
    for (const c of all) expect(old.has(c.id)).toBe(false);
  });
});

describe('KAMO CUP のコース（版14。D390）', () => {
  it('80m×3区間の 240m が3種類。始まりと終わりの区間が、3つともちがう', () => {
    const list = kamoCupCoursesFor(V14);
    expect(list).toHaveLength(3);
    for (const c of list) {
      expect(courseLength(c)).toBe(CUP_LEN);
      expect(c.segments.map((g) => g.len)).toEqual([CUP_LEG, CUP_LEG, CUP_LEG]);
      expect(new Set(c.segments.map((g) => g.kind))).toEqual(new Set(SECTIONS));
    }
    expect(new Set(list.map((c) => c.segments[0]!.kind)).size).toBe(3);
    expect(new Set(list.map((c) => c.segments.at(-1)!.kind)).size).toBe(3);
  });

  it('KAMO CUP の札は3つのどれかで、どれも出る。いつもの札には出ない', () => {
    const ids = new Set(kamoCupCoursesFor(V14).map((c) => c.id));
    const seen = new Set<string>();
    for (const key of KEYS) {
      const { cup, others } = cards(V14, key);
      expect(ids.has(cup.course.id)).toBe(true);
      seen.add(cup.course.id);
      for (const o of others) expect(ids.has(o.course.id)).toBe(false);
    }
    expect(seen).toEqual(ids);
  });

  it('10羽が 240m を走りきる', () => {
    for (const key of KEYS.slice(0, 6)) {
      const { cup } = cards(V14, key);
      const { field } = nextField(veteran(V14, key), key, 'rest', cup);
      expect(field).toHaveLength(KAMO_CUP_FIELD);
      const result = simulateRace(field, cup.seed, cup.course, cup.weather, true, cup.going ?? 'ryo', rulesFor(V14));
      expect(result.len).toBe(CUP_LEN);
      expect(result.finish.every((f) => Number.isFinite(f))).toBe(true);
    }
  });
});

/** 版14の、その長さのコース。 */
const courseOf = (total: number): Course =>
  [...coursesFor(V14, 'maiden'), ...coursesFor(V14, 'yosen'), ...kamoCupCoursesFor(V14)].find((c) => courseLength(c) === total)!;

describe('短い距離のペース（版14。D390）', () => {
  it('短くなっても、前に行くカモの数で予想ペースが変わる（どのレースもハイペースにならない）', () => {
    for (const total of [60, 120, 180, 240]) {
      const as = paceLength(courseOf(total));
      expect(predictPace(['jizai', 'sashi', 'oikomi'], as), `${String(total)}m 前0`).toBe('slow');
      expect(predictPace(['nige', 'nige', 'senko'], as), `${String(total)}m 前3`).toBe('high');
    }
    expect(predictPace(['nige', 'jizai', 'sashi'], paceLength(courseOf(120)))).toBe('mid');
  });

  it('60m は速くなりがち、180m は落ち着きがち。ひとことも出る', () => {
    expect(lengthTip(paceLength(courseOf(60)))).toBe('短いコースは、ペースが速くなりがち');
    expect(lengthTip(paceLength(courseOf(120)))).toBe('');
    expect(lengthTip(paceLength(courseOf(180)))).toBe('長いコースは、ペースが落ち着きがち');
    expect(lengthTip(paceLength(courseOf(240)))).toBe('');
  });

  it('前のコースのペースは、長さのまま（前のレースの再現を変えない）', () => {
    for (const c of coursesFor(BEFORE)) expect(paceLength(c)).toBe(courseLength(c));
  });
});

describe('コースのイベントの週（版14。D390）', () => {
  /** コースを寄せるイベントの週の、月曜。 */
  const WEEKS = ['2026-12-28', '2027-01-11', '2027-01-25'];

  it('その週に出やすいコースが、版14のコースにある。文も英語の辞書にある', () => {
    for (const day of WEEKS) {
      const event = weekEvent(day);
      expect(event.courses?.length, day).toBeGreaterThan(0);
      for (const stage of ['maiden', 'yosen'] as const)
        for (const id of event.courses ?? []) expect(coursesFor(day, stage).some((c) => c.id.startsWith(`${id}-`))).toBe(true);
      expect(EN[event.name]).toBeTruthy();
      expect(EN[event.note], event.note).toBeTruthy();
    }
  });

  it('寄せたコースは、短いほうも長いほうも出る', () => {
    const day = WEEKS[0]!;
    const ids = weekEvent(day).courses ?? [];
    const lens = new Set<number>();
    let hit = 0;
    let all = 0;
    for (let k = 0; k < 300; k++)
      for (const o of raceOptions(duckAt(day, `ev14-${String(k)}`, 'maiden'), `ev14-${String(k)}`).filter((x) => !x.up)) {
        all++;
        if (!ids.some((id) => o.course.id.startsWith(`${id}-`))) continue;
        hit++;
        lens.add(courseLength(o.course));
      }
    // 寄せなければ、6通りのうち ids の数だけ（3分の1）
    expect(hit / all).toBeGreaterThan(ids.length / 6 + 0.05);
    expect(lens).toEqual(new Set([60, 120]));
  });
});

describe('遊び方の説明（版14。D390）', () => {
  it('クラスごとの距離は、版14の日から出る', () => {
    for (const en of [false, true]) {
      const line = en ? '80 m each of land, water and sky' : '陸・水・空が80mずつの240m';
      expect(pageHtml('how', '', '', en, V14)).toContain(line);
      expect(pageHtml('how', '', '', en, BEFORE)).not.toContain(line);
    }
  });

  it('2区間のコースはどれも同じ長さで、「効く」の札が出ないので、いちばん長い区間の話をしない', () => {
    for (const c of pairsFor('maiden')) expect(recommendedTraining(c)).toBeNull();
    expect(pageHtml('how', '', '', false, V14)).not.toContain('いちばん長い区間（札の「効く」）');
    expect(pageHtml('how', '', '', true, V14)).not.toContain('longest section of that course');
    expect(pageHtml('how', '', '', false, BEFORE)).toContain('いちばん長い区間（札の「効く」）');
  });

  it('版13（D389 の画面が知っている版）より新しい番号で、古い画面に開き直しを頼む', () => {
    expect(rulesFor(V14)).toBeGreaterThanOrEqual(14);
  });
});
