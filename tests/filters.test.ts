import { describe, expect, it } from 'vitest';
import wordsJson from '../content/words.json';
import { bigramSimilarity, normalizeText, screenBox, type WordLists } from '../src/server/filters.ts';
import { missingChars, textWidth, wrapText } from '../src/pixel/text.ts';
import { encodePng, Raster } from '../src/pixel/raster.ts';
import { renderCard } from '../src/pixel/card.ts';
import { buildScene, SCENE_KINDS } from '../src/pixel/scenes.ts';
import { fillTemplate, validateTemplates, duoPicks } from '../src/core/templates.ts';
import { classifyHeadline, parseFeed } from '../src/core/news.ts';
import { PALETTES, SPRITES } from '../src/generated/art.ts';
import { TEMPLATES } from './helpers.ts';
import { TITLE_RULES } from '../src/core/titles.ts';
import { readFileSync } from 'node:fs';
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
    ['人が入るお題', { title: 'あしたの会見で、〇〇さんは何回「えー」と言う？' }, '運営だけ'],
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
  it('ひな形の文字（見本の値を入れたもの）とカードの決まり文句は、すべて文字の表にある', () => {
    const all = TEMPLATES.map((t) => {
      const v = Object.fromEntries(t.params.map((p) => [p.key, p.example]));
      const f = fillTemplate(t, { ...v, dateLabel: '11月12日' });
      return [f.title, f.resultTitle, t.category, ...f.options].join('');
    }).join('');
    const fixed = 'まさか中継 #0123456789ひとり当てまさか当て的中はずれ全員はずれあなたなら？いちばん人気のない答えを当てた当てたのは人中人の中でただひとり当てた人が挑んで全員そろってはずれ締切まで受付中登録なしで1題に1回出題さん答え：上位%／私はに賭けた';
    const names = [...(wordsJson as unknown as { namePrefix: string[] }).namePrefix, ...(wordsJson as unknown as { nameCore: string[] }).nameCore, ...TITLE_RULES.map((t) => t.title)].join('');
    expect(missingChars(all + fixed + names)).toEqual([]);
  });

  it('全角は16、半角は8ドット。行は幅に収まり、句読点で始まらない', () => {
    expect(textWidth('あA')).toBe(24);
    const lines = wrapText('日本シリーズ第3戦のヒーローインタビュー、最初のひとことは？', 520, 2);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    for (const l of lines) {
      expect(textWidth(l) * 2).toBeLessThanOrEqual(520 + 32);
      expect('、。？').not.toContain(l[0]);
    }
  });

  it('すべての場面が、伏せ札でも開いた札でも描け、答えの枠が場面の中にある', () => {
    for (const kind of SCENE_KINDS) {
      for (const fuse of [true, false]) {
        const sc = buildScene({ kind, fuse }, SPRITES);
        expect(sc.layers.length, kind).toBeGreaterThan(3);
        expect(sc.textBox.x + sc.textBox.w, kind).toBeLessThanOrEqual(sc.w);
        expect(sc.textBox.y + sc.textBox.h, kind).toBeLessThanOrEqual(sc.h);
      }
    }
  });

  it('PNG は正しく読める（16色・1200×630）', async () => {
    const r = renderCard({ odaiNo: 1, title: 'テスト', kind: 'masaka', humanCount: 30, hitCount: 3, category: '第一声', scene: { kind: 'interview', fuse: true }, url: 'example.com' }, SPRITES);
    const png = await encodePng(r, PALETTES.jikkyo!.colors, async (raw) => new Uint8Array(deflateSync(raw)));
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
    const r = renderCard({ odaiNo: 8, category: '第一声', title: '日本シリーズ第3戦のヒーローインタビュー、最初のひとことは？', kind: 'masaka', humanCount: 41, hitCount: 3, scene: { kind: 'interview' }, answerText: 'それ以外', extra: ['三丁目のうっかり者 大穴師 ／ 上位 3%／私は「それ以外」に賭けた'], url: 'masaka-chukei.example' }, SPRITES);
    // 外枠（右から28〜36px）より内側の、文字の列（右から36〜64px）に cream の画素がない
    const cream = 4;
    let touched = 0;
    for (let y = 0; y < r.h; y++) for (let x = r.w - 64; x < r.w - 36; x++) if (r.data[y * r.w + x] === cream) touched++;
    expect(touched).toBe(0);
  });

  it('画素の板は範囲の外を塗らない', () => {
    const r = new Raster(4, 4, 'ink');
    r.rect(-2, -2, 3, 3, 'white');
    expect([...r.data]).toEqual([5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('お題のひな形', () => {
  it('content/templates.json に誤りがない', () => {
    expect(validateTemplates(TEMPLATES, SCENE_KINDS)).toEqual([]);
  });

  it('値を入れて1題になり、足りないと断る', () => {
    const hero = TEMPLATES.find((t) => t.id === 'hero-first')!;
    expect(fillTemplate(hero, { match: '日本シリーズ第3戦' }).title).toContain('日本シリーズ第3戦');
    expect(() => fillTemplate(hero, {})).toThrow('試合');
  });

  it('解説の2人: クマは出やすい答え、キツネは出にくい答え', () => {
    const [kuma, kitsune] = duoPicks(['A', 'B', 'C'], [0.5, 0.3, 0.2], [0, 1, 5]);
    expect(kuma?.option).toBe(2);
    expect(kitsune?.option).toBe(0);
    const [k2, f2] = duoPicks(['A', 'B', 'C'], [0.5, 0.3, 0.2], [0, 0, 0]);
    expect(k2?.option).toBe(0);
    expect(f2?.option).toBe(2);
  });

  it('人の口癖を数えるお題（personal）は、運営だけが出す', () => {
    const personal = TEMPLATES.filter((t) => t.personal).map((t) => t.id);
    expect(personal).toContain('kimezerifu');
  });
});

describe('ニュースの種', () => {
  it('RSS と Atom を読み、見出しを分ける', () => {
    const items = parseFeed(readFileSync(new URL('../content/news-sample.xml', import.meta.url), 'utf8'));
    expect(items.length).toBe(7);
    expect(items[0]?.url).toBe('https://example.com/news/1');
    const atom = parseFeed('<feed><entry><title>&lt;速報&gt; 歌番組 &amp; 特番</title><link href="https://e.example/a"/><updated>2026-11-11T00:00:00Z</updated></entry></feed>');
    expect(atom[0]?.title).toBe('<速報> 歌番組 & 特番');
    expect(atom[0]?.url).toBe('https://e.example/a');
    const banned = (wordsJson as unknown as WordLists).banned;
    expect(classifyHeadline('市内で住宅火災 けが人なし', banned)).toBe('drop');
    expect(classifyHeadline('新しい総裁、あす就任会見へ', banned)).toBe('politics');
    expect(classifyHeadline('年末の歌番組の司会が決まる', banned)).toBe('ok');
  });
});
