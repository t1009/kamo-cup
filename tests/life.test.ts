/**
 * 「競走ガモに生まれたら」（D430）の計算のテスト: 名前から一生を走らせる・一生の話・リンク。
 */
import { describe, expect, it } from 'vitest';
import { bigRaceOf, LIFE_DATE, liveOut, replay, type Life } from '../src/core/life.ts';
import { lifeImagePath, lifePath, readLifeLink } from '../src/core/lifelink.ts';
import { PLOT_COUNTS, PLOT_IDS, PLOT_TOTAL, plotOf, sentenceOf, storyOf } from '../src/core/lifestory.ts';
import { rulesFor, STAMINA_RULES } from '../src/core/duckrules.ts';
import { missingChars, textWidth } from '../src/pixel/text.ts';
import { WORDS } from './helpers.ts';

/** 何羽かの一生（名前を変えて走らせる）。 */
const LIVES: readonly Life[] = Array.from({ length: 60 }, (_, k) => liveOut(`n${String(k)}`, k % 3));
/** 着順の並び。 */
const placesOf = (life: Life): string => life.career.races.map((x) => x.place).join('-');

describe('名前から一生を走らせる', () => {
  it('同じ名前と回なら、いつも同じ一生。回が変われば、ちがう一生', () => {
    expect(placesOf(liveOut('だんご', 0))).toBe(placesOf(liveOut('だんご', 0)));
    expect(placesOf(liveOut('だんご', 1))).not.toBe(placesOf(liveOut('だんご', 0)));
    expect(liveOut('だんご', 0).career.name).toBe('だんご');
  });

  it('どの一生も引退まで走り、レースごとに起きたことが残る', () => {
    for (const life of LIVES) {
      expect(life.career.stage).toBe('retired');
      expect(life.happenings).toHaveLength(life.career.races.length);
      expect(life.steps).toHaveLength(life.career.races.length);
    }
  });

  it('生まれた日の決まりの版は、これから先に変わらない（変わると、シェアしたリンクの一生が変わる）', () => {
    expect(rulesFor(LIFE_DATE)).toBe(STAMINA_RULES);
  });

  it('公開した一生は、これからも同じ（落ちたら、レースの計算が変わっている。シェアしたリンクの一生が変わるので、版を分ける）', () => {
    expect([placesOf(liveOut('だんご', 0)), placesOf(liveOut('しらたま', 4)), placesOf(liveOut('つくね', 22))]).toMatchInlineSnapshot(`
      [
        "4-5-4-2-2-6-5-1-4-2-4-4-1-1-1-1-1-1-2-8",
        "2-6-6-4-6-6-6-4-3",
        "3-5-1-2-5-3-4-2-1-4-3-2-1-1-4-7-8",
      ]
    `);
  });

  it('映像のために走らせ直しても、同じ着順になる。見せ場は、いちばん格の高い勝ち（なければ、いちばんよい着順）', () => {
    for (const life of LIVES.slice(0, 12)) {
      const races = life.career.races;
      const k = bigRaceOf(life);
      expect(replay(life, k).place).toBe(races[k]!.place);
      expect(replay(life, k).result.track.length).toBeGreaterThan(0);
      if (races.slice(1).some((x) => x.place === 1)) expect(races[k]!.place).toBe(1);
      const cup = races.findIndex((x) => x.cup !== undefined && x.place === 1);
      if (cup > 0) expect(k).toBe(cup);
    }
  });
});

/** 最後のレースに勝って引退した話の一生を、1つ見つける。 */
function farewellLife(): Life {
  for (let k = 0; k < 2000; k++) {
    const life = liveOut(`f${String(k)}`, 0);
    if (plotOf(life).id === 'farewell') return life;
  }
  throw new Error('最後に勝った一生が見つからない');
}

describe('一生の話', () => {
  it('どの一生にも話があり、題名は絵の幅に入り、描けない字がない', () => {
    for (const life of LIVES) {
      const story = storyOf(life);
      expect(story.title).toHaveLength(2);
      for (const line of [...story.title, ...story.after, ...story.child]) {
        expect(missingChars(line), line).toEqual([]);
        expect(textWidth(line), line).toBeLessThanOrEqual(16 * 13);
      }
      expect(textWidth(story.after.join('')), story.id).toBeLessThanOrEqual(16 * 19);
      expect(story.oneIn).toBeGreaterThanOrEqual(2);
    }
  });

  it('珍しさのもとの数は、すべての話にあり、足すと数えた羽の数になる', () => {
    expect(new Set(Object.keys(PLOT_COUNTS))).toEqual(new Set(PLOT_IDS));
    expect(Object.values(PLOT_COUNTS).reduce((a, b) => a + b, 0)).toBe(PLOT_TOTAL);
    expect(Math.min(...Object.values(PLOT_COUNTS))).toBeGreaterThan(0);
  });

  it('着順と話が食いちがわない（勝てなかった・一度だけ・何戦目ではじめて）', () => {
    for (const life of LIVES) {
      const places = life.career.races.map((x) => x.place);
      const wins = places.filter((x) => x === 1).length;
      const { id, title } = storyOf(life);
      if (id === 'never') expect(wins).toBe(0);
      if (wins === 0) expect(id).toBe('never');
      if (id === 'once') expect(wins).toBe(1);
      if (id === 'late') expect(title[0]).toBe(`${String(places.indexOf(1) + 1)}戦目で`);
      expect(id).toBe(plotOf(life).id);
    }
  });

  it('負けも多い連勝のカモに「負け方を知らない」と言わない。20戦走りきったカモに「さっと帰った」と言わない', () => {
    const story = storyOf(liveOut('だんご', 0));
    expect(story.id).toBe('streak');
    expect(story.after.join('')).not.toContain('負け');
    const last = LIVES.map((life) => storyOf(life)).find((x) => x.id === 'farewell') ?? storyOf(farewellLife());
    expect(last.title.join('')).toBe('最後の1戦を勝ってしめた');
  });

  it('ひとことの文は「〇〇は、…一生」', () => {
    const life = liveOut('だんご', 0);
    expect(sentenceOf(life.career.name, storyOf(life))).toMatch(/^だんごは、.+一生$/);
  });
});

/** リンクから、名前と回を読む。 */
const read = (path: string) => {
  const query = new URL(path, 'https://kamo.example').searchParams;
  return readLifeLink(query.get('n'), query.get('r'), WORDS.ng, missingChars);
};

describe('一生のリンク', () => {
  it('リンクから、同じ名前と回にもどる（1回目は、回を書かない）', () => {
    expect(lifePath('だんご', 0)).toBe('/umaretara?n=%E3%81%A0%E3%82%93%E3%81%94');
    for (const round of [0, 1, 999]) expect(read(lifePath('だんご', round))).toEqual({ name: 'だんご', round });
    expect(lifeImagePath('だんご', 3)).toMatch(/^\/og\/u\/%E3%81%A0%E3%82%93%E3%81%94\/3\.png\?v=\d+$/);
  });

  it('使えない名前・おかしな回は受け取らない', () => {
    expect(read('/umaretara')).toBeNull();
    for (const bad of ['?n=', '?n=<b>', '?n=ばか', '?n=あいうえおかきくけ', '?n=だんご&r=-1', '?n=だんご&r=1000', '?n=だんご&r=1.5', '?n=だんご&r=x'])
      expect(read(`/umaretara${bad}`), bad).toBeNull();
  });
});
