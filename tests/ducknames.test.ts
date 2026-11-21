/**
 * カモの名前と持ち主の呼び名の案を増やす（D220。持ち主の「名前のパターンとかいっぱい考えて欲しい」）のテスト。
 * 数・重なり・長さ・カードに描けるか・NG ワード・名物のカモと重ならないか・日付での切りかえ（今日までの再現を変えない）。
 */
import { describe, expect, it } from 'vitest';
import wordsJson from '../content/words.json';
import { checkDuckName } from '../src/core/duckname.ts';
import { DUCK_NAMES, DUCK_NAMES_V1, MORE_NAMES_FROM, OWNER_CORE, OWNER_PREFIX, duckNamesFor } from '../src/core/ducknames.ts';
import { STARS } from '../src/core/duckstars.ts';
import { newCareer, nextField, ownerNickname } from '../src/core/duckrace.ts';
import { missingChars } from '../src/pixel/text.ts';

const ng = (wordsJson as { ng: string[] }).ng;

describe('カモの名前の案', () => {
  it('およそ1000通りあり、重ならない', () => {
    expect(DUCK_NAMES.length).toBeGreaterThanOrEqual(900);
    expect(new Set(DUCK_NAMES).size).toBe(DUCK_NAMES.length);
  });

  it('どれも名前のきまりに合う（8文字まで・カードに描ける・NG ワードなし）', () => {
    for (const n of DUCK_NAMES) expect(checkDuckName(n, ng, missingChars), n).toEqual({ ok: true, name: n });
  });

  it('名物のカモの名前とは重ならない（名前で名物のカモを見分けている）', () => {
    const stars = new Set(STARS.map((s) => s.name));
    expect(DUCK_NAMES.filter((n) => stars.has(n))).toEqual([]);
  });

  it(`${MORE_NAMES_FROM} より前の日は、前の名前の表のまま（出走表とレースの再現を変えない）`, () => {
    expect(duckNamesFor('2026-11-21')).toBe(DUCK_NAMES_V1);
    expect(duckNamesFor(MORE_NAMES_FROM)).toBe(DUCK_NAMES);
    // 前の日の卵の名前と CPU のカモの名前は、前の表から
    const old = nextField(newCareer('2026-11-21', 'n1'), 'n1', 'run').field;
    for (const e of old) if (!e.isPlayer) expect(DUCK_NAMES_V1).toContain(e.name);
    expect(DUCK_NAMES_V1).toContain(newCareer('2026-11-21', 'n1').name);
  });

  it('新しい日の出走表には、新しい名前も出てくる', () => {
    const seen = new Set<string>();
    for (let k = 0; k < 40; k++) for (const e of nextField(newCareer(MORE_NAMES_FROM, `m${k}`), `m${k}`, 'run').field) seen.add(e.name);
    expect([...seen].filter((n) => !DUCK_NAMES_V1.includes(n)).length).toBeGreaterThan(50);
  });
});

describe('持ち主の呼び名の案', () => {
  it('およそ2000通りあり、どれもカードに描ける', () => {
    expect(OWNER_PREFIX.length * OWNER_CORE.length).toBeGreaterThanOrEqual(2000);
    expect(new Set(OWNER_PREFIX).size).toBe(OWNER_PREFIX.length);
    expect(new Set(OWNER_CORE).size).toBe(OWNER_CORE.length);
    for (const w of [...OWNER_PREFIX, ...OWNER_CORE]) expect(missingChars(w), w).toEqual([]);
  });

  it('プレイヤーごとに、新しい呼び名も出てくる', () => {
    const seen = new Set(Array.from({ length: 300 }, (_, k) => ownerNickname(`p${k}`)));
    expect(seen.size).toBeGreaterThan(200);
  });
});
