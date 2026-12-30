/**
 * 1つの列に相手がかたまった板（D443）が、「走る」まで1画面に入るかを、本物の画面の CSS で測る e2e の部品。
 * 8行以上は、10羽の G1 で6%・12羽の KAMO CUP で21% ほど。どのカモで起きるかは、その日の人のカモで変わるので、板を自分で作って置く。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { TacticChoice } from '../../src/core/duckplan.ts';
import { FIELD_RULES } from '../../src/core/duckrules.ts';
import { fieldBoardHtml } from '../../src/web/duck/field-view.ts';
import { finalLine } from '../../src/web/duck/status.ts';

/** 板に使える高さ（px）: 画面 664 から、上の帯 44 と、絵のいちばん低い高さ 112 を引いた残り。 */
const ROOM = 508;
/** 確かめる、いちばん多い列の行の数（自分もふくむ。11行以上は、KAMO CUP の0.2%）。 */
const ROWS = [5, 6, 7, 8, 9, 10];
/** 出走する羽数。 */
const FIELD = 12;
const CHOICES: readonly TacticChoice[] = [
  { side: 'front', tactic: 'senko' },
  { side: 'middle', tactic: 'jizai' },
  { side: 'back', tactic: 'sashi' },
];

/** 「まんなか」に rows 羽（自分もふくむ）、残りが「前へ」にいる板。 */
const crowded = (rows: number): string =>
  fieldBoardHtml({
    entries: Array.from({ length: FIELD }, (_, k) => ({
      name: 'ナミノリオウ',
      lane: k + 1,
      tactic: k < rows ? 'jizai' : 'senko',
      isPlayer: k === 0,
      mark: '',
      odds: 19.2,
    })),
    choices: CHOICES,
    tactic: 'jizai',
    rules: FIELD_RULES,
    course: '320m',
    lean: '<p class="lean-line">ナミノリオウサマは、<b class="dot">前でも後ろでも走れるかも</b></p>',
    risk: finalLine(),
  });

/** いまの画面に板を置いて、行の数ごとの高さを測る。 */
export async function crowdedFits(page: Page): Promise<void> {
  await page.evaluate('document.fonts.ready');
  for (const rows of ROWS) {
    const height = await page.locator('#app').evaluate((app, html) => {
      const box = document.createElement('div');
      box.innerHTML = html;
      app.append(box);
      const size = box.getBoundingClientRect().height;
      box.remove();
      return size;
    }, crowded(rows));
    assert.ok(height <= ROOM, `1つの列に${String(rows)}行並ぶと、「走る」が画面に収まらない: ${String(height)} > ${String(ROOM)}`);
  }
}
