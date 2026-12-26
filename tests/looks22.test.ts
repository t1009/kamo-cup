/**
 * 見た目を増やす（羽のもよう10・頭のもよう10。D402）のテスト。版22の卵から。前の卵の見た目の番号と絵は変えない。
 */
import { describe, expect, it } from 'vitest';
import partsJson from '../assets/kamo/parts.json';
import { emptyAlbum, parseAlbum } from '../src/core/duckalbum.ts';
import { bornLook, dressedLook, isBornLook, LOOK_COUNT, LOOK_KINDS, lookParts, PATTERN_COUNT, sexOf, withExtra } from '../src/core/ducklooks.ts';
import { lookFor, newCareer, nextField } from '../src/core/duckrace.ts';
import { dayBeforeRules, rulesFrom, YOUNG_RULES } from '../src/core/duckrules.ts';
import { lookLine } from '../src/pixel/kamo-card.ts';
import { textWidth } from '../src/pixel/text.ts';
import { duckGrid, lookName } from '../src/web/duck/look.ts';

const DAY = rulesFrom(YOUNG_RULES);
const OLD_DAY = dayBeforeRules(YOUNG_RULES);
const KINDS = 22;
const PLAYERS = Array.from({ length: 400 }, (_, k) => `look${String(k)}`);

/** はじめの40人の1戦目の、相手の見た目。 */
function rivalLooks(day: string): number[] {
  return PLAYERS.slice(0, 40).flatMap((k) =>
    nextField(newCareer(day, k), k, 'run')
      .field.filter((duck) => !duck.isPlayer)
      .map((duck) => duck.look),
  );
}
/** カモの絵。 */
type Grid = (string | null)[][];
/** もとの絵と色がちがう点の数。 */
const changed = (a: Grid, b: Grid): number => a.flat().filter((x, i) => x !== b.flat()[i]).length;
/** ゼッケンのところの絵。 */
const zekken = (g: Grid): Grid => g.slice(11, 14).map((row) => row.slice(4, 10));

describe('見た目の番号', () => {
  it('もとの1000通り × 羽のもよう11 × 頭のもようの組2 ＝ 22,000通り。種がちがえば部品の組もちがう', () => {
    expect(LOOK_KINDS).toBe(LOOK_COUNT * KINDS);
    const parts = new Set(Array.from({ length: KINDS }, (_, k) => JSON.stringify(lookParts(withExtra(5, k)))));
    expect(parts.size).toBe(KINDS);
    expect(partsJson.patterns).toHaveLength(PATTERN_COUNT);
    expect(partsJson.heads).toHaveLength(20);
  });

  it('版22の卵から新しいもようが出る。前の日の卵は 0〜999 のまま', () => {
    const looks = PLAYERS.map((k) => lookFor(k, DAY));
    expect(looks.every(isBornLook)).toBe(true);
    expect(new Set(looks.map((l) => lookParts(l).pattern)).size).toBe(PATTERN_COUNT);
    expect(looks.some((l) => lookParts(l).head >= 10)).toBe(true);
    expect(PLAYERS.every((k) => lookFor(k, OLD_DAY) < LOOK_COUNT)).toBe(true);
    // 2羽目からの卵（日付のうしろに番号がつく）も同じ
    expect(PLAYERS.some((k) => newCareer(DAY, k, 1).look >= LOOK_COUNT)).toBe(true);
  });

  it('自分のカモに、体の色 × 羽のもよう × 頭のもようの組のどれも出る（番号の決め方がかたよらない）', () => {
    const seen = new Set<string>();
    for (let k = 0; k < 5000; k++) {
      const { body, head, pattern } = lookParts(lookFor(`mix${String(k)}`, DAY));
      seen.add(`${String(body)}-${String(pattern)}-${String(head >= 10)}`);
    }
    expect(seen.size).toBe(10 * KINDS);
  });

  it('着せ替えても、もようと性別は生まれつきのまま。もとの番号にもどせる', () => {
    for (let k = 0; k < KINDS; k++) {
      const look = withExtra(523, k);
      const hat = dressedLook(look, 12);
      expect(bornLook(hat)).toBe(look);
      expect(lookParts(hat)).toEqual({ ...lookParts(look), hat: 12 });
      expect(sexOf(hat)).toBe(sexOf(523));
    }
  });

  it('図鑑は新しい番号も読む。着せ替えた番号や、ありえない番号は読まない', () => {
    const extra = withExtra(7, 21);
    expect(parseAlbum({ ...emptyAlbum(), seen: [3, extra, 5000, dressedLook(extra, 1), 7 + 22 * 100_000, -1] }).seen).toEqual([3, extra]);
  });

  it('相手の CPU のカモにも新しいもようが出る（前の日のレースは変わらない）', () => {
    expect(rivalLooks(DAY).some((l) => l >= LOOK_COUNT)).toBe(true);
    expect(rivalLooks(DAY).every(isBornLook)).toBe(true);
    expect(rivalLooks(OLD_DAY).every((l) => l < LOOK_COUNT)).toBe(true);
  });
});

