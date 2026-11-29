/**
 * KAMO CUP の性格・作戦・ゴースト・引退カードのテスト。
 */
import { describe, expect, it } from 'vitest';
import {
  makeAbility,
  newCareer,
  nextField,
  raceOptions,
  rarityTitle,
  revealLines,
  rng,
  simulateRace,
  traitChoices,
  traitHint,
  COURSES,
  QUIRKS,
  QUIRK_NAME,
  STAGE_LABEL,
  type Ability,
  type Entrant,
  type Tactic,
} from '../src/core/duckrace.ts';
import { readMemo, tacticAdvice, TRUST_MAX } from '../src/core/duckmemo.ts';
import { kamoCardGif } from '../src/pixel/kamo-card-gif.ts';
import { PALETTES } from '../src/generated/art.ts';
import { renderKamoCard, renderKamoCardTall, KAMO_CARD_H, KAMO_CARD_W, KAMO_TALL_H, KAMO_TALL_W } from '../src/pixel/kamo-card.ts';
import { missingChars } from '../src/pixel/text.ts';

/** 能力のそろった6羽（作戦の効き目だけを比べるため）。 */
function field(tactics: Tactic[], seed: number): Entrant[] {
  return tactics.map((t, i) => {
    const ability: Ability = { ...makeAbility(rng(seed * 7 + i), 1), run: 5, swim: 5, fly: 5, stamina: 5, quirk: 'majime', quirk2: undefined };
    return { name: `カモ${i}`, lane: i + 1, ability, cond: 0, look: i, isPlayer: i === 0, tactic: t };
  });
}

/** 自分（0番）の平均着順。 */
function avgPlace(tactics: Tactic[]): number {
  let sum = 0;
  const N = 400;
  for (let k = 0; k < N; k++) {
    const course = COURSES[k % COURSES.length]!;
    const res = simulateRace(field(tactics, k), 1000 + k, course, 'hare');
    sum += res.order.indexOf(0) + 1;
  }
  return sum / N;
}

describe('性格', () => {
  it('どのカモも、ちがう性格を2つ持つ', () => {
    for (let d = 10; d < 30; d++) {
      const c = newCareer(`2026-11-${d}`, 'x', d % 3);
      expect(QUIRKS).toContain(c.ability.quirk);
      expect(c.ability.quirk2).toBeDefined();
      expect(c.ability.quirk2).not.toBe(c.ability.quirk);
    }
  });

  it('調教のひとことは、そのカモの性格のどちらか', () => {
    const c = newCareer('2026-11-12', 'x');
    let seen = 0;
    for (let s = 0; s < 200; s++) {
      const h = traitHint(c.ability, s);
      if (!h) continue;
      seen++;
      expect([c.ability.quirk, c.ability.quirk2]).toContain(h.trait);
      expect(h.text.length).toBeGreaterThan(0);
    }
    // 4割ほどで出る
    expect(seen).toBeGreaterThan(50);
    expect(seen).toBeLessThan(110);
  });

  it('読み当ての性格は4択で、本当の性格（2つあれば2つとも）が入る', () => {
    for (let d = 10; d < 30; d++) {
      const a = newCareer(`2026-11-${d}`, 'y').ability;
      const ch = traitChoices(a, d);
      expect(new Set(ch).size).toBe(4);
      expect(ch).toContain(a.quirk);
      expect(ch.filter((q) => q === a.quirk || q === a.quirk2)).toHaveLength(a.quirk2 ? 2 : 1);
    }
  });

  it('読みメモは、見えた性格を回数の多い順に並べる', () => {
    const memo = readMemo([{ traits: ['oikomi'] }, { traits: ['majime', 'oikomi'] }, {}], TRUST_MAX);
    expect(memo.traits).toEqual([
      { trait: 'oikomi', count: 2 },
      { trait: 'majime', count: 1 },
    ]);
  });

  it('答え合わせに、2つの性格の名前が出る', () => {
    const a = newCareer('2026-11-12', 'z').ability;
    const last = revealLines(a).at(-1)!;
    expect(last).toContain(QUIRK_NAME[a.quirk]);
    expect(last).toContain(QUIRK_NAME[a.quirk2!]);
  });
});

