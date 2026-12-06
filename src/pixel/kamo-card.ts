/**
 * KAMO CUP の引退カード（1200×630）を画素の板に描く。シェア用の画像と、保存用の PNG に使う。
 * 名前・見た目・戦績・順位・読み当ての数と、隠れていた答え（得意な区間と天気・性格。D355。前は伏せていたが、卵は一羽ずつちがうので、ほかの人のネタばれにならない）を載せる。
 */
import { Raster } from './raster.ts';
import { drawText, textWidth } from './text.ts';
import { drawWordmark } from './logo.ts';
import { duckGrid, type Frame } from '../web/duck/look.ts';
import { rng, type Stage, type WazaRank } from '../core/duckrace.ts';
import { FRAME_COLORS, STAGE_STYLES } from '../core/duckshop.ts';
import { rankWords } from '../core/duckrank.ts';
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
  /** そのカモだけの肩書き（「方向音痴の シルバーコレクター」。D211。いちばん大きく出す）。 */
  title: string;
  /** 順位が本物のプレイヤーとの比べか（D211: 人が少ないうちの、でたらめに育てたカモとの比べは出さない）。 */
  rankReal?: boolean;
  /** 本物のプレイヤーの中での着と人数（D342。3人から「〇人中 △位」をいちばん大きく）。 */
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
  /** ついていた悪いくせの名前（赤で出す。D113）。 */
  kuse?: string[];
  /** ヒントを出さずに育てた（「自力読み」の印）。 */
  nohint?: boolean;
  /** 戦績（D241。「12戦3勝」と「主な勝ち 〇〇」。呼ぶ側が訳して渡す。古い記録にはない）。 */
  record?: string;
  mainWin?: string | null;
  /** 隠れていた答え（D355。呼ぶ側が src/core/duckanswer.ts の言葉を訳して、つなげて渡す。strong は「水・雨」、nature は「のんびり屋・まいご」）。 */
  answer?: { strong: string; nature: string } | null;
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

/**
 * 戦績のマスの並べ方（D248）。1マスの間隔（step）とマスの大きさ（box）。max まではそのまま、戦が多くて幅に入らないときは小さくして全部を入れる。
 * マスとマスのすきまは max の8分の1。
 */
export function boxLayout(n: number, avail: number, max: number): { step: number; box: number } {
  const step = Math.min(max, Math.floor(avail / Math.max(1, n)));
  return { step, box: step - Math.round(max / 8) };
}

