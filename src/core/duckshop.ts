/**
 * KAMO CUP の pt の使い道（D103）。
 * - 飾り（pt 専用）: 引退カードの枠と舞台の背景。課金で売るものとは別にし、pt にお金の価値がつかないようにする。
 * - 道具: おかわりの卵（順位に入らない）を始めるときに1つだけ使える。今日の卵には使えない（全員おなじ条件で比べるため）。
 * pt は売らない・換金しない・ほかの人に渡せない（AGENTS.md）。値段とききめは、ここ1か所で直す。
 */
import { hashSeed, rng, WAZA, type Career, type Motivation } from './duckrace.ts';

/** 飾りの種類（カードの枠・舞台の背景）。 */
export type DecoSlot = 'frame' | 'stage';

export interface Deco {
  id: string;
  slot: DecoSlot;
  name: string;
  note: string;
  price: number;
}

/** pt 専用の飾り。色はパレットの名前（カードの絵はパレットの16色だけで描く）。 */
export const DECOS: readonly Deco[] = [
  { id: 'frame-kin', slot: 'frame', name: '金の枠', note: 'カードの枠が金色に', price: 600 },
  { id: 'frame-sakura', slot: 'frame', name: '桜の枠', note: 'カードの枠が桜色に', price: 600 },
  { id: 'frame-mizu', slot: 'frame', name: '水の枠', note: 'カードの枠が水色に', price: 600 },
  { id: 'stage-yuyake', slot: 'stage', name: '夕焼けの舞台', note: '舞台の空が夕焼けに', price: 1000 },
  { id: 'stage-hoshi', slot: 'stage', name: '星空の舞台', note: '舞台の空が星空に', price: 1000 },
  { id: 'stage-yuki', slot: 'stage', name: '雪の舞台', note: '舞台に雪が降る', price: 1000 },
];

/** 枠の色（外の太い枠と、内の細い枠）。 */
export const FRAME_COLORS: Record<string, { outer: string; inner: string }> = {
  'frame-kin': { outer: 'yellow', inner: 'orange' },
  'frame-sakura': { outer: 'rose', inner: 'white' },
  'frame-mizu': { outer: 'sky', inner: 'sea' },
};

/** 舞台の背景（空の色と、点の色）。 */
export const STAGE_STYLES: Record<string, { sky: string; dots: readonly string[] }> = {
  'stage-yuyake': { sky: 'orange', dots: ['yellow', 'red', 'cream', 'rose'] },
  'stage-hoshi': { sky: 'sea', dots: ['yellow', 'white', 'cream', 'sky'] },
  'stage-yuki': { sky: 'dusk', dots: ['white', 'white', 'cream', 'sky'] },
};

/**
 * シェアのリンクから来た人が1戦走ったときのお礼（D152。D104 のシェアのお礼を置きかえ）。シェアした人と来た人の両方に入る。
 * シェアした人には1日 INVITE_PER_DAY 人分まで。来てから INVITE_DAYS 日のうちに走れば数える。
 */
export const INVITE_PT = 100;
export const INVITE_PER_DAY = 3;
export const INVITE_DAYS = 7;

/** おかわりの卵で使える道具。 */
export type ItemId = 'gochiso' | 'omamori' | 'kotsu';

export interface Item {
  id: ItemId;
  name: string;
  note: string;
  price: number;
}

export const ITEMS: readonly Item[] = [
  { id: 'gochiso', name: 'ごちそう', note: 'やる気が1つ上がった状態で始まる', price: 100 },
  { id: 'omamori', name: 'お守り', note: '未勝利戦のあいだ、調子が少しよい', price: 150 },
  { id: 'kotsu', name: 'コツの書', note: 'わざのコツを1つ持って始まる', price: 200 },
];

/** 1つのおかわりの卵で使える道具の数。 */
export const ITEMS_PER_EGG = 1;

/** お守りの調子のよさ（未勝利戦の出走表で足す。値は duckrace.ts）。 */
export { CHARM_COND } from './duckrace.ts';

/** 道具かどうか。 */
export function isItem(x: unknown): x is ItemId {
  return typeof x === 'string' && ITEMS.some((i) => i.id === x);
}

/**
 * 道具のききめを、生まれたカモに足す（おかわりの卵だけ。今日の卵には何もしない）。
 * 画面とサーバーで同じものを使うので、同じ鍵・同じ道具なら同じカモになる。
 */
export function applyStartItems(c: Career, items: readonly ItemId[], key: string): Career {
  if (c.eggNo === 0 || !items.length) return c;
  let out: Career = { ...c };
  for (const id of items.slice(0, ITEMS_PER_EGG)) {
    if (id === 'gochiso') out = { ...out, motivation: Math.min(2, out.motivation + 1) as Motivation };
    if (id === 'omamori') out = { ...out, charm: true };
    if (id === 'kotsu') {
      const r = rng(hashSeed(`kotsu-book:${key}:${c.date}:${c.eggNo}`));
      const w = WAZA[Math.floor(r() * WAZA.length)]!;
      out = { ...out, kotsu: { ...(out.kotsu ?? {}), [w]: 1 } };
    }
  }
  return out;
}
