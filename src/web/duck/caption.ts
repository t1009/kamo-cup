/**
 * レースの絵のすぐ下の、1行の実況（D419）と、絵のすぐ上に出す、勝ったカモの札（1着。D422）。
 * 前は、下の欄に行を積んでさかのぼれるようにしていた（D332）。いまの1行を大きく出すと、欄は同じ文のくり返しになるのでやめた
 * （持ち主の「下の実況履歴要るんですか？そうなると」）。絵の上に重ねるのもやめた（「ちょっと字幕が邪魔だなあ」）。
 */
import { esc } from '../ui.ts';
import type { Shot } from './camera.ts';
import { t as tr } from './i18n.ts';
import { laneChip } from './lane-chip.ts';
import { nextTalk, pushTalk, type TalkItem, type TalkQueue } from './talkqueue.ts';

/** 実況の待ちを見に行く間（ミリ秒。D330）。 */
const TALK_TICK_MS = 100;

/** 「2番 フワ介」の、番号と名前のあいだで行を折らない（D460）。 */
const keepName = (html: string): string => html.replaceAll(/(?<lane>\d番) /g, '$<lane>\u{A0}');

/** 実況の帯（HTML）。 */
export const captionHtml = (): string => `<div class="caption" data-caption role="log" aria-label="${tr('実況')}"></div>`;

/** 実況を1行ずつ、間をあけて帯に出す（D330）。onLine は行を出したとき、front は、いま先頭のカモ（まだ分からなければ undefined。D459）。 */
export function runCaption(
  band: HTMLElement,
  onLine: (quiet: boolean) => void,
  front: () => number | undefined,
): { push: (item: TalkItem) => void; stop: () => void } {
  let queue: TalkQueue = { wait: [], lastAt: -Infinity };
  const step = (): void => {
    const next = nextTalk(queue, performance.now(), front());
    queue = next.q;
    if (!next.show) return;
    band.innerHTML = keepName(next.show.html);
    onLine(next.show.quiet === true);
  };
  const timer = globalThis.setInterval(step, TALK_TICK_MS);
  return {
    push: (item) => {
      queue = pushTalk(queue, item, performance.now());
      // 絵と同じコマで出せる行は、すぐ出す（はじまりの1コマだけ、欄が空だった。D460）
      step();
    },
    stop: () => {
      clearInterval(timer);
    },
  };
}

/** 勝ったカモの札の中身（HTML）。自分のカモのハプニングに寄ったときは空（▼で分かる）。 */
export function shotHtml(shot: Shot | null, duck: { lane: number; name: string }): string {
  if (shot?.kind !== 'winner') return '';
  return `<b>${tr('1着')}</b>${laneChip(duck.lane)}<span>${esc(duck.name)}</span>`;
}

/** 勝ったカモの札を書きかえる。 */
export function showShot(tag: HTMLElement, shot: Shot | null, field: readonly { lane: number; name: string }[]): void {
  const duck = shot && field[shot.i];
  const html = duck ? shotHtml(shot, duck) : '';
  tag.classList.toggle('hide', html === '');
  // 消えるときに中身を先に消すと、1コマだけ空の札が見えるので、出すときだけ書く
  if (html) tag.innerHTML = html;
}
