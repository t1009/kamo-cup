/**
 * カモのレースを canvas で再生する（中継の絵）。192×112 ドットに描き、表示は整数倍に拡大する。
 * - コースの区間（陸・水・空）の並びと長さに合わせて景色を変える。境目には岸・水しぶき・羽。
 * - 天気: 晴れは太陽、雨は雨粒と暗い空、風は飛ぶ木の葉。
 * - 先頭を追うカメラ、画面の外のカモの矢印、自分のカモの▼、くせと天気のハプニングの絵、ゴール前のスロー、写真判定、紙吹雪。
 * - カーブ（D129）: レーンが内（上）へ寄り、カモも内へ寄って団子になる。手前に矢印の看板。カメラは少し遅れて、カーブの先をのぞきこむ。
 * - ゴール前は、先頭の集団に2倍でカットイン（ドット絵なので、拡大は整数倍の切りかえ）。ゴールのあとは引きの絵に戻す。
 */
import type { Course, Entrant, RaceEvent, RaceResult, Section, Weather } from '../../core/duckrace.ts';
import { RACE_LEN, TICKS_PER_SEC, boundaries, curveAt, kindAt, type Going } from '../../core/duckrace.ts';
import { SPRITES } from '../../generated/art.ts';
import { LANE_COLOR, duckCanvas, type Frame } from './look.ts';

/** 既定の横幅（ドット）。画面が狭いときは width で変える（どのスマホでも2倍以上で映すため）。 */
export const VIEW_W = 192;
export const VIEW_H = 112;
const LANE_TOP = 16;
/** 6羽までのレーンの高さ（6羽をこえたら細くする）。 */
const LANE_H_BASE = 16;
/** 距離1あたりのドット数。 */
const PX = 4;
const START_X = 40;
const FINISH_X = START_X + RACE_LEN * PX;

/** 粒（水しぶき・羽・土ぼこり・紙吹雪）。x は世界の座標。 */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface PlayOptions {
  canvas: HTMLCanvasElement;
  field: readonly Entrant[];
  /** レースの結果。サーバーから読んだ古い記録には横の位置（lat）がないことがあるので、ない場合も受ける。 */
  result: Omit<RaceResult, 'lat'> & { lat?: RaceResult['lat'] };
  course: Course;
  weather: Weather;
  colors: Record<string, string>;
  /** 絵の横幅（ドット）。省略すると VIEW_W。 */
  width?: number;
  /** 再生の速さ（1 = 実時間）。 */
  speed?: () => number;
  onOrder?: (order: number[], leaderPos: number) => void;
  /** 先頭の位置（毎フレーム。進み具合の目印用）。 */
  onLeader?: (leaderPos: number) => void;
  /** 全員の位置（m）と横の位置（0 がラチ沿い〜1 がいちばん外）。出走表の順。毎フレーム。コース図の点用（D155・D156）。 */
  onPositions?: (ps: readonly number[], lats: readonly number[]) => void;
  /** コースの状態（D161。やや重・重なら、陸に水たまり）。 */
  going?: Going;
  onEvent?: (e: RaceEvent) => void;
  onPhoto?: (on: boolean) => void;
  onEnd?: () => void;
}

