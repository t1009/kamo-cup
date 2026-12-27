/**
 * レースの画面の、実況の帯（絵の下。D419）と、寄ったカモの札（絵の上。D422）が、絵に重なっていないかを測る。
 * 札は、出るときと同じ場所に、いちばん長い名前（8文字）を入れて見る。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';

/** 帯と札が、レースの絵に重なっていないこと・札を出しても画面の高さが変わらないこと・帯が読み上げの対象であること。 */
export async function checkRaceBands(page: Page): Promise<void> {
  const seen = await page.evaluate(() => {
    const [canvas, band, tag] = ['[data-canvas]', '[data-caption]', '[data-shot]'].map((q) => document.querySelector(q)!);
    const before = canvas!.getBoundingClientRect().top;
    const [kept, inside] = [tag!.className, tag!.innerHTML];
    tag!.classList.remove('hide');
    tag!.innerHTML = '<b>1着</b><span class="lane l8 dot">8</span><span>ああああああああ</span>';
    const picture = canvas!.getBoundingClientRect();
    const shown = tag!.getBoundingClientRect();
    const found = {
      below: band!.getBoundingClientRect().top - picture.bottom,
      above: picture.top - shown.bottom,
      moved: picture.top - before,
      cut: shown.top < 0 || shown.left < 0 || shown.right > innerWidth || tag!.scrollWidth > tag!.clientWidth || tag!.scrollHeight > tag!.clientHeight,
      role: band!.getAttribute('role'),
    };
    // にせの札を残さない（あとの見た目の画像に写らないように）
    tag!.className = kept!;
    tag!.innerHTML = inside!;
    return found;
  });
  assert.ok(seen.below >= 0, `実況の帯が、レースの絵に重なっている（${String(seen.below)}px）`);
  assert.ok(seen.above >= 0, `寄ったカモの札が、レースの絵に重なっている（${String(seen.above)}px）`);
  assert.equal(seen.moved, 0, '寄ったカモの札を出すと、レースの絵が動く');
  assert.equal(seen.cut, false, '寄ったカモの札が切れている');
  assert.equal(seen.role, 'log', '実況の帯が log の役割でない');
}
