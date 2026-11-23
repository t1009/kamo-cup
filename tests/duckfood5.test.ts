/**
 * 決まりの版5（D277。2026-11-25 の卵から）: エサの好みを増やし、エサと調教の組み合わせに意味を持たせ、くせが直るようにする。
 * 持ち主の声（2026-11-23）:「特殊な餌を食べたり、餌と調教の組み合わせによっては、くせが治るみたいな実装を追加したほうがいい」
 * 「このみはもうちょっとパターンが欲しい。小魚とパンと青菜は何の能力にきくのかもおしえてほしい」「ほかの餌でも好物あってもいい」。
 * - 好物は、いつものエサ3つのほか、どんぐり・木の実・サイダーからも。きらいなエサもある（くいしんぼうにはない）
 * - いつものエサと同じ区間の調教（小魚 × 泳ぎこみ・パン × 飛びこみ・青菜 × 走りこみ）は、伸びが大きい
 * - くせは、エサと調教・レースの組み合わせで直る
 * - 版4までの卵・伸び・エサの反応は前のまま（走った記録を同じに再現するため）
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import {
  advance,
  BASE_FOODS,
  feed,
  hasTrait,
  newCareer,
  nextField,
  raceOptions,
  rulesFor,
  type Career,
  type Food,
  type Kuse,
  type RaceRecord,
  type Training,
} from '../src/core/duckrace.ts';

/** 版4まで（版5は 11/24 から。D300）と、版5の日。 */
const V4 = '2026-11-23';
const V5 = '2026-11-24';
const TRAININGS: Training[] = ['run', 'swim', 'fly', 'rest', 'fureai'];
const FOODS: Food[] = ['pan', 'sakana', 'aona', 'cider', 'donguri', 'kinomi', 'hachimitsu', 'koori'];

/** 1戦の記録。 */
const rec = (training: Training, food: Food, place = 4, weather?: 'hare' | 'ame' | 'kaze'): RaceRecord => ({
  stage: 'maiden',
  place,
  training,
  food,
  splits: [1, 1, 1],
  ...(weather ? { weather } : {}),
});

describe('決まりの版5（D277）', () => {
  it('2026-11-24 の卵から版5（D300）', () => {
    expect(rulesFor(V4)).toBe(3);
    expect(rulesFor(V5)).toBe(5);
  });

  it('版4まで（11/23 の卵）の卵・伸び・エサの反応・出走表は前のまま', () => {
    const h = createHash('sha256');
    for (let i = 0; i < 30; i++) {
      const key = `f5-${i}`;
      for (const eggNo of [0, 1]) {
        const c = newCareer(V4, key, eggNo);
        h.update(JSON.stringify(c));
        for (const t of TRAININGS) for (const f of FOODS) h.update(JSON.stringify(advance(c, rec(t, f)).ability));
        for (const f of FOODS) h.update(JSON.stringify(feed(c.ability, f, [], i)));
        const opt = raceOptions(c, key)[0]!;
        h.update(JSON.stringify(nextField(c, key, 'run', opt).field));
      }
    }
    // 版5を 11/24 から始めたので（D300）、版4まで（11/23 の卵。版3）の指紋をとり直した（版3の指紋は tests/duckbalance4.test.ts でも確かめている）
    expect(h.digest('hex').slice(0, 16)).toBe('8d12b37d8004fa2b');
  });
});