/** 決まった並びで散らす（毎回同じ景色にする）。 */
function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 再生を始める。止めるには返り値の stop()。 */
export function playRace(o: PlayOptions): { stop: () => void } {
  const out = o.canvas.getContext('2d')!;
  const W = o.width ?? VIEW_W;
  o.canvas.width = W;
  o.canvas.height = VIEW_H;
  out.imageSmoothingEnabled = false;
  // 絵はいったん裏の画用紙に描き、カメラ（ゴール前の2倍のカットイン）で切り取って映す
  const buf = document.createElement('canvas');
  buf.width = W;
  buf.height = VIEW_H;
  const ctx = buf.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const C = o.colors;
  const { track, finish, events, effects } = o.result;
  const course = o.course;
  const bounds = boundaries(course);
  const n = o.field.length;
  // 6羽をこえるとき（毎晩21時の KAMO CUP は10羽まで。D125）は、レーンを細くして同じ高さに収める（少し重なって、団子で走る絵になる）
  const laneCount = Math.max(6, ...o.field.map((e) => e.lane));
  // いちばん外のレーンのカモ（16ドット。水の区間では2ドット下がる）が、下で切れない高さにする（8羽で足が切れていた。D136）
  const LANE_H = laneCount <= 6 ? LANE_H_BASE : Math.min(Math.floor((VIEW_H - LANE_TOP) / laneCount), Math.floor((VIEW_H - LANE_TOP - 17) / (laneCount - 1)));
  /** カーブでレーンが内へ寄る割合（いちばん強いところで、レーンの幅がこれだけ縮む）。 */
  const SQUEEZE = 0.22;
  /** そのレーン（1から。laneCount+1 は外のふち）の上のふちの高さ。カーブでは内（上）へ寄る。p はスタートからの距離。 */
  const laneY = (lane: number, p: number): number =>
    LANE_TOP + Math.round((lane - 1) * LANE_H * (1 - SQUEEZE * curveAt(course, Math.max(0, Math.min(RACE_LEN, p)))));
  /** 画面の列から、スタートからの距離。 */
  const pOf = (wx: number): number => (wx - START_X) / PX;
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
  /** 横の位置（小数）の、レーンの上のふちの高さ（カーブでは内へ寄る）。 */
  const latY = (l: number, p: number): number => LANE_TOP + Math.round(l * LANE_H * (1 - SQUEEZE * curveAt(course, Math.max(0, Math.min(RACE_LEN, p)))));
  const firstFinish = Math.min(...finish);
  const sorted = [...finish].sort((a, b) => a - b);
  const photo = sorted[1]! - sorted[0]! < 0.6;
  const particles: Particle[] = [];
  const crossed = o.field.map(() => bounds.map(() => false));
  const rain = o.weather === 'ame';
  const wind = o.weather === 'kaze';
  // 雨の日は空を暗く（色の入れ替えだけ。新しい色は使わない）
  const skyTop = rain ? 'dusk' : 'sea';
  const skyBody = rain ? 'stone' : 'sky';
  let tick = 0;
  let cam = 0;
  /** ゴール前の2倍のカットイン（その位置。null は引きの絵）。 */
  let zoom: { x: number; y: number } | null = null;
  const meIdx = o.field.findIndex((e) => e.isPlayer);
  // ハンデ戦（D154）: 後ろからスタートするカモがいれば、スタートの線より後ろも映せるようにし、はじめは全員が見えるところから
  const camMin = Math.min(0, START_X + Math.min(0, ...o.field.map((e) => -(e.back ?? 0))) * PX - 16);
  cam = camMin;
  let evIdx = 0;
  let last = performance.now();
  let raf = 0;
  let pausedUntil = 0;
  let photoShown = false;
  let ended = false;
  let clock = 0;
  let confetti = false;
  let photoTimer = 0;
  let lastOrder = '';

  /** その時点の位置（ゴールしたあとも少し進ませる）。 */
  const posAt = (i: number, t: number): number => {
    const f = finish[i]!;
    if (t > f) return RACE_LEN + (t - f) * 1.1;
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
  const lanePlate = (lane: number, x: number, y: number) => {
    const s = String(lane);
    const w = s.length * 4 + 1;
    const col = LANE_COLOR[lane - 1] ?? 'stone';
    const fg = col === 'ink' || col === 'red' || col === 'sea' || col === 'leaf' ? 'white' : 'ink';
    rect(x - 1, y - 1, w + 2, 9, 'ink');
    rect(x, y, w, 7, col);
    Array.from(s).forEach((ch, k) => {
      const d = DIGITS[Number(ch)]!;
      for (let b = 0; b < 15; b++) if (d[b] === '1') put(x + 1 + k * 4 + (b % 3), y + 1 + Math.floor(b / 3), fg);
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
      rect(sx, LANE_TOP, 1, VIEW_H - LANE_TOP, rain ? 'bark' : 'wood');
      for (let k = 1; k < laneCount; k++) put(sx, laneY(k + 1, pOf(wx)), rain ? 'night' : 'bark');
      for (let y = LANE_TOP + 1; y < VIEW_H; y += 3) if (hash2(wx, y) > 0.93) put(sx, y, rain ? 'sea' : 'bark');
      // コースの状態（D161）: ぬかるんだ陸に水たまり（重は多く、やや重は少し）
      if (o.going && o.going !== 'ryo') {
        const th = o.going === 'omo' ? 0.82 : 0.92;
        for (let y = LANE_TOP + 2; y < VIEW_H - 1; y += 5) if (hash2(Math.floor(wx / 4), y) > th) put(sx, y, (wx + y) % 3 ? 'sea' : 'sky');
      }
    } else if (kind === 'swim') {
      // 水: 空・葦・池・コースロープの浮き・蓮の葉
      rect(sx, 0, 1, 16, skyBody);
      const reed = hash2(Math.floor(cam * 0.6 + sx), 2);
      if (reed > 0.55) rect(sx, 16 - Math.floor(3 + reed * 8), 1, Math.floor(3 + reed * 8), reed > 0.8 ? 'leaf' : 'moss');
      rect(sx, LANE_TOP, 1, VIEW_H - LANE_TOP, 'sea');
      for (let y = LANE_TOP + 2; y < VIEW_H; y += 2) if ((wx + y * 5 + Math.floor(t * 3)) % (rain ? 9 : 23) === 0) put(sx, y, rain ? 'white' : 'sky');
      for (let k = 1; k < laneCount; k++) put(sx, laneY(k + 1, pOf(wx)), (wx >> 2) % 2 ? 'red' : 'white');
      // 草の飾りは、レーンがふつうの高さのときだけ（細いと下のレーンにはみ出す）
      for (let k = 0; k < (LANE_H >= LANE_H_BASE && curveAt(course, pOf(wx)) === 0 ? laneCount : 0); k++) {
        if (hash2(Math.floor(wx / 9), 20 + k) > 0.9) {
          const off = wx % 9;
          if (off < 5) put(sx, LANE_TOP + k * LANE_H + 13 + (off === 0 || off === 4 ? 1 : 0), off === 2 ? 'moss' : 'leaf');
          if (off > 0 && off < 4) put(sx, LANE_TOP + k * LANE_H + 14, 'leaf');
        }
      }
    } else {
      // 空: 上は濃い空、白い点線
      rect(sx, 0, 1, VIEW_H, skyBody);
      rect(sx, 0, 1, 6, skyTop);
      for (let k = 1; k < laneCount; k++) if (wx % 6 < 2) put(sx, laneY(k + 1, pOf(wx)), 'white');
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
        if (Math.abs(p - b) < 0.5) for (let y = LANE_TOP; y < VIEW_H; y += 1) put(sx, y, (y >> 1) % 2 ? 'cream' : 'white');
      }
      if (Math.abs(wx - START_X) < 1) rect(sx, LANE_TOP, 1, VIEW_H - LANE_TOP, 'white');
      // カーブ: 内のふち（白と赤の縁石）と、外のふち
      const ck = curveAt(course, p);
      if (ck > 0) {
        put(sx, LANE_TOP, (wx >> 1) % 2 ? 'red' : 'white');
        put(sx, laneY(laneCount + 1, p), 'cream');
      }
      // ゴール（市松模様）
      if (wx >= FINISH_X && wx < FINISH_X + 3) {
        for (let y = LANE_TOP; y < VIEW_H; y += 2) put(sx, y + ((wx - FINISH_X) % 2 ? 1 : 0), 'ink');
        for (let y = LANE_TOP; y < VIEW_H; y += 2) put(sx, y + ((wx - FINISH_X) % 2 ? 0 : 1), 'white');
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
        drawSprite(kumo, sx, LANE_TOP + Math.floor(hash2(c, 3) * (VIEW_H - LANE_TOP - 8)));
      }
    }
    // カーブの手前の看板（黄色い板に、内へ曲がる矢印）
    for (const c of course.curves) {
      const sx = Math.round(START_X + c.from * PX - 14 - cam);
      if (sx < -10 || sx > W) continue;
      rect(sx + 4, LANE_TOP - 4, 1, 4, 'bark');
      rect(sx, LANE_TOP - 11, 9, 7, 'ink');
      rect(sx + 1, LANE_TOP - 10, 7, 5, 'yellow');
      bits(['0001000', '0011100', '0110110', '1100011', '0000000'], sx + 1, LANE_TOP - 10, 'ink');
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
      for (let k = 0; k < 70; k++) {
        const x = Math.floor(hash2(k, 40) * W + t * 5 - cam * 0.2) % W;
        const y = Math.floor(hash2(k, 41) * VIEW_H + t * 9) % VIEW_H;
        const xx = (x + W) % W;
        put(xx, y, 'white');
        put(xx - 1, y - 1, 'sky');
      }
    }
    if (wind) {
      for (let k = 0; k < 14; k++) {
        const x = ((Math.floor(hash2(k, 50) * W * 2 - t * 6) % W) + W) % W;
        const y = Math.floor(hash2(k, 51) * VIEW_H + Math.sin(t / 3 + k) * 3);
        put(x, y, k % 2 ? 'leaf' : 'orange');
        put(x + 1, y, k % 2 ? 'moss' : 'yellow');
      }
    }
  };

  /** 自分のカモのレーンを、黄色い破線で上下からはさむ（カモが重なっても、どのレーンが自分か分かる）。 */
  const drawMyLane = () => {
    if (meIdx < 0) return;
    const l = latAt(meIdx, tick);
    const off = Math.floor(cam) % 6;
    for (let x = 0; x < W; x++) {
      if ((x + off) % 6 >= 4) continue;
      const p = pOf(Math.round(cam) + x);
      put(x, latY(l, p), 'yellow');
      put(x, latY(l + 1, p), 'yellow');
    }
  };

  const drawDucks = (t: number) => {
    const ps = o.field.map((_, i) => posAt(i, t));
    const ls = o.field.map((_, i) => latAt(i, t));
    /** 自分のカモの▼は、ほかのカモに隠れないよう、全部のカモを描いたあとに描く（D175）。 */
    let mine: { x: number; y: number } | null = null;
    for (const i of [...ls.keys()].sort((a, b) => ls[a]! - ls[b]!)) {
      const e = o.field[i]!;
      const p = ps[i]!;
      const x = Math.round(START_X + p * PX - cam) - 14;
      let y = latY(ls[i]!, p) - 1;
      const sec = kindAt(course, Math.min(RACE_LEN - 0.01, p));
      const beat = Math.floor(t * (sec === 'fly' ? 4 : sec === 'run' ? 3 : 1.5) + i) % 2;
      const frame = `${sec}${beat + 1}` as Frame;
      if (sec === 'swim') y += 2;
      if (sec === 'fly') y += beat ? -1 : 0;
      // 突風・スリップは少し揺らす
      const shake = effects.some((ef) => ef.i === i && (ef.kind === 'gust' || ef.kind === 'slip') && t >= ef.from && t <= ef.to)
        ? (Math.floor(t * 6) % 2) - 0.5
        : 0;
      ctx.drawImage(duckCanvas(e.look, e.lane, frame, C), x + Math.round(shake * 2), y);
      lanePlate(e.lane, x + Math.round(shake * 2) + 1, y + 2);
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
          rect(x + 17, y + 11, 2, 2, 'cream');
          put(x + 19, y + 12, 'wood');
          put(x + 16, y + 13, 'wood');
        }
        if (ef.kind === 'maigo') question(x + 6 + (Math.floor(t * 3) % 3) - 1, y + 1);
        if (ef.kind === 'slip' || ef.kind === 'gust') bang(x + 8, y - 2);
        if (ef.kind === 'fire') flame(x + 2, y + 9, t);
        if (ef.kind === 'sweat') sweat(x + 14, y - 1, t);
        if (ef.kind === 'note') note(x + 12, y - 5, t);
      }
    }
    // 自分のカモの目印（上下に揺れる黄色い▼。ふちを黒で囲み、どの背景でも見える大きさ）
    const me = mine;
    if (me) {
      const ay = me.y - 7 + (Math.floor(t * 3) % 2);
      const ax = me.x + 9;
      rect(ax - 5, ay - 1, 11, 1, 'ink');
      for (let k = 0; k < 5; k++) {
        rect(ax - 4 + k, ay + k, 9 - k * 2, 1, 'yellow');
        put(ax - 5 + k, ay + k, 'ink');
        put(ax + 5 - k, ay + k, 'ink');
      }
      put(ax, ay + 5, 'ink');
    }
    // 画面の左に外れたカモは、枠の色の矢印で知らせる（自分のカモは点滅）
    for (let i = 0; i < n; i++) {
      const x = Math.round(START_X + ps[i]! * PX - cam) - 14;
      if (x > -12) continue;
      const e = o.field[i]!;
      const y = latY(ls[i]!, pOf(Math.round(cam))) + 4;
      const col = LANE_COLOR[e.lane - 1]!;
      for (let k = 0; k < 4; k++) rect(1 + k, y + 3 - k, 1, k * 2 + 1, col);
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

  const frame = (now: number) => {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    if (now >= pausedUntil) {
      const leaderP = Math.max(...o.field.map((_, i) => posAt(i, tick)));
      // ゴール前はスロー
      const slow = leaderP > RACE_LEN - 22 && tick < firstFinish + 0.5 ? 0.45 : 1;
      tick += dt * TICKS_PER_SEC * (o.speed?.() ?? 1) * slow;
      if (photo && !photoShown && tick >= firstFinish) {
        photoShown = true;
        tick = firstFinish;
        pausedUntil = now + 1600;
        o.onPhoto?.(true);
        photoTimer = window.setTimeout(() => o.onPhoto?.(false), 1600);
      }
    }
    const ps = o.field.map((_, i) => posAt(i, tick));
    if (o.onPositions)
      o.onPositions(
        ps,
        o.field.map((_, i) => latAt(i, tick) / Math.max(1, n - 1)),
      );
    const leaderP = Math.max(...ps);
    // ふだんは先頭を右寄りに映す。自分のカモが後ろで見えなくなりそうなら、自分のカモが左はしに残るまで下がる（差しで控えているときも見える。D100）
    // カーブでは、カーブの先をのぞきこむように少し前を映し、ゆっくりついていく（曲がっている感じを出す。D129）
    const lc = curveAt(course, leaderP);
    let want = START_X + leaderP * PX - Math.round(W * (0.66 - 0.12 * lc));
    if (meIdx >= 0) want = Math.min(want, START_X + ps[meIdx]! * PX - Math.round(W * 0.24));
    const target = Math.max(camMin, Math.min(FINISH_X + 60 - W, want));
    cam += (target - cam) * (lc > 0 ? 0.1 : 0.2);
    // ゴール前: 2倍でカットイン。ゴールのあと少しして引きの絵に戻す。
    // 自分のカモが3着以内で競っているときだけ寄る。後ろにいるときは引きのまま（自分のカモが見えるように）。見物のレースは先頭に寄る
    const byPos = [...ps.keys()].sort((a, b) => ps[b]! - ps[a]!);
    const myRank = meIdx >= 0 ? byPos.indexOf(meIdx) : -1;
    const stretch = leaderP > RACE_LEN * 0.92 && tick < firstFinish + 5 && (meIdx < 0 || myRank <= 2);
    if (stretch) {
      // 2倍の枠（画面の半分）に収まる相手だけを映す。まず自分のカモ（見物なら先頭）、近ければ先頭（見物なら2着）も
      const sx = (i: number) => START_X + Math.min(ps[i]!, RACE_LEN + 4) * PX - cam - 6;
      const sy = (i: number) => latY(latAt(i, tick), ps[i]!) + 3;
      const main = meIdx >= 0 ? meIdx : byPos[0]!;
      const other = meIdx >= 0 ? byPos[0] : byPos[1];
      const focus =
        other !== undefined && other !== main && Math.abs(sx(other) - sx(main)) <= W / 2 - 28 && Math.abs(sy(other) - sy(main)) <= VIEW_H / 2 - 30
          ? [main, other]
          : [main];
      const fx = focus.reduce((t, i) => t + sx(i), 0) / focus.length;
      const fy = focus.reduce((t, i) => t + sy(i), 0) / focus.length;
      const want2 = { x: Math.round(Math.max(0, Math.min(W / 2, fx - W / 4))), y: Math.round(Math.max(0, Math.min(VIEW_H / 2, fy - VIEW_H / 4))) };
      // 寄ったら、集団に合わせてなめらかに動かす（はじめはすぐその位置）
      zoom = zoom ? { x: Math.round(zoom.x + (want2.x - zoom.x) * 0.3), y: Math.round(zoom.y + (want2.y - zoom.y) * 0.3) } : want2;
    } else zoom = null;
    clock++;
    drawWorld(tick);
    drawMyLane();
    drawDucks(tick);
    if (!confetti && tick >= firstFinish) {
      confetti = true;
      for (let k = 0; k < 40; k++) {
        particles.push({
          x: FINISH_X + (hash2(k, 30) - 0.5) * 30,
          y: 2 + hash2(k, 31) * 10,
          vx: (hash2(k, 32) - 0.5) * 1.4,
          vy: -0.4 - hash2(k, 33),
          life: 40 + k,
          color: ['red', 'yellow', 'white', 'rose', 'sky'][k % 5]!,
        });
      }
    }
    drawParticles();
    drawWeather(tick);
    // カメラで切り取って映す（2倍のときは、裏の絵の4分の1を整数倍で）
    if (zoom) out.drawImage(buf, zoom.x, zoom.y, Math.floor(W / 2), VIEW_H / 2, 0, 0, Math.floor(W / 2) * 2, VIEW_H);
    else out.drawImage(buf, 0, 0);
    const order = [...ps.keys()].sort((a, b) => {
      const fa = finish[a]! <= tick ? finish[a]! : Infinity;
      const fb = finish[b]! <= tick ? finish[b]! : Infinity;
      if (fa !== fb) return fa - fb;
      return ps[b]! - ps[a]!;
    });
    // 順位の欄は、順位が変わったときだけ書き直す（毎フレーム作り直すとスマホで重い）
    const key = order.join(',');
    if (key !== lastOrder) {
      lastOrder = key;
      o.onOrder?.(order, leaderP);
    }
    o.onLeader?.(leaderP);
    while (evIdx < events.length && events[evIdx]!.tick <= tick) o.onEvent?.(events[evIdx++]!);
    if (!ended && tick >= Math.max(...finish) + 6) {
      ended = true;
      o.onEnd?.();
    }
    if (!ended || tick < Math.max(...finish) + 30) raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return {
    stop: () => {
      cancelAnimationFrame(raf);
      clearTimeout(photoTimer);
    },
  };
}
