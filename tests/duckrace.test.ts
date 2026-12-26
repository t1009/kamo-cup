/**
 * カモのレース（src/core/duckrace.ts）のテスト。同じ種なら同じ結果になること、現役生活の進み方、やる気、決勝の賭け、見た目の部品などを確かめる。
 */
import { describe, expect, it } from 'vitest';
import { STARS, starAbility } from '../src/core/duckstars.ts';
import partsJson from '../assets/kamo/parts.json';
import framesJson from '../assets/kamo/frames.json';
import { PALETTES } from '../src/generated/art.ts';
import {
  badPlace,
  genOf,
  sexOf,
  SEASON_RACES,
  classIndex,
  RULES,
  RULES_LATEST,
  rulesFor,
  advance,
  careerScore,
  crowdBets,
  feed,
  lookFor,
  lookParts,
  newCareer,
  newspaperMarks,
  nextField,
  parimutuelOdds,
  raceOptions,
  rarityAmong,
  revealLines,
  runOnce,
  simulateRace,
  trainingFeel,
  motivationPrep,
  motivationAfterRace,
  COURSES,
  RACE_LEN,
  TICKS_PER_SEC,
  type Career,
  type Entrant,
  type Training,
} from '../src/core/duckrace.ts';
import { careerHead, careerTag } from '../src/core/duckturn.ts';

const paletteKeys = Object.keys(PALETTES.jikkyo!.colors);

/** 自分のカモを最後まで走らせる（調教は順に回し、未勝利戦は最初のレースを選ぶ）。 */
function play(key: string, date = '2026-11-12', eggNo = 0): Career {
  let c = newCareer(date, key, eggNo);
  const ts: Training[] = ['run', 'swim', 'fly', 'rest'];
  while (c.stage !== 'retired') {
    const t = ts[c.races.length % 4]!;
    const one = runOnce(c, key, t);
    c = advance(c, { stage: c.stage, place: one.place, training: t, splits: one.result.splits[one.me]! });
  }
  return c;
}

