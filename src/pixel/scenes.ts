/**
 * 結果の場面（48×32ドット）を組み立てる。画面（SVG）とシェア画像（PNG）で同じ層を使う。
 * 答え（第一声・回数・数字）は文字なので、場面は「答えを書く枠（textBox）」を返し、描く側が文字を入れる。
 * 伏せ札版では、枠を赤い札にして「？」を書く。
 */
import type { SceneLayer, Sprite } from './svg.ts';

export const SCENE_W = 48;
export const SCENE_H = 32;

/** 場面の種類。お題のひな形ごとに決める。 */
export type SceneKind = 'interview' | 'kaiken' | 'ekiden' | 'board' | 'tenki' | 'tv';

export const SCENE_KINDS: SceneKind[] = ['interview', 'kaiken', 'ekiden', 'board', 'tenki', 'tv'];

export interface SceneSpec {
  kind: SceneKind;
  /** 答えを伏せるか。 */
  fuse?: boolean;
}

/** 答えを書く枠（ドット単位）。描く側が、この中に答えの文字か「？」を書く。 */
export interface TextBox {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 文字の色（パレットのキー）。 */
  ink: string;
}

export interface BuiltScene {
  w: number;
  h: number;
  layers: SceneLayer[];
  textBox: TextBox;
}

/** 白い吹き出し（ドット単位）。しっぽは左下。 */
function bubble(x: number, y: number, w: number, h: number): SceneLayer[] {
  return [
    { rect: [x + 1, y, w - 2, h], key: 'ink' },
    { rect: [x, y + 1, w, h - 2], key: 'ink' },
    { rect: [x + 1, y + 1, w - 2, h - 2], key: 'white' },
    { rect: [x + 2, y + h - 1, 3, 2], key: 'ink' },
    { rect: [x + 3, y + h - 1, 1, 1], key: 'white' },
    { rect: [x + 1, y + h + 1, 2, 1], key: 'ink' },
  ];
}

/**
 * 場面の層を作る。
 * @param sprites ドット絵の一覧（src/generated/art.ts の SPRITES）
 */
