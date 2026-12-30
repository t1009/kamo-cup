/**
 * 上の帯（D440。src/web/duck/bar-view.ts）のテスト: 画面の題は、英語では英語の記号にする。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BarState } from '../src/web/duck/bar-view.ts';

/** 帯に出すもの（題だけ変える）。 */
const bar = (title: string): BarState => ({ title, pt: 10, fresh: false, trial: false });

/** 言葉を決めて、帯を読みこみなおす。 */
async function barIn(lang: 'ja' | 'en', title: string): Promise<string> {
  vi.resetModules();
  vi.stubGlobal('location', { search: `?lang=${lang}`, href: `http://localhost/?lang=${lang}` });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
  const { barHtml } = await import('../src/web/duck/bar-view.ts');
  return barHtml(bar(title));
}

describe('上の帯の題（D440）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('レースの番号と名前を分けて出す', async () => {
    expect(await barIn('ja', '4戦目　黄金大賞（G2）')).toContain('<b>4戦目</b><span>　黄金大賞（G2）</span>');
  });

  it('英語では、全角のかっこと空白を残さない', async () => {
    const html = await barIn('en', 'Race 4　Golden Prize（G2）');
    expect(html).toContain('Golden Prize (G2)');
    expect(html).not.toMatch(/[（）　]/);
  });
});
