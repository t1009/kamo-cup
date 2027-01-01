/**
 * レースの画面の並び（D446）: 上から、コースの名前・区間の帯・順位、レースの絵、実況、案内、2つのボタン。
 * 絵は、ボタンまで画面に入るいちばん高い高さにする（前は 224px に決めていて、下が空き、カモは重なっていた）。レースの名前は、上の帯に出す（main.ts）。
 */
import { courseLength, type Course } from '../../core/duckcourse.ts';
import { guide } from './bar-view.ts';
import { captionHtml } from './caption.ts';
import { courseBar } from './goal-view.ts';
import { t as tr } from './i18n.ts';
import { laneChip } from './lane-chip.ts';
import { placed } from './trx-words.ts';
import { LANE_H_MAX, LANE_TOP, LANES_MIN, VIEW_H } from './race-view.ts';

/** 「レースを見よう」の案内を出す、はじめの戦数（1羽ごとに数える。見物は 0 戦なので、いつも出る。ボタンと同じ話なので、1戦目だけ。D454）。 */
const GUIDE_RACES = 1;
/** ボタンの下に残すすきま（px。ボタンの影の分もふくむ）。 */
const UNDER = 14;

/** レースの画面に出すもの。weather は天気の札（HTML）、races は、このレースまでの戦数（見物なら 0）、fast は、2倍で見ているか。 */
interface RaceScreen {
  course: Course;
  weather: string;
  width: number;
  scale: number;
  races: number;
  fast: boolean;
}

/** コースの名前と長さ。 */
export const courseLabel = (course: Course): string => `${tr(course.name)} ${String(courseLength(course))}m`;

/** 順位の帯の、自分の番号の下の言葉: 1戦目は「あなた」、2戦目からは、数えなくても分かるように何番手か（at は 0 が先頭。D454）。 */
export function meLabel(at: number, races: number): string {
  if (races <= GUIDE_RACES) return tr('あなた');
  return at === 0 ? tr('先頭') : tr('{n}番手', { n: placed(at + 1) });
}

/** その言葉の札（HTML）。ゴールしたら、着順に変える（D459。辛口レビューの「負けた瞬間が分からない」）。off は走り出したか（並んでいるだけのあいだは、何番手とも言わない。D460）。 */
export function meTag(at: number, races: number, { done = false, off = true }: { done?: boolean; off?: boolean } = {}): string {
  if (!off && races > GUIDE_RACES) return '';
  const words = done ? tr('{n}着', { n: placed(at + 1) }) : meLabel(at, races);
  return `<span class="you dot nobr${done ? ' done' : ''}">${words}</span>`;
}

/** 写真判定の札の中身（争っている2羽の番号つき。D459）。番号の順に並べ、どちらが勝ったかは、まだ言わない。 */
export const photoHtml = (lanes: readonly number[]): string =>
  `${tr('写真判定')}${lanes
    .toSorted((a, b) => a - b)
    .map((lane) => laneChip(lane))
    .join('')}`;

/** 自分のカモの順位が、前の並び before から、いまの並び after で上がったか、下がったか（変わらなければ undefined）。 */
export function moveOf(before: readonly number[], after: readonly number[], me: number): 'up' | 'down' | null {
  const [was, now] = [before.indexOf(me), after.indexOf(me)];
  if (was === -1 || was === now) return null;
  return now < was ? 'up' : 'down';
}