describe('エサの好み（D277）', () => {
  const eggs = Array.from({ length: 400 }, (_, i) => newCareer(V5, `like-${i}`, i % 3));

  it('好物は、いつものエサのほか、どんぐり・木の実・サイダーからも選ばれる（いつものエサがいちばん多い）', () => {
    const favs = eggs.map((c) => c.ability.fav);
    const special = favs.filter((f) => f === 'donguri' || f === 'kinomi' || f === 'cider').length;
    expect(special).toBeGreaterThan(40);
    expect(special).toBeLessThan(160);
    expect(favs.every((f) => f !== undefined && FOODS.includes(f) && f !== 'hachimitsu' && f !== 'koori')).toBe(true);
  });

  it('きらいなエサがあるカモもいる（好物とはちがう。くいしんぼうにはない）', () => {
    const withDislike = eggs.filter((c) => c.ability.dislike !== undefined);
    expect(withDislike.length).toBeGreaterThan(100);
    expect(withDislike.length).toBeLessThan(300);
    for (const c of withDislike) {
      expect(c.ability.dislike).not.toBe(c.ability.fav);
      expect(hasTrait(c.ability, 'kuishinbo')).toBe(false);
    }
  });

  it('きらいなエサを食べると、やる気が下がる（反応の言葉で分かる）。好物なら上がる', () => {
    const c = eggs.find((x) => x.ability.dislike !== undefined)!;
    const bad = feed(c.ability, c.ability.dislike!, [], 1);
    expect(bad.mood).toBe('sulk');
    expect(bad.cond).toBeLessThan(0);
    expect(bad.text).toContain('口に合わない');
    const good = feed(c.ability, c.ability.fav!, [], 1);
    expect(good.love).toBe(true);
  });

  it('版4の卵には、とくべつなエサの好物も、きらいなエサもない', () => {
    for (let i = 0; i < 100; i++) {
      const c = newCareer(V4, `like-${i}`, i % 3);
      expect(BASE_FOODS).toContain(c.ability.fav);
      expect(c.ability.dislike).toBeUndefined();
    }
  });
});

describe('エサと調教の組み合わせ（D277）', () => {
  it('いつものエサと同じ区間の調教は、伸びが大きい（小魚 × 泳ぎこみ・パン × 飛びこみ・青菜 × 走りこみ）。版4は同じ', () => {
    const gain = (date: string, t: Training, f: Food) => {
      let sum = 0;
      for (let i = 0; i < 60; i++) {
        const c = newCareer(date, `grow-${i}`, 1);
        const a = advance(c, rec(t, f)).ability;
        sum += a[t as 'run'] - c.ability[t as 'run'];
      }
      return sum;
    };
    expect(gain(V5, 'swim', 'sakana')).toBeGreaterThan(gain(V5, 'swim', 'pan'));
    expect(gain(V5, 'fly', 'pan')).toBeGreaterThan(gain(V5, 'fly', 'aona'));
    expect(gain(V5, 'run', 'aona')).toBeGreaterThan(gain(V5, 'run', 'sakana'));
    expect(gain(V4, 'swim', 'sakana')).toBe(gain(V4, 'swim', 'pan'));
  });
});

describe('くせが直る（D277）', () => {
  /** そのくせを持つ版5のカモ。 */
  const withKuse = (k: Kuse, date = V5): Career => ({ ...newCareer(date, `kuse-${k}`, 1), kuse: [k] });

  it('ばてぐせ: 木の実を食べて走りこむと直る', () => {
    expect(advance(withKuse('batekuse'), rec('run', 'kinomi')).kuse).toEqual([]);
    expect(advance(withKuse('batekuse'), rec('swim', 'kinomi')).kuse).toEqual(['batekuse']);
  });

  it('雨ぎらい: 雨のレースで、はちみつ湯を飲んで走ると直る', () => {
    expect(advance(withKuse('amegirai'), rec('run', 'hachimitsu', 4, 'ame')).kuse).toEqual([]);
    expect(advance(withKuse('amegirai'), rec('run', 'pan', 4, 'ame')).kuse).toEqual(['amegirai']);
  });

  it('気おくれ: どんぐりを食べて、3着までに入ると直る', () => {
    expect(advance(withKuse('kiokure'), rec('run', 'donguri', 3)).kuse).toEqual([]);
    expect(advance(withKuse('kiokure'), rec('run', 'donguri', 4)).kuse).toEqual(['kiokure']);
  });

  it('よそ見ぐせ: 氷のかけらで頭を冷やして、ひと休みすると直る', () => {
    expect(advance(withKuse('yosomi'), rec('rest', 'koori', 5, 'hare')).kuse).toEqual([]);
    expect(advance(withKuse('yosomi'), rec('run', 'koori', 5, 'hare')).kuse).toEqual(['yosomi']);
  });

  it('直ったくせは、そのレースの記録に残る（結果の画面で知らせる）', () => {
    const c = advance(withKuse('batekuse'), rec('run', 'kinomi'));
    expect(c.races.at(-1)?.cured).toEqual(['batekuse']);
  });

  it('版4のカモは、出遅れぐせのほかは直らない', () => {
    expect(advance(withKuse('batekuse', V4), rec('run', 'kinomi')).kuse).toEqual(['batekuse']);
    expect(advance(withKuse('yosomi', V4), rec('rest', 'koori', 5, 'hare')).kuse).toEqual(['yosomi']);
  });
});
