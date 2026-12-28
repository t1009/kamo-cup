/**
 * 読み込み中の画面（duck.html の #app の中身）に、ゲームの色とドット絵の卵を入れる組み立て（D386）のテスト。
 * 色と絵は、ゲームと同じデータ（src/generated/art.ts）から入れる（HTML に色の番号を書き写さない）。
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fillBootHtml } from '../scripts/boot-html.ts';
import { PALETTES } from '../src/generated/art.ts';

const source = readFileSync(new URL('../src/web/duck.html', import.meta.url), 'utf8');
const built = fillBootHtml(source);

describe('読み込み中の画面の色と卵（D386）', () => {
  it('JavaScript が動く前から、ゲームの色がすべて使える', () => {
    const head = built.slice(0, built.indexOf('</head>'));
    for (const [name, color] of Object.entries(PALETTES.jikkyo!.colors)) expect(head).toContain(`--${name}:${color}`);
  });

  it('画面のファイルが見つからないときに開き直す script が、画面の本体より先にある（D436）', () => {
    const reload = built.indexOf('location.reload()');
    expect(reload).toBeGreaterThan(0);
    expect(reload).toBeLessThan(built.indexOf('src="./duck/main.ts"'));
  });

  it('「ひらいています」の上に、ドット絵の卵がある（読み上げでは飛ばす）', () => {
    const boot = built.slice(built.indexOf('<div class="boot">'));
    const egg = boot.indexOf('<svg');
    expect(egg).toBeGreaterThan(0);
    expect(egg).toBeLessThan(boot.indexOf('ひらいています'));
    expect(boot.slice(0, egg)).toContain('aria-hidden="true"');
  });

  it('差しこむ場所のしるしがない HTML では、組み立てを止める（卵や色がないまま本番に出さない）', () => {
    expect(() => fillBootHtml('<html></html>')).toThrow('BOOT');
  });
});
