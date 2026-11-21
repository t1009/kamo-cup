/**
 * KAMO CUP の pt の使い道（D103）。
 * - 飾り（pt 専用）: 引退カードの枠と舞台の背景。課金で売るものとは別にし、pt にお金の価値がつかないようにする。
 * pt は売らない・換金しない・ほかの人に渡せない（AGENTS.md）。値段とききめは、ここ1か所で直す。
 */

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