/** 順位の帯に並べる1羽。 */
interface Chip {
  lane: number;
  isPlayer?: boolean;
}
/** 順位の帯に出しているもの: 前から順の添字・全員がゴールしたか・走り出したか・写真判定で争っている2羽・自分のカモが、いま上がったか下がったか。 */
export interface OrderSeen {
  order: readonly number[];
  done: boolean;
  off: boolean;
  photo: readonly number[] | null;
  moved: 'up' | 'down' | null;
}
/** 順位の帯（HTML）。order は前から順の添字。photo（写真判定で争っている2羽）があれば、その2羽を番号の順に置き、「先頭」などの言葉を消す（答えを見せて「どっちだ」と聞いていた。D459）。 */
export function orderHtml(
  order: readonly number[],
  field: readonly Chip[],
  state: Pick<OrderSeen, 'done' | 'photo'> & Partial<Pick<OrderSeen, 'off' | 'moved'>> & { races: number },
): string {
  const { races, done, off = true, photo, moved } = state;
  const mine = ['mine', moved].filter(Boolean).join(' ');
  const even = photo?.toSorted((a, b) => field[a]!.lane - field[b]!.lane) ?? [];
  const row = [...even, ...order.filter((i) => !even.includes(i))];
  const word = (at: number): string => (photo ? `<span class="you dot nobr">${tr('判定中')}</span>` : meTag(at, races, { done, off }));
  return row
    .map((i, at) => {
      const { lane, isPlayer = false } = field[i]!;
      return `<span class="ochip ${isPlayer ? mine : ''}">${laneChip(lane)}${isPlayer ? word(at) : ''}</span>`;
    })
    .join('');
}

/** 自分のカモが、絵の上半分にいるか（mine は絵が canvas に書いた「x,y」、height は絵の高さ。どちらもドット）。大きな字を、反対側に出すため。 */
export function mineIsHigh(mine: string | undefined, height: number): boolean {
  const y = Number(mine?.split(',', 2)[1]);
  return y < height / 2;
}

/** 速さのボタンの言葉（いま2倍で見ていれば、ふつうに戻す）。 */
export const speedLabel = (fast: boolean): string => (fast ? tr('ふつうの速さ') : tr('2倍で見る'));

/** レースの画面（HTML）。 */
export const raceHtml = ({ course, weather, width, scale, races, fast }: RaceScreen): string => `
    <div class="hud">
      <div class="hud-title dot"><span class="nobr">${courseLabel(course)}</span> ${weather}<div class="shot-tag dot hide" data-shot aria-hidden="true"></div></div>
      ${courseBar(course, true)}
      <div class="order" data-order></div>
    </div>
    <div class="race-wrap"><canvas data-canvas style="width:${String(width * scale)}px;height:${String(VIEW_H * scale)}px"></canvas>
      <div class="photo dot hide" data-photo>${tr('写真判定')}</div><div class="cut-in dot hide" data-cut></div><div class="ahead dot hide" data-ahead aria-live="off"></div></div>
    ${captionHtml()}
    ${races <= GUIDE_RACES ? guide('レースを見よう。「結果へ」でとばせます') : ''}
    <div class="btns race-btns"><button class="btn dot" data-speed>${speedLabel(fast)}</button><button class="btn dot" data-skip>${tr('結果へ')}</button></div>`;

/** 絵の高さ（ドット。偶数）: 空いている高さ room（ドット）いっぱいまで。羽数のわりに間が空きすぎない高さで止め、低い画面でも前の高さ（VIEW_H）より低くしない。 */
export function raceHeight(room: number, ducks: number): number {
  const most = LANE_TOP + LANE_H_MAX * Math.max(LANES_MIN, ducks);
  const height = Math.floor(Math.max(VIEW_H, Math.min(room, most)));
  return height - (height % 2);
}

/** 画面の空きから絵の高さを決めて、絵に当てる。案内を出すと2つのボタンが入らない低い画面では、案内のほうをやめる。返すのは、絵と高さ（ドット）。 */
export function fitRace(root: HTMLElement, ducks: number, scale: number): { canvas: HTMLCanvasElement; height: number } {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-canvas]')!;
  const last = root.querySelector('.race-btns')!;
  const room = (): number => {
    const rest = last.getBoundingClientRect().bottom + globalThis.scrollY - canvas.getBoundingClientRect().height + UNDER;
    return (globalThis.innerHeight - rest) / scale;
  };
  if (room() < VIEW_H) root.querySelector('[data-guide]')?.remove();
  const height = raceHeight(room(), ducks);
  canvas.style.height = `${String(height * scale)}px`;
  return { canvas, height };
}
