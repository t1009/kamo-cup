/**
 * 出走表と「どこを走る？」を1つにした板（D443。持ち主の「出走表とどこを走る？が一つに見えたほうがいい」）。
 * 絵（src/pixel/duck-stage.ts）のすぐ下に、絵と同じ順の3列（左から 後ろから・まんなか・前へ）を置き、そこを走る相手を番号・名前・印・オッズで並べる。
 * 列を押すと、自分のカモがその列へ動く。「走る」を押すまで出走しない。
 */
import type { TacticChoice } from '../../core/duckplan.ts';
import type { Entrant } from '../../core/duckrace.ts';
import { SIDE_RULES } from '../../core/duckrules.ts';
import { sideOf, type Side } from '../../core/duckside.ts';
import type { Tactic } from '../../core/ducktactic.ts';
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';
import { laneChip } from './lane-chip.ts';
import { LEFT_TO_RIGHT } from './side-view.ts';

/** 列の名前。 */
const SIDE_NAME: Record<Side, string> = { front: '前へ', middle: 'まんなか', back: '後ろから' };
/** 列のひとこと（版30まで）。 */
const SIDE_NOTE: Record<Side, string> = { front: '先に行って、逃げ切る', middle: '流れに合わせる', back: '力をためて、最後に抜く' };
/** 版31（D435）からの、列のひとこと。どんなときに合うかの決まりだけを言い、今日の答えは言わない。 */
const SIDE_RULE: Record<Side, string> = { front: '前が空くほど、残りやすい', middle: '得も損もしない', back: '前が混むほど、届きやすい' };
/** 行の間をつめる、いちばん多い列の行の数（自分もふくむ）。 */
const TIGHT_ROWS = 7;

/** 板に並べる1羽。mark は印（HTML）、odds は、出さないとき null。 */
export type FieldEntry = Pick<Entrant, 'name' | 'lane' | 'tactic' | 'isPlayer'> & { mark: string; odds: number | null };

/** 板に出すもの。course・lean・risk は、レースの中身・性格の向き・引退の予告（HTML。なければ空）。 */
interface FieldBoard {
  entries: readonly FieldEntry[];
  choices: readonly TacticChoice[];
  /** いま選んでいる作戦。 */
  tactic: Tactic;
  rules: number;
  course: string;
  lean: string;
  risk: string;
}

/** 絵の、左から何番目の列を走るか。 */
export const columnOf = (tactic: Tactic | undefined): number => LEFT_TO_RIGHT.indexOf(sideOf(tactic));

/** 英字の幅（全角を1とした割合）。 */
const HALF_WIDTH = 0.6;
/** 名前の長さ（全角で数えた字数。英字は半分ほど）。列に入るいちばん大きい字を、CSS で決めるため（D446）。 */
function nameLength(name: string): number {
  const wide = name.replaceAll(/[ -ÿ]/g, '').length;
  return Math.ceil(wide + (name.length - wide) * HALF_WIDTH);
}

/** 1羽の行。 */
function rowHtml({ name, lane, isPlayer, mark, odds }: FieldEntry): string {
  const numbers = odds === null ? '' : `<span class="fb-mark">${mark}</span><span class="fb-odds dot">${odds.toFixed(1)}${tr('倍')}</span>`;
  return `<span class="fb-row${isPlayer ? ' me' : ''}" data-lane="${String(lane)}"${isPlayer ? ' data-me' : ''}>${laneChip(lane)}<span class="fb-name" style="--len:${String(nameLength(name))}">${esc(name)}</span>${numbers}</span>`;
}