export function buildScene(spec: SceneSpec, sprites: Record<string, Sprite>): BuiltScene {
  const S = (id: string): Sprite => {
    const s = sprites[id];
    if (!s) throw new Error(`ドット絵がありません: ${id}`);
    return s;
  };
  const L: SceneLayer[] = [];
  let textBox: TextBox;
  switch (spec.kind) {
    case 'interview': {
      // ナイターの球場、インタビューの台、選手と差し出されたマイク
      L.push({ rect: [0, 0, 48, 32], key: 'night' });
      for (const x of [3, 9, 15]) L.push({ rect: [x, 2, 3, 1], key: 'yellow' }, { rect: [x, 3, 3, 1], key: 'cream' });
      L.push({ rect: [0, 12, 48, 12], key: 'white' });
      for (let x = 1; x < 48; x += 6) {
        const a = x % 12 === 1;
        L.push({ rect: [x, 14, 4, 3], key: a ? 'sea' : 'red' }, { rect: [x + 2, 19, 4, 3], key: a ? 'moss' : 'orange' });
      }
      L.push({ rect: [0, 24, 48, 8], key: 'moss' }, { rect: [0, 24, 48, 1], key: 'ink' });
      L.push({ sprite: S('senshu'), x: 4, y: 13 });
      L.push({ rect: [20, 19, 8, 1], key: 'ink' }, { rect: [18, 18, 3, 3], key: 'stone' }, { rect: [18, 18, 3, 1], key: 'ink' });
      L.push(...bubble(23, 2, 24, 12));
      textBox = { x: 24, y: 3, w: 22, h: 10, ink: 'ink' };
      break;
    }
    case 'kaiken': {
      // 会見の幕、演台、マイクの束、話す人
      L.push({ rect: [0, 0, 48, 32], key: 'sea' });
      for (let x = 2; x < 48; x += 6) L.push({ rect: [x, 0, 1, 24], key: 'dusk' });
      L.push({ rect: [0, 24, 48, 8], key: 'bark' }, { rect: [0, 24, 48, 1], key: 'ink' });
      L.push({ sprite: S('kaikensha'), x: 4, y: 8 });
      L.push({ rect: [2, 20, 20, 12], key: 'wood' }, { rect: [2, 20, 20, 1], key: 'ink' }, { rect: [2, 20, 1, 12], key: 'ink' }, { rect: [21, 20, 1, 12], key: 'ink' });
      L.push({ rect: [8, 17, 1, 3], key: 'ink' }, { rect: [12, 16, 1, 4], key: 'ink' }, { rect: [15, 17, 1, 3], key: 'ink' });
      L.push({ rect: [7, 16, 3, 2], key: 'stone' }, { rect: [11, 15, 3, 2], key: 'red' }, { rect: [14, 16, 3, 2], key: 'stone' });
      L.push(...bubble(23, 2, 24, 12));
      textBox = { x: 24, y: 3, w: 22, h: 10, ink: 'ink' };
      break;
    }
    case 'ekiden': {
      // 冬の沿道、走る人、旗を振る人たち
      L.push({ rect: [0, 0, 48, 32], key: 'sky' });
      L.push({ sprite: S('kumo'), x: 30, y: 1 });
      L.push({ rect: [0, 14, 48, 6], key: 'leaf' });
      for (let x = 1; x < 48; x += 4) L.push({ rect: [x, 12, 2, 4], key: x % 8 === 1 ? 'dusk' : 'night' }, { rect: [x, 10, 2, 2], key: 'cream' });
      for (let x = 2; x < 48; x += 8) L.push({ rect: [x + 1, 7, 3, 2], key: 'red' }, { rect: [x, 7, 1, 5], key: 'ink' });
      L.push({ rect: [0, 20, 48, 12], key: 'stone' }, { rect: [0, 20, 48, 1], key: 'ink' }, { rect: [0, 26, 48, 1], key: 'white' });
      L.push({ sprite: S('runner'), x: 6, y: 18 });
      L.push(...bubble(20, 21, 26, 9));
      textBox = { x: 21, y: 22, w: 24, h: 7, ink: 'ink' };
      break;
    }
    case 'tenki': {
      // 空と街の影、太陽と雲、気温の表示板
      L.push({ rect: [0, 0, 48, 32], key: 'sky' });
      L.push({ sprite: S('taiyou'), x: 3, y: 2 }, { sprite: S('kumo'), x: 12, y: 8 });
      for (const [x, h] of [[0, 8], [5, 12], [10, 6], [15, 10], [21, 14], [27, 7]] as const) L.push({ rect: [x, 32 - h, 5, h], key: 'dusk' });
      L.push({ rect: [32, 3, 15, 26], key: 'ink' }, { rect: [33, 4, 13, 24], key: 'night' });
      textBox = { x: 33, y: 6, w: 13, h: 20, ink: 'yellow' };
      break;
    }
    case 'board': {
      // 電光掲示板（数字のお題）
      L.push({ rect: [0, 0, 48, 32], key: 'ink' });
      L.push({ rect: [2, 2, 44, 28], key: 'night' });
      for (let y = 4; y < 30; y += 3) L.push({ rect: [3, y, 42, 1], key: 'ink' });
      L.push({ rect: [2, 2, 44, 1], key: 'dusk' }, { rect: [2, 29, 44, 1], key: 'dusk' });
      textBox = { x: 4, y: 6, w: 40, h: 20, ink: 'yellow' };
      break;
    }
    default: {
      // テレビの画面（どのお題にも使える）
      L.push({ rect: [0, 0, 48, 32], key: 'bark' }, { rect: [0, 26, 48, 6], key: 'wood' }, { rect: [0, 26, 48, 1], key: 'ink' });
      L.push({ sprite: S('terebi'), x: 2, y: 8 });
      L.push(...bubble(24, 3, 23, 14));
      textBox = { x: 25, y: 4, w: 21, h: 12, ink: 'ink' };
      break;
    }
  }
  if (spec.fuse) {
    // 伏せ札: 枠の中を赤い札にして「？」だけを見せる
    L.push({ rect: [textBox.x, textBox.y, textBox.w, textBox.h], key: 'red' });
    textBox = { ...textBox, ink: 'white' };
  }
  return { w: SCENE_W, h: SCENE_H, layers: L, textBox };
}
