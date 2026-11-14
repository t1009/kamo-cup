/**
 * わざ（遊んでいる途中で覚える特技）のテスト。
 */
import { describe, expect, it } from 'vitest';
import { advance, bestSection, COURSES, nextField, type Kuse, KOTSU_BY_TRAINING, kotsuFrom, learnWaza, makeAbility, newCareer, raceOptions, rng, simulateRace, WAZA, WAZA_MAX, WAZA_NAME, WAZA_NOTE, type Ability, type Career, type Entrant, type RaceRecord, type Waza } from '../src/core/duckrace.ts';
import { playTurn, prepareTurn, trainKotsu, type TurnChoice } from '../src/core/duckturn.ts';
import { missingChars } from '../src/pixel/text.ts';
import { EN } from '../src/web/duck/strings-en.ts';

const rec = (over: Partial<RaceRecord>): RaceRecord => ({ stage: 'maiden', place: 4, training: 'rest', splits: [1, 1, 1], ...over });

describe('わざの覚え方', () => {
  const c = newCareer('2026-11-14', 'w');

  it('出来事ごとに覚える', () => {
    expect(learnWaza(c, rec({ weather: 'ame', place: 3 }))).toEqual(['amekosha']);
    expect(learnWaza(c, rec({ weather: 'ame', place: 4 }))).toEqual([]);
    expect(learnWaza(c, rec({ place: 1, margin: 0.3 }))).toEqual(['serikachi']);
    expect(learnWaza(c, rec({ place: 1, margin: 1.2 }))).toEqual([]);
    // 場面が重なっても、1レースに1つまで
    expect(learnWaza(c, rec({ firstBest: true, lastBest: true }))).toEqual(['suashi']);
    // 名人のわざは、レースの出来事では覚えない（調教のコツで覚える）
    expect(learnWaza({ ...c, races: [rec({ training: 'swim' })] }, rec({ training: 'swim' }))).toEqual([]);
    expect(learnWaza({ ...c, races: [rec({ place: 6 })] }, rec({ place: 2 }))).toEqual(['okiagari']);
    expect(learnWaza(c, rec({ stage: 'kessho' }))).toEqual(['oobutai']);
  });

  it('同じわざは2回覚えず、4つまで', () => {
    const full: Career = { ...c, waza: ['amekosha', 'dash', 'suashi', 'oobutai'] };
    expect(learnWaza(full, rec({ weather: 'kaze', place: 1 }))).toEqual([]);
    const three: Career = { ...c, waza: ['amekosha', 'dash', 'suashi'] };
    expect(learnWaza(three, rec({ weather: 'ame', place: 1, lastBest: true, firstBest: true, stage: 'kessho' }))).toEqual(['oobutai']);
    expect(WAZA_MAX).toBe(4);
  });

  it('遊ぶと、記録にわざがたまり、覚えたレースに印がつく', () => {
    let got = 0;
    for (let k = 0; k < 40; k++) {
      const key = `wz${k}`;
      let cc = newCareer('2026-11-14', key);
      for (let r = 0; cc.stage !== 'retired'; r++) {
        const t: TurnChoice = { option: raceOptions(cc, key).length - 1, training: r % 2 ? 'run' : 'swim', food: 'pan', ...(cc.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}) };
        cc = playTurn(cc, key, t).career;
      }
      const learned = cc.races.flatMap((x) => x.learned ?? []);
      expect(learned).toEqual(cc.waza);
      got += cc.waza!.length;
    }
    expect(got).toBeGreaterThan(20);
  });
});