describe('カモのレース', () => {
  it('同じ出走表・コース・天気・種なら、同じ結果になる（端末で再生しても同じ）', () => {
    const c = newCareer('2026-11-12', 'a');
    const { field, option } = nextField(c, 'a', 'swim');
    const x = simulateRace(field, option.seed, option.course, option.weather, true);
    const y = simulateRace(field, option.seed, option.course, option.weather, true);
    expect(x.order).toEqual(y.order);
    expect(x.track.length).toBe(y.track.length);
    expect(x.track[x.track.length - 1]!.every((p) => p >= RACE_LEN)).toBe(true);
  });

  it('どのコースも全長は同じで、レースはおよそ14秒。区間タイムと実況が出る', () => {
    for (const course of COURSES) {
      expect(
        course.segments.reduce((a, s) => a + s.len, 0),
        course.id,
      ).toBe(RACE_LEN);
      const c = newCareer('2026-11-12', 'a');
      const { field, option } = nextField(c, 'a', 'run');
      const res = simulateRace(field, option.seed, course, 'hare', true);
      expect(res.track.length / TICKS_PER_SEC).toBeGreaterThan(10);
      expect(res.track.length / TICKS_PER_SEC).toBeLessThan(19);
      expect(res.events[0]?.text).toContain(course.name);
      expect(res.events.some((e) => e.text.includes('1着'))).toBe(true);
      const kinds = new Set(course.segments.map((s) => s.kind));
      expect(res.splits[0]!.filter((x) => x > 0).length).toBe(kinds.size);
    }
  });

  it('得意な区間の適性が高いカモほど、その区間が速い（読む手がかりになる）', () => {
    const c = newCareer('2026-11-12', 'a');
    const { field } = nextField(c, 'a', 'rest');
    const f = field.map((e, i) => ({
      ...e,
      cond: 0,
      ability: { ...e.ability, quirk: 'majime' as const, weather: 'kaze' as const, run: 5, fly: 5, stamina: 5, swim: i === 0 ? 10 : 2 },
    }));
    let faster = 0;
    for (let s = 0; s < 40; s++) {
      const res = simulateRace(f, 1000 + s, COURSES[0]!, 'hare');
      const others = res.splits.slice(1).map((x) => x[1]!);
      if (res.splits[0]![1]! < Math.min(...others)) faster++;
    }
    expect(faster).toBeGreaterThan(30);
  });

  it('得意な天気の日は勝ちやすい', () => {
    const c = newCareer('2026-11-12', 'a');
    const { field } = nextField(c, 'a', 'rest');
    // くせ・わざ・気質・作戦はそろえて、天気の得意だけを比べる
    const same: Entrant[] = field.map((e) => ({
      ...e,
      cond: 0,
      kuse: undefined,
      waza: undefined,
      tactic: 'jizai',
      ability: { run: 5, swim: 5, fly: 5, stamina: 5, quirk: 'majime', weather: 'hare', weight: 0, temper: 0, wits: 0, grit: 0 },
    }));
    same[0] = { ...same[0]!, ability: { ...same[0]!.ability, weather: 'ame' } };
    let wins = 0;
    for (let s = 0; s < 120; s++) if (simulateRace(same, 500 + s, COURSES[0]!, 'ame').order[0] === 0) wins++;
    expect(wins / 120).toBeGreaterThan(0.3);
  });

  it('自分のカモの名前を変えても、相手のカモの強さは変わらない（名前で弱い相手を探せない）', () => {
    const c = newCareer('2026-11-12', 'a');
    const x = nextField(c, 'a', 'run')
      .field.filter((e) => !e.isPlayer)
      .map((e) => e.ability);
    for (const name of ['ガー子', 'ポチャ丸', 'たろう']) {
      const y = nextField({ ...c, name }, 'a', 'run')
        .field.filter((e) => !e.isPlayer)
        .map((e) => e.ability);
      expect(y).toEqual(x);
    }
  });

  it('今週の卵は一羽ずつちがう（D122）。区間の合計は全員おなじ。同じ人なら何度作っても同じ。見た目も人ごと', () => {
    const a = newCareer('2026-11-12', 'a');
    const b = newCareer('2026-11-12', 'b');
    // くせの分（1つで +1）をのぞけば、区間の合計はちょうど同じ（EGG_SUM）
    const sum = (c: typeof a) => c.egg.run + c.egg.swim + c.egg.fly - (c.kuse ?? []).length;
    expect(sum(a)).toBe(sum(b));
    for (let i = 0; i < 200; i++) expect(sum(newCareer('2026-11-12', `s${i}`))).toBe(15);
    // 同じ人なら何度作っても同じ（サーバーが再現できる）
    expect(newCareer('2026-11-12', 'a')).toEqual(a);
    // 人がちがえば、中身（区間・天気・好物・性格・くせ）はたいていちがう
    const keys = Array.from({ length: 200 }, (_, i) => `p${i}`);
    const pattern = (k: string) => {
      const c = newCareer('2026-11-12', k);
      const x = c.ability;
      return `${x.run}-${x.swim}-${x.fly}-${x.weather}-${x.fav}-${x.quirk}-${(c.kuse ?? []).join('')}`;
    };
    expect(new Set(keys.map(pattern)).size).toBeGreaterThan(150);
    // とがりすぎた卵はほとんど出ない（区間の差が6以上は数%まで。EGG_FLOOR）
    const spiky = keys.filter((k) => {
      const e = newCareer('2026-11-12', k).egg;
      return Math.max(e.run, e.swim, e.fly) - Math.min(e.run, e.swim, e.fly) >= 6;
    }).length;
    expect(spiky).toBeLessThan(10);
    const looks = new Set(Array.from({ length: 200 }, (_, i) => lookFor(`p${i}`, '2026-11-12')));
    expect(looks.size).toBeGreaterThan(150);
  });
});

