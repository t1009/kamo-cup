/** 「競走ガモに生まれたら」（D430）の映像とカードのテスト: どの時刻も描ける・語りが帯に入る・効果音の並び。 */
import { describe, expect, it } from 'vitest';
import { liveOut } from '../src/core/life.ts';
import { storyOf } from '../src/core/lifestory.ts';
import { renderLifeCard } from '../src/pixel/life-card.ts';
import { bigTell, drawFilm, FILM_AT, filmOf } from '../src/pixel/life-film.ts';
import { FILM_H_MAX, FILM_H_MIN, FILM_W, foldLine } from '../src/pixel/life-scene.ts';
import { textWidth } from '../src/pixel/text.ts';
import { cuesOf } from '../src/web/life/cues.ts';

const films = ['だんご', 'カモカモカモカモ', 'むぎ', 'Donald'].map((name, k) => filmOf(liveOut(name, k)));

describe('映像', () => {
  it('はじめから終わりまで、縦が長くても短くても、どの時刻も描ける', () => {
    for (const film of films)
      for (const height of [FILM_H_MIN, FILM_H_MAX])
        for (let time = 0; time <= FILM_AT.end + 1; time += 0.37) {
          const frame = drawFilm(film, time, height);
          expect([frame.w, frame.h]).toEqual([FILM_W, height]);
        }
  });

  it('大一番の着順は、日々の場面で先に見せない', () => {
    const [film] = films;
    // 見せ場の着順だけを変えても、日々の場面の絵は変わらない
    const races = film!.life.career.races.map((race, k) => (k === film!.bigAt ? { ...race, place: 8 } : race));
    const other = { ...film!, life: { ...film!.life, career: { ...film!.life.career, races } } };
    for (let time: number = FILM_AT.days; time < FILM_AT.big; time += 0.2)
      expect(Buffer.compare(drawFilm(other, time).data, drawFilm(film!, time).data), String(time)).toBe(0);
  });

  it('初戦のほうがよい着順だったら、大一番を「一生でいちばん」と言わない（きなこは 1-6-7）', () => {
    const { life, bigAt } = filmOf(liveOut('きなこ', 0));
    expect(life.career.races.map((x) => x.place)).toEqual([1, 6, 7]);
    expect(bigTell(life.career.races, bigAt).join('')).not.toContain('いちばん');
    expect(bigTell(films[0]!.life.career.races, films[0]!.bigAt).join('')).toBe('一生でいちばんの、大一番。');
  });

  it('語りの文は、帯の幅で折り、読点で切る', () => {
    expect(foldLine('おりるのだけ、苦手だった。')).toEqual(['おりるのだけ、', '苦手だった。']);
    expect(foldLine('大一番。')).toEqual(['大一番。']);
    for (const line of foldLine('あいうえおかきくけこさしすせそたちつてと')) expect(textWidth(line) * 2).toBeLessThanOrEqual(FILM_W);
  });

  it('効果音は時刻の順に並び、映像の中に入る', () => {
    for (const film of films) {
      const times = cuesOf(film).map((x) => x.at);
      expect(times).toEqual(times.toSorted((a, b) => a - b));
      expect(times[0]).toBeGreaterThan(0);
      expect(times.at(-1)).toBeLessThan(FILM_AT.end);
    }
  });
});

describe('結果のカード', () => {
  it('1200×630 で描け、何回目の一生かで絵が変わる', () => {
    const life = liveOut('だんご', 0);
    const card = renderLifeCard(life, storyOf(life), '競走ガモに生まれたら');
    expect([card.w, card.h]).toEqual([1200, 630]);
    expect(renderLifeCard({ ...life, round: 4 }, storyOf(life), '競走ガモに生まれたら').data).not.toEqual(card.data);
  });
});
