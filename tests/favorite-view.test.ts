/**
 * 走ったあとの、宿敵・今日の本命との勝ち負けの1行（D399）のテスト。
 */
import { describe, expect, it } from 'vitest';
import type { FieldMarks } from '../src/core/duckfavorite.ts';
import type { Entrant } from '../src/core/duckrace.ts';
import { fieldNews } from '../src/web/duck/favorite-view.ts';

const ABILITY = { run: 5, swim: 5, fly: 5, stamina: 5 } as Entrant['ability'];
/** 出走表のカモ。 */
const duck = (name: string, marks: FieldMarks = {}): Entrant => ({ name, lane: 1, look: 0, cond: 0, ability: ABILITY, ...marks });
/** 自分（0番）と、本命2羽と、宿敵。 */
const FIELD = [duck('わたし'), duck('アオ介', { favorite: true }), duck('ターボ', { favorite: true }), duck('ライバル', { nemesis: true })];

describe('宿敵・今日の本命との勝ち負け（D399）', () => {
  it('先着した本命の名前だけを出す', () => {
    const news = fieldNews(FIELD.slice(0, 3), [1, 0, 2], 0);
    expect(news.won).toBe(true);
    expect(news.html).toContain('今日の本命 ターボ に先着！');
    expect(news.html).not.toContain('アオ介');
  });

  it('どの本命にもとどかなければ、そう伝える', () => {
    const news = fieldNews(FIELD.slice(0, 3), [1, 2, 0], 0);
    expect(news.won).toBe(false);
    expect(news.html).toContain('今日の本命 アオ介・ターボ には、とどかなかった');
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

  it('KAMO DERBY の強い CPU は「今日の」をつけない', () => {
    expect(fieldNews(FIELD.slice(0, 3), [1, 0, 2], 0, false).html).toContain('>本命 ターボ に先着！');
    expect(fieldNews(FIELD.slice(0, 3), [1, 2, 0], 0, false).html).toContain('>本命 アオ介・ターボ には、とどかなかった');
  });

  it('宿敵と本命が両方いれば、両方出す', () => {
    const news = fieldNews(FIELD, [1, 2, 0, 3], 0);
    expect(news.won).toBe(true);
    expect(news.html).toContain('宿敵に勝った！');
    expect(news.html).toContain('とどかなかった');
  });

  it('自分がいないレースと、宿敵も本命もいないレースでは、何も出さない', () => {
    expect(fieldNews(FIELD, [1, 2, 0, 3], -1)).toEqual({ html: '', won: false });
    expect(fieldNews([duck('わたし'), duck('いつもの')], [0, 1], 0)).toEqual({ html: '', won: false });
  });
});