describe('現役生活', () => {
  it('2戦目からは3つのレース（コースと天気が違う）から選べる。最初と決勝は1つ', () => {
    const c0 = newCareer('2026-11-12', 'a');
    expect(raceOptions(c0, 'a')).toHaveLength(1);
    const c: Career = { ...c0, races: [{ stage: 'maiden', place: 3, training: 'run', splits: [1, 1, 1] }] };
    const opts = raceOptions(c, 'a');
    expect(opts).toHaveLength(3);
    expect(new Set(opts.map((o) => o.course.id)).size).toBe(3);
    expect(raceOptions({ ...c, stage: 'yosen' }, 'a')).toHaveLength(3);
    expect(raceOptions({ ...c, stage: 'kessho' }, 'a')).toHaveLength(1);
  });

  it('おかわりの卵は7戦（D106）。未勝利戦・L は1着でだけ上がり、重賞は収得賞金3で G1 へ（D112）。G1 の1着は優勝でそこで終わり', () => {
    let champions = 0;
    for (let i = 0; i < 150; i++) {
      const c = play(`q${i}`, '2026-11-12', 1);
      expect(c.races.length).toBeLessThanOrEqual(SEASON_RACES);
      const won = c.endReason === 'kanso';
      if (won) champions++;
      else expect(c.races).toHaveLength(SEASON_RACES);
      let earn = 0;
      c.races.forEach((r, k) => {
        const next = c.races[k + 1];
        if (!next) return;
        const cls = classIndex(r.stage);
        let up = false;
        if (r.stage === 'maiden' || r.stage === 'yosen') up = r.place === 1;
        else if (r.stage === 'junkessho' || r.stage === 'g2') {
          earn += (r.stage === 'g2' ? [3, 1] : [2, 1])[r.place - 1] ?? 0;
          up = earn >= 3;
        }
        expect(classIndex(next.stage)).toBe(up ? cls + 1 : cls);
        if (up && r.stage !== 'maiden' && r.stage !== 'yosen') earn = -99;
      });
      if (c.endReason === 'mishori') expect(c.races.every((r) => r.stage === 'maiden' && r.place > 1)).toBe(true);
    }
    // 優勝はめったにない（でたらめに遊ぶと数%）
    expect(champions).toBeLessThan(15);
  });

  it('重賞は毎日 G3 と G2 から選び、G2 を勝てばすぐ G1。G3 は勝って、もう1つ2着以上で G1（D112）', () => {
    const base = { ...newCareer('2026-11-09', 'grade'), stage: 'junkessho' as const };
    const opts = raceOptions({ ...base, races: [{ stage: 'yosen', place: 1, training: 'run', splits: [0, 0, 0, 0] }] }, 'grade');
    expect(opts.map((o) => o.grade).sort()).toEqual(['g2', 'junkessho', 'junkessho']);
    const rec = (stage: 'junkessho' | 'g2' | 'maiden' | 'yosen', place: number) => ({
      stage,
      place,
      training: 'run' as const,
      splits: [0, 0, 0, 0],
      course: 'pond',
      weather: 'hare' as const,
    });
    expect(advance(base, rec('g2', 1)).stage).toBe('kessho');
    let c = advance(base, rec('junkessho', 1));
    expect([c.stage, c.earn]).toEqual(['junkessho', 2]);
    c = advance(c, rec('g2', 2));
    expect([c.stage, c.earn]).toEqual(['kessho', 3]);
    // 未勝利戦は2着を何度とっても上がれない
    let m = newCareer('2026-11-09', 'maiden');
    for (let k = 0; k < 3; k++) m = advance(m, rec('maiden', 2));
    expect(m.stage).toBe('maiden');
    // おかわりの卵: 7戦目で上がると、シーズンは終わるが peak は上がる
    let d = newCareer('2026-11-09', 'last', 1);
    for (const p of [5, 5, 5, 5, 5, 5]) d = advance(d, rec('maiden', p));
    d = advance(d, rec('maiden', 1));
    expect([d.stage, d.peak]).toEqual(['retired', 1]);
    expect(careerHead(d)).toBe('Lまで');
    expect(careerTag(d.races, d.endReason, 1)).toBe('最終戦で初勝利');
  });

  it('今日の卵の引退（D147）: 未勝利は7戦・L は4着以下3連続・重賞は4着以下2連続・G1 は1戦・10戦まで', () => {
    const rec = (stage: 'junkessho' | 'g2' | 'maiden' | 'yosen' | 'kessho', place: number) => ({
      stage,
      place,
      training: 'run' as const,
      splits: [0, 0, 0, 0],
      course: 'pond',
      weather: 'hare' as const,
    });
    const run = (stage: 'maiden' | 'yosen' | 'junkessho' | 'kessho', places: number[], recStage?: 'g2' | 'junkessho') => {
      let c: Career = { ...newCareer('2026-11-09', 'day'), stage };
      for (const p of places) c = advance(c, rec(recStage ?? stage, p));
      return c;
    };
    // 未勝利: 7戦で引退
    expect(run('maiden', [2, 3, 4, 5, 2, 3]).stage).toBe('maiden');
    expect([run('maiden', [2, 3, 4, 5, 2, 3, 4]).stage, run('maiden', [2, 3, 4, 5, 2, 3, 4]).endReason]).toEqual(['retired', 'mishori']);
    // L: 4着以下3連続で引退（3着に入ると数え直し）
    expect(run('yosen', [4, 5, 3, 4, 6]).stage).toBe('yosen');
    expect(run('yosen', [4, 5, 6]).stage).toBe('retired');
    // 重賞: 4着以下2連続で引退（G3・G2 をまとめて数える）
    expect(run('junkessho', [4, 3, 5]).stage).toBe('junkessho');
    expect(run('junkessho', [4, 5]).stage).toBe('retired');
    let g: Career = { ...newCareer('2026-11-09', 'day'), stage: 'junkessho' };
    g = advance(g, rec('junkessho', 5));
    g = advance(g, rec('g2', 4));
    expect(g.stage).toBe('retired');
    // G1: 負けたら引退、勝てば優勝
    expect([run('kessho', [2]).stage, run('kessho', [2]).endReason]).toEqual(['retired', 'haitai']);
    expect(run('kessho', [1]).endReason).toBe('kanso');
    // L で3着以内を続ければ、10戦まで走れる
    const long = run('yosen', [2, 3, 2, 3, 2, 3, 2, 3, 2]);
    expect([long.races.length, long.stage]).toEqual([9, 'yosen']);
    expect(advance(long, rec('yosen', 2)).stage).toBe('retired');
  });

  it('ひとこと: 弱くても貼りたくなる言葉が、戦績から1つ出る（D109）', () => {
    const r = (places: number[], stage: 'maiden' | 'yosen' = 'maiden') => places.map((place) => ({ stage, place }));
    expect(careerTag(r([2, 4, 2, 5, 2, 6, 3]), 'mishori', 1)).toBe('シルバーコレクター');
    expect(careerTag(r([3, 4, 3, 5, 3, 6, 4]), 'mishori', 1)).toBe('ブロンズコレクター');
    expect(careerTag(r([6, 6, 6, 6, 5, 4, 5]), 'mishori', 1)).toBe('しんがり職人');
    expect(careerTag(r([4, 5, 4, 5, 4, 5, 4]), 'mishori', 1)).toBe('のびしろしかない');
    expect(careerTag([...r([6, 1]), ...r([3, 4, 5, 3, 5], 'yosen')], 'haitai', 1)).toBe('最下位から大逆転');
    expect(
      careerTag(
        [
          { stage: 'maiden', place: 1 },
          { stage: 'yosen', place: 1 },
          { stage: 'junkessho', place: 3 },
        ],
        'haitai',
        1,
      ),
    ).toBe('デビュー2連勝');
  });
  it('決まりの版は卵の日付で決まる。新しい版は日付の順（D117・D147）', () => {
    expect(rulesFor('2026-11-09')).toBe(1);
    expect(rulesFor(RULES.at(-1)!.from)).toBe(RULES_LATEST);
    // 版5は版4と同じ日から（D300。版4だけの日はない）ので、日付は「同じか後」
    expect(RULES.every((r, k) => k === 0 || r.from >= RULES[k - 1]!.from)).toBe(true);
    // 版2までは月曜から（1週間のシーズンの途中を変えない）。版3からは毎日の卵（D147）なので、どの曜日からでもよい（版3は日曜、版4は火曜。D247・D273）
    for (const r of RULES) if (r.version <= 2) expect(new Date(`${r.from}T00:00:00Z`).getUTCDay()).toBe(1);
    expect(RULES.find((r) => r.version === 3)?.from).toBe('2026-11-22');
  });

  it('勝ち上がるほど現役生活の点が高い。引退カードの珍しさ（上位%）と答え合わせが出る', () => {
    const cs = Array.from({ length: 30 }, (_, i) => play(`r${i}`));
    const lose = cs.find((c) => c.endReason === 'mishori');
    const fin = cs.find((c) => c.endReason === 'kanso');
    if (lose && fin) expect(careerScore(fin)).toBeGreaterThan(careerScore(lose));
    const rare = rarityAmong(cs[0]!, 150);
    expect(rare.topPercent).toBeGreaterThanOrEqual(1);
    expect(rare.topPercent).toBeLessThanOrEqual(100);
    expect(revealLines(cs[0]!.ability)[0]).toMatch(/^実は(陸|水|空)が得意でした$/);
  });

  it('調教の手ごたえとエサの反応は、隠れた能力の手がかりになる', () => {
    const a = { run: 9, swim: 2, fly: 4, stamina: 5, quirk: 'majime' as const, weather: 'hare' as const };
    let good = 0;
    for (let s = 0; s < 50; s++) if (trainingFeel(a, 'run', s).mark === '◎') good++;
    expect(good).toBeGreaterThan(35);
    expect(feed(a, 'aona').love).toBe(true);
    expect(feed(a, 'sakana').love).toBe(false);
    // 好物が決まっていれば、得意な区間とは別でもよい
    expect(feed({ ...a, fav: 'pan' }, 'pan').love).toBe(true);
    expect(feed({ ...a, fav: 'pan' }, 'aona').love).toBe(false);
  });

  it('同じエサが続くと、好物でもときどき不機嫌になる', () => {
    const a = { run: 9, swim: 2, fly: 4, stamina: 5, quirk: 'majime' as const, weather: 'hare' as const };
    const first = Array.from({ length: 100 }, (_, s) => feed(a, 'aona', [], s).mood);
    expect(first.every((m) => m === 'love')).toBe(true);
    const third = Array.from({ length: 200 }, (_, s) => feed(a, 'aona', ['aona', 'aona'], s).mood);
    const sulk = third.filter((m) => m === 'sulk').length / 200;
    expect(sulk).toBeGreaterThan(0.25);
    expect(sulk).toBeLessThan(0.55);
    expect(feed(a, 'aona', ['aona', 'pan'], 1).mood).toBe('love');
  });
});