describe('調教のコツ', () => {
  const c = newCareer('2026-11-14', 'k');

  it('手ごたえがよいほどコツをつかみやすく、調教に合ったわざのコツになる', () => {
    const rate = (mark: '◎' | '○' | '△') => {
      let n = 0;
      for (let k = 0; k < 2000; k++) {
        const w = kotsuFrom(c, 'swim', mark, k * 7919);
        if (w) {
          expect(KOTSU_BY_TRAINING.swim).toContain(w);
          n++;
        }
      }
      return n / 2000;
    };
    expect(rate('◎')).toBeGreaterThan(0.75);
    expect(rate('◎')).toBeLessThan(0.85);
    expect(rate('○')).toBeGreaterThan(rate('△'));
    expect(rate('△')).toBeGreaterThan(0.25);
  });

  it('覚えたわざのコツはつかまず、4つそろったらつかまない', () => {
    const swimDone: Career = { ...c, waza: ['mizukaki', 'amekosha'] };
    for (let k = 0; k < 200; k++) expect(kotsuFrom(swimDone, 'swim', '◎', k)).toBeNull();
    const full: Career = { ...c, waza: ['dash', 'suashi', 'oobutai', 'okiagari'] };
    for (let k = 0; k < 200; k++) expect(kotsuFrom(full, 'run', '◎', k)).toBeNull();
  });

  it('同じコツが2つそろうと、その場で覚えて、このレースの出走表に載る', () => {
    // コツが1つあるカモに、同じわざのコツが出る鍵を探す
    for (let k = 0; k < 400; k++) {
      const key = `kt${k}`;
      const base = newCareer('2026-11-14', key);
      const step0 = trainKotsu(base, key, 'run', '◎');
      if (!step0.kotsu) continue;
      const w = step0.kotsu.waza;
      const primed: Career = { ...base, kotsu: { [w]: 1 } };
      const step = trainKotsu(primed, key, 'run', '◎');
      expect(step.learnedNow).toBe(w);
      expect(step.ready.waza).toEqual([w]);
      expect(step.ready.kotsu?.[w]).toBeUndefined();
      // 出走表と記録にも載る
      const choice: TurnChoice = { option: 0, training: 'run', food: 'pan' };
      const prep = prepareTurn(primed, key, choice);
      if (prep.learnedNow !== w) continue; // 手ごたえが ◎ でなかった鍵は飛ばす
      expect(prep.field.find((e) => e.isPlayer)!.waza).toContain(w);
      const out = playTurn(primed, key, choice);
      expect(out.career.waza).toContain(w);
      // コツで覚えたレースでは、出来事のわざは覚えない（1レースに1つまで）
      expect(out.career.races[out.career.races.length - 1]!.learned).toEqual([w]);
      return;
    }
    throw new Error('コツがそろう鍵が見つからない');
  });

  it('同じ調教を続けるとコツでわざを覚えやすく、毎回ちがう調教だと覚えにくい', () => {
    // 卵は日ごとに同じなので、日付を変えて60羽
    const careers = (pick: (r: number) => 'run' | 'swim' | 'fly' | 'rest') => {
      let got = 0;
      for (let k = 0; k < 60; k++) {
        const key = `kb${k}`;
        let cc = newCareer(new Date(Date.parse('2026-01-01T00:00:00Z') + k * 5 * 86400e3).toISOString().slice(0, 10), key);
        let learned = false;
        for (let r = 0; cc.stage !== 'retired'; r++) {
          const out = playTurn(cc, key, { option: 0, training: pick(r), food: (['pan', 'sakana', 'aona'] as const)[r % 3]!, ...(cc.stage !== 'maiden' ? { tactic: 'sashi' as const } : {}) });
          if (out.prep.learnedNow) learned = true;
          cc = out.career;
        }
        if (learned) got++;
      }
      return got / 60;
    };
    const focus = careers(() => 'swim');
    const mixed = careers((r) => (['run', 'swim', 'fly', 'rest'] as const)[r % 4]!);
    expect(focus).toBeGreaterThan(0.3);
    // シーズンは7戦あるので、毎回ちがう調教でもいくらかは覚える。続けたほうが覚えやすい
    expect(mixed).toBeLessThan(focus);
  });
});

