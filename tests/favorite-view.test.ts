/**
 * 出走表の「本命」の札（D407）と、走ったあとの今日の強敵との勝ち負けの1行（D399）のテスト。
 */
import { describe, expect, it } from 'vitest';
import type { FieldMarks } from '../src/core/duckfavorite.ts';
import type { Entrant } from '../src/core/duckrace.ts';
import { fieldNews, markTags } from '../src/web/duck/favorite-view.ts';

const ABILITY = { run: 5, swim: 5, fly: 5, stamina: 5 } as Entrant['ability'];
/** 出走表のカモ。 */
const duck = (name: string, marks: FieldMarks = {}): Entrant => ({ name, lane: 1, look: 0, cond: 0, ability: ABILITY, ...marks });
/** 自分（0番）と、強敵2羽。 */
const FIELD = [duck('わたし'), duck('アオ介', { favorite: true }), duck('ターボ', { favorite: true })];

describe('「本命」の札（D407。持ち主の「1番人気にならないんだったら、本命の札を外せばいい」）', () => {
  it('強敵が一番人気のときだけつく。人気が下のとき・オッズのない場面・いつもの相手にはつかない', () => {
    expect(markTags({ favorite: true }, true)).toContain('本命');
    expect(markTags({ favorite: true }, false)).toBe('');
    expect(markTags({ favorite: true })).toBe('');
    expect(markTags({}, true)).toBe('');
  });
});

describe('今日の強敵との勝ち負け（D399）', () => {
  it('先着した強敵の名前だけを出す', () => {
    const news = fieldNews(FIELD, [1, 0, 2], 0);
    expect(news.won).toBe(true);
    expect(news.html).toContain('強敵 ターボ に先着！');
    expect(news.html).not.toContain('アオ介');
  });

  it('どの強敵にもとどかなければ、そう伝える', () => {
    const news = fieldNews(FIELD, [1, 2, 0], 0);
    expect(news.won).toBe(false);
    expect(news.html).toContain('強敵 アオ介（1着）・ターボ（2着） には、とどかなかった');
  });

  it('のちの G1 級（D406）は、走ったあとに明かす。先着したら大きく出す', () => {
    const field = [duck('わたし'), duck('アオ介', { star: true }), duck('ターボ')];
    const lost = fieldNews(field, [1, 0, 2], 0);
    expect(lost.html).toContain('アオ介は、のちに G1 を勝つ器だった');
    expect(lost.won).toBe(false);
    const beat = fieldNews(field, [2, 0, 1], 0);
    expect(beat.html).toContain('アオ介 に先着！ のちに G1 を勝つ器だった');
    expect(beat.won).toBe(true);
  });

  it('自分がいないレースと、強敵のいないレースでは、何も出さない', () => {
    expect(fieldNews(FIELD, [1, 2, 0], -1)).toEqual({ html: '', won: false });
    expect(fieldNews([duck('わたし'), duck('いつもの')], [0, 1], 0)).toEqual({ html: '', won: false });
  });
});
