import { describe, expect, it } from 'vitest';
import wordsJson from '../content/words.json';
import { bigramSimilarity, normalizeText, screenBox, type WordLists } from '../src/server/filters.ts';
import { missingChars, textWidth, wrapText } from '../src/pixel/text.ts';
import { encodePng, Raster } from '../src/pixel/raster.ts';
import { renderCard } from '../src/pixel/card.ts';
import { buildScene } from '../src/pixel/scenes.ts';
import { PALETTES, SPRITES } from '../src/generated/art.ts';
import villageJson from '../content/village.json';
import { deflateSync, inflateSync } from 'node:zlib';

const words = wordsJson as unknown as WordLists;
const NOW = Date.parse('2026-11-10T12:00:00+09:00');
const good = {
  title: '月曜の正午、福岡の気温の小数点以下は？',
  options: ['0〜3', '4〜6', '7〜9'],
  judgeMethod: '気象庁のアメダス「福岡」の月曜12時の気温を見る',
  resultAt: '2026-11-16T12:10:00+09:00',
  genre: '天気',
};

describe('お題箱のふるい', () => {
  it('良いお題は通る', () => {
    expect(screenBox(good, [], words, NOW)).toEqual({ ok: true });
  });

  it.each([
    ['禁止カテゴリ（政治）', { title: '明日の選挙の投票率は何%を超える？' }, '政治'],
    ['禁止カテゴリ（災害）', { title: '今週、震度3以上の地震は何回ある？' }, '災害'],
    ['禁止カテゴリ（有名人の私生活）', { title: 'あの俳優の熱愛報道は今週出るか？' }, '有名人'],
    ['NGワード', { title: 'バカでもわかる明日の天気は晴れ？' }, '使えないことば'],
    ['自己申告', { title: '私は明日の朝、6時に起きられるか？' }, '自己申告'],
    ['判定方法が短い', { judgeMethod: 'なんとなく' }, '判定方法'],
    ['結果まで長すぎる', { resultAt: '2026-12-31T12:00:00+09:00' }, '8日'],
    ['結果が過去', { resultAt: '2026-11-01T12:00:00+09:00' }, '過去'],
    ['選択肢が1つ', { options: ['はい'] }, '2〜4'],
    ['同じ選択肢', { options: ['晴れ', '晴れ', '雨'] }, '同じ選択肢'],
    ['ジャンルなし', { genre: 'ひみつ' }, 'ジャンル'],
  ])('%s は落とす', (_name, over, reason) => {
    const r = screenBox({ ...good, ...over }, [], words, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain(reason);
  });

  it('似たお題は重複として落とす', () => {
    const r = screenBox(good, ['月曜の正午、福岡の気温の小数点以下はいくつ？'], words, NOW);
    expect(r).toEqual({ ok: false, reason: '似たお題がすでにあります' });
    expect(screenBox(good, ['ハトポンは何回転ぶ？'], words, NOW).ok).toBe(true);
  });

  it('全角英数や空白の違いを吸収して比べる', () => {
    expect(normalizeText('ＡＢＣ　１２３！')).toBe('abc123');
    expect(bigramSimilarity('あいうえお', 'あいうえお')).toBe(1);
    expect(bigramSimilarity('あいうえお', 'かきくけこ')).toBe(0);
  });
});

describe('シェア画像の文字と描画', () => {
  it('村のお題の文字はすべて文字の表にある', () => {
    const v = villageJson as { templates: Array<{ title: string; resultTitle: string; options: Array<{ label: string; reveal: string }> }> };
    const all = v.templates.flatMap((t) => [t.title, t.resultTitle, ...t.options.map((o) => o.label)]).join('');
    const fixed = 'まさか村 あしたの一番勝負 #0123456789ひとり当てまさか当て的中はずれ全員はずれあなたなら？いちばん人気のない答えを当てた当てたのは人中人の中でただひとり当てた人が挑んで全員そろってはずれ毎晩21時に結果発表登録なしで1日1回出題さん答え：上位%／';
    expect(missingChars(all + fixed)).toEqual([]);
  });

  it('全角は16、半角は8ドット。行は幅に収まり、句読点で始まらない', () => {
    expect(textWidth('あA')).toBe(24);
    const lines = wrapText('釣り好きのゲン爺は、何を釣り上げた？', 520, 2);
    expect(lines.length).toBe(2);
    for (const l of lines) {
      expect(textWidth(l) * 2).toBeLessThanOrEqual(520 + 32);
      expect('、。？').not.toContain(l[0]);
    }
  });

  it('すべてのひな形・すべての結果の場面が描ける', () => {
    const v = villageJson as { templates: Array<{ resident: string; scene: string; options: Array<{ icon: string; burnt?: boolean; fx?: string | null }> }> };
    for (const t of v.templates) {
      for (const o of t.options) {
        for (const fuse of [true, false]) {
          const sc = buildScene({ scene: t.scene, resident: t.resident, icon: o.icon, burnt: o.burnt, fx: o.fx, fuse }, SPRITES);
          expect(sc.layers.length).toBeGreaterThan(3);
        }
      }
    }
  });

  it('PNG は正しく読める（16色・1200×630）', async () => {
    const r = renderCard({ odaiNo: 1, title: 'テスト', kind: 'masaka', humanCount: 30, hitCount: 3, scene: { scene: 'bakery', resident: 'mochiko', icon: 'melonpan', fuse: true }, url: 'example.com' }, SPRITES);
    const png = await encodePng(r, PALETTES.yoru!.colors, async (raw) => new Uint8Array(deflateSync(raw)));
    const dv = new DataView(png.buffer);
    expect(dv.getUint32(16)).toBe(1200);
    expect(dv.getUint32(20)).toBe(630);
    expect(png[24]).toBe(4);
    expect(png[25]).toBe(3);
    // IDAT を取り出して戻すと、行の数とバイト数が合う
    let off = 8;
    const idat: Uint8Array[] = [];
    while (off < png.length) {
      const len = dv.getUint32(off);
      const type = String.fromCharCode(...png.slice(off + 4, off + 8));
      if (type === 'IDAT') idat.push(png.slice(off + 8, off + 8 + len));
      off += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(idat));
    expect(raw.length).toBe(630 * (600 + 1));
  });

  it('カードの二つ名の行は、右端からはみ出さない', () => {
    const r = renderCard({ odaiNo: 8, title: 'パン屋のモチ子は、何を焦がした？', kind: 'masaka', humanCount: 41, hitCount: 3, scene: { scene: 'bakery', resident: 'mochiko', icon: 'osara', fuse: true }, extra: ['三丁目のうっかり者 どんぐり長者 ／ 上位 3%'], url: 'masaka-mura.example' }, SPRITES);
    // 外枠（右から28〜44px）より内側の、文字の列（右から44〜70px）に cream の画素がない
    const cream = 4;
    let touched = 0;
    for (let y = 0; y < r.h; y++) for (let x = r.w - 70; x < r.w - 44; x++) if (r.data[y * r.w + x] === cream) touched++;
    expect(touched).toBe(0);
  });

  it('画素の板は範囲の外を塗らない', () => {
    const r = new Raster(4, 4, 'ink');
    r.rect(-2, -2, 3, 3, 'white');
    expect([...r.data]).toEqual([5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
});
