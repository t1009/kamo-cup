/**
 * 英語の画面で、相手のカモの名前をローマ字にする（D460）のテスト。
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { DUCK_NAMES, DUCK_NAMES_V4, LEGENDS } from '../src/core/ducknames.ts';
import { inRomaji, loadRomaji, romajiRace } from '../src/web/duck/name-en.ts';

/** 自分が1番クロ太、相手が11番 rival のレースの、ローマ字にした実況。 */
function say(rival: string, text: string): string {
  const field = [
    { name: 'クロ太', lane: 1, isPlayer: true },
    { name: rival, lane: 11 },
  ];
  return romajiRace(field, { events: [{ text }] }).result.events[0]!.text;
}

describe('名前をローマ字に', () => {
  beforeAll(loadRomaji);

  it('CPU のカモの名前は、どれも英字だけで読める', () => {
    const names = [...DUCK_NAMES, ...DUCK_NAMES_V4, ...LEGENDS.map((x) => x.name)].map((name) => inRomaji(name));
    expect(names.filter((x) => !/^[A-Z][a-z'-]*$/.test(x))).toEqual([]);
  });
  it('しっぽの漢字も、名前として読む', () => {
    expect(inRomaji('テク郎')).toBe('Tekurou');
    expect(inRomaji('クワ蔵')).toBe('Kuwazou');
    expect(inRomaji('大波')).toBe('Oonami');
  });
  it('英語の名前と、読み方の分からない漢字の名前は、そのまま', () => {
    expect(inRomaji('Peanut')).toBe('Peanut');
    expect(inRomaji('鴨田')).toBe('鴨田');
  });
  it('レースの相手の名前と、実況の中の名前を、そろえて変える。自分のカモの名前は変えない', () => {
    const field = [
      { name: 'ノシ', lane: 1 },
      { name: 'ノシノシ', lane: 2 },
      { name: 'ポン太', lane: 3, isPlayer: true },
    ];
    const race = romajiRace(field, { events: [{ text: '2番 ノシノシが、1番 ノシに並んだ！', tick: 3 }], order: [1] });
    expect(race.field.map((x) => x.name)).toEqual(['Noshi', 'Noshinoshi', 'ポン太']);
    expect(race.result).toEqual({ events: [{ text: '2番 Noshinoshiが、1番 Noshiに並んだ！', tick: 3 }], order: [1] });
  });
  it('相手の名前と同じ字が、実況の言葉や自分のカモの名前にあっても、そこは変えない', () => {
    expect(say('カモ', '1番 クロ太、前のカモの背中を見て走る')).toBe('1番 クロ太、前のカモの背中を見て走る');
    expect(say('クロ', '1番 クロ太が、11番 クロをかわした！')).toBe('1番 クロ太が、11番 Kuroをかわした！');
  });
});
