/**
 * 出走表と「どこを走る？」を1つにした板（D443。持ち主の「出走表とどこを走る？が一つに見えたほうがいい」「自分のカモを動かす」「オッズと印も」）のテスト。
 */
import { describe, expect, it } from 'vitest';
import type { TacticChoice } from '../src/core/duckplan.ts';
import { SIDE_RULES } from '../src/core/duckrules.ts';
import { fieldBoardHtml, type FieldEntry } from '../src/web/duck/field-view.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

const CHOICES: readonly TacticChoice[] = [
  { side: 'front', tactic: 'senko' },
  { side: 'middle', tactic: 'jizai' },
  { side: 'back', tactic: 'sashi' },
];
/** 相手5羽と、4番の自分。 */
const ENTRIES: readonly FieldEntry[] = (['nige', 'senko', undefined, 'jizai', 'jizai', 'oikomi'] as const).map((tactic, k) => ({
  name: k === 3 ? 'モナカ' : `カモ${String(k + 1)}`,
  lane: k + 1,
  tactic,
  isPlayer: k === 3,
  mark: k === 0 ? '<i>◎</i>' : '',
  odds: k + 2.5,
}));
/** 板の HTML。 */
const board = (more: Partial<Parameters<typeof fieldBoardHtml>[0]> = {}): string =>
  fieldBoardHtml({ entries: ENTRIES, choices: CHOICES, tactic: 'jizai', rules: SIDE_RULES, course: '', lean: '', risk: '', ...more });
/** 列（at は、左から 0・1・2）の HTML。 */
const column = (html: string, at: number): string => html.split('<button').find((x) => x.includes(`data-at="${String(at)}"`)) ?? '';
/** 列に並ぶ、番号。 */
const lanes = (html: string, at: number): number[] => [...column(html, at).matchAll(/data-lane="(\d+)"/g)].map((x) => Number(x[1]));
describe('出走表と「どこを走る？」の板（D443）', () => {
  it('絵と同じ順（左から 後ろ・まんなか・前）の3列に、そこを走る相手が番号順に並ぶ。自分は、選んでいる列のいちばん上', () => {
    expect([0, 1, 2].map((at) => lanes(board(), at))).toEqual([[6], [4, 3, 5], [1, 2]]);
    expect([0, 1, 2].map((at) => lanes(board({ tactic: 'senko' }), at))).toEqual([[6], [3, 5], [4, 1, 2]]);
  });
  it('列の頭に、相手の数（自分は数えない）', () => {
    expect([...board().matchAll(/data-count="(\d+)"/g)].map((x) => Number(x[1]))).toEqual([1, 2, 2]);
  });
  it('印とオッズを1羽ずつ。未勝利戦（オッズなし）では、どちらも出さない', () => {
    expect(column(board(), 2)).toContain('<i>◎</i>');
    expect(column(board(), 2)).toContain('2.5倍');
    const plain = board({ entries: ENTRIES.map((x) => ({ ...x, mark: '', odds: null })) });
    expect(plain).not.toContain('倍');
  });
  it('選んでいる列だけに印。「走る」は1つで、押すまで走らない', () => {
    const html = board({ tactic: 'sashi' });
    expect([...html.matchAll(/data-side="(\w+)"[^>]*aria-pressed="(\w+)"/g)].map((x) => [x[1], x[2]])).toEqual([
      ['back', 'true'],
      ['middle', 'false'],
      ['front', 'false'],
    ]);
    expect(html.match(/data-race-go/g)).toHaveLength(1);
  });
  it('列のひとことは決まりだけ（版30までは、前の言い方）。大逃げは、条件がそろった日だけ、前の列の下に', () => {
    expect(column(board(), 2)).toContain('前が空くほど、残りやすい');
    expect(column(board({ rules: SIDE_RULES - 1 }), 2)).toContain('先に行って、逃げ切る');
    expect(board()).not.toContain('data-side="dash"');
    const dash = board({ rules: SIDE_RULES - 1, tactic: 'oonige', choices: [{ side: 'front', tactic: 'oonige' }, ...CHOICES] });
    expect(dash).toMatch(/data-side="dash" data-tactic="oonige" data-at="2"[^>]*aria-pressed="true"/);
    expect(lanes(dash, 2)).toEqual([4, 1, 2]);
  });
  it('性格の1行と引退の予告を、「走る」の上に出す', () => {
    const html = board({ lean: '<p>後ろが好き</p>', risk: '<b>引退</b>' });
    expect(html.indexOf('後ろが好き')).toBeGreaterThan(0);
    expect(html.indexOf('<b>引退</b>')).toBeLessThan(html.indexOf('data-race-go'));
  });
  it('英語もある', () => {
    for (const text of ['走る', 'くわしい出走表', '押すと、そこへ動く']) expect(toEnglish(text), text).not.toMatch(/[ぁ-ん一-龠]/);
  });
});

describe('相手の名前の大きさ（D446）', () => {
  it('名前の長さ（全角で数えた字数）を渡して、列に入るいちばん大きい字にする。英字は、半分ほどに数える', () => {
    const names = board({ entries: ENTRIES.map((x, k) => ({ ...x, name: k === 0 ? 'カシューナッツ' : 'Thunder' })) });
    expect(column(names, 2)).toContain('style="--len:7"');
    expect(column(names, 1)).toContain('style="--len:5"');
  });
  it('引退の予告は、「走る」といっしょに画面の下にとまる', () => {
    expect(board({ risk: '<div data-risk></div>' })).toMatch(/<div class="fb-dock"><div data-risk><\/div>\s*<button[^>]*data-race-go/);
  });
});
