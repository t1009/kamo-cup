/**
 * カモのレースを canvas で再生する（中継の絵）。横 192 ドットほど・縦 112 ドットから上（画面の空きで決まる。race-screen.ts）に描き、表示は整数倍に拡大する。
 * - コースの区間（陸・水・空）の並びと長さに合わせて景色を変える。境目には岸・水しぶき・羽。
 * - 天気: 晴れは太陽、雨は雨粒と暗い空、風は飛ぶ木の葉。
 * - 先頭を追うカメラ、画面の外のカモの矢印、自分のカモの▶、くせと天気のハプニングの絵、ゴール前のスロー、写真判定、紙吹雪。
 * - ハプニングは、カモの頭の上に吹き出し（何がおきたかの絵）を出し、自分のカモなら少しスローにする（D198）。
 * - 障害物（陸の石・水の流木。D198）: 飛びこえると跳ね、転ぶと横だおしになって星がまわる。
 * - コースは全部まっすぐ（D194）。レーンも曲がらない。
 * - 中継のカメラ（D424。camera.ts）: 寄るのは、自分のカモのハプニングに1回と、ゴールに1回まで。見ているカモの場所を動かさずに、1ドットを1画素だけ大きくする。
 * - ゴール前は、先頭の集団に同じ寄り方で寄る（ドット絵なので、1ドットはいつも整数の画素）。ゴールのあとは引きの絵に戻す。
 */
import type { Course, EffectKind, Entrant, Obstacle, RaceEvent, RaceResult, Section, Weather } from '../../core/duckrace.ts';
import { dotsPerM, goalSlowM, playRate } from './race-speed.ts';
import { PHOTO_FINISH_TICKS, TICKS_PER_SEC } from '../../core/duckclock.ts';
import { boundaries, courseLength, kindAt, type Going } from '../../core/duckrace.ts';
import { withoutWorry } from '../../core/duckwonder.ts';
import { goalZoomBox } from './zoom.ts';
import { closeUp, director, ZOOM_DUCKS, type CloseUp, type Shot } from './camera.ts';
import { goalConfetti, hash2, type Particle } from './confetti.ts';
import { drawTired } from '../../pixel/tired.ts';
import { AWAKE_SLOW, AWAKE_STOP_MS, drawAura, drawAwakening } from './awake-view.ts';
import { leaderAhead, overlapNudge } from './race-aid.ts';
import { afterGoal, endTick, gladHop, photoPause, runOut, STROLL_BEAT } from './race-goal.ts';
import { drawMark } from './race-mark.ts';
import { drawMood, hopOf, isPanting, moodAt, passMoments, poseOf } from './race-pass.ts';
import { SPRITES } from '../../generated/art.ts';
import { LANE_COLOR, duckCanvas, laneInk, type Frame } from './look.ts';

/** 既定の横幅（ドット）。画面が狭いときは width で変える（どのスマホでも2倍以上で映すため）。 */
export const VIEW_W = 192;
export const VIEW_H = 112;
/** 高さ VIEW_H の絵での、雨粒と木の葉の数（高い絵では、同じ濃さになるまで増やす）。 */
const RAIN = 70;
const LEAVES = 14;
/** ゴール前の寄りで、争っているカモを囲む枠（絵の半分の広さ。実際に映る広さより狭くして、固まっているときだけ寄る）のはしに残すすきま（カモの絵の幅と高さのぶん。ドット）と、カメラの追いかけの速さ（1コマで差の何割）。D219 */
const ZOOM_MARGIN_X = 28;
const ZOOM_MARGIN_Y = 24;
const ZOOM_EASE = 0.3;
/** 覚醒の絵の、引きの絵に対する倍率（D418）。 */
const AWAKE_ZOOM = 2;
/** カモの絵（16ドット）の左上から、体のまんなかまで（ドット）と、走る位置の印から体のまんなかまで。 */
const BODY = { half: 8, back: 6, down: 7 } as const;
export const LANE_TOP = 16;
/** 6羽までのレーンの高さ（6羽をこえたら細くする）。 */
const LANE_H_BASE = 16;
/** 絵が高いときの、いちばん広いレーンの高さ。 */
export const LANE_H_MAX = 24;
/** 羽数が少なくても、レーンはこの数があるものとして分ける。 */
export const LANES_MIN = 6;
/** いちばん外のレーンのカモの高さ（16ドットと、水の区間で下がる分）。 */
const LAST_LANE = 17;
const START_X = 40;
/** 足（つばさ・水かき）を動かす速さ（1 tick に何コマ）。 */
const BEAT: Record<Section, number> = { run: 3, swim: 1.5, fly: 4 };

/** 絵の高さと、レーンの数から決まる、レーン1つの高さ。いちばん外のカモが、下で切れない高さにする（8羽で足が切れていた。D136）。 */
export function laneHeight(height: number, lanes: number): number {
  const room = height - LANE_TOP;
  const fits = Math.min(Math.floor(room / lanes), Math.floor((room - LAST_LANE) / (lanes - 1)));
  return Math.min(LANE_H_MAX, lanes <= LANES_MIN ? Math.max(LANE_H_BASE, fits) : fits);
}

/** 区間の境目（岸）の線の、まんなかから端までの幅（ドット）。 */
const BANK_DOTS = 2;
/** 速さの線: はじめとゴール前の本数・いちばん長い線（ドット）・景色の何倍の速さで流れるか。 */
const STREAK = { few: 4, many: 16, len: 22, flow: 1.7 } as const;

/** 1着と2着の差がこれより小さければ（tick）、勝ったカモだけに寄らない。 */
const TIGHT_TICKS = 3;

