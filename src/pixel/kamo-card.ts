/**
 * KAMO CUP の引退カード（1200×630）を画素の板に描く。シェア用の画像と、保存用の PNG に使う。
 * 名前・見出し・戦績・順位か肩書きと、隠れていた答え（得意な区間と天気・成長の型・性格。D355・D401。前は伏せていたが、卵は一羽ずつちがうので、ほかの人のネタばれにならない）を載せる。
 * 横のカードは縮んでも読めるように、大きい字で少しだけ（D401）。見た目の名前・ひとこと・主な勝ち・すべてのわざ・読み当ての数は、縦のカードだけに載せる。
 */
import { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';
import { drawWordmark } from './logo.ts';
import { duckGrid, type Frame } from '../web/duck/look.ts';
import { rng, type Stage, type WazaRank } from '../core/duckrace.ts';
import { FRAME_COLORS, STAGE_STYLES } from '../core/duckshop.ts';
import type { CardAnswer } from '../core/duckanswer.ts';
import { drawStrip, fitStrip, type StripRace } from './race-strip.ts';
import { rankWords, type RankWords } from '../core/duckrank.ts';
import { SPRITES } from '../generated/art.ts';

/**
 * 舞台の左上の印（D170。タイムラインの小さい絵でも、すごい結果が一目で分かるように）: G1 優勝は金メダル、上位1%は星。
 * 飾りの枠（pt で買う金の枠など）とは別にする（枠の色を結果で変えると、買った枠の意味がなくなる）。
 */
function drawBadge(r: Raster, d: KamoCardData, x: number, y: number, scale: number): void {
  const name = d.races.some((x) => x.stage === 'kessho' && x.place === 1) ? 'medal' : d.topPercent <= 1 ? 'star' : null;
  const s = name ? SPRITES[name] : undefined;
  if (s) r.sprite(s, x, y, scale);
}

/** 飾りの枠の色（なければふつうの色）。 */
function frameColors(d: KamoCardData): { outer: string; inner: string } {
  return (d.frame ? FRAME_COLORS[d.frame] : undefined) ?? { outer: 'cream', inner: 'dusk' };
}

/** 舞台の背景（空の色・観客席の点の色）と、雪・星の点をまくか。 */
function stageStyle(d: KamoCardData): { sky: string; dots: readonly string[]; sprinkle: string | null } {
  const st = d.stage ? STAGE_STYLES[d.stage] : undefined;
  if (!st) return { sky: 'dusk', dots: ['rose', 'sky', 'cream', 'leaf'], sprinkle: null };
  return {
    sky: st.sky,
    dots: st.dots,
    sprinkle: d.stage === 'stage-yuki' ? 'white' : d.stage === 'stage-hoshi' ? 'yellow' : d.stage === 'stage-sakura' ? 'rose' : null,
  };
}

/** 動くカードのコマ数（0.12秒ずつ、約1秒で1周）。 */
export const CARD_ANIM_FRAMES = 8;

/**
 * コマごとのカモのようす。勝ち・勝ち上がりは羽ばたいて跳ね、未勝利はしょんぼり左右にゆれる（単位は絵の1ブロック）。
 */
function duckPose(tone: KamoCardData['tone'], f: number): { frame: Frame; lift: number; sway: number } {
  const k = f % CARD_ANIM_FRAMES;
  if (tone === 'bad') return { frame: 'sad', lift: 0, sway: [0, 0, 1, 1, 0, 0, -1, -1][k]! };
  if (tone === 'win') return { frame: k % 2 ? 'fly1' : 'joy', lift: [0, 1, 2, 1, 0, 1, 2, 1][k]!, sway: 0 };
  return { frame: 'joy', lift: [0, 0, 1, 1, 0, 0, 1, 1][k]!, sway: 0 };
}

/** カモを、足が台の上の縁にのるように描く（跳ねる分だけ上へ）。 */
function drawDuck(r: Raster, d: KamoCardData, f: number, cx: number, PY: number, S: number, top: number): void {
  const pose = duckPose(d.tone, f);
  const grid = duckGrid(d.look, 0, pose.frame);
  const feet = grid.reduce((last, row, yy) => (row.some((k) => k) ? yy : last), 15);
  const head = grid.findIndex((row) => row.some((k) => k));
  const dx = cx - 8 * S + pose.sway * S;
  // 跳ねても、舞台の上のはし（top）より上には出ない
  const lift = Math.max(0, Math.min(pose.lift, Math.floor((PY - (feet + 1) * S + head * S - top) / S)));
  const dy = PY - (feet + 1 + lift) * S;
  grid.forEach((row, yy) => row.forEach((k, xx) => k && r.rect(dx + xx * S, dy + yy * S, S, S, k)));
}

/**
 * 雪・星の点を、舞台の上の方にまく（種で決まる位置）。雪はコマごとに落ち、星は半分ずつまたたく。
 */
function sprinkle(r: Raster, x: number, y: number, w: number, h: number, color: string, size: number, f = 0, kind: 'fall' | 'twinkle' = 'fall'): void {
  // 決まった並びの乱数で、筋にならないようにまく
  const next = rng(0x9e3779b9);
  const step = h / CARD_ANIM_FRAMES;
  for (let k = 0; k < 28; k++) {
    const px = x + Math.floor(next() * (w - size));
    const py = Math.floor(next() * h);
    if (kind === 'twinkle' && (k + f) % 2) continue;
    r.rect(px, y + (kind === 'fall' ? Math.floor(py + f * step) % h : py), size, size, color);
  }
}

export const KAMO_CARD_W = 1200;
export const KAMO_CARD_H = 630;

export interface KamoCardData {
  name: string;
  look: number;
  /** 見た目の名前（「水玉・ちょびひげ」。ふつうなら空）。 */
  lookName: string;
  /** 「11月12日の卵」「11月12日のおかわり」。 */
  dayLabel: string;
  /** 見出し（「G1 2着」「未勝利のまま引退」）。 */
  head: string;
  /** ひとこと（「シルバーコレクター」「最終戦で初勝利」。D109）。あれば、見た目の名前のかわりに出す。 */
  tag?: string | null;
  tone: 'win' | 'good' | 'bad';
  /** 着順の帯（cup があれば KAMO CUP の戦。D264）。 */
  races: { stage: Stage; place: number; cup?: number }[];
  topPercent: number;
  trials: number;
  /** そのカモだけの肩書き（「方向音痴の シルバーコレクター」。D211。本物の順位がなければ、大きく出す）。 */
  title: string;
  /** 順位が本物のプレイヤーとの比べか（D211: 人が少ないうちの、でたらめに育てたカモとの比べは出さない）。 */
  rankReal?: boolean;
  /** 本物のプレイヤーの中での着と人数（D342。3人から「〇人中 △位」を肩書きのかわりに大きく）。 */
  place?: { n: number; of: number } | null;
  readHits: number;
  readOf: number;
  /** 決勝であなたのカモに賭けて外れた見物人の数（決勝に出ていなければ null）。 */
  losers: number | null;
  /** 英語で描く（カードの決まり文句。名前・見出し・日付・二つ名は、呼ぶ側が訳して渡す）。 */
  en?: boolean;
  /** 覚えていたわざの名前（呼ぶ側が訳して渡す）。 */
  waza?: string[];
  /** わざの出やすさの段（waza と同じ並び。めったに出ないわざ・まぼろしのわざは色を変える。D372。古い記録にはない）。 */
  wazaRank?: WazaRank[];
  /** ヒントを出さずに育てた（「自力読み」の印）。 */
  nohint?: boolean;
  /** 戦績（D241。「12戦3勝」と「主な勝ち 〇〇」。呼ぶ側が訳して渡す。古い記録にはない）。 */
  record?: string;
  mainWin?: string | null;
  /** 隠れていた答え（D355。呼ぶ側が src/core/duckanswer.ts の言葉を訳して、つなげて渡す。strong は「水・雨」、nature は「のんびり屋・まいご」）。 */
  answer?: CardAnswer | null;
  /** pt 専用の飾り: カードの枠と舞台の背景（src/core/duckshop.ts の id）。 */
  frame?: string;
  stage?: string;
}

const STAGE_SHORT: Record<Stage, string> = { maiden: '未', yosen: 'L', junkessho: 'G3', g2: 'G2', kessho: 'G1', retired: '' };
const STAGE_SHORT_EN: Record<Stage, string> = { maiden: 'R', yosen: 'L', junkessho: 'G3', g2: 'G2', kessho: 'G1', retired: '' };
/** KAMO CUP の戦の札（D264。持ち主の「KAMOCUPはSG扱いに」。記録の格は G1 のまま、見せる札だけ）。 */
const CUP_SHORT = 'SG';

/** 戦績のマスの下の札（未・L・G3・G2・G1。KAMO CUP の戦は SG）。 */
export function stageLabel(rc: { stage: Stage; place: number; cup?: number }, en = false): string {
  if (rc.cup !== undefined) return CUP_SHORT;
  return (en ? STAGE_SHORT_EN : STAGE_SHORT)[rc.stage];
}

/** わざの段ごとの字の色（ふつうはクリーム、めったに出ないわざは黄、まぼろしのわざは橙。めったに出ないわざとまぼろしのわざは画面の札と同じ色。D372）。 */
const WAZA_INK: Record<WazaRank, string> = { common: 'cream', uncommon: 'cream', rare: 'yellow', legend: 'orange' };

/** わざの名前ごとの字の色（段がなければ、ふつうのクリーム）。 */
const wazaTones = (d: KamoCardData): string[] => (d.waza ?? []).map((_, k) => WAZA_INK[d.wazaRank?.[k] ?? 'common']);

/** 1行の字のかけら（字と色）。 */
type Tinted = [string, string][];

/**
 * 見出しと名前の並びを、幅 maxW（画素。字は scale 倍）に入るだけ1行に詰め、はみ出す分は次の行（字下げ）へ。
 * 名前ごとに色を変えられる（tones。なければ base）。見出しと区切りは base。
 */
function wrapTinted(head: string, items: readonly string[], sep: string, maxW: number, scale: number, base: string, tones: readonly string[] = []): Tinted[] {
  const lines: Tinted[] = [];
  let cur: Tinted = [[head, base]];
  let text = head;
  for (const [k, w] of items.entries()) {
    const fresh = cur.length === 1;
    if (!fresh && textWidth(text + sep + w) * scale > maxW) {
      lines.push(cur);
      cur = [['　', base]];
      text = '　';
    }
    if (cur.length > 1) cur.push([sep, base]);
    cur.push([w, tones[k] ?? base]);
    text += (cur.length > 2 ? sep : '') + w;
  }
  lines.push(cur);
  return lines;
}

/** 字のかけらを左から順に書く。 */
function drawTinted(r: Raster, line: Tinted, x: number, y: number, scale: number): void {
  let at = x;
  for (const [s, key] of line) {
    drawText(r, s, at, y, key, scale);
    at += textWidth(s) * scale;
  }
}

/** 文字を右寄せで書く。 */
function drawRight(r: Raster, s: string, right: number, y: number, key: string, scale: number): void {
  drawText(r, s, right - textWidth(s) * scale, y, key, scale);
}

/** 引退カードを描く。 */
export function renderKamoCard(d: KamoCardData, f = 0): Raster {
  const W = KAMO_CARD_W;
  const H = KAMO_CARD_H;
  const r = new Raster(W, H, 'night');
  // 外の枠（角を欠いた太い枠を2重に）
  const fc = frameColors(d);
  r.frame(12, 12, W - 24, H - 24, 8, fc.outer);
  r.frame(28, 28, W - 56, H - 56, 4, fc.inner);

  // 上の帯: ロゴと日付。下のふちは、ゴールの線と同じ市松
  r.rect(32, 32, W - 64, 72, 'ink');
  drawChecker(r, 32, 104, W - 64, 8);
  drawWordmark(r, 'KAMO CUP', 52, 44, {
    scale: 3,
    top: 'yellow',
    bottom: 'orange',
    outline: 'ink',
    outlineWidth: 3,
    shadow: 'red',
    shadowOffset: 3,
    highlight: 'white',
    bold: true,
  });
  // 日付は3倍（タイムラインで約1/3に縮んでも読める大きさ。D174）。#KAMOCUP はシェアの文に入るので絵には描かない
  drawRight(r, d.dayLabel, W - 56, 46, 'cream', 3);

  // 左: 舞台とカモ（16×16 を 18倍）
  const SX = 52;
  const SY = 140;
  const SW = 400;
  const SH = 432;
  const ss = stageStyle(d);
  r.rect(SX, SY, SW, SH, ss.sky);
  if (ss.sprinkle) sprinkle(r, SX + 8, SY + 80, SW - 16, 160, ss.sprinkle, 8, f, d.stage === 'stage-hoshi' ? 'twinkle' : 'fall');
  // 遠くの観客席（2段の点）
  for (let k = 0; k < (SW - 16) / 16; k++) {
    const x = SX + 8 + k * 16;
    r.rect(x, SY + 24 + (k % 2) * 6, 8, 8, ss.dots[k % 4]!);
    r.rect(x + 8, SY + 52 + (k % 2) * 6, 8, 8, ss.dots[(k + 1) % 4]!);
  }
  // 地面
  r.rect(SX, SY + SH - 96, SW, 96, 'moss');
  r.rect(SX, SY + SH - 96, SW, 8, 'leaf');
  for (let k = 0; k < SW / 40; k++) r.rect(SX + 12 + k * 40, SY + SH - 64 + (k % 2) * 20, 8, 8, 'leaf');
  // 表彰台（木の台。上の縁の色で、優勝は金・勝ち上がりは赤・未勝利は木のまま）
  const PX = SX + 40;
  const PW = SW - 80;
  const PY = SY + SH - 128;
  r.rect(PX, PY, PW, 48, 'wood');
  r.rect(PX, PY, PW, 8, d.tone === 'win' ? 'yellow' : d.tone === 'good' ? 'red' : 'bark');
  r.rect(PX, PY + 40, PW, 8, 'bark');
  // 勝ったときは紙ふぶき（カモの後ろに。体の上に散ると汚れて見える。D174）
  if (d.tone !== 'bad') {
    const cols = ['yellow', 'rose', 'sky', 'leaf', 'white'];
    for (let k = 0; k < 22; k++) {
      const x = SX + 12 + ((k * 97) % (SW - 24));
      // 紙ふぶきは、コマごとに少しずつ落ちる（8コマで1周）
      const y = SY + 96 + ((k * 53 + f * 15) % 120);
      r.rect(x, y, 8, k % 3 ? 8 : 16, cols[k % cols.length]!);
    }
  }
  // カモ（足が台の上にのるように、絵のいちばん下の行を台の上の縁にそろえる）
  const S = 18;
  drawDuck(r, d, f, SX + Math.round(SW / 2), PY, S, SY + 8);
  drawBadge(r, d, SX + 14, SY + 14, 5);
  drawPlaque(r, d, { x: SX, y: SY + SH - 80, width: SW, height: 80 });
  drawWideFacts(r, d, 488, W - 56 - 488);
  return r;
}

/** わざの出やすさの段の、めずらしさの順。 */
const WAZA_RARITY: readonly WazaRank[] = ['common', 'uncommon', 'rare', 'legend'];

/** 覚えていたわざのうち、いちばんめずらしい1つと、その字の色（同じめずらしさなら、あとから覚えたほう。D401。前は全部を小さく書いていて、縮むと読めなかった）。 */
function bestWaza(d: KamoCardData): { name: string; ink: string } | undefined {
  const rarity = (k: number): number => WAZA_RARITY.indexOf(d.wazaRank?.[k] ?? 'common');
  const best = (d.waza ?? []).map((name, k) => ({ name, k })).toSorted((a, b) => rarity(b.k) - rarity(a.k) || b.k - a.k)[0];
  return best && { name: best.name, ink: WAZA_INK[WAZA_RARITY[rarity(best.k)]!] };
}

/** 市松の帯（2段）。 */
function drawChecker(r: Raster, x: number, y: number, width: number, dot: number): void {
  r.rect(x, y, width, dot * 2, 'cream');
  for (let k = 0; k * dot < width; k++) r.rect(x + k * dot, y + (k % 2) * dot, dot, dot, 'ink');
}

/** 表彰台の下の札に、成績（「G1 2着」）を大きく書く。 */
function drawPlaque(r: Raster, d: KamoCardData, box: { x: number; y: number; width: number; height: number }): void {
  const ground = d.tone === 'win' ? 'yellow' : d.tone === 'good' ? 'orange' : 'stone';
  r.rect(box.x, box.y, box.width, box.height, 'ink');
  r.rect(box.x, box.y + 8, box.width, box.height - 8, ground);
  const scale = fitScale(d.head, box.width - 16, [4, 3, 2]);
  drawCenter(r, d.head, box.x + box.width / 2, box.y + 8 + Math.round((box.height - 8 - 16 * scale) / 2), 'ink', scale);
}

/** 影をつけて、大きな字を書く（影は、右下に1ドット）。 */
function drawShadowed(r: Raster, text: string, x: number, y: number, tones: readonly [ink: string, shadow: string], scale: number): void {
  drawText(r, text, x + scale, y + scale, tones[1], scale);
  drawText(r, text, x, y, tones[0], scale);
}

/** 小さな見出しの札（「得意」「わざ」）。書いた幅を返す。 */
function drawTag(r: Raster, text: string, x: number, y: number): number {
  const width = textWidth(text) * 2 + 16;
  r.rect(x, y, width, 40, 'sky');
  drawText(r, text, x + 8, y + 4, 'ink', 2);
  return width;
}

/**
 * 横のカードの右の列（D401。スマホのタイムラインで約3分の1に縮んでも読めるように、字は3倍から）:
 * 名前 → 「12戦3勝」とわざ → 着順の帯 → 順位か肩書き → 隠れていた答え。
 */
function drawWideFacts(r: Raster, d: KamoCardData, x: number, width: number): void {
  drawShadowed(r, d.name, x, 128, ['white', 'sea'], fitScale(d.name, width - 8, [5, 4]));
  drawRecord(r, d, x, 216, width);
  const races = stripRaces(d);
  if (races.length > 0) drawStrip(r, races, { x, y: 276, width, height: 110 }, fitStrip(races, width, WIDE_STRIP));
  // 本物のプレイヤーと比べた順位（3人から）があれば、それを大きく。肩書きは、となりに入るときだけ。なければ肩書きを大きく（D211・D316・D342）
  const rank = rankBig(d);
  const big = rank?.short ?? d.title;
  const scale = fitScale(big, width - 8, [4, 3, 2]);
  drawShadowed(r, big, x, 396 + (4 - scale) * 8, ['yellow', 'bark'], scale);
  const rest = width - textWidth(big) * scale - 24;
  if (rank && textWidth(d.title) * 2 <= rest) drawRight(r, d.title, x + width, 412, 'cream', 2);
  if (d.answer) drawAnswer(r, d.answer, d.en ?? false, x, width);
  else drawText(r, footText(d), x, 476, 'white', fitScale(footText(d), width, [3, 2]));
}

/** 戦績（「20戦4勝」）と、いちばんめずらしいわざ1つ。1行に入らなければ、わざの字を小さくし、それでも入らなければ「わざ」の札を省く（英語の長い名前）。 */
function drawRecord(r: Raster, d: KamoCardData, x: number, y: number, width: number): void {
  const record = d.record ?? '';
  const waza = bestWaza(d);
  const tag = d.en ? 'Skill' : 'わざ';
  const tagRoom = waza ? textWidth(tag) * 2 + 16 + 12 + 28 : 0;
  const rs = fitScale(record, width - tagRoom - (waza ? textWidth(waza.name) * 2 : 0), [3, 2]);
  drawText(r, record, x, y + (3 - rs) * 8, 'white', rs);
  if (!waza) return;
  const left = x + textWidth(record) * rs + (record ? 28 : 0);
  const tagged = left + tagRoom - 28 + textWidth(waza.name) * 2 <= x + width;
  const name = tagged ? left + drawTag(r, tag, left, y + 4) + 12 : left;
  const ws = fitScale(waza.name, x + width - name, [3, 2]);
  drawText(r, waza.name, name, y + (3 - ws) * 8, waza.ink, ws);
}

/** 横のカードの帯のマスの大きさ（少ない戦なら大きく1段、多いと2段）。 */
export const WIDE_STRIP = [
  { rows: 1, height: 88, scale: 4, cell: 64, pad: 12, gap: 14, lineGap: 0 },
  { rows: 1, height: 72, scale: 3, cell: 48, pad: 8, gap: 10, lineGap: 0 },
  { rows: 1, height: 72, scale: 3, cell: 40, pad: 6, gap: 10, lineGap: 0 },
  { rows: 2, height: 52, scale: 3, cell: 40, pad: 6, gap: 10, lineGap: 6 },
  { rows: 2, height: 52, scale: 2, cell: 30, pad: 4, gap: 4, lineGap: 6 },
] as const;
/** 縦のカードの帯のマスの大きさ。 */
export const TALL_STRIP = [
  { rows: 1, height: 104, scale: 4, cell: 72, pad: 14, gap: 16, lineGap: 0 },
  { rows: 2, height: 68, scale: 3, cell: 56, pad: 10, gap: 14, lineGap: 8 },
  { rows: 2, height: 68, scale: 3, cell: 40, pad: 6, gap: 10, lineGap: 8 },
  { rows: 2, height: 68, scale: 2, cell: 36, pad: 4, gap: 6, lineGap: 8 },
] as const;
/** 着順の帯に渡す形にする。 */
const stripRaces = (d: KamoCardData): StripRace[] => d.races.map((rc) => ({ label: stageLabel(rc, d.en ?? false), place: rc.place }));

export const KAMO_TALL_W = 1080;
export const KAMO_TALL_H = 1920;

/** 文字を左右の真ん中に書く。 */
function drawCenter(r: Raster, s: string, cx: number, y: number, key: string, scale: number): void {
  drawText(r, s, cx - Math.round((textWidth(s) * scale) / 2), y, key, scale);
}

/** 見た目の名前の倍率と、収める幅（縦のカードの幅 1080 から、左右のすきまを引いた分）。 */
const LOOK_SCALE = 3;
const LOOK_WIDTH = 1000;
/** 見た目の名前の1行（部品の名前が多くて長いときは、絵で分かる後ろの部品から省く。D402）。 */
export function lookLine(lookName: string, en: boolean): string {
  if (!lookName) return en ? 'Plain duck' : 'ふつうのカモ';
  const joint = en ? ', ' : '・';
  const parts = lookName.split(joint);
  const line = (n: number): string => parts.slice(0, n).join(joint) + (en ? '' : 'のカモ');
  let n = parts.length;
  while (n > 1 && textWidth(line(n)) * LOOK_SCALE > LOOK_WIDTH) n--;
  return line(n);
}

/**
 * 縦長の引退カード（1080×1920。インスタのストーリーや TikTok 用）。横のカードに載せるもののほかに、見た目の名前・ひとこと・主な勝ち・すべてのわざ・読み当ての数も載せる（D401）。
 * 上から: ロゴと日付 → 舞台とカモ → わざ → 名前・見出し → 戦績 → 上位%と二つ名 → 読み当て・見物人 → 「お金を賭けないカモレース」（D132。卵は一羽ずつになったので「全員おなじ」はやめた）。
 */
export function renderKamoCardTall(d: KamoCardData, f = 0): Raster {
  const W = KAMO_TALL_W;
  const H = KAMO_TALL_H;
  const CX = W / 2;
  const r = new Raster(W, H, 'night');
  const fc = frameColors(d);
  r.frame(12, 12, W - 24, H - 24, 8, fc.outer);
  r.frame(28, 28, W - 56, H - 56, 4, fc.inner);

  // ロゴと日付
  drawWordmark(r, 'KAMO CUP', 84, 72, {
    scale: 5,
    top: 'yellow',
    bottom: 'orange',
    outline: 'ink',
    outlineWidth: 4,
    shadow: 'red',
    shadowOffset: 4,
    highlight: 'white',
    bold: true,
  });
  drawRight(r, d.dayLabel, W - 84, 96, 'cream', 3);

  // 舞台とカモ（16×16 を 24倍）
  const SX = 84;
  const SY = 220;
  const SW = W - 168;
  const SH = 600;
  const ss = stageStyle(d);
  r.rect(SX, SY, SW, SH, ss.sky);
  if (ss.sprinkle) sprinkle(r, SX + 12, SY + 110, SW - 24, 240, ss.sprinkle, 12, f, d.stage === 'stage-hoshi' ? 'twinkle' : 'fall');
  for (let k = 0; k < (SW - 36) / 24; k++) {
    const x = SX + 12 + k * 24;
    r.rect(x, SY + 32 + (k % 2) * 8, 12, 12, ss.dots[k % 4]!);
    r.rect(x + 12, SY + 72 + (k % 2) * 8, 12, 12, ss.dots[(k + 1) % 4]!);
  }
  r.rect(SX, SY + SH - 150, SW, 150, 'moss');
  r.rect(SX, SY + SH - 150, SW, 12, 'leaf');
  for (let k = 0; k < (SW - 36) / 60; k++) r.rect(SX + 18 + k * 60, SY + SH - 110 + (k % 2) * 24, 12, 12, 'leaf');
  const PX = SX + 120;
  const PW = SW - 240;
  const PY = SY + SH - 200;
  r.rect(PX, PY, PW, 72, 'wood');
  r.rect(PX, PY, PW, 12, d.tone === 'win' ? 'yellow' : d.tone === 'good' ? 'red' : 'bark');
  r.rect(PX, PY + 60, PW, 12, 'bark');
  if (d.tone !== 'bad') {
    const cols = ['yellow', 'rose', 'sky', 'leaf', 'white'];
    for (let k = 0; k < 20; k++) {
      const x = SX + 18 + ((k * 97) % (SW - 36));
      const y = SY + 120 + ((k * 71 + f * 32) % 256);
      r.rect(x, y, 12, k % 3 ? 12 : 24, cols[k % cols.length]!);
    }
  }
  // カモは紙ふぶきの手前に（体の上に散ると汚れて見える。横のカードと同じ）
  const S = 24;
  drawDuck(r, d, f, SX + Math.round(SW / 2), PY, S, SY + 12);
  drawBadge(r, d, SX + 20, SY + 20, 7);
  drawReadBadge(r, d, SX + SW - 20, SY + 20, 3);
  // わざ（舞台の下の草の上に。3倍で、はみ出す分は次の行へ）
  if (d.waza?.length) {
    const lines = wrapTinted(d.en ? 'Skills: ' : 'わざ ', d.waza, d.en ? ', ' : '・', SW - 36, 3, 'cream', wazaTones(d));
    const h = lines.length * 52 + 10;
    r.rect(SX, SY + SH - 12 - h, SW, h, 'ink');
    lines.forEach((l, k) => drawTinted(r, l, SX + 18, SY + SH - 12 - h + 6 + k * 52, 3));
  }

  // 名前・見た目・見出し
  let y = SY + SH + 40;
  drawShadowed(r, d.name, CX - textWidth(d.name) * 3, y, ['white', 'sea'], 6);
  y += 110;
  if (d.tag) drawCenter(r, d.tag, CX, y, 'yellow', 3);
  else drawCenter(r, lookLine(d.lookName, d.en === true), CX, y, 'cream', LOOK_SCALE);
  if (d.nohint) {
    y += 64;
    const lab = d.en ? 'NO HINTS' : '自力読み';
    const bw = textWidth(lab) * 3 + 32;
    r.rect(CX - bw / 2, y, bw, 56, 'yellow');
    drawCenter(r, lab, CX, y + 4, 'ink', 3);
  }
  y += 72;
  const badge = d.tone === 'win' ? 'yellow' : d.tone === 'good' ? 'orange' : 'stone';
  const hw = textWidth(d.head) * 4 + 56;
  r.rect(CX - hw / 2, y + 6, hw, 96, 'ink');
  r.rect(CX - hw / 2 + 6, y, hw - 12, 96, badge);
  drawCenter(r, d.head, CX, y + 16, 'ink', 4);

  // 戦績（D241）: 「12戦3勝・主な勝ち 〇〇」を札の下に1行（入らなければ小さく）
  if (d.record) {
    const line = d.mainWin ? `${d.record}${d.en ? ' · ' : '・'}${d.mainWin}` : d.record;
    drawCenter(r, line, CX, y + 120, 'white', fitScale(line, STORY_TITLE_W, [3, 2]));
    y += 60;
  }

  // 着順の帯
  y += 130;
  const races = stripRaces(d);
  if (races.length > 0)
    drawStrip(r, races, { x: CX - STORY_TITLE_W / 2, y, width: STORY_TITLE_W, height: STORY_STRIP_H }, fitStrip(races, STORY_TITLE_W, TALL_STRIP), true);

  // そのカモだけの肩書き（いちばん大きく。D211）と、本物の順位（あるときだけ）
  y += STORY_STRIP_H + 28;
  // 本物の順位があるときは「上位〇%」か「〇人中 △位」をいちばん大きく（D316・D342）。ないときは肩書きをいちばん大きく（D211）
  const rank = rankBig(d);
  if (rank) {
    drawCenter(r, rank.of, CX, y, 'cream', 3);
    drawCenter(r, rank.big, CX, y + 56, 'yellow', fitScale(rank.big, STORY_TITLE_W, [7, 6, 5, 4]));
    drawCenter(r, d.title, CX, y + 180, 'cream', fitScale(d.title, STORY_TITLE_W, [3, 2]));
  } else {
    drawCenter(r, d.en ? 'Title' : '肩書き', CX, y, 'cream', 3);
    const ts = fitScale(d.title, STORY_TITLE_W, [7, 6, 5, 4, 3]);
    drawShadowed(r, d.title, CX - Math.round((textWidth(d.title) * ts) / 2), y + 100, ['yellow', 'bark'], ts);
  }
  y += 220;

  // 隠れていた答え（D355。2行で）と、読み当て・見物人
  if (d.answer) {
    const { strong, growth, nature } = answerPairs(d.answer, d.en ?? false);
    drawPairsCenter(r, growth ? [strong, growth] : [strong], CX, y + 24, STORY_TITLE_W, 3);
    drawPairsCenter(r, [nature], CX, y + 80, STORY_TITLE_W, 3);
    y += 70;
  }
  const foot = d.answer ? '' : footText(d);
  if (foot) drawCenter(r, foot, CX, y + 84, 'white', 3);

  // いちばん下: 誘いのひとこと
  r.rect(28 + 4, H - 28 - 4 - 104, W - 64, 104, 'ink');
  drawCenter(r, d.en ? 'Duck racing, no money' : 'お金を賭けないカモレース', CX, H - 28 - 4 - 104 + 32, 'cream', 3);
  return r;
}

/** 縦のカードの、舞台の右上の「読み当て 3/3」の札（答えがあり、2つ以上当てたときだけ。right は札の右はし）。 */
function drawReadBadge(r: Raster, d: KamoCardData, right: number, top: number, scale: number): void {
  if (!d.answer || d.readHits < 2) return;
  const lab = d.en ? `Guesses ${d.readHits}/${d.readOf}` : `読み当て ${d.readHits}/${d.readOf}`;
  const pad = 5 * scale;
  const bw = textWidth(lab) * scale + pad * 2;
  r.rect(right - bw, top, bw, 16 * scale + pad, 'ink');
  r.rect(right - bw, top - 2 * scale, bw, 16 * scale + pad, 'yellow');
  drawText(r, lab, right - bw + pad, top - 2 * scale + Math.round(pad / 2), 'ink', scale);
}

/** 読み当て・応援して外れた見物人の行（2つ以上当てたときだけ。外したのを見せたくない人が多い）。 */
function footText(d: KamoCardData): string {
  return d.en
    ? [...(d.readHits >= 2 ? [`Guesses ${d.readHits}/${d.readOf}`] : []), ...(d.losers !== null && d.losers > 0 ? [`${d.losers} fans cried`] : [])].join('  ')
    : [
        ...(d.readHits >= 2 ? [`読み当て ${d.readHits}/${d.readOf}`] : []),
        ...(d.losers !== null && d.losers > 0 ? [`応援した見物人${d.losers}人が泣いた`] : []),
      ].join('　');
}

/** 見出しと中身の組（見出しは空色、中身は白）。 */
type Pair = [label: string, value: string];

/** 答えの「得意 〜」「成長 〜」「性格 〜」の組（成長の型は、古い卵にはない）。 */
function answerPairs(a: CardAnswer, en: boolean): { strong: Pair; growth?: Pair; nature: Pair } {
  return {
    strong: [en ? 'Best ' : '得意 ', a.strong],
    ...(a.growth ? { growth: [en ? 'Growth ' : '成長 ', a.growth] satisfies Pair } : {}),
    nature: [en ? 'Nature ' : '性格 ', a.nature],
  };
}

/** 組と組のあいだ（ドット。倍率をかける前）。 */
const PAIR_GAP = 16;
/** 並べた組の幅（倍率をかける前）。 */
const pairsWidth = (pairs: readonly Pair[]): number => pairs.reduce((sum, x) => sum + textWidth(x.join('')), 0) + PAIR_GAP * (pairs.length - 1);

/** 組を左から並べて書く。 */
function drawPairs(r: Raster, pairs: readonly Pair[], x: number, y: number, scale: number): void {
  let at = x;
  for (const [label, value] of pairs) {
    drawText(r, label, at, y, 'sky', scale);
    drawText(r, value, at + textWidth(label) * scale, y, 'white', scale);
    at += (textWidth(label + value) + PAIR_GAP) * scale;
  }
}

/** 組を左右の真ん中に書く（入らなければ小さく）。 */
function drawPairsCenter(r: Raster, pairs: readonly Pair[], cx: number, y: number, width: number, scale: number): void {
  const w = pairsWidth(pairs);
  const sc = scaleFor(w, width, [scale, scale - 1]);
  drawPairs(r, pairs, cx - Math.round((w * sc) / 2), y, sc);
}

/**
 * 横のカードの答えの2行（「得意 水・雨　成長 晩成」と「性格 のんびり屋・まいご」。D355・D401）。見出しは同じ大きさの札にし、中身は3倍で、入らなければ小さくする。
 * 性格が2つで、2倍でも入らなければ1つ目だけ（読み当ては、2つのどちらでも当たり）。
 */
function drawAnswer(r: Raster, a: CardAnswer, en: boolean, x: number, width: number): void {
  const { strong, growth, nature } = answerPairs(a, en);
  const short: Pair = [nature[0], a.nature.split(en ? ', ' : '・')[0] ?? a.nature];
  const second = taggedWidth([nature], 2) <= width ? nature : short;
  drawTagged(r, growth ? [strong, growth] : [strong], x, 474, width);
  drawTagged(r, [second], x, 526, width);
}

/** 見出しの札と中身のあいだ・組と組のあいだ（画素）。 */
const TAG_GAP = 12;
const PAIR_SPACE = 28;
/** 見出しの札つきの組を並べた幅（scale は中身の字の倍率）。 */
const taggedWidth = (pairs: readonly Pair[], scale: number): number =>
  pairs.reduce((sum, [label, value]) => sum + textWidth(label.trim()) * 2 + 16 + TAG_GAP + textWidth(value) * scale + PAIR_SPACE, -PAIR_SPACE);

/** 見出しの札つきの組を、左から並べて書く。 */
function drawTagged(r: Raster, pairs: readonly Pair[], x: number, y: number, width: number): void {
  const scale = [3, 2, 1].find((k) => taggedWidth(pairs, k) <= width) ?? 1;
  let at = x;
  for (const [label, value] of pairs) {
    at += drawTag(r, label.trim(), at, y + 4) + TAG_GAP;
    drawText(r, value, at, y + (3 - scale) * 8, 'white', scale);
    at += textWidth(value) * scale + PAIR_SPACE;
  }
}

/** 縦のカードで、肩書きと着順の帯を書ける幅と、帯の高さ（ドット）。 */
const STORY_TITLE_W = 960;
const STORY_STRIP_H = 144;

/** 本物のプレイヤーと比べた順位（大きく出す「上位〇%」か「〇人中 △位」と、小さく添える言葉。でたらめに育てたカモとの比べなら null。D211・D316・D342）。 */
function rankBig(d: KamoCardData): RankWords | null {
  return rankWords({ real: d.rankReal ?? false, topPercent: d.topPercent, trials: d.trials, place: d.place ?? null }, d.en ?? false);
}

/** 文字が幅に収まる、いちばん大きい倍率（どれも収まらなければ、いちばん小さいもの）。 */
function fitScale(text: string, width: number, scales: readonly number[]): number {
  return scaleFor(textWidth(text), width, scales);
}
/** 幅 dots（倍率をかける前）のものが収まる、いちばん大きい倍率。 */
function scaleFor(dots: number, width: number, scales: readonly number[]): number {
  return scales.find((s) => dots * s <= width) ?? scales.at(-1)!;
}