describe('作戦', () => {
  it('先行がほかにいなければ先行が得、先行だらけなら差しが得', () => {
    const lonelySenko = avgPlace(['senko', 'jizai', 'jizai', 'jizai', 'jizai', 'jizai']);
    const lonelyJizai = avgPlace(['jizai', 'jizai', 'jizai', 'jizai', 'jizai', 'jizai']);
    expect(lonelySenko).toBeLessThan(lonelyJizai);
    const crowdSenko = avgPlace(['senko', 'senko', 'senko', 'senko', 'jizai', 'jizai']);
    const crowdSashi = avgPlace(['sashi', 'senko', 'senko', 'senko', 'jizai', 'jizai']);
    expect(crowdSashi).toBeLessThan(crowdSenko - 0.5);
  });

  it('未勝利戦では作戦はなく、トーナメントでは相手にも作戦がつく', () => {
    const c = newCareer('2026-11-12', 'k');
    const opt = raceOptions(c, 'k')[0]!;
    expect(nextField(c, 'k', 'run', opt, 0, 'senko').field.every((e) => e.tactic === 'jizai')).toBe(true);
    const t = { ...c, stage: 'junkessho' as const };
    const f = nextField(t, 'k', 'run', raceOptions(t, 'k')[0], 0, 'senko').field;
    expect(f.find((e) => e.isPlayer)!.tactic).toBe('senko');
    expect(f.some((e) => !e.isPlayer && e.tactic !== undefined)).toBe(true);
  });

  it('自分の作戦を変えても、相手の作戦と持ち主は変わらない', () => {
    const c = { ...newCareer('2026-11-12', 'k'), stage: 'yosen' as const };
    const opt = raceOptions(c, 'k')[0]!;
    const pick = (t: Tactic) =>
      nextField(c, 'k', 'run', opt, 0, t)
        .field.filter((e) => !e.isPlayer)
        .map((e) => [e.tactic, e.owner, e.ability.run]);
    expect(pick('sashi')).toEqual(pick('senko'));
  });

  it('作戦の目安は、ほかの先行の数で変わる', () => {
    const memo = readMemo([], TRUST_MAX);
    const mk = (n: number) => field(['jizai', ...Array.from({ length: 5 }, (_, i): Tactic => (i < n ? 'senko' : 'jizai'))], 1);
    expect(tacticAdvice(mk(0), memo).pick).toBe('senko');
    expect(tacticAdvice(mk(3), memo).pick).toBe('sashi');
  });
});

describe('自動マッチング（ほかの人のカモ）', () => {
  it('相手がいなければ、全員 CPU（持ち主なし。架空の持ち主は付けない）', () => {
    const c = newCareer('2026-11-12', 'g1');
    expect(
      nextField(c, 'g1', 'run')
        .field.filter((x) => !x.isPlayer)
        .every((e) => !e.owner),
    ).toBe(true);
  });

  it('選ばれた相手は自分以外の枠に先頭から入り、足りない枠は CPU。自分の枠と能力は変わらない', async () => {
    const { ownerNickname } = await import('../src/core/duckrace.ts');
    const c = { ...newCareer('2026-11-12', 'g2'), stage: 'yosen' as const };
    const opt = raceOptions(c, 'g2')[0]!;
    const rv = {
      name: 'ほかのカモ',
      look: 7,
      ability: { ...makeAbility(rng(1), 1), quirk: 'majime' as const },
      cond: 0.01,
      tactic: 'senko' as const,
      owner: ownerNickname('p9'),
    };
    const a = nextField(c, 'g2', 'run', opt, 0, 'jizai');
    const b = nextField(c, 'g2', 'run', opt, 0, 'jizai', [rv, rv]);
    const others = b.field.filter((e) => !e.isPlayer);
    expect(others.filter((e) => e.owner === rv.owner)).toHaveLength(2);
    expect(others.filter((e) => !e.owner)).toHaveLength(3);
    expect(b.field.find((e) => e.isPlayer)).toEqual(a.field.find((e) => e.isPlayer));
    expect(ownerNickname('p9')).toBe(ownerNickname('p9'));
  });
});