export interface PlayOptions {
  canvas: HTMLCanvasElement;
  field: readonly Entrant[];
  /** レースの結果。サーバーから読んだ古い記録には横の位置（lat）や障害物がないことがあるので、ない場合も受ける。 */
  result: Omit<RaceResult, 'lat' | 'obstacles'> & { lat?: RaceResult['lat']; obstacles?: Obstacle[] };
  course: Course;
  weather: Weather;
  colors: Record<string, string>;
  /** 自分のカモの、疲れの数（0〜4。汗と息が出る。D447）。省略すると元気。 */
  tired?: number;
  /** 絵の横幅（ドット）。省略すると VIEW_W。 */
  width?: number;
  /** 絵の高さ（ドット。偶数）。省略すると VIEW_H。高いほど、カモの縦の間が広がる（D446）。 */
  height?: number;
  /** 1ドットを何画素で見せるか（整数。寄るときは、これより1画素大きくする。D424）。省略すると 2。 */
  scale?: number;
  /** 再生の速さ（1 = 実時間）。 */
  speed?: () => number;
  /** 順位が変わった・自分のカモがゴールした（mineDone）。 */
  onOrder?: (order: number[], leaderPos: number, mineDone: boolean) => void;
  /** 先頭の位置（毎フレーム。進み具合の目印用）。 */
  onLeader?: (leaderPos: number) => void;
  /** コースの状態（D161。やや重・重なら、陸に水たまり）。 */
  going?: Going;
  onEvent?: (e: RaceEvent) => void;
  /** 写真判定を始めた（争っている2羽の添字）・終えた（null）。 */
  onPhoto?: (pair: readonly number[] | null) => void;
  /** 先頭がゴールした（1回だけ。写真判定のあと。見せ場のカットインを出す。D229）。 */
  onGoal?: () => void;
  /** 先頭が画面の右に外れたとき、先頭の添字と自分のカモから何m 先か（外れていなければ null。変わったときだけ。D237）。 */
  onAhead?: (a: { lead: number; meters: number } | null) => void;
  onEnd?: () => void;
  /** 中継のカメラが寄った・引いた（引いたら null。1着がゴールしたあとは、ずっと勝ったカモ。D419）。渡したときだけ、カメラを切りかえる（トップの見本のレースは引きの絵のまま）。 */
  onShot?: (shot: Shot | null) => void;
  /** 見る人が選んだ速さ（ふつう 1・2倍で見る 2）。カメラの時計を、これに合わせる（D419）。 */
  hurry?: () => number;
  /** 自分のカモが覚醒した（時間が止まったとき。1回だけ。D418）。 */
  onAwake?: () => void;
}

/** 疲れの汗と息が出る場所（カモの絵の左上から。番号の札に隠れない、うしろのほうと、くちばしの先。D447）。 */
const TIRED_AT = { back: [2, 2], beak: [16, 6] } as const;
/** 自分のカモにおきたら、少しスローにするハプニング（D198）。 */
const HAP_SLOW: ReadonlySet<EffectKind> = new Set<EffectKind>(['trip', 'pan', 'maigo', 'slip', 'gust']);