/** 横のカードで、見出し「戦績」をつけたまま、前の大きさのマスで入る戦の数。 */
const CARD_FULL_BOXES = 9;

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

  // 上の帯: ロゴと日付
  drawWordmark(r, 'KAMO CUP', 52, 46, {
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
  drawRight(r, d.dayLabel, W - 56, 50, 'cream', 3);

  // 左: 舞台とカモ（16×16 を 18倍）
  const SX = 52;
  const SY = 132;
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
  const PY = SY + SH - 136;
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
  drawReadBadge(r, d, SX + SW - 14, SY + 14, 2);
  // 覚えていたわざ（クリーム。めったに出ないわざは黄・まぼろしは橙。D372）と悪いくせ（赤。D113）（舞台の下の草の上に）
  if (d.waza?.length || d.kuse?.length) {
    // 2倍の大きさで、入るだけ1行に詰め、はみ出す分は次の行へ（読みやすさを優先）
    const sep = d.en ? ', ' : '・';
    const lines: Tinted[] = [
      ...(d.waza?.length ? wrapTinted(d.en ? 'Skills: ' : 'わざ ', d.waza, sep, SW - 24, 2, 'cream', wazaTones(d)) : []),
      ...(d.kuse?.length ? wrapTinted(d.en ? 'Habits: ' : 'くせ ', d.kuse, sep, SW - 24, 2, 'rose') : []),
    ];
    const h = lines.length * 34 + 6;
    r.rect(SX, SY + SH - 8 - h, SW, h, 'ink');
    lines.forEach((l, k) => drawTinted(r, l, SX + 12, SY + SH - 8 - h + 4 + k * 34, 2));
  }

  // 右: 名前・見出し・戦績・順位
  const RX = 488;
  const RW = W - 56 - RX;
  drawText(r, d.name, RX, 132, 'white', 4);
  if (d.tag) drawText(r, d.tag, RX, 206, 'yellow', 2);
  else drawText(r, d.en ? d.lookName || 'Plain duck' : d.lookName ? `${d.lookName}のカモ` : 'ふつうのカモ', RX, 206, 'cream', 2);
  // 見出しの札
  const badge = d.tone === 'win' ? 'yellow' : d.tone === 'good' ? 'orange' : 'stone';
  const hw = textWidth(d.head) * 3 + 40;
  r.rect(RX, 250, hw, 72, 'ink');
  r.rect(RX + 4, 246, hw - 8, 72, badge);
  drawText(r, d.head, RX + 20, 258, 'ink', 3);
  // 戦績（D241）: 見出しの札の右に2行（「12戦3勝」と「主な勝ち 〇〇」。入らなければ小さく）
  if (d.record) {
    const w = RW - hw - 16;
    drawText(r, d.record, RX + hw + 16, 252, 'white', fitScale(d.record, w, [2, 1]));
    if (d.mainWin) drawText(r, d.mainWin, RX + hw + 16, 290, 'yellow', fitScale(d.mainWin, w, [2, 1]));
  }

  // 戦績（1レース1マス。1着は金、2着は銀色、ほかは灰）
  const BX = RX;
  const BY = 346;
  // 戦が多いとき（10戦から）は、見出しを外してマスの幅を空ける（D248）
  const recLabel = d.races.length > CARD_FULL_BOXES ? '' : d.en ? 'Record' : '戦績';
  if (recLabel) drawText(r, recLabel, BX, BY + 16, 'cream', 2);
  const boxX = recLabel ? BX + textWidth(recLabel) * 2 + 16 : BX;
  // 全部の戦を入れる（多いときはマスを小さく。D248。前は9戦で切れていた）
  const L = boxLayout(d.races.length, W - 56 - boxX, 64);
  d.races.forEach((rc, k) => {
    const x = boxX + k * L.step;
    const col = rc.place === 1 ? 'yellow' : rc.place === 2 ? 'cream' : 'stone';
    // 高さはいつも同じ（56）。幅だけ細くする
    const inner = L.box - 8;
    r.rect(x, BY, L.box, 56, 'ink');
    r.rect(x + 4, BY + 4, inner, 48, col);
    // 着順は、マスの幅に入るいちばん大きな字で。クラスの字はクリーム色（灰色は縮むと消える。D174）
    const ps = String(rc.place);
    const sc = textWidth(ps) * 3 <= inner ? 3 : textWidth(ps) * 2 <= inner ? 2 : 1;
    drawText(r, ps, x + 4 + Math.round((inner - textWidth(ps) * sc) / 2), BY + 4 + Math.round((48 - 16 * sc) / 2), 'ink', sc);
    const lab = stageLabel(rc, d.en ?? false);
    const ls = textWidth(lab) * 2 <= L.step ? 2 : 1;
    drawText(r, lab, x + Math.round((L.box - textWidth(lab) * ls) / 2), BY + 58, 'cream', ls);
  });

  // 本物のプレイヤーと比べたときは「上位〇%」（3〜29人の日は「〇人中 △位」。D342）をいちばん大きく（D316。辛口レビューの「上位〇%が見つからない」。AGENTS.md の「珍しさが一目で分かる」）。
  // 「〇人の中で」と肩書きは、その上に小さく。比べる人が少ないうち（でたらめに育てたカモとの比べ）は、前のとおり肩書きをいちばん大きく（D211）
  const rank = rankBig(d);
  if (rank) {
    const head = `${rank.of}　${d.title}`;
    drawText(r, head, RX, 440, 'cream', fitScale(head, RW, [2, 1]));
    drawText(r, rank.big, RX, 476, 'yellow', fitScale(rank.big, RW, [5, 4, 3]));
  } else {
    drawText(r, d.en ? 'Title' : '肩書き', RX, 438, 'cream', 2);
    drawText(r, d.title, RX, 472, 'yellow', fitScale(d.title, RW, [5, 4, 3, 2]));
  }

  // 下の行: 隠れていた答え（D355）。答えがない古い記録は、前のとおり読み当て・応援して外れた見物人
  if (d.answer) drawAnswerLine(r, d.answer, d.en ?? false, RX, 562, RW, 2);
  else drawText(r, footText(d), RX, 562, 'white', 2);
  // 自力読み（ヒントなし）の印: 見た目の名前の行の右はしに小さな札
  if (d.nohint) {
    const lab = d.en ? 'NO HINTS' : '自力読み';
    const bw = textWidth(lab) * 2 + 20;
    r.rect(W - 56 - bw, 200, bw, 36, 'yellow');
    drawText(r, lab, W - 56 - bw + 10, 204, 'ink', 2);
  }
  return r;
}

export const KAMO_TALL_W = 1080;
export const KAMO_TALL_H = 1920;

/** 文字を左右の真ん中に書く。 */
function drawCenter(r: Raster, s: string, cx: number, y: number, key: string, scale: number): void {
  drawText(r, s, cx - Math.round((textWidth(s) * scale) / 2), y, key, scale);
}

/**
 * 縦長の引退カード（1080×1920。インスタのストーリーや TikTok 用）。載せるものは横のカードと同じ（隠れていた答えも。D355）。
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
  const S = 24;
  drawDuck(r, d, f, SX + Math.round(SW / 2), PY, S, SY + 12);
  drawBadge(r, d, SX + 20, SY + 20, 7);
  drawReadBadge(r, d, SX + SW - 20, SY + 20, 3);
  if (d.tone !== 'bad') {
    const cols = ['yellow', 'rose', 'sky', 'leaf', 'white'];
    for (let k = 0; k < 20; k++) {
      const x = SX + 18 + ((k * 97) % (SW - 36));
      const y = SY + 120 + ((k * 71 + f * 32) % 256);
      r.rect(x, y, 12, k % 3 ? 12 : 24, cols[k % cols.length]!);
    }
  }
  // わざ（舞台の下の草の上に。3倍で、はみ出す分は次の行へ）
  if (d.waza?.length) {
    const lines = wrapTinted(d.en ? 'Skills: ' : 'わざ ', d.waza, d.en ? ', ' : '・', SW - 36, 3, 'cream', wazaTones(d));
    const h = lines.length * 52 + 10;
    r.rect(SX, SY + SH - 12 - h, SW, h, 'ink');
    lines.forEach((l, k) => drawTinted(r, l, SX + 18, SY + SH - 12 - h + 6 + k * 52, 3));
  }

  // 名前・見た目・見出し
  let y = SY + SH + 40;
  drawCenter(r, d.name, CX, y, 'white', 6);
  y += 110;
  if (d.tag) drawCenter(r, d.tag, CX, y, 'yellow', 3);
  else drawCenter(r, d.en ? d.lookName || 'Plain duck' : d.lookName ? `${d.lookName}のカモ` : 'ふつうのカモ', CX, y, 'cream', 3);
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

  // 戦績（1レース1マス）
  y += 136;
  // 全部の戦を入れる（多いときはマスを小さく。D248）
  const n = d.races.length;
  const TL = boxLayout(n, STORY_TITLE_W, 96);
  const box = TL.box;
  const bx = CX - Math.round((n * TL.step - (TL.step - box)) / 2);
  d.races.forEach((rc, k) => {
    const x = bx + k * TL.step;
    const col = rc.place === 1 ? 'yellow' : rc.place === 2 ? 'cream' : 'stone';
    const sc = box >= 72 ? 3 : 2;
    r.rect(x, y, box, box, 'ink');
    r.rect(x + 6, y + 6, box - 12, box - 12, col);
    drawCenter(r, String(rc.place), x + box / 2, y + Math.round((box - 16 * sc) / 2), 'ink', sc);
    drawCenter(r, stageLabel(rc, d.en ?? false), x + box / 2, y + box + 6, 'cream', sc);
  });

  // そのカモだけの肩書き（いちばん大きく。D211）と、本物の順位（あるときだけ）
  // マスの下の格の字と、肩書きの見出しのあいだを少しあける（D241）
  y += box + 80;
  // 本物の順位があるときは「上位〇%」か「〇人中 △位」をいちばん大きく（D316・D342）。ないときは肩書きをいちばん大きく（D211）
  const rank = rankBig(d);
  if (rank) {
    drawCenter(r, rank.of, CX, y, 'cream', 3);
    drawCenter(r, rank.big, CX, y + 56, 'yellow', fitScale(rank.big, STORY_TITLE_W, [7, 6, 5, 4]));
    drawCenter(r, d.title, CX, y + 180, 'cream', fitScale(d.title, STORY_TITLE_W, [3, 2]));
  } else {
    drawCenter(r, d.en ? 'Title' : '肩書き', CX, y, 'cream', 3);
    const ts = fitScale(d.title, STORY_TITLE_W, [7, 6, 5, 4, 3]);
    drawCenter(r, d.title, CX, y + 100, 'yellow', ts);
  }
  y += 220;

  // 隠れていた答え（D355。2行で）と、読み当て・見物人（横のカードと同じ決まり）
  if (d.answer) {
    const [strong, nature] = answerPairs(d.answer, d.en ?? false);
    drawPairsCenter(r, strong, CX, y + 24, STORY_TITLE_W, 3);
    drawPairsCenter(r, nature, CX, y + 80, STORY_TITLE_W, 3);
    y += 70;
  }
  const foot = d.answer ? '' : footText(d);
  if (foot) drawCenter(r, foot, CX, y + 84, 'white', 3);

  // いちばん下: 誘いのひとこと
  r.rect(28 + 4, H - 28 - 4 - 104, W - 64, 104, 'ink');
  drawCenter(r, d.en ? 'Duck racing, no money' : 'お金を賭けないカモレース', CX, H - 28 - 4 - 104 + 32, 'cream', 3);
  return r;
}

/**
 * 答えがあるカード（D355）の、舞台の右上の「読み当て 3/3」の札（2つ以上当てたときだけ。right は札の右はし）。
 * 前は下の行に書いていたが、そこは答えの行にした（右の列に置くと、見た目の名前の行にかぶった）。
 */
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

/** 答えの「得意 〜」と「性格 〜」の組。 */
function answerPairs(a: { strong: string; nature: string }, en: boolean): [Pair, Pair] {
  return en
    ? [
        ['Best ', a.strong],
        ['Nature ', a.nature],
      ]
    : [
        ['得意 ', a.strong],
        ['性格 ', a.nature],
      ];
}

/** 組を左から書く（書いた幅を返す）。 */
function drawPair(r: Raster, [label, value]: Pair, x: number, y: number, scale: number): number {
  drawText(r, label, x, y, 'sky', scale);
  drawText(r, value, x + textWidth(label) * scale, y, 'white', scale);
  return textWidth(label + value) * scale;
}

/** 組を左右の真ん中に書く（入らなければ小さく）。 */
function drawPairsCenter(r: Raster, pair: Pair, cx: number, y: number, width: number, scale: number): void {
  const sc = fitScale(pair[0] + pair[1], width, [scale, scale - 1]);
  drawPair(r, pair, cx - Math.round((textWidth(pair[0] + pair[1]) * sc) / 2), y, sc);
}

/**
 * 横のカードの答えの1行（「得意 水・雨　性格 のんびり屋・まいご」）。幅に入らなければ、性格は1つ目だけ（読み当ては、2つのどちらでも当たり）、それでも入らなければ性格は出さない。
 */
function drawAnswerLine(r: Raster, a: { strong: string; nature: string }, en: boolean, x: number, y: number, width: number, scale: number): void {
  const gap = en ? '  ' : '　';
  const separator = en ? ', ' : '・';
  const fits = (n: string) =>
    textWidth(
      `${answerPairs({ ...a, nature: n }, en)
        .flat()
        .join('')}${gap}`,
    ) *
      scale <=
    width;
  const nature = fits(a.nature) ? a.nature : (a.nature.split(separator)[0] ?? a.nature);
  const [strong, nat] = answerPairs({ ...a, nature }, en);
  const w = drawPair(r, strong, x, y, scale);
  // 性格を1つにしても入らないとき（英語の長い言葉など）は、性格を出さない（小さい字は、縮んだ OGP で読めない。性格は答え合わせの画面にある）
  if (fits(nature)) drawPair(r, nat, x + w + textWidth(gap) * scale, y, scale);
}

/** 縦のカードで、肩書きを書ける幅（ドット）。 */
const STORY_TITLE_W = 960;

/** 本物のプレイヤーと比べた順位（大きく出す「上位〇%」か「〇人中 △位」と、小さく添える言葉。でたらめに育てたカモとの比べなら null。D211・D316・D342）。 */
function rankBig(d: KamoCardData): { big: string; of: string } | null {
  return rankWords({ real: d.rankReal ?? false, topPercent: d.topPercent, trials: d.trials, place: d.place ?? null }, d.en ?? false);
}

/** 文字が幅に収まる、いちばん大きい倍率（どれも収まらなければ、いちばん小さいもの）。 */
function fitScale(text: string, width: number, scales: readonly number[]): number {
  return scales.find((s) => textWidth(text) * s <= width) ?? scales[scales.length - 1]!;
}