describe('引退カード', () => {
  it('1200×630 で描け、使う文字はすべてドット文字の表にある', () => {
    const r = renderKamoCard({
      name: 'ガー子',
      look: 123,
      lookName: '水玉',
      dayLabel: '11月12日の卵',
      head: '決勝 2着',
      tone: 'good',
      races: [
        { stage: 'maiden', place: 3 },
        { stage: 'maiden', place: 1 },
        { stage: 'yosen', place: 2 },
        { stage: 'junkessho', place: 1 },
        { stage: 'kessho', place: 2 },
      ],
      topPercent: 4,
      trials: 1500,
      title: rarityTitle(4),
      readHits: 2,
      readOf: 3,
      losers: 37,
    });
    expect([r.w, r.h]).toEqual([KAMO_CARD_W, KAMO_CARD_H]);
    const words = [
      '同じ卵の1,500羽の中で',
      '上位 100%',
      '戦績',
      '読み当て 3/3',
      '応援した見物人999人が泣いた',
      '自力読み',
      '得意 性格 陸水空・晴れ雨風',
      ...Object.values(QUIRK_NAME),
      'お金を賭けないカモレース　',
      'ふつうのカモ',
      '#KAMOCUP',
      '未条オ決',
      '月日の週おかわり卵',
      '優勝',
      '未勝利のまま引退',
      '決勝 1着',
      'で敗退',
      ...Object.values(STAGE_LABEL),
      ...[0.5, 3, 10, 30, 80].map(rarityTitle),
    ];
    expect(missingChars(words.join(''))).toEqual([]);
  });

  it('縦長（1080×1920）でも描け、9戦・長い名前・わざ4つ・英語でもはみ出して落ちない', () => {
    const base = {
      look: 999,
      lookName: 'こげ茶・ちょびひげ・王冠',
      dayLabel: '11月12日のおかわり',
      head: '未勝利のまま引退',
      tone: 'bad' as const,
      races: Array.from({ length: 9 }, (_, k) => ({
        stage: (k < 3 ? 'maiden' : k < 5 ? 'yosen' : k < 7 ? 'junkessho' : 'kessho') as 'maiden',
        place: (k % 6) + 1,
      })),
      topPercent: 100,
      trials: 1500,
      title: rarityTitle(100),
      readHits: 3,
      readOf: 3,
      losers: 999,
      nohint: true,
      waza: ['雨巧者', '風よみ', 'スタートダッシュ', '競り勝ち'],
    };
    const ja = renderKamoCardTall({ ...base, name: 'ながいなまえのカモ' });
    expect([ja.w, ja.h]).toEqual([KAMO_TALL_W, KAMO_TALL_H]);
    const en = renderKamoCardTall({
      ...base,
      name: 'ながいなまえのカモ',
      en: true,
      lookName: 'Brown',
      title: 'Late bloomer',
      waza: ['Rain lover', 'Wind reader', 'Quick start', 'Close finisher'],
    });
    expect([en.w, en.h]).toEqual([KAMO_TALL_W, KAMO_TALL_H]);
  });

  it('動くカード（GIF）が作れ、コマごとにカモが動く（D104）', () => {
    const d = {
      name: 'ガー子',
      look: 505,
      lookName: '',
      dayLabel: '11月12日の卵',
      head: '決勝 1着',
      tone: 'win' as const,
      races: [{ stage: 'kessho' as const, place: 1 }],
      topPercent: 1,
      trials: 1500,
      title: rarityTitle(1),
      readHits: 3,
      readOf: 3,
      losers: null,
      stage: 'stage-yuki',
    };
    const g = kamoCardGif(d, PALETTES.jikkyo!.colors);
    expect(String.fromCharCode(...g.slice(0, 6))).toBe('GIF89a');
    expect(g.length).toBeLessThan(400 * 1024);
    // 1コマ目と2コマ目は、舞台の部分がちがう
    const a0 = renderKamoCard(d, 0).data;
    const a1 = renderKamoCard(d, 1).data;
    expect(a0.some((v, i) => v !== a1[i])).toBe(true);
  });
});