describe('やる気', () => {
  it('ひと休みと好物で上がり、同じ調教とすねると下がる。-2〜+2 に収まる', () => {
    expect(motivationPrep(0, 'rest', 'run', 'love').m).toBe(2);
    expect(motivationPrep(0, 'run', 'run', 'sulk').m).toBe(-2);
    expect(motivationPrep(2, 'rest', null, 'love').m).toBe(2);
    expect(motivationPrep(0, 'swim', 'run', 'normal').m).toBe(0);
  });

  it('勝つと上がり、5着以下で下がる。現役生活に引き継がれる', () => {
    expect(motivationAfterRace(0, 1, false).m).toBe(1);
    expect(motivationAfterRace(0, 2, true).m).toBe(1);
    expect(motivationAfterRace(0, 6, false).m).toBe(-1);
    expect(motivationAfterRace(0, 3, false).m).toBe(0);
    const c = newCareer('2026-11-12', 'a');
    const next = advance(c, { stage: 'maiden', place: 6, training: 'run', splits: [1, 1, 1], motivation: 1 });
    expect(next.motivation).toBe(0);
  });
});

describe('決勝の賭け', () => {
  it('印の重いカモほど人気になり、倍率はパリミュチュエルで1倍以上', () => {
    const marks = ['◎', '○', '▲', '△', '', ''];
    const { stakes, counts } = crowdBets(marks, 7);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(300);
    expect(stakes[0]!).toBeGreaterThan(stakes[5]!);
    const odds = parimutuelOdds(stakes);
    expect(odds.every((o) => o >= 1)).toBe(true);
    expect(odds[5]!).toBeGreaterThan(odds[0]!);
  });

  it('新聞の印は4つだけ', () => {
    const c = newCareer('2026-11-12', 'a');
    const { field, option } = nextField(c, 'a', 'run');
    expect(newspaperMarks(field, 3, option.course).filter(Boolean).sort()).toEqual(['△', '○', '◎', '▲'].sort());
  });
});