describe('わざの効き目', () => {
  it('雨巧者は、雨が得意なカモほどよく効く（読めた人ほど活きる。D098）', () => {
    // 全員の天気の得意を晴れにそろえ、自分のカモだけ「雨が得意か」を変える
    const avg = (waza: Waza[], fav: 'ame' | 'hare') => {
      let sum = 0;
      for (let k = 0; k < 400; k++) {
        const f: Entrant[] = Array.from({ length: 6 }, (_, i) => {
          // 雨が得意な自分のカモは、そのぶん区間の力を1つ下げて、ほかと並ぶようにする
          const lv = i === 0 && fav === 'ame' ? 4 : 5;
          const ability: Ability = { ...makeAbility(rng(k * 7 + i), 1), run: lv, swim: lv, fly: lv, stamina: 5, quirk: 'majime', quirk2: undefined, weight: 0, temper: 0, wits: 0, grit: 0, weather: i === 0 ? fav : 'hare' };
          return { name: `カモ${i}`, lane: i + 1, ability, cond: 0, look: i, isPlayer: i === 0, ...(i === 0 ? { waza } : {}) };
        });
        sum += simulateRace(f, 300 + k, COURSES[0]!, 'ame').order.indexOf(0) + 1;
      }
      return sum / 400;
    };
    const gainFit = avg([], 'ame') - avg(['amekosha'], 'ame');
    const gainOff = avg([], 'hare') - avg(['amekosha'], 'hare');
    expect(gainFit).toBeGreaterThan(0.3);
    expect(gainFit).toBeGreaterThan(gainOff * 2);
  });

  it('いちばん得意な区間（同じなら陸・水・空の順）', () => {
    const base = makeAbility(rng(1), 1);
    expect(bestSection({ ...base, run: 4, swim: 8, fly: 6 })).toBe('swim');
    expect(bestSection({ ...base, run: 7, swim: 7, fly: 3 })).toBe('run');
  });

  it('わざの名前と説明は、引退カードのドット文字で描け、英語の辞書にもある', () => {
    expect(missingChars(WAZA.map((w) => WAZA_NAME[w]).join(''))).toEqual([]);
    expect(WAZA.flatMap((w) => [WAZA_NAME[w], WAZA_NOTE[w]]).filter((x) => !(x in EN))).toEqual([]);
  });

  it('悪いくせ（D113）: 負け方でつき（2つまで）、1着で古いほうから消え、レースで少し遅くなる', () => {
    const base = newCareer('2026-11-09', 'kuse');
    const rec = (place: number, extra: Partial<RaceRecord> = {}): RaceRecord => ({ stage: 'maiden', place, training: 'run', splits: [0, 0, 0, 0], course: 'pond', weather: 'hare', ...extra });
    // 2戦続けて最下位なら「気おくれ」がつきうる（半分ほどの確率なので、いくつかのカモで試す）
    let got = 0;
    for (let k = 0; k < 40; k++) {
      const c0 = { ...base, look: k };
      const c1 = advance(c0, rec(6));
      const c2 = advance(c1, rec(6));
      if (c2.kuse?.includes('kiokure')) {
        got++;
        expect(c2.races[1]!.gotKuse).toBe('kiokure');
        // 1着で消える
        const c3 = advance(c2, rec(1));
        expect(c3.kuse).toEqual([]);
        expect(c3.races[2]!.fixedKuse).toBe('kiokure');
      }
    }
    expect(got).toBeGreaterThan(5);
    expect(got).toBeLessThan(35);
    // 2つまで
    let c: Career = { ...base, kuse: ['deokure', 'amegirai'] };
    c = advance(c, rec(6, { firstRank: 1, lastRank: 6 }));
    expect(c.kuse).toHaveLength(2);
    // くせのあるカモは、同じ出走表で少し遅い（でたらめな相手と何度も走らせて、平均の着順で比べる）
    let worse = 0;
    let same = 0;
    for (let s = 0; s < 120; s++) {
      const field = nextField(base, `kf${s}`, 'rest').field;
      const me = field.findIndex((e) => e.isPlayer);
      const course = COURSES[s % COURSES.length]!;
      const a = simulateRace(field, s, course, 'ame');
      const b = simulateRace(field.map((e, i) => (i === me ? { ...e, kuse: ['deokure', 'amegirai'] as Kuse[] } : e)), s, course, 'ame');
      const pa = a.order.indexOf(me);
      const pb = b.order.indexOf(me);
      if (pb > pa) worse++;
      if (pb === pa) same++;
    }
    expect(worse).toBeGreaterThan(20);
    // 展開（前のカモの後ろで風よけ）しだいで、遅いほうがうまくいくこともある。悪くなるほうがずっと多い
    expect(worse).toBeGreaterThan((120 - worse - same) * 3);
  });
});
