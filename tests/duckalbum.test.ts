/**
 * カモ図鑑と連続日数のテスト。
 */
import { describe, expect, it } from 'vitest';
import { addDay, addRaised, addSeen, emptyAlbum, parseAlbum, streak, type AlbumEntry } from '../src/core/duckalbum.ts';

/** 図鑑に入れる1羽の記録（テスト用。日付のほかは決まった中身）。 */
const entry = (date: string, eggNo = 0, look = 5): AlbumEntry => ({
  date,
  eggNo,
  look,
  name: 'ガー子',
  head: '決勝 2着',
  topPercent: 12,
  title: '名カモ',
  strip: '3-1-2-1-2',
});

describe('カモ図鑑', () => {
  it('出会った見た目は重ならずに増え、新しい分が分かる', () => {
    const a = addSeen(emptyAlbum(), [1, 2, 3, 3]);
    expect(a.fresh).toEqual([1, 2, 3]);
    const b = addSeen(a.album, [3, 4]);
    expect(b.fresh).toEqual([4]);
    expect(b.album.seen).toEqual([1, 2, 3, 4]);
  });

  it('育てたカモは同じ卵を2回足さず、遊んだ日は addDay で重ならずに増える', () => {
    let a = addRaised(emptyAlbum(), entry('2026-11-09'));
    a = addRaised(a, entry('2026-11-09'));
    a = addRaised(a, entry('2026-11-12', 1, 9));
    expect(a.raised).toHaveLength(2);
    expect(a.days).toEqual([]);
    a = addDay(addDay(addDay(a, '2026-11-12'), '2026-11-10'), '2026-11-12');
    expect(a.days).toEqual(['2026-11-10', '2026-11-12']);
    expect(a.seen).toEqual([5, 9]);
  });

  it('壊れた保存は、読める分だけ読む', () => {
    expect(parseAlbum(null)).toEqual(emptyAlbum());
    const a = parseAlbum({ days: ['2026-11-12', 'x', 3], seen: [1, 1, -2, 5000, 7.5], raised: [entry('2026-11-12'), { name: 1 }] });
    expect(a.days).toEqual(['2026-11-12']);
    expect(a.seen).toEqual([1, 7]);
    expect(a.raised).toHaveLength(1);
  });
});

describe('連続日数', () => {
  it('今日まで、またはまだ今日遊んでいなければ昨日までの連続を数える', () => {
    const days = ['2026-11-09', '2026-11-10', '2026-11-11'];
    expect(streak(days, '2026-11-11')).toEqual({ count: 3, playedToday: true });
    expect(streak(days, '2026-11-12')).toEqual({ count: 3, playedToday: false });
    expect(streak(days, '2026-11-13')).toEqual({ count: 0, playedToday: false });
  });

  it('月をまたいでも続く', () => {
    expect(streak(['2026-10-31', '2026-11-01'], '2026-11-01').count).toBe(2);
  });
});

describe('図鑑をあわせる（端末とサーバー）', () => {
  it('日・育てたカモ・出会ったカモを、重ならずに足す', async () => {
    const { mergeAlbum } = await import('../src/core/duckalbum.ts');
    const a = { days: ['2026-11-12'], raised: [entry('2026-11-12')], seen: [1, 5] };
    const b = { days: ['2026-11-13', '2026-11-12'], raised: [entry('2026-11-12'), entry('2026-11-13', 0, 9)], seen: [5, 9] };
    const m = mergeAlbum(a, b);
    expect(m.days).toEqual(['2026-11-12', '2026-11-13']);
    expect(m.raised.map((e) => e.date)).toEqual(['2026-11-12', '2026-11-13']);
    expect(m.seen.sort()).toEqual([1, 5, 9]);
  });
});

describe('図鑑とカード（D119）', () => {
  it('サーバーの記録の番号が、端末の図鑑につく（図鑑から引退カードをひらける）', async () => {
    const { mergeAlbum } = await import('../src/core/duckalbum.ts');
    const local = addRaised(emptyAlbum(), entry('2026-11-09'));
    const server = parseAlbum({ days: [], seen: [], raised: [{ ...entry('2026-11-09'), id: 42 }] });
    expect(server.raised[0]!.id).toBe(42);
    expect(mergeAlbum(local, server).raised[0]!.id).toBe(42);
  });
  it('端末に残った4着以下の見出しは「G1 出走」。サーバーの記録があれば、その見出しに（D423）', async () => {
    const { mergeAlbum } = await import('../src/core/duckalbum.ts');
    const local = parseAlbum({ days: [], seen: [], raised: [{ ...entry('2026-11-09'), head: 'G1 5着' }] });
    expect(local.raised[0]!.head).toBe('G1 出走');
    const server = parseAlbum({ days: [], seen: [], raised: [{ ...entry('2026-11-09'), id: 42, head: 'G3 勝ち' }] });
    expect(mergeAlbum(local, server).raised[0]).toMatchObject({ id: 42, head: 'G3 勝ち' });
  });
});
