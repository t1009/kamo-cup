/**
 * 抜いた・抜かれた・わざが出た瞬間の、カモの動き（D460 の5周目）。race-view.ts が、カモを描くときに使う。
 * 辛口レビューの「豆粒が横にすべるだけで、抜いた瞬間の手ごたえがない」。カメラは寄らず（目が痛い）、絵の上に字も出さない。カモ自身が、羽を広げて跳ねる・汗をかく。
 */
import { sceneAt } from '../../core/duckmoves.ts';

/** 見どころの種類: 自分が抜いた・抜かれた・わざが出た。 */
type PassKind = 'up' | 'down' | 'waza';
/** 1つの見どころ。rivals は、抜いた（抜かれた）相手。 */
export interface PassMoment {
  tick: number;
  kind: PassKind;
  rivals: number[];
}
/** カモの様子: 勢いづく・汗をかく・光る。age は、始まってからの時間（tick）。 */
export interface PassMood {
  mood: 'dash' | 'flinch' | 'shine';
  age: number;
}
/** わざの行を見つけるための、実況の1行。 */
interface Said {
  tick: number;
  i?: number;
  text: string;
}

/** スタートの横並びがほどけるまで（tick）は、順位の入れ替わりを見ない。 */
const SETTLED = 20;
/** 順位が変わったあと、そのままでいる時間（tick。並んで走って入れ替わりつづけるのを、いちいち見せない）。 */
const HOLD = 3;
/** 見せる長さ（tick。画面でおよそ1.7秒。わざは、およそ2秒）。 */
const SHOW = { pass: 12, waza: 14 } as const;
/** 疲れの汗と息を出しはじめるところ（コースの割合）。はじめから出すと、ずっと番号の札に重なり、抜いた瞬間の絵も隠す。 */
const PANT_FROM = 0.6;
/** 続けて跳ねないように、前の見どころからあける時間（tick）。 */
const GAP = 6;

/** 自分のカモが、抜いた・抜かれた・わざを出したところを、前から順に。to は、見おわる時刻（1着のゴール）。 */
export function passMoments(track: readonly (readonly number[])[], me: number, to: number, said: readonly Said[] = []): PassMoment[] {
  if (me === -1 || track.length === 0) return [];
  const found: PassMoment[] = said.filter(({ i, text }) => i === me && text.includes('わざ「')).map(({ tick }) => ({ tick, kind: 'waza', rivals: [] }));
  let was = sceneAt(track, SETTLED).rank;
  let last = -Infinity;
  for (let tick = SETTLED + 1; tick < to; tick++) {
    const now = sceneAt(track, tick).rank;
    const later = sceneAt(track, tick + HOLD).rank;
    const [before, after] = [was[me]!, now[me]!];
    if (before === after || Math.sign(before - after) !== Math.sign(before - later[me]!)) continue;
    const isUp = after < before;
    const rivals = [...now.keys()].filter((i) => i !== me && was[i]! < before === isUp && now[i]! < after !== isUp);
    was = now;
    if (tick - last < GAP) continue;
    last = tick;
    found.push({ tick, kind: isUp ? 'up' : 'down', rivals });
  }
  return found.toSorted((a, b) => a.tick - b.tick);
}

/** そのカモの、いまの様子（何もなければ undefined）。 */
export function moodAt(moments: readonly PassMoment[], i: number, { me, tick }: { me: number; tick: number }): PassMood | undefined {
  const isMine = i === me;
  const now = moments.findLast((moment) => moment.tick <= tick && (isMine || moment.rivals.includes(i)));
  if (!now) return undefined;
  const age = tick - now.tick;
  if (now.kind === 'waza') return age < SHOW.waza ? { mood: 'shine', age } : undefined;
  if (age >= SHOW.pass) return undefined;
  return { mood: (now.kind === 'up') === isMine ? 'dash' : 'flinch', age };
}