describe('今日の決勝（みんなのカモ）', () => {
  it('日付だけで決まり、6羽すべてがほかの人のカモ', async () => {
    const { dailyFinal } = await import('../src/core/duckrace.ts');
    const a = dailyFinal('2026-11-12');
    const b = dailyFinal('2026-11-12');
    expect(b).toEqual(a);
    expect(a.field).toHaveLength(6);
    expect(a.field.every((e) => !e.isPlayer && !!e.owner)).toBe(true);
    expect(dailyFinal('2026-11-13').field.map((e) => e.name)).not.toEqual(a.field.map((e) => e.name));
  });
});

/** 板の、ある四角の中の画素（D355 のテスト。字や札がかぶっていないかを、くらべて確かめる）。 */
function area(r: { w: number; data: Uint8Array }, x: number, y: number, w: number, h: number): number[] {
  return Array.from({ length: h }, (_, k) => [...r.data.subarray((y + k) * r.w + x, (y + k) * r.w + x + w)]).flat();
}

describe('引退カードの隠れていた答え（D355）', () => {
  it('隠れていた答え（D355）を載せると、横も縦も絵が変わる（載せる行がある）', () => {
    const d = {
      name: 'ガー子',
      look: 123,
      lookName: '',
      dayLabel: '11月30日',
      head: 'G1 優勝',
      tone: 'win' as const,
      races: [{ stage: 'kessho' as const, place: 1 }],
      topPercent: 4,
      trials: 1500,
      title: rarityTitle(4),
      readHits: 3,
      readOf: 3,
      losers: null,
    };
    const answer = { strong: '水・雨', nature: 'のんびり屋・まいご' };
    expect(renderKamoCard({ ...d, answer }).data).not.toEqual(renderKamoCard(d).data);
    expect(renderKamoCardTall({ ...d, answer }).data).not.toEqual(renderKamoCardTall(d).data);
  });

  it('答えと読み当ての札（D355）は、見た目の名前の行（横）にも、いちばん下の帯（縦）にもかぶらない', () => {
    const d = {
      name: 'ガー子',
      look: 123,
      lookName: 'オス・クリーム・青首・ちょびひげ',
      dayLabel: '11月30日',
      head: 'G1 優勝',
      tone: 'win' as const,
      races: [{ stage: 'kessho' as const, place: 1 }],
      topPercent: 4,
      trials: 1500,
      title: rarityTitle(4),
      readOf: 3,
      answer: { strong: '陸・水・空・晴れ', nature: '目立ちたがり・負けずぎらい' },
    };
    // 横: 見た目の名前の行（右の列の y 200〜240）は、読み当ての札があってもなくても同じ
    const wide = (readHits: number) => area(renderKamoCard({ ...d, readHits, losers: null }), 488, 200, KAMO_CARD_W - 56 - 488, 40);
    expect(wide(3)).toEqual(wide(0));
    // 縦: いちばん下の帯（下から 136〜32）は、読み当てと見物人の行があってもなくても同じ
    const tall = (readHits: number, losers: number | null) =>
      area(renderKamoCardTall({ ...d, readHits, losers }), 32, KAMO_TALL_H - 136, KAMO_TALL_W - 64, 104);
    expect(tall(3, 12)).toEqual(tall(0, null));
  });
});