describe('見た目の部品（1000種類）', () => {
  it('体の色10 × 頭の模様10 × かぶりもの10。どの組み合わせも作れる', () => {
    // かぶりものの10番からは、お店だけの着せ替え（D222）。生まれつきの見た目に出るのは先頭の10
    // 頭のもようの10番からは、版22の卵から（D402）
    expect(partsJson.bodies.length * partsJson.heads.slice(0, 10).length * partsJson.hats.slice(0, 10).length).toBe(1000);
    const seen = new Set<string>();
    for (let n = 0; n < 1000; n++) {
      const p = lookParts(n);
      seen.add(`${p.body}-${p.head}-${p.hat}`);
    }
    expect(seen.size).toBe(1000);
  });

  it('部品の格子は16列で、色はパレットにある', () => {
    for (const b of partsJson.bodies) expect(paletteKeys).toContain(b.color);
    for (const part of [...partsJson.heads, ...partsJson.patterns, ...partsJson.hats]) {
      for (const row of part.rows) expect(row.length, part.id).toBe(16);
      for (const v of Object.values(part.legend as Record<string, string>)) expect(paletteKeys).toContain(v);
      for (const row of part.rows) for (const ch of row) if (ch !== '.') expect(Object.keys(part.legend), `${part.id} ${ch}`).toContain(ch);
    }
    for (const [id, rows] of Object.entries(framesJson.frames as Record<string, string[]>)) {
      expect(rows.length, id).toBe(16);
      for (const row of rows) expect(row.length, id).toBe(16);
    }
  });
});