describe('もようの絵', () => {
  it('どの体の色でも、もようが見える。透明なところには描かない', () => {
    for (let body = 0; body < 10; body++)
      for (let k = 1; k < PATTERN_COUNT; k++) {
        const [plain, drawn] = [duckGrid(body, 0, 'run1'), duckGrid(withExtra(body, k), 0, 'run1')];
        expect(changed(plain, drawn), `${String(body)}-${String(k)}`).toBeGreaterThanOrEqual(3);
        expect(drawn.flat().filter((x) => x === null)).toHaveLength(plain.flat().filter((x) => x === null).length);
      }
  });

  it('足した頭のもようは、どの体の色・どのかぶりもの（お店のものも）でも見える', () => {
    const hidden = new Set<string>();
    for (let look = 0; look < 100; look++)
      for (let hat = 0; hat < partsJson.hats.length; hat++) {
        const { body } = lookParts(look);
        const drawn = duckGrid(dressedLook(withExtra(look, PATTERN_COUNT), hat), 0, 'run1', false);
        const { head } = lookParts(withExtra(look, PATTERN_COUNT));
        if (changed(duckGrid(dressedLook(body, hat), 0, 'run1', false), drawn) === 0)
          hidden.add(`${partsJson.heads[head]!.name}・${partsJson.hats[hat]!.name}`);
      }
    // 眉は、はちまきの下にかくれる（前からある「まゆげ」も同じ）
    expect([...hidden]).toEqual(['てんてん眉・はちまき']);
  });

  it('羽のもようは、レースでゼッケンをつけていても少し見える', () => {
    for (let body = 0; body < 10; body++)
      for (let k = 1; k < PATTERN_COUNT; k++) expect(changed(duckGrid(body, 3, 'run1'), duckGrid(withExtra(body, k), 3, 'run1')), String(k)).toBeGreaterThan(0);
  });

  it('ゼッケンの上にはもようを描かない（枠の色が見えるように）', () => {
    for (let k = 1; k < PATTERN_COUNT; k++) {
      const [plain, drawn] = [duckGrid(3, 3, 'run1'), duckGrid(withExtra(3, k), 3, 'run1')];
      expect(zekken(drawn)).toEqual(zekken(plain));
    }
  });

  it('縦の引退カードの見た目の名前は、長ければ後ろの部品から省いて、カードに収める', () => {
    for (let k = 0; k < KINDS; k++)
      for (let look = 0; look < LOOK_COUNT; look += 7) {
        const name = lookName(withExtra(look, k));
        const [ja, en] = [lookLine(name, false), lookLine(name.replaceAll('・', ', '), true)];
        expect(textWidth(ja) * 3, ja).toBeLessThanOrEqual(1000);
        expect(textWidth(en) * 3, en).toBeLessThanOrEqual(1000);
        expect(name.startsWith(ja.replace(/のカモ$/, ''))).toBe(true);
      }
    expect(lookLine('', false)).toBe('ふつうのカモ');
    expect(lookLine('', true)).toBe('Plain duck');
  });

  it('名前にもようが入る', () => {
    expect(lookName(withExtra(0, 1))).toContain(partsJson.patterns[1]!.name);
    expect(lookName(withExtra(0, PATTERN_COUNT))).toContain(partsJson.heads[10]!.name);
  });
});