/** 再生を始める。止めるには返り値の stop()。 */
export function playRace(o: PlayOptions): { stop: () => void } {
  const out = o.canvas.getContext('2d')!;
  const W = o.width ?? VIEW_W;
  const H = o.height ?? VIEW_H;
  const dot = o.scale ?? 2;
  o.canvas.width = W * dot;
  o.canvas.height = H * dot;
  out.imageSmoothingEnabled = false;
  // 絵はいったん裏の画用紙に描き、カメラの大きさに合わせて映す
  const buf = document.createElement('canvas');
  buf.width = W;
  buf.height = H;
  const ctx = buf.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const C = o.colors;
  const { track, finish, effects } = o.result;
  const events = withoutWorry(o.result.events, effects);
  const course = o.course;
  const bounds = boundaries(course);
  // 全長とゴールの位置（D293。版5からはコースによって 240〜420m。版14からは 60〜240m、版31の KAMO CUP は 320m。D390・D435）
  const RACE_LEN = courseLength(course);
  // 1m のドット数（短いコースほど大きい）と、足を動かす速さ（ゆっくり流すぶん、速く動かす）
  const PX = dotsPerM(course);
  const step = 1 / playRate(course);
  const FINISH_X = Math.round(START_X + RACE_LEN * PX);
  const n = o.field.length;
  // レーンの幅は、絵の高さと羽数（12羽まで）から決める。低い絵に多く並ぶときは、少し重なる
  const laneCount = Math.max(LANES_MIN, ...o.field.map((e) => e.lane));
  const LANE_H = laneHeight(H, laneCount);
  const lastTick = track.length - 1;
  // フリーレーン（D156）: 毎 tick の横の位置（0 がラチ沿い＝いちばん上のレーン）。なければ枠のレーン
  const latTrack = o.result.lat ?? [];
  /** その時点の横の位置（レーン1つ分を 1。ゴールしたあとは最後の位置）。 */
  const latAt = (i: number, t: number): number => {
    if (!latTrack.length) return o.field[i]!.lane - 1;
    const last = latTrack.length - 1;
    const t0 = Math.max(0, Math.min(last, Math.floor(t)));
    const t1 = Math.min(last, t0 + 1);
    const a = latTrack[t0]![i]!;
    return a + (latTrack[t1]![i]! - a) * Math.max(0, Math.min(1, t - t0));
  };
  /** 横の位置（小数）の、レーンの上のふちの高さ。 */
  const latY = (l: number): number => LANE_TOP + Math.round(l * LANE_H);
  const firstFinish = Math.min(...finish);
  const sorted = finish.toSorted((a, b) => a - b);
  const photo = sorted[1]! - sorted[0]! < PHOTO_FINISH_TICKS;
  /** 1着と2着が近い（勝ったカモだけに寄ると、すぐ後ろの2着が絵から切れる。D460）。 */
  const tight = sorted[1]! - sorted[0]! < TIGHT_TICKS;
  const particles: Particle[] = [];
  const crossed = o.field.map(() => bounds.map(() => false));
  /** 自分のカモが抜いた・抜かれた・わざを出したところ（D460 の5周目）。 */
  const moments = passMoments(
    track,
    o.field.findIndex(({ isPlayer }) => isPlayer),
    Math.floor(firstFinish),
    events,
  );
  const rain = o.weather === 'ame';
  const wind = o.weather === 'kaze';
  // 雨の日は空を暗く（色の入れ替えだけ。新しい色は使わない）
  const skyTop = rain ? 'dusk' : 'sea';
  const skyBody = rain ? 'stone' : 'sky';
  let tick = 0;
  let cam = 0;
  /** ゴール前の寄りの、見ている点（争っているカモのまんなか。null は引きの絵）。 */
  let zoom: { x: number; y: number } | null = null;
  /** ゴール前に一度寄ってから離れた（もう寄らない。D232）。 */
  let zoomOff = n > ZOOM_DUCKS;
  /** いちばん新しいコマで、自分のカモを描いた場所（裏の絵の画素。D341）。 */
  let lastMine: { x: number; y: number } | null = null;
  const meIdx = o.field.findIndex((e) => e.isPlayer);
  // ハンデ戦（D154）: 後ろからスタートするカモがいれば、スタートの線より後ろも映せるようにし、はじめは全員が見えるところから
  const camMin = Math.min(0, START_X + Math.min(0, ...o.field.map((e) => -(e.back ?? 0))) * PX - 16);
  cam = camMin;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 中継のカメラ（D419）。動きを減らす設定では切りかえない
  const camera = o.onShot && !still ? director(meIdx, n) : null;
  let cameraMs = 0;
  let lastTag = '';
  /** 勝ったカモに寄りはじめたときの、横の場所（ドット。寄っているあいだは、カメラがそこに置いたまま追う。寄っていなければ null）。 */
  let winnerX: number | null = null;
  const champion = o.result.order[0]!;
  let evIdx = 0;
  let last = performance.now();
  let raf = 0;
  let pausedUntil = 0;
  let photoShown = false;
  const pair = o.result.order.slice(0, 2);
  const pause = photo ? photoPause(pair, meIdx) : 0;
  /** 自分のカモが覚醒する tick（しなければ Infinity）と、時間を止めはじめた時刻（まだなら null）。D418 */
  const awakeFrom = effects.find((ef) => ef.kind === 'awake' && ef.i === meIdx)?.from ?? Infinity;
  let awakeSince: number | null = null;
  let goalShown = false;
  let ended = false;
  let clock = 0;
  let confetti = false;
  let lastOrder = '';
  let lastAhead = '';

  /** ゴールの線を越えたあとの、足をゆるめて止まるまでの動き（D459）。 */
  const overTick = endTick(finish, meIdx);
  const rest = (i: number, t: number) => runOut(t - finish[i]!, o.result.order.indexOf(i), n, PX);
  /** その時点の位置（ゴールしたあとは、線の先で着順に並んで止まる）。 */
  const posAt = (i: number, t: number): number => {
    const f = finish[i]!;
    if (t > f) return RACE_LEN + rest(i, t).metres;
    // 最初のコマの時刻が、用意した時刻より少し前になることがある（t が負になる）。0 より前は 0 として読む（まれに画面が止まっていた原因）
    const t0 = Math.max(0, Math.min(lastTick, Math.floor(t)));
    const t1 = Math.min(lastTick, t0 + 1);
    const a = track[t0]![i]!;
    const b = track[t1]![i]!;
    return Math.min(RACE_LEN, a + (b - a) * (t - t0));
  };

  const put = (x: number, y: number, k: string) => {
    ctx.fillStyle = C[k]!;
    ctx.fillRect(x, y, 1, 1);
  };
  const rect = (x: number, y: number, w: number, h: number, k: string) => {
    ctx.fillStyle = C[k]!;
    ctx.fillRect(x, y, w, h);
  };
  const drawSprite = (s: { legend: Record<string, string | null>; rows: string[] }, x: number, y: number) => {
    s.rows.forEach((row, yy) =>
      Array.from(row).forEach((ch, xx) => {
        const k = s.legend[ch];
        if (k) put(x + xx, y + yy, k);
      }),
    );
  };
  /** 小さな「？」（3×5）。 */
  const question = (x: number, y: number) => {
    ['111', '001', '010', '000', '010'].forEach((row, yy) => Array.from(row).forEach((b, xx) => b === '1' && put(x + xx, y + yy, 'white')));
  };
  /** 小さな「！」（1×5）。 */
  const bang = (x: number, y: number) => {
    rect(x, y, 1, 3, 'yellow');
    put(x, y + 4, 'yellow');
  };

  /** 3×5 の数字（枠の番号の札に使う）。 */
  const DIGITS = [
    '111101101101111',
    '010110010010111',
    '111001111100111',
    '111001111001111',
    '101101111001001',
    '111100111001111',
    '111100111101111',
    '111001010010010',
    '111101111101111',
    '111101111001111',
  ];
  /**
   * 枠の番号の札（D175）: カモの背中に、枠の色の小さな札と番号。団子になっても、色だけに頼らず番号で見分けられる（赤緑の色覚でも 3赤と6緑を取りちがえない）。
   */
  const lanePlate = (lane: number, at: number, y: number, isMine = false) => {
    const s = String(lane);
    const w = s.length * 4 + 1;
    // 自分のカモの札は、しっぽの後ろに（背中に置くと、いちばん見たいカモの体が隠れた。D460）
    const x = isMine ? at - w - 1 : at;
    const col = LANE_COLOR[lane - 1] ?? 'stone';
    if (isMine) rect(x - 2, y - 2, w + 4, 11, 'yellow'); // 自分のカモの札は、順位の帯と同じ黄色の枠（D460）
    rect(x - 1, y - 1, w + 2, 9, 'ink');
    rect(x, y, w, 7, col);
    Array.from(s).forEach((ch, k) => {
      const d = DIGITS[Number(ch)]!;
      for (let b = 0; b < 15; b++) if (d[b] === '1') put(x + 1 + k * 4 + (b % 3), y + 1 + Math.floor(b / 3), laneInk(lane));
    });
  };
  /** 小さな絵を「1」の画素だけ置く。 */
  const bits = (rows: string[], x: number, y: number, k: string) =>
    rows.forEach((row, yy) => Array.from(row).forEach((b, xx) => b === '1' && put(x + xx, y + yy, k)));
  /** 火（負けずぎらいに火がついた）。2コマでゆらぐ。 */
  const flame = (x: number, y: number, t: number) => {
    const f = Math.floor(t / 2) % 2;
    bits(f ? ['010', '011', '111', '111'] : ['100', '110', '111', '111'], x, y, 'red');
    bits(['000', '000', '010', '010'], x, y, 'orange');
    put(x + 1, y + 3, 'yellow');
  };
  /** 汗のしずく（寂しがり・こわがり）。 */
  const sweat = (x: number, y: number, t: number) => {
    const dy = Math.floor(t / 3) % 3;
    bits(['01', '11', '11'], x, y + dy, 'sky');
    put(x, y + dy + 1, 'white');
  };
  /** 音符（お調子者・目立ちたがりがノッている）。 */
  const note = (x: number, y: number, t: number) => {
    const dy = Math.floor(t / 4) % 2;
    bits(['0011', '0101', '0100', '0100', '1100', '1100'], x, y - dy, 'yellow');
  };

  /** 文字の格子を、凡例の色で置く（. は置かない）。 */
  const pix = (rows: readonly string[], x: number, y: number, legend: Record<string, string>) =>
    rows.forEach((row, yy) =>
      Array.from(row).forEach((ch, xx) => {
        const k = legend[ch];
        if (k) put(x + xx, y + yy, k);
      }),
    );
  /** 吹き出しの中の絵（5×5。D198）。 */
  const HAP_ICON: Partial<Record<EffectKind, { rows: string[]; color: string }>> = {
    trip: { rows: ['10101', '01110', '11111', '01110', '10101'], color: 'orange' },
    pan: { rows: ['01110', '11111', '10101', '11111', '00000'], color: 'wood' },
    maigo: { rows: ['01110', '10001', '00110', '00000', '00100'], color: 'sea' },
    slip: { rows: ['00100', '00100', '00100', '00000', '00100'], color: 'red' },
    gust: { rows: ['11110', '00001', '01101', '00001', '11110'], color: 'sea' },
    zzz: { rows: ['11111', '00010', '00100', '01000', '11111'], color: 'sea' },
    fire: { rows: ['00100', '01110', '01110', '11111', '01110'], color: 'red' },
  };
  /** ハプニングの吹き出し（白い四角としっぽ、中に絵）。x, y は吹き出しの左上。 */
  const bubble = (kind: EffectKind, x: number, y: number) => {
    const icon = HAP_ICON[kind];
    if (!icon) return;
    rect(x, y, 9, 9, 'ink');
    rect(x + 1, y + 1, 7, 7, 'white');
    put(x + 2, y + 9, 'ink');
    put(x + 3, y + 9, 'ink');
    put(x + 2, y + 10, 'ink');
    put(x + 3, y + 8, 'white');
    bits(icon.rows, x + 2, y + 2, icon.color);
  };
  /** 石（10×7）と流木（14×5）。見落とさない大きさ（カモは16ドット）。 */
  const ROCK = ['...kkkk...', '..kwwssk..', '.kwsssssk.', 'kssssssssk', 'ksssssssbk', 'kssssssbbk', '.kkkkkkkk.'];
  const LOG = ['.kkkkkkkkkkkk.', 'kwwbwwwwwbwwwk', 'kwwwwbwwwwwbwk', 'kbbbbbbbbbbbbk', '.kkkkkkkkkkkk.'];
  /** コースの障害物（カモより先に描く。カモが上を飛びこえる）。 */
  const drawObstacles = (t: number) => {
    for (const ob of o.result.obstacles ?? []) {
      const x = Math.round(START_X + ob.pos * PX - cam) - 4;
      if (x < -14 || x > W + 2) continue;
      const y = latY(ob.lat);
      if (ob.kind === 'ishi') pix(ROCK, x - 1, y + 8, { k: 'ink', s: 'stone', w: 'white', b: 'dusk' });
      else {
        const bob = Math.floor(t / 6) % 2;
        pix(LOG, x - 3, y + 11 + bob, { k: 'ink', w: 'wood', b: 'bark' });
        put(x - 5 + bob, y + 14, 'white');
        put(x + 12 - bob, y + 14, 'white');
      }
    }
  };
  /** 転んだときの土ぼこり・しぶきを、一度だけ出す。 */
  const burst = new Set<string>();

  /** 景色（1列ずつ）。区間の種類で描き分ける。 */
  const column = (sx: number, wx: number, kind: Section, t: number) => {
    if (kind === 'run') {
      // 陸: 空・遠くの丘・観客・柵・土の走路
      rect(sx, 0, 1, 16, skyBody);
      const hill = 5 + Math.round(3 * Math.sin((cam * 0.3 + sx) / 11) + 2 * Math.sin((cam * 0.3 + sx) / 4.3));
      rect(sx, 16 - hill, 1, hill, 'moss');
      const cx = Math.floor(wx / 3);
      if (hash2(cx, 5) > 0.35 && wx % 3 !== 2) {
        const hop = hash2(cx, 6) > 0.8 && Math.floor(t / 4 + cx) % 2 === 0 ? 1 : 0;
        put(sx, LANE_TOP - 7 - hop, ['rose', 'cream', 'yellow', 'white', 'orange', 'stone'][Math.floor(hash2(cx, 7) * 6)]!);
        put(sx, LANE_TOP - 6 - hop, rain ? 'sea' : ['red', 'sea', 'moss', 'night', 'orange'][Math.floor(hash2(cx, 8) * 5)]!);
      }
      if (wx % 8 === 0) rect(sx, LANE_TOP - 4, 1, 4, 'bark');
      put(sx, LANE_TOP - 3, 'bark');
      rect(sx, LANE_TOP, 1, H - LANE_TOP, rain ? 'bark' : 'wood');
      for (let y = LANE_TOP + 1; y < H; y += 3) if (hash2(wx, y) > 0.93) put(sx, y, rain ? 'sea' : 'bark');
      // コースの状態（D161）: ぬかるんだ陸に水たまり（重は多く、やや重は少し）
      if (o.going && o.going !== 'ryo') {
        const th = o.going === 'omo' ? 0.82 : 0.92;
        for (let y = LANE_TOP + 2; y < H - 1; y += 5) if (hash2(Math.floor(wx / 4), y) > th) put(sx, y, (wx + y) % 3 ? 'sea' : 'sky');
      }
    } else if (kind === 'swim') {
      // 水: 空・葦・池・コースロープの浮き・蓮の葉
      rect(sx, 0, 1, 16, skyBody);
      const reed = hash2(Math.floor(cam * 0.6 + sx), 2);
      if (reed > 0.55) rect(sx, 16 - Math.floor(3 + reed * 8), 1, Math.floor(3 + reed * 8), reed > 0.8 ? 'leaf' : 'moss');
      rect(sx, LANE_TOP, 1, H - LANE_TOP, 'sea');
      for (let y = LANE_TOP + 2; y < H; y += 2) if ((wx + y * 5 + Math.floor(t * 3)) % (rain ? 17 : 23) === 0) put(sx, y, 'sky');
      // 草の飾りは、レーンがふつうの高さのときだけ（細いと下のレーンにはみ出す）
      for (let k = 0; k < (LANE_H >= LANE_H_BASE ? laneCount : 0); k++) {
        if (hash2(Math.floor(wx / 9), 20 + k) > 0.9) {
          const off = wx % 9;
          if (off < 5) put(sx, LANE_TOP + k * LANE_H + 13 + (off === 0 || off === 4 ? 1 : 0), off === 2 ? 'moss' : 'leaf');
          if (off > 0 && off < 4) put(sx, LANE_TOP + k * LANE_H + 14, 'leaf');
        }
      }
    } else {
      // 空: 上は濃い空（レーンの区切りの線は引かない。D194）
      rect(sx, 0, 1, H, skyBody);
      rect(sx, 0, 1, 6, skyTop);
    }
  };

  const drawWorld = (t: number) => {
    for (let sx = 0; sx < W; sx++) {
      const wx = Math.round(cam) + sx;
      const p = (wx - START_X) / PX;
      const kind = kindAt(course, Math.max(0, Math.min(RACE_LEN - 0.01, p)));
      column(sx, wx, kind, t);
      // 区間の境目（岸・水面）
      for (const b of bounds.slice(0, -1)) {
        if (Math.abs(p - b) * PX < BANK_DOTS) for (let y = LANE_TOP; y < H; y += 1) put(sx, y, (y >> 1) % 2 ? 'cream' : 'white');
      }
      if (Math.abs(wx - START_X) < 1) rect(sx, LANE_TOP, 1, H - LANE_TOP, 'white');
      // ゴール（市松模様）
      if (wx >= FINISH_X && wx < FINISH_X + 3) {
        for (let y = LANE_TOP; y < H; y += 2) put(sx, y + ((wx - FINISH_X) % 2 ? 1 : 0), 'ink');
        for (let y = LANE_TOP; y < H; y += 2) put(sx, y + ((wx - FINISH_X) % 2 ? 0 : 1), 'white');
      }
      if (wx === FINISH_X + 1) rect(sx, 0, 1, LANE_TOP, 'ink');
    }
    // 空の区間の雲（地面より遅く流す＝奥にあるように見せる）
    const kumo = SPRITES.kumo;
    if (kumo) {
      for (let c = 0; c < 40; c++) {
        const wx = START_X + c * 31 + Math.floor(hash2(c, 9) * 20);
        const sx = Math.round(wx - cam * (wind ? 0.55 : 0.7) - t * (wind ? 0.8 : 0));
        if (sx < -20 || sx > W) continue;
        const under = (Math.round(cam) + sx + 8 - START_X) / PX;
        if (under < 0 || under > RACE_LEN || kindAt(course, under) !== 'fly') continue;
        drawSprite(kumo, sx, LANE_TOP + Math.floor(hash2(c, 3) * (H - LANE_TOP - 8)));
      }
    }
    // 晴れの太陽
    if (o.weather === 'hare' && SPRITES.taiyou) drawSprite(SPRITES.taiyou, W - 16, 2);
    // ゴールの旗
    const fx = FINISH_X + 1 - Math.round(cam);
    if (fx > -6 && fx < W) {
      rect(fx + 1, 1, 5, 4, 'red');
      rect(fx + 1, 3, 5, 1, 'white');
    }
  };

  /** 雨粒・風の木の葉（画面の前に重ねる）。 */
  const drawWeather = (t: number) => {
    if (rain) {
      for (let k = 0; k < Math.round((RAIN * H) / VIEW_H); k++) {
        const x = Math.floor(hash2(k, 40) * W + t * 5 - cam * 0.2) % W;
        const y = Math.floor(hash2(k, 41) * H + t * 14) % H;
        const xx = (x + W) % W;
        // 雨は斜めの3ドットの筋（白い点だと雪に見えた。D260。レビューの「雨が雪に見える」）
        put(xx, y, 'sky');
        put(xx - 1, y - 1, 'sky');
        put(xx - 1, y - 2, 'sea');
      }
    }
    if (wind) {
      for (let k = 0; k < Math.round((LEAVES * H) / VIEW_H); k++) {
        const x = ((Math.floor(hash2(k, 50) * W * 2 - t * 6) % W) + W) % W;
        const y = Math.floor(hash2(k, 51) * H + Math.sin(t / 3 + k) * 3);
        put(x, y, k % 2 ? 'leaf' : 'orange');
        put(x + 1, y, k % 2 ? 'moss' : 'yellow');
      }
    }
  };

  /** 速さの線: カモの後ろの地面を、景色より速く流れる横の線。ゴールに近いほど多く、長い。 */
  const drawStreaks = (leaderP: number) => {
    const near = Math.max(0, Math.min(1, leaderP / RACE_LEN));
    const span = W + STREAK.len * 2;
    for (let k = 0; k < Math.round(STREAK.few + (STREAK.many - STREAK.few) * near * near); k++) {
      const x = ((Math.floor(hash2(k, 60) * span * 3 - cam * STREAK.flow) % span) + span) % span;
      const y = LANE_TOP + 3 + Math.floor(hash2(k, Math.floor((hash2(k, 60) * span * 3 - cam * STREAK.flow) / span)) * (H - LANE_TOP - 4));
      const dots = Math.round(STREAK.len * (0.4 + 0.6 * near) * (0.6 + 0.4 * hash2(k, 62)));
      const sx = x - STREAK.len;
      const under = kindAt(course, Math.max(0, Math.min(RACE_LEN - 0.01, (Math.round(cam) + sx - START_X) / PX)));
      rect(sx, y, dots, 1, under === 'run' ? 'cream' : 'white');
    }
  };

  const drawDucks = (t: number) => {
    const ps = o.field.map((_, i) => posAt(i, t));
    const ls = o.field.map((_, i) => latAt(i, t));
    /** 自分のカモの▶は、ほかのカモに隠れないよう、全部のカモを描いたあとに描く（D175）。 */
    let mine: { x: number; y: number } | null = null;
    const drawOrder = [...ls.keys()].sort((a, b) => ls[a]! - ls[b]!);
    // 同じところにいるカモは、あとから描くほうを少し下へずらす（D237。絵だけ。結果は変えない）
    const nudge = overlapNudge(
      ps.map((p, i) => ({ x: Math.round(START_X + p * PX - cam), y: latY(ls[i]!) })),
      drawOrder,
    );
    for (const i of drawOrder) {
      const e = o.field[i]!;
      const p = ps[i]!;
      const x = Math.round(START_X + p * PX - cam) - 14;
      let y = latY(ls[i]!) - 1 + nudge[i]!;
      const sec = kindAt(course, Math.min(RACE_LEN - 0.01, p));
      const halted = t > finish[i]! && sec !== 'fly' && rest(i, t).halted;
      const beat = Math.floor(t * step * (halted ? STROLL_BEAT : BEAT[sec]) + i) % 2;
      const glad = i === champion && t > finish[i]! && (meIdx === -1 || i === meIdx); // 勝ったら跳ねて喜ぶ（D459）
      const mood = moodAt(moments, i, { me: meIdx, tick: t });
      const frame = (glad && halted && sec === 'run' ? 'joy' : (poseOf(mood) ?? `${sec}${beat + 1}`)) as Frame;
      if (glad) y -= gladHop(t - finish[i]!);
      y -= hopOf(mood);
      if (sec === 'swim') y += 2;
      if (sec === 'fly') y += beat ? -1 : 0;
      // 突風・スリップは少し揺らす
      const shake = effects.some((ef) => ef.i === i && (ef.kind === 'gust' || ef.kind === 'slip') && t >= ef.from && t <= ef.to)
        ? (Math.floor(t * 6) % 2) - 0.5
        : 0;
      // 障害物（D198）: 飛びこえるときは小さく跳ね、転んだら横だおし → しょんぼり起きあがる
      const hopEf = effects.find((ef) => ef.i === i && ef.kind === 'hop' && t >= ef.from && t <= ef.to);
      if (hopEf) y -= Math.round(Math.sin((Math.PI * (t - hopEf.from)) / (hopEf.to - hopEf.from)) * 6);
      const tripEf = effects.find((ef) => ef.i === i && ef.kind === 'trip' && t >= ef.from && t <= ef.to);
      const dx = x + Math.round(shake * 2);
      const down = !!tripEf && (t - tripEf.from) / (tripEf.to - tripEf.from) < 0.6;
      if (down) {
        // 前のめりに倒れる（90度ちょうどなので、ドットはくずれない）
        ctx.save();
        ctx.translate(dx + 16, y + 2);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(duckCanvas(e.look, e.lane, frame, C), 0, 0);
        ctx.restore();
      } else {
        if (i === meIdx && t >= awakeFrom) drawAura(ctx, C, { look: e.look, lane: e.lane, frame, x: dx, y }, t, true);
        ctx.drawImage(duckCanvas(e.look, e.lane, tripEf ? 'sad' : frame, C), dx, y);
      }
      if (!down && mood) drawMood(rect, { x: dx, y }, mood);
      if (!down) lanePlate(e.lane, dx + 1, y + 2, e.isPlayer === true);
      if (i === meIdx && !down && isPanting(mood, p / RACE_LEN))
        drawTired(
          (a, b, color) => {
            put(dx + a, y + b, color);
          },
          TIRED_AT,
          o.tired ?? 0,
          t / TICKS_PER_SEC,
        );
      if (tripEf) {
        // 頭の上をまわる星
        for (let k = 0; k < 3; k++) {
          const ang = t * 0.7 + k * 2.1;
          const sx = dx + 8 + Math.round(Math.cos(ang) * 6);
          const sy = y + (down ? 4 : -1) + Math.round(Math.sin(ang) * 2);
          put(sx, sy, 'yellow');
          put(sx - 1, sy, 'orange');
          put(sx + 1, sy, 'orange');
          put(sx, sy - 1, 'orange');
          put(sx, sy + 1, 'orange');
        }
        const key = `${i}:${tripEf.from}`;
        if (!burst.has(key)) {
          burst.add(key);
          const wet = sec === 'swim';
          for (let k = 0; k < 10; k++)
            particles.push({
              x: dx + 12 + cam,
              y: y + 13,
              vx: (hash2(i * 5 + k, 70) - 0.5) * 2,
              vy: -0.5 - hash2(k, i + 70) * 1.5,
              life: 14 + k,
              color: wet ? (k % 2 ? 'white' : 'sky') : k % 2 ? 'stone' : 'cream',
            });
        }
      }
      // ハプニングの吹き出し（はじめの1秒ほど。何がおきたかを絵で。汗と音符は、いつもの小さな絵だけ）
      for (const ef of effects) {
        if (ef.i !== i || !HAP_ICON[ef.kind] || t < ef.from || t > Math.min(ef.to, ef.from + 18)) continue;
        bubble(ef.kind, dx + 15, y - 11);
        break;
      }
      if (e.isPlayer) mine = { x, y };
      // 区間の境目の水しぶき・羽・土ぼこり
      bounds.slice(0, -1).forEach((b, s) => {
        if (crossed[i]![s] || p < b) return;
        crossed[i]![s] = true;
        const next = course.segments[s + 1]!.kind;
        const colors = next === 'swim' ? ['white', 'sky', 'white'] : next === 'fly' ? ['white', 'cream'] : ['stone', 'wood'];
        for (let k = 0; k < (next === 'swim' ? 10 : 7); k++) {
          particles.push({
            x: x + 10 + cam,
            y: y + 12,
            vx: (hash2(i * 7 + k, s) - 0.6) * 1.6,
            vy: -0.6 - hash2(k, i) * 1.4,
            life: 18 + k,
            color: colors[k % colors.length]!,
          });
        }
      });
      if (sec === 'run' && p > 1 && clock % 4 === i % 4)
        particles.push({ x: x + 2 + cam, y: y + 14, vx: -0.4, vy: -0.15, life: 10, color: rain ? 'sea' : 'stone' });
      // くせ・天気の演出
      for (const ef of effects) {
        if (ef.i !== i || t < ef.from || t > ef.to) continue;
        if (ef.kind === 'zzz' && SPRITES.zzz) drawSprite(SPRITES.zzz, x + 12, y - 4 - (Math.floor(t * 2) % 2));
        if (ef.kind === 'pan') {
          // 水に浮いたパンくず（4つ。ゆらゆら）
          for (let k = 0; k < 4; k++) {
            const px2 = x + 16 + k * 3;
            const py2 = y + 11 + ((Math.floor(t / 4) + k) % 2);
            rect(px2, py2, 2, 2, 'cream');
            put(px2 + 1, py2 + 1, 'wood');
          }
        }
        if (ef.kind === 'maigo') question(x + 6 + (Math.floor(t * 3) % 3) - 1, y + 1);
        if (ef.kind === 'slip' || ef.kind === 'gust') bang(x + 8, y - 2);
        if (ef.kind === 'fire') flame(x + 2, y + 9, t);
        if (ef.kind === 'sweat') sweat(x + 14, y - 1, t);
        if (ef.kind === 'note') note(x + 12, y - 5, t);
      }
    }
    const me = mine;
    lastMine = me;
    if (me) drawMark(rect, me, t);
    // 画面の左に外れたカモは、枠の色の矢印で知らせる（自分のカモは点滅）
    for (let i = 0; i < n; i++) {
      const x = Math.round(START_X + ps[i]! * PX - cam) - 14;
      if (x > -12) continue;
      const e = o.field[i]!;
      const y = latY(ls[i]!) + 4;
      for (let k = 0; k < 4; k++) rect(1 + k, y + 3 - k, 1, k * 2 + 1, LANE_COLOR[e.lane - 1]!);
      lanePlate(e.lane, 8, y);
      rect(0, y - 1, 6, 1, 'ink');
      rect(0, y + 7, 6, 1, 'ink');
      if (e.isPlayer && Math.floor(t * 2) % 2 === 0) rect(6, y + 1, 1, 5, 'yellow');
    }
    return ps;
  };

  const drawParticles = () => {
    for (let k = particles.length - 1; k >= 0; k--) {
      const q = particles[k]!;
      q.x += q.vx;
      q.y += q.vy;
      q.vy += 0.12;
      q.life--;
      if (q.life <= 0) {
        particles.splice(k, 1);
        continue;
      }
      put(Math.round(q.x - cam), Math.round(q.y), q.color);
    }
  };

  /** 寄った絵の映し方（引きの絵なら null。D424）: 中継のカメラの寄りか、ゴール前の寄り goalZoom（見ている点）。 */
  const shotView = (ps: readonly number[], goalZoom: { x: number; y: number } | null): CloseUp | null => {
    const at = (i: number) => ({ x: START_X + ps[i]! * PX - cam - BODY.back, y: latY(latAt(i, tick)) + BODY.down });
    // 勝ったカモに寄るのは、まだ絵の中にいるときだけ（先に行ってしまっていたら、引きの絵のまま。急に別の場所を映さない）
    const inView = at(champion).x + BODY.half <= W;
    if (goalZoom || tight) camera?.closeFinish();
    if (goalShown) camera?.goal(champion, cameraMs, inView);
    const shot = camera?.look(cameraMs) ?? null;
    winnerX = shot?.kind === 'winner' ? (winnerX ?? at(champion).x) : null;
    // 1着がゴールしたら、引きの絵のあいだも「1着」の札を出しておく
    const tag: Shot | null = goalShown ? { i: champion, kind: 'winner' } : shot;
    const key = tag ? `${String(tag.i)}:${tag.kind}` : '';
    if (key !== lastTag) {
      lastTag = key;
      o.onShot?.(tag);
    }
    const focus = shot ? at(shot.i) : goalZoom;
    return focus && closeUp(focus, W, H, dot);
  };

  const frame = (now: number) => {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    if (now >= pausedUntil) {
      cameraMs += dt * 1000 * (o.hurry?.() ?? 1);
      const leaderP = Math.max(...o.field.map((_, i) => posAt(i, tick)));
      // ゴール前はスロー
      const slow = leaderP > RACE_LEN - goalSlowM(RACE_LEN) && tick < firstFinish + 0.5 ? 0.45 : 1;
      // 自分のカモにハプニングがおきたら、はじめの少しのあいだスロー（見のがさないように。D198）
      const hapSlow = meIdx !== -1 && effects.some((ef) => ef.i === meIdx && HAP_SLOW.has(ef.kind) && tick >= ef.from && tick < ef.from + 8) ? 0.5 : 1;
      tick += dt * TICKS_PER_SEC * (o.speed?.() ?? 1) * slow * hapSlow * (tick >= awakeFrom && tick < awakeFrom + AWAKE_SLOW.ticks ? AWAKE_SLOW.rate : 1);
      if (awakeSince === null && tick >= awakeFrom) {
        awakeSince = now;
        tick = awakeFrom;
        pausedUntil = now + AWAKE_STOP_MS;
        o.onAwake?.();
      }
      if (pause > 0 && !photoShown && tick >= firstFinish) {
        photoShown = true;
        tick = firstFinish;
        pausedUntil = now + pause;
        o.onPhoto?.(pair);
      }
      if (!goalShown && tick >= firstFinish && now >= pausedUntil) {
        goalShown = true;
        // 写真の札は、着順が出るのと同じコマで消す（札が残ったまま、帯に「1着」と出ていた。D460）
        if (photoShown) o.onPhoto?.(null);
        o.onGoal?.();
      }
    }
    const ps = o.field.map((_, i) => posAt(i, tick));
    const leaderP = Math.max(...ps);
    // ふだんは先頭を右寄りに映す。自分のカモが後ろで見えなくなりそうなら、自分のカモが左はしに残るまで下がる（差しで控えているときも見える。D100）
    let want = START_X + leaderP * PX - Math.round(W * 0.66);
    if (meIdx !== -1) want = Math.min(want, START_X + ps[meIdx]! * PX - Math.round(W * 0.24));
    const target = Math.max(camMin, Math.min(FINISH_X + (tick > firstFinish ? afterGoal(W) : 60) - W, want));
    // 勝ったカモに寄っているあいだは、画面の同じ場所に置いたまま追う（だれもいない走路を映さない。D419）
    if (winnerX === null) cam += (target - cam) * 0.2;
    else cam = START_X + ps[champion]! * PX - BODY.back - winnerX;
    // ゴール前に寄る。ゴールのあと少しして引きの絵に戻す。
    // 自分のカモが3着以内で競っているときだけ寄る。後ろにいるときは引きのまま（自分のカモが見えるように）。見物のレースは先頭に寄る
    const byPos = [...ps.keys()].sort((a, b) => ps[b]! - ps[a]!);
    const myRank = byPos.indexOf(meIdx);
    const stretch = leaderP > RACE_LEN * 0.92 && tick < firstFinish + 5 && (meIdx === -1 || myRank <= 2);
    if (stretch) {
      const sx = (i: number) => START_X + Math.min(ps[i]!, RACE_LEN + 4) * PX - cam - BODY.back;
      const sy = (i: number) => latY(latAt(i, tick)) + BODY.down;
      // 先頭と横に近いカモ（ゴールを争っているカモ）の全員が枠に入るときだけ寄る（D232。持ち主の「内と外で大きく分かれたときが、わかりにくい」）。
      // 入らない（内と外に分かれた）・争う相手がいない・自分のカモが争いの外のときは、寄らない（引きの絵のまま、全員が見える）
      const main = meIdx === -1 ? byPos[0]! : meIdx;
      const pts = ps.map((_, i) => ({ x: sx(i), y: sy(i) }));
      const box = zoomOff ? null : goalZoomBox(pts, byPos, main, W / 2 - ZOOM_MARGIN_X, H / 2 - ZOOM_MARGIN_Y);
      // 一度寄ってから離れたら、そのレースはもう寄らない（枠のふちで、寄ったり離れたりをくり返さないように）
      if (!box && zoom) zoomOff = true;
      if (box) {
        const middle = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
        // 寄ったら、集団に合わせてなめらかに動かす（はじめはすぐその位置）
        zoom = zoom ? { x: zoom.x + (middle.x - zoom.x) * ZOOM_EASE, y: zoom.y + (middle.y - zoom.y) * ZOOM_EASE } : middle;
      } else zoom = null;
    } else zoom = null;
    let view = shotView(ps, zoom);
    clock++;
    drawWorld(tick);
    drawObstacles(tick);
    if (tick > 0 && tick < firstFinish) drawStreaks(leaderP);
    drawDucks(tick);
    if (!confetti && goalShown) {
      confetti = true;
      particles.push(...goalConfetti(champion === meIdx ? { left: cam, width: W, height: H } : { x: FINISH_X, y: latY(latAt(champion, tick)) }));
    }
    drawParticles();
    drawWeather(tick);
    // 覚醒で時間が止まっているあいだは、自分のカモに寄った絵（2倍で切り取るので、左上の4分の1に描く）
    if (awakeSince !== null && now < awakeSince + AWAKE_STOP_MS) {
      const { look, lane } = o.field[meIdx]!;
      const close = { x: Math.floor(W / 4) - 11, y: Math.floor(H / 4) - 15 };
      drawAwakening(ctx, C, [W, H], { look, lane, frame: 'run1', ...close }, (now - awakeSince) / AWAKE_STOP_MS, still);
      view = { dot: dot * AWAKE_ZOOM, left: 0, top: 0 };
      lastMine = close;
    }
    // カメラの大きさで映す（1ドットは、いつも整数の画素）
    const { dot: size, left, top } = view ?? { dot, left: 0, top: 0 };
    out.drawImage(buf, left, top, W * size, H * size);
    // 自分のカモが映っている場所（引きの絵のドットで数えたもの）を canvas に書く（D341。ロング動画の道具が、自分のカモを追って切り出す。変わったときだけ書く）
    const seen = lastMine && { x: (lastMine.x * size + left) / dot, y: (lastMine.y * size + top) / dot };
    const mineAt = seen ? `${Math.round(seen.x)},${Math.round(seen.y)}` : '';
    if (o.canvas.dataset.mine !== mineAt) o.canvas.dataset.mine = mineAt;
    const order = [...ps.keys()].sort((a, b) => {
      const fa = finish[a]! <= tick ? finish[a]! : Infinity;
      const fb = finish[b]! <= tick ? finish[b]! : Infinity;
      if (fa !== fb) return fa - fb;
      return ps[b]! - ps[a]!;
    });
    // 順位の欄は、順位が変わったときだけ書き直す（毎フレーム作り直すとスマホで重い）
    const mineDone = goalShown && meIdx !== -1 && finish[meIdx]! <= tick;
    const key = `${order.join(',')}${mineDone ? '!' : ''}`;
    if (key !== lastOrder) {
      lastOrder = key;
      o.onOrder?.(order, leaderP, mineDone);
    }
    o.onLeader?.(leaderP);
    // 先頭が画面の右に外れたら知らせる（D237。持ち主の「大差がついているときって、先頭が見えない」。カメラは自分のカモを映すまま）
    // ゴールのあとは出さない（D248。ゴールの線が見えているのに「先」と出ていた）
    const ahead = view || tick >= firstFinish ? null : leaderAhead(ps, meIdx, (m) => START_X + m * PX - cam, W);
    const aheadKey = ahead ? `${ahead.lead}:${ahead.meters}` : '';
    if (aheadKey !== lastAhead) {
      lastAhead = aheadKey;
      o.onAhead?.(ahead);
    }
    // 進める添字は、呼び出しの引数に書かない（onEvent がないと、?. で引数ごと飛ばされて添字が進まず、止まらなくなる。D335 のレースの見本で起きた）
    while (evIdx < events.length && events[evIdx]!.tick <= tick) {
      const ev = events[evIdx++]!;
      if (ev.i === meIdx && ev.tick > 0 && ev.hap !== undefined) camera?.mishap(cameraMs, leaderP / RACE_LEN);
      o.onEvent?.(ev);
    }
    if (!ended && tick >= overTick) {
      ended = true;
      o.onEnd?.();
    }
    if (!ended || tick < Math.max(...finish) + 30) raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return {
    stop: () => {
      cancelAnimationFrame(raf);
    },
  };
}