describe('オス・メス（D127）', () => {
  it('見た目の番号で決まり、半分ずつ。体の色によらない。オスはしっぽの上に巻き毛', async () => {
    const { sexOf } = await import('../src/core/duckrace.ts');
    const { duckGrid, lookName } = await import('../src/web/duck/look.ts');
    const males = Array.from({ length: 1000 }, (_, l) => l).filter((l) => sexOf(l) === 'm');
    expect(males.length).toBeGreaterThan(450);
    expect(males.length).toBeLessThan(550);
    for (let body = 0; body < 10; body++) {
      const n = males.filter((l) => l % 10 === body).length;
      expect(n).toBeGreaterThan(35);
      expect(n).toBeLessThan(65);
    }
    const m = males[0]!;
    const f = Array.from({ length: 1000 }, (_, l) => l).find((l) => sexOf(l) === 'f')!;
    expect(duckGrid(m, 0, 'run1')[7]![2]).toBe('ink');
    expect(duckGrid(f, 0, 'run1')[7]![2]).toBeNull();
    // ロゴの絵では描かない
    expect(duckGrid(m, 0, 'run1', false)[7]![2]).toBeNull();
    expect(lookName(m).startsWith('オス')).toBe(true);
    expect(lookName(f).startsWith('メス')).toBe(true);
  });

  it('大負けは頭数の下から3分の1（D136。6羽は5着から、8羽は6着から、10羽は7着から）', () => {
    expect([4, 5].map((p) => badPlace(p, 6))).toEqual([false, true]);
    expect([5, 6].map((p) => badPlace(p, 8))).toEqual([false, true]);
    expect([6, 7].map((p) => badPlace(p, 10))).toEqual([false, true]);
    expect(motivationAfterRace(0, 5, false, 10).m).toBe(0);
    expect(motivationAfterRace(0, 5, false, 6).m).toBe(-1);
  });

  it('記者の印: 自分のカモの印は、隠れた得意（区間の配分・持久力）によらない（D140）', () => {
    const c = newCareer('2026-11-16', 'mark-key');
    const base = nextField(c, 'mark-key', 'rest').field;
    const me = base.findIndex((e) => e.isPlayer);
    const sum = c.ability.run + c.ability.swim + c.ability.fly;
    const skew = base.map((e, i) => (i === me ? { ...e, ability: { ...e.ability, run: sum - 2, swim: 1, fly: 1, stamina: 10 } } : e));
    for (const course of COURSES) expect(newspaperMarks(skew, 77, course)).toEqual(newspaperMarks(base, 77, course));
  });

  it('名物のカモ（D144）: オスで、区間の得意は平ら・気質なし。種カモにしても何も受け継がない（親なしと同じ卵）', () => {
    for (const st of STARS) {
      expect(sexOf(st.look)).toBe('m');
      const a = starAbility(st);
      expect(a.run).toBe(a.swim);
      expect(a.swim).toBe(a.fly);
      expect([a.weight, a.temper, a.wits, a.grit]).toEqual([0, 0, 0, 0]);
    }
    const sire = { id: STARS[0]!.id, name: STARS[0]!.name, look: STARS[0]!.look, gen: 1 };
    for (const key of ['s1', 's2', 's3']) {
      const plain = newCareer('2026-11-16', key);
      const child = newCareer('2026-11-16', key, 0, { sire });
      expect(child.ability).toEqual(plain.ability);
      expect(genOf({ sire })).toBe(2);
    }
  });
});