/** 四角を塗る（x・y・幅・高さ・色の名前）。 */
type Fill = (x: number, y: number, w: number, h: number, color: string) => void;
/** 勢いづいたカモが、羽を広げて跳ねる時間（tick）と、高さ（ドット）。 */
const HOP = { ticks: 7, high: 8 } as const;
/** 勢いの線: カモの絵の左上からの場所（番号の札と目印に重ねない、上と下）と、はじめの長さ（ドット）。 */
const LINES = [
  { x: -5, y: -2, long: 20, color: 'white' },
  { x: -2, y: 1, long: 14, color: 'yellow' },
  { x: -3, y: 13, long: 16, color: 'yellow' },
  { x: -6, y: 16, long: 22, color: 'white' },
] as const;
/** 汗のしずくの、出る場所と、飛ぶ向き（頭の左右）。 */
const DROPS = [
  { x: 7, y: -1, side: -1 },
  { x: 17, y: 0, side: 1 },
  { x: 11, y: -3, side: 0 },
] as const;
/** わざの光: カモの絵のまんなかからの向きと、いちばん遠いところ（ドット）・1回の光が広がる時間（tick）・まんなかの場所。 */
const RAYS = { around: 8, near: 9, far: 15, beat: 7, x: 9, y: 8 } as const;

/** 勢いづいたカモを、どれだけ跳ねさせるか（ドット。ほかの様子なら 0）。 */
export const hopOf = (mood: PassMood | undefined): number =>
  mood?.mood === 'dash' && mood.age < HOP.ticks ? Math.round(Math.sin((Math.PI * mood.age) / HOP.ticks) * HOP.high) : 0;
/** 様子ごとの、カモの絵（勢いづいたら羽を広げ、抜かれたらしょんぼり）。 */
const POSES = { dash: 'joy', flinch: 'sad', shine: undefined } as const;
/** いまの様子で、走る絵のかわりに見せる絵（少しの間だけ。なければ undefined）。 */
export const poseOf = (mood: PassMood | undefined): 'joy' | 'sad' | undefined => (mood && mood.age < HOP.ticks ? POSES[mood.mood] : undefined);
/** 疲れの汗と息を出すか（at は、コースのどこまで来たか 0〜1）。後半だけ出し、見どころの間は出さない。 */
export const isPanting = (mood: PassMood | undefined, at: number): boolean => !mood && at >= PANT_FROM && at < 1;

/** わざの光: カモのまわりに、点が輪になって広がる。 */
function drawRays(fill: Fill, x: number, y: number, age: number): void {
  const spread = (age % RAYS.beat) / RAYS.beat;
  const reach = RAYS.near + (RAYS.far - RAYS.near) * spread;
  for (let k = 0; k < RAYS.around; k++) {
    const angle = (Math.PI * 2 * k) / RAYS.around;
    fill(x + RAYS.x + Math.round(Math.cos(angle) * reach), y + RAYS.y + Math.round(Math.sin(angle) * reach), 2, 2, k % 2 ? 'white' : 'yellow');
  }
}

/** カモのまわりに、様子の絵を描く（x・y は、カモの絵の左上）。 */
export function drawMood(fill: Fill, { x, y }: { x: number; y: number }, { mood, age }: PassMood): void {
  if (mood === 'shine') {
    drawRays(fill, x, y, age);
    return;
  }
  const fade = 1 - age / SHOW.pass;
  if (mood === 'dash') {
    for (const line of LINES) {
      const long = Math.round(line.long * fade);
      fill(x + line.x - long, y + line.y, long, 2, line.color);
    }
    return;
  }
  const fly = Math.round(age / 2);
  for (const drop of DROPS) {
    const at = { x: x + drop.x + drop.side * fly, y: y + drop.y - fly + Math.round((age * age) / SHOW.pass / 2) };
    fill(at.x, at.y, 1, 1, 'white');
    fill(at.x, at.y + 1, 2, 2, 'sea');
  }
}