/** 板（HTML）。大逃げは、条件がそろった日だけ、列の下に「チャンス」で足す。 */
export function fieldBoardHtml({ entries, choices, tactic, rules, course, lean, risk }: FieldBoard): string {
  const notes = rules >= SIDE_RULES ? SIDE_RULE : SIDE_NOTE;
  const at = columnOf(tactic);
  const rivals = LEFT_TO_RIGHT.map((side) => entries.filter((x) => !x.isPlayer && sideOf(x.tactic) === side));
  const mine = entries.filter((x) => x.isPlayer);
  const column = (side: Side, k: number): string => {
    const here = rivals[k]!;
    const choice = choices.find((x) => x.side === side && x.tactic !== 'oonige')!;
    const count = tr('相手 {n}羽', { n: here.length });
    const rows = [...(k === at ? mine : []), ...here].map((x) => rowHtml(x));
    return `<button type="button" class="fb-col${k === at ? ' on' : ''}" data-side="${side}" data-tactic="${choice.tactic}" data-at="${String(k)}" data-note="${tr(notes[side])}" aria-pressed="${String(choice.tactic === tactic)}"><b class="dot">${tr(SIDE_NAME[side])}</b><span class="fb-count dot" data-count="${String(here.length)}">${count}</span>${rows.join('')}</button>`;
  };
  const dash = choices.some((x) => x.tactic === 'oonige')
    ? `<button type="button" class="fb-dash" data-side="dash" data-tactic="oonige" data-at="${String(columnOf('oonige'))}" data-note="${tr('いまなら、はじめから飛ばして残せそう')}" aria-pressed="${String(tactic === 'oonige')}"><span class="tag yellow dot">${tr('チャンス')}</span><b class="dot">${tr('大逃げ')}</b></button>`
    : '';
  const rows = 1 + Math.max(...rivals.map((x) => x.length));
  const kind = `${rows >= TIGHT_ROWS ? ' tight' : ''}${entries.some((x) => x.odds !== null) ? '' : ' plain'}`;
  return `<section class="field-board${kind}" data-sides style="--rows:${String(rows)}"><div class="fb-course">${course}</div>
    <div class="fb-cols" data-side-board role="group" aria-label="${tr('どこを走る？')}">${LEFT_TO_RIGHT.map((side, k) => column(side, k)).join('')}</div>${dash}
    <div class="small center err" role="alert" data-go-err></div><p class="fb-note"><b class="dot" data-side-name>${tr('どこを走る？')}</b> <span data-side-note aria-live="polite">${tr('押すと、そこへ動く')}</span></p>${lean}
    <div class="fb-dock">${risk}<button type="button" class="go dot" data-race-go>${tr('走る')}</button></div></section>`;
}

/** 出走を送っているあいだは、板のボタンを押せなくする（送ったあとに列をかえると、走る作戦と絵がくいちがう）。 */
export function lockField(root: HTMLElement, locked: boolean): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-sides] button')) button.disabled = locked;
}

/** 板を動かす。列を押したら、自分の行をそこへ移して pick（作戦と、左から何番目の列か）、「走る」で go。 */
export function bindField(root: HTMLElement, { pick, go }: { pick: (tactic: Tactic, at: number) => void; go: () => void }): void {
  const board = root.querySelector<HTMLElement>('[data-sides]')!;
  const buttons = [...board.querySelectorAll<HTMLButtonElement>('[data-side]')];
  const columns = buttons.filter((x) => x.dataset.side !== 'dash');
  const me = board.querySelector('[data-me]')!;
  for (const button of buttons)
    button.addEventListener('click', () => {
      const at = Number(button.dataset.at);
      for (const x of buttons) x.setAttribute('aria-pressed', String(x === button));
      for (const [k, x] of columns.entries()) x.classList.toggle('on', k === at);
      columns[at]!.querySelector('.fb-count')!.after(me);
      board.querySelector('[data-side-name]')!.textContent = button.querySelector('b')!.textContent;
      board.querySelector('[data-side-note]')!.textContent = button.dataset.note!;
      board.querySelector('[data-go-err]')!.replaceChildren();
      pick(button.dataset.tactic as Tactic, at);
    });
  board.querySelector('[data-race-go]')!.addEventListener('click', go);
}
