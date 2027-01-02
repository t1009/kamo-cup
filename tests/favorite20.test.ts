/**
 * 今日の強敵（決まりの版20。D399。持ち主の「1羽〜2羽だけ強く」「過去にG1を勝ったカモを今日の本命に」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { FAVORITE, favoriteCount, favoriteForm, favoriteSeats, seatRivals } from '../src/core/duckfavorite.ts';
import { newCareer, nextField, raceOptions, type Career, type Entrant, type RaceOption, type Rival } from '../src/core/duckrace.ts';
import { nextDate } from '../src/core/duckevent.ts';
import { dayBeforeRules, rulesFrom } from '../src/core/duckrules.ts';

const DAY = rulesFrom(20);
/** 区間の能力の合計。 */
const total = (a: { run: number; swim: number; fly: number }): number => a.run + a.swim + a.fly;
/** G1 のクラスのカモ。 */
const racer = (date: string, key: string): Career => ({
  ...newCareer(date, key),
  stage: 'kessho',
  races: [{ stage: 'junkessho', place: 1, training: 'run', splits: [] }],
});
/** その格のレース。 */
const race = (c: Career, key: string, grade: RaceOption['grade']): RaceOption =>
  raceOptions(c, key).find((o) => (o.grade ?? c.stage) === grade && o.cup === undefined)!;
/** 出走表の強敵。 */
const favorites = (field: readonly Entrant[]): Entrant[] => field.filter((x) => x.favorite);
/** 出走表。 */
const fieldOf = (c: Career, key: string, option: RaceOption, rivals: Rival[] = []): Entrant[] => nextField(c, key, 'run', option, 0, 'jizai', rivals).field;
/** 前に G1 を勝った、ほかの人のカモ。 */
const champion = (name: string): Rival => ({ ...newCareer(DAY, name), name, cond: FAVORITE.cond, tactic: 'senko', owner: 'だれか', favorite: true });

describe('今日の強敵（版20。D399）', () => {
  it('1羽の日と2羽の日がある。日付だけで決まる', () => {
    expect([favoriteCount(DAY), favoriteCount(nextDate(DAY))].toSorted((a, b) => a - b)).toEqual([1, 2]);
  });

  it('勝ったカモが順番に務める。何羽いても、務める回数は1回しかちがわない', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 8, 12]) {
      const times = Array.from({ length: n }, () => 0);
      let date = DAY;
      for (let day = 0; day < 40; day++) {
        const seats = favoriteSeats(date, n);
        expect(new Set(seats).size).toBe(Math.min(n, favoriteCount(date)));
        for (const k of seats) times[k]! += 1;
        date = nextDate(date);
      }
      expect(Math.max(...times) - Math.min(...times)).toBeLessThanOrEqual(1);
    }
    expect(favoriteSeats(DAY, 0)).toEqual([]);
  });

  it('G1 では、強敵と同じカモの前の記録を二重に出さない。KAMO CUP では、強敵が入らず、その記録は残る', () => {
    const favorite = champion('アオ介');
    const same = { ...favorite, favorite: false, gid: 1 };
    const other = { ...champion('ターボ'), favorite: false, gid: 2 };
    expect(seatRivals([favorite, same, other], { g1: true, level: 3 })).toEqual([favorite, other]);
    expect(seatRivals([favorite, same, other], { g1: false, level: null })).toEqual([same, other]);
  });

  it('得意と苦手の形を残したまま、強敵の強さまで引き上げる。もう強いカモは変えない', () => {
    const form = favoriteForm({ run: 8.6, swim: 7.5, fly: 4.3, stamina: 5 });
    expect(total(form)).toBeCloseTo(FAVORITE.sum);
    expect(form.run).toBeGreaterThanOrEqual(form.swim);
    expect(form.swim).toBeGreaterThan(form.fly);
    expect(form.stamina).toBe(FAVORITE.stamina);
    expect(Math.max(form.run, form.swim, form.fly)).toBeLessThanOrEqual(10);
    expect(favoriteForm({ run: 10, swim: 10, fly: 9.5, stamina: 10 })).toEqual({ run: 10, swim: 10, fly: 9.5, stamina: 10 });
  });

  it('G1 には、その日の数だけ強敵がいる（サーバーから届かなくても、CPU のカモが務める）', () => {
    for (const date of [DAY, nextDate(DAY)])
      for (let k = 0; k < 20; k++) {
        const key = `fav-${String(k)}`;
        const c = racer(date, key);
        const found = favorites(fieldOf(c, key, race(c, key, 'kessho')));
        expect(found).toHaveLength(favoriteCount(date));
        for (const x of found) expect(total(x.ability)).toBeGreaterThanOrEqual(FAVORITE.sum - 0.001);
        expect(found.some((x) => x.isPlayer)).toBe(false);
      }
  });

  it('前に G1 を勝ったカモが届けば、そのカモが強敵になり、CPU の強敵は足りない分だけ', () => {
    const date = [DAY, nextDate(DAY)].find((d) => favoriteCount(d) === 2)!;
    const c = racer(date, 'k');
    const option = race(c, 'k', 'kessho');
    expect(favorites(fieldOf(c, 'k', option, [champion('アオ介'), champion('ターボ')])).map((x) => x.name)).toEqual(['アオ介', 'ターボ']);
    const one = favorites(fieldOf(c, 'k', option, [champion('アオ介')]));
    expect(one).toHaveLength(2);
    expect(one.filter((x) => x.owner)).toHaveLength(1);
  });

  it('重賞と KAMO CUP と、前の日までの G1 には出ない（届いていても入れない）', () => {
    const c = racer(DAY, 'k');
    expect(favorites(fieldOf(c, 'k', race(c, 'k', 'junkessho'), [champion('アオ介')]))).toEqual([]);
    const cup: RaceOption = { ...race(c, 'k', 'kessho'), cup: 0 };
    expect(favorites(fieldOf(c, 'k', cup, [champion('アオ介')]))).toEqual([]);
    const before = racer(dayBeforeRules(20), 'k');
    expect(favorites(fieldOf(before, 'k', race(before, 'k', 'kessho')))).toEqual([]);
  });
});
