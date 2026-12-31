/**
 * 1つの列に相手がかたまった板（D443）が、「走る」まで1画面に入るかを、本物の画面の CSS で測る e2e の部品。
 * 8行以上は、10羽の G1 で6%・12羽の KAMO CUP で21% ほど。どのカモで起きるかは、その日の人のカモで変わるので、板を自分で作って置く。
 */
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { TacticChoice } from '../../src/core/duckplan.ts';
import { COURSES } from '../../src/core/duckcourse.ts';
import { FIELD_RULES } from '../../src/core/duckrules.ts';
import { fieldBoardHtml } from '../../src/web/duck/field-view.ts';
import { courseBar } from '../../src/web/duck/goal-view.ts';
import { finalLine } from '../../src/web/duck/status.ts';

/** 板に使える高さ（px）: 画面 664 から、上の帯 44 と、絵のいちばん低い高さ 112 を引いた残り。 */
const ROOM = 508;
/** 確かめる、いちばん多い列の行の数（自分もふくむ。11行以上は、KAMO CUP の0.2%）。 */
const ROWS = [5, 6, 7, 8, 9, 10];
/** 出走する羽数。 */
const FIELD = 12;
/** 名前の長さごとの見本（いちばん長い名前は8文字）。 */
const NAMES = ['ナミノリオ', 'ナミノリオウ', 'ナミノリオウサ', 'ナミノリオウサマ'];
/** 名前が欠けないかを見る行の数（ふつうの板と、つめた板）。 */
const NAME_ROWS = [5, 8];
const CHOICES: readonly TacticChoice[] = [
  { side: 'front', tactic: 'senko' },
  { side: 'middle', tactic: 'jizai' },
  { side: 'back', tactic: 'sashi' },
];

/** いちばん幅をとるコースの行（区間の帯・長さ・天気と「やや重」の札）。 */
const COURSE = `${courseBar(COURSES[0]!)}<b class="nobr dot">320m</b><span class="wtag hare dot"><i style="display:inline-block;inline-size:16px"></i>晴れ</span><span class="tag going yayaomo dot">やや重</span>`;

/** k 番目のカモの作戦: 「まんなか」に rows 羽（自分もふくむ）。残りは「前へ」「後ろから」に、それより多くならないように分ける。 */
function tacticAt(k: number, rows: number): 'jizai' | 'senko' | 'sashi' {
  if (k < rows) return 'jizai';
  return k < rows + rows - 1 ? 'senko' : 'sashi';
}

/** いちばん多い列が、ちょうど rows 行（自分もふくむ。5行から）になる板。name は、みんなの名前。 */
function crowded(rows: number, name = 'ナミノリオウ'): string {
  const board = fieldBoardHtml({
    entries: Array.from({ length: FIELD }, (_, k) => ({
      name,
      lane: k + 1,
      tactic: tacticAt(k, rows),
      isPlayer: k === 0,
      mark: '',
      odds: 19.2,
    })),
    choices: CHOICES,
    tactic: 'jizai',
    rules: FIELD_RULES,
    course: COURSE,
    lean: '<p class="lean-line">ナミノリオウサマは、<b class="dot">前でも後ろでも走れるかも</b></p>',
    risk: finalLine(),
  });
  assert.ok(board.includes(`--rows:${String(rows)}"`), `見本の板が、${String(rows)}行になっていない`);
  return board;
}

/** いまの画面に板を置いて、名前が「…」に欠けないことを確かめる。 */
export async function namesFit(page: Page): Promise<void> {
  await page.evaluate('document.fonts.ready');
  for (const rows of NAME_ROWS)
    for (const name of NAMES) {
      const cut = await page.locator('#app').evaluate(
        (app, html) => {
          const box = document.createElement('div');
          box.innerHTML = html;
          app.append(box);
          // scrollWidth は整数に丸まり、1px に足りない欠けを見落とすので、文字の幅そのものを測る
          const over = [...box.querySelectorAll('.fb-name')].filter((x) => {
            const text = document.createRange();
            text.selectNodeContents(x);
            return text.getBoundingClientRect().width > x.getBoundingClientRect().width;
          }).length;
          box.remove();
          return over;
        },
        crowded(rows, name),
      );
      assert.equal(cut, 0, `${String(rows)}行の板で、${String(name.length)}文字の名前が欠ける`);
    }
}

/** いまの画面に板を置いて、行の数ごとの高さと、自分の行のオッズが黄色い帯からはみ出さないかを測る。 */
export async function crowdedFits(page: Page): Promise<void> {
  await page.evaluate('document.fonts.ready');
  for (const rows of ROWS) {
    const { height, over } = await page.locator('#app').evaluate((app, html) => {
      const box = document.createElement('div');
      box.innerHTML = html;
      app.append(box);
      const [row, odds] = ['.fb-row.me', '.fb-row.me .fb-odds'].map((x) => box.querySelector(x)!.getBoundingClientRect().bottom);
      const size = { height: box.getBoundingClientRect().height, over: odds! - row! };
      box.remove();
      return size;
    }, crowded(rows));
    assert.ok(height <= ROOM, `1つの列に${String(rows)}行並ぶと、「走る」が画面に収まらない: ${String(height)} > ${String(ROOM)}`);
    assert.ok(over <= 0, `${String(rows)}行の板で、自分の行のオッズが、黄色い帯から ${String(over)}px はみ出す`);
  }
}
