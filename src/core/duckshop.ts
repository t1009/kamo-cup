/**
 * KAMO CUP の pt の使い道（D103）。
 * - 飾り（pt 専用）: 引退カードの枠と舞台の背景。課金で売るものとは別にし、pt にお金の価値がつかないようにする。
 * - 着せ替え（pt 専用。D214）: 自分のカモがかぶるもの。絵が変わるだけで、強さ・点・順位には関係しない。
 * pt は売らない・換金しない・ほかの人に渡せない（AGENTS.md）。値段とききめは、ここ1か所で直す。
 */

/** 飾りの種類（カードの枠・舞台の背景・かぶりもの）。 */
export type DecoSlot = 'frame' | 'stage' | 'hat';

export interface Deco {
  id: string;
  slot: DecoSlot;
  name: string;
  note: string;
  price: number;
}

/** かぶりもの1つの値段（pt）。カードの枠（600pt）より手軽に。 */
const HAT_PRICE = 300;
/** 王冠の値段（pt）。いちばん目立つので高め。 */
const CROWN_PRICE = 800;
/** 王冠のかぶりものの番号（assets/kamo/parts.json の hats の並び）。 */
const CROWN_HAT = 5;

/**
 * かぶりもの1〜9の名前（assets/kamo/parts.json の hats の1番目から。0番の「なし」は売らない）。
 * 並びと名前が絵のデータと同じことは tests/duckdressup.test.ts が確かめる。
 */
const HAT_NAMES = [
  'はちまき',
  '野球帽',
  'シルクハット',
  '麦わら帽子',
  '王冠',
  'リボン',
  '毛糸の帽子',
  '頭に葉っぱ',
  'サングラス',
  // 10番から: お店だけのかぶりもの（生まれつきの見た目には出ない。D222。pt の使い道を足す）
  'サンタ帽',
  'ティアラ',
  '花かんむり',
  'コック帽',
  '海ぞくの帽子',
  '魔法使いの帽子',
  'ヘッドホン',
] as const;

/** お店だけのかぶりもの（10番から）の値段（pt。D222）。手のこんだものほど高く。 */
const SHOP_ONLY_HAT_PRICE: Readonly<Record<number, number>> = { 10: 500, 11: 600, 12: 500, 13: 500, 14: 600, 15: 700, 16: 500 };

/** かぶりものの品の番号の頭（「hat3」なら3番のかぶりもの）。 */
const HAT_ID_HEAD = 'hat';

/** 着せ替えのかぶりもの（D214）。買うと、自分のカモの絵がこのかぶりものになる（生まれつきの見た目の番号は変わらない）。 */
export const HAT_DECOS: readonly Deco[] = HAT_NAMES.map((name, i) => {
  const hat = i + 1;
  return {
    id: `${HAT_ID_HEAD}${hat}`,
    slot: 'hat',
    name,
    note: 'あなたのカモがかぶる',
    price: SHOP_ONLY_HAT_PRICE[hat] ?? (hat === CROWN_HAT ? CROWN_PRICE : HAT_PRICE),
  };
});

/** 品の番号から、かぶりものの番号（1〜16）。かぶりものでなければ null。 */
export function hatOfDeco(id: string | undefined): number | null {
  const i = HAT_DECOS.findIndex((d) => d.id === id);
  return i < 0 ? null : i + 1;
}

/** pt 専用の飾り。色はパレットの名前（カードの絵はパレットの16色だけで描く）。 */
export const DECOS: readonly Deco[] = [
  { id: 'frame-kin', slot: 'frame', name: '金の枠', note: 'カードの枠が金色に', price: 600 },
  { id: 'frame-sakura', slot: 'frame', name: '桜の枠', note: 'カードの枠が桜色に', price: 600 },
  { id: 'frame-mizu', slot: 'frame', name: '水の枠', note: 'カードの枠が水色に', price: 600 },
  { id: 'stage-yuyake', slot: 'stage', name: '夕焼けの舞台', note: '舞台の空が夕焼けに', price: 1000 },
  { id: 'stage-hoshi', slot: 'stage', name: '星空の舞台', note: '舞台の空が星空に', price: 1000 },
  { id: 'stage-yuki', slot: 'stage', name: '雪の舞台', note: '舞台に雪が降る', price: 1000 },
  // D222: pt の使い道を足す
  { id: 'frame-mori', slot: 'frame', name: '森の枠', note: 'カードの枠が森の緑に', price: 600 },
  { id: 'frame-yoru', slot: 'frame', name: '夜の枠', note: 'カードの枠が夜の色に', price: 600 },
  { id: 'stage-sakura', slot: 'stage', name: '桜の舞台', note: '舞台に花びらが舞う', price: 1000 },
  { id: 'stage-umi', slot: 'stage', name: '海の舞台', note: '舞台の空が海の青に', price: 1000 },
  ...HAT_DECOS,
];

/** 枠の色（外の太い枠と、内の細い枠）。 */
export const FRAME_COLORS: Record<string, { outer: string; inner: string }> = {
  'frame-kin': { outer: 'yellow', inner: 'orange' },
  'frame-sakura': { outer: 'rose', inner: 'white' },
  'frame-mizu': { outer: 'sky', inner: 'sea' },
  'frame-mori': { outer: 'leaf', inner: 'moss' },
  'frame-yoru': { outer: 'sea', inner: 'yellow' },
};

/** 舞台の背景（空の色と、点の色）。 */
export const STAGE_STYLES: Record<string, { sky: string; dots: readonly string[] }> = {
  'stage-yuyake': { sky: 'orange', dots: ['yellow', 'red', 'cream', 'rose'] },
  'stage-hoshi': { sky: 'sea', dots: ['yellow', 'white', 'cream', 'sky'] },
  'stage-yuki': { sky: 'dusk', dots: ['white', 'white', 'cream', 'sky'] },
  'stage-sakura': { sky: 'sky', dots: ['rose', 'white', 'rose', 'cream'] },
  'stage-umi': { sky: 'sea', dots: ['sky', 'white', 'sky', 'cream'] },
};

/**
 * シェアのリンクから来た人が1戦走ったときのお礼（D152。D104 のシェアのお礼を置きかえ）。シェアした人と来た人の両方に入る。
 * シェアした人には1日 INVITE_PER_DAY 人分まで。来てから INVITE_DAYS 日のうちに走れば数える。
 */
export const INVITE_PT = 100;
export const INVITE_PER_DAY = 3;
export const INVITE_DAYS = 7;

/** 記録の飾り（JSON）から、カードの枠と背景と、かぶりもの（D214。1〜9）。知らない名前は捨てる。 */
export function decoOf(raw: string | null): { frame?: string; stage?: string; hat?: number } {
  if (!raw) return {};
  try {
    const d = JSON.parse(raw) as { frame?: unknown; stage?: unknown; hat?: unknown };
    const hat = typeof d.hat === 'string' ? hatOfDeco(d.hat) : null;
    return {
      ...(typeof d.frame === 'string' && d.frame in FRAME_COLORS ? { frame: d.frame } : {}),
      ...(typeof d.stage === 'string' && d.stage in STAGE_STYLES ? { stage: d.stage } : {}),
      ...(hat === null ? {} : { hat }),
    };
  } catch {
    return {};
  }
}
