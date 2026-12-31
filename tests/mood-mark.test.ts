/**
 * やる気の印（D420。持ち主の「絶好調マークは↑↑よりほかのデザインがいいな」）のテスト。
 * 文字の矢印をやめて、やる気があるほど火が大きい焚き火のドット絵に。やる気が下がった印とエサの効き目の矢印も、ドット絵にそろえる。
 */
import { describe, expect, it } from 'vitest';
import type { Motivation } from '../src/core/duckrace.ts';
import { SPRITES } from '../src/generated/art.ts';
import { fxHtml } from '../src/web/duck/food-chips.ts';
import { moodChangeHtml, motivationTag } from '../src/web/duck/status.ts';

/** やる気の5段（ゼロ〜満々。前の「絶好調」は体の調子に読めて、疲れた日と食いちがった。D449）。 */
const STEPS: Motivation[] = [-2, -1, 0, 1, 2];
/** 文字の矢印。 */
const ARROWS = /[↑↓→]/;
/** 火の色（赤・だいだい・黄）のドットの数。 */
const flames = (id: string): number => {
  const sprite = SPRITES[id]!;
  let count = 0;
  for (const dot of sprite.rows.join('')) if (['red', 'orange', 'yellow'].includes(sprite.legend[dot] ?? '')) count++;
  return count;
};

describe('やる気の印', () => {
  it('5段とも文字の矢印を使わず、段の名前と、段ごとにちがうドット絵が出る', () => {
    const tags = STEPS.map((step) => motivationTag(step));
    for (const tag of tags) {
      expect(tag).not.toMatch(ARROWS);
      expect(tag).toContain('<svg');
    }
    expect(new Set(tags.map((tag) => tag.replaceAll(/<\/svg>.*/gs, ''))).size).toBe(STEPS.length);
    expect(
      tags.map((tag) =>
        tag
          .replace(/<\/span>$/, '')
          .split('>')
          .at(-1),
      ),
    ).toEqual(['ゼロ', 'いまいち', 'ふつう', 'あり', '満々']);
  });

  it('やる気があるほど、火が大きい。ゼロは消えている', () => {
    const sizes = STEPS.map((step) => flames(`yaruki-${String(step + 3)}`));
    expect(sizes).toEqual(sizes.toSorted((a, b) => a - b));
    expect(new Set(sizes).size).toBe(STEPS.length);
    expect(sizes[0]).toBe(0);
  });

  it('火の絵は、読み上げでは飛ばす（となりに段の名前があるので、2回読まない）', () => {
    expect(motivationTag(2)).toMatch(/aria-hidden="true"[^>]*>\s*<span class="px">/);
  });

  it('下がった印とエサの効き目も、文字の矢印を使わない。数は矢印の絵の数で', () => {
    expect(moodChangeHtml(1, { m: 0, note: null })).not.toMatch(ARROWS);
    const html = fxHtml([
      ['速', 2],
      ['気', -1],
      ['信', 0],
    ]);
    expect(html).not.toMatch(ARROWS);
    expect(html.match(/<svg/g)).toHaveLength(3);
    expect(html).toContain('<i class="up">速');
    expect(html).toContain('<i class="down">気');
    expect(html).not.toContain('信');
  });

  it('エサの効き目は、読み上げで「上がる」「下がる」と分かる', () => {
    expect(fxHtml([['伸', 1]])).toContain('aria-label="上がる"');
    expect(fxHtml([['伸', -1]])).toContain('aria-label="下がる"');
  });
});
