/**
 * 結果の場面（48×32ドット）を組み立てる。画面（SVG）とシェア画像（PNG）で同じ層を使う。
 * 伏せ札版では、答えにあたる部分（小物と効果）を「？」の札で隠す。
 */
import type { SceneLayer, Sprite } from './svg.ts';

export const SCENE_W = 48;
export const SCENE_H = 32;

export interface SceneSpec {
  /** 背景の種類（ひな形の scene）。 */
  scene: string | null;
  /** 主役の住人の絵（日曜特番は null → マサカエル）。 */
  resident: string | null;
  /** 当たった選択肢の絵。 */
  icon: string | null;
  burnt?: boolean;
  fx?: string | null;
  /** 答えを伏せ札で隠すか。 */
  fuse?: boolean;
}

const BURNT = { yellow: 'bark', wood: 'ink', white: 'orange', cream: 'bark' };

function background(kind: string | null): SceneLayer[] {
  switch (kind) {
    case 'bakery':
      return [
        { rect: [0, 0, 48, 27], key: 'cream' },
        { rect: [0, 19, 48, 1], key: 'stone' },
        { rect: [3, 3, 10, 8], key: 'night' },
        { rect: [3, 3, 10, 1], key: 'ink' }, { rect: [3, 10, 10, 1], key: 'ink' },
        { rect: [3, 3, 1, 8], key: 'ink' }, { rect: [12, 3, 1, 8], key: 'ink' }, { rect: [8, 3, 1, 8], key: 'ink' },
        { rect: [5, 5, 1, 1], key: 'yellow' }, { rect: [10, 7, 1, 1], key: 'white' },
        { rect: [0, 27, 48, 5], key: 'wood' }, { rect: [0, 27, 48, 1], key: 'ink' },
      ];
    case 'road':
      return [
        { rect: [0, 0, 48, 24], key: 'sky' },
        { rect: [6, 4, 8, 2], key: 'white' }, { rect: [4, 6, 12, 2], key: 'white' },
        { rect: [30, 3, 6, 2], key: 'white' },
        { rect: [0, 18, 48, 6], key: 'leaf' },
        { rect: [0, 24, 48, 8], key: 'wood' }, { rect: [0, 24, 48, 1], key: 'ink' },
        { rect: [6, 28, 6, 1], key: 'bark' }, { rect: [22, 29, 8, 1], key: 'bark' }, { rect: [38, 27, 6, 1], key: 'bark' },
        { rect: [42, 13, 4, 11], key: 'red' }, { rect: [41, 12, 6, 2], key: 'red' }, { rect: [41, 12, 6, 1], key: 'ink' },
        { rect: [43, 16, 2, 1], key: 'ink' },
      ];
    case 'pond':
      return [
        { rect: [0, 0, 48, 20], key: 'sky' },
        { rect: [32, 4, 10, 2], key: 'white' }, { rect: [30, 6, 14, 2], key: 'white' },
        { rect: [0, 15, 48, 5], key: 'leaf' }, { rect: [0, 15, 48, 1], key: 'moss' },
        { rect: [0, 20, 48, 12], key: 'sea' }, { rect: [0, 20, 48, 1], key: 'ink' },
        { rect: [4, 24, 6, 1], key: 'sky' }, { rect: [20, 27, 8, 1], key: 'sky' }, { rect: [36, 23, 6, 1], key: 'sky' },
        { rect: [0, 26, 22, 6], key: 'wood' }, { rect: [0, 26, 22, 1], key: 'ink' },
      ];
    case 'village':
      return [
        { rect: [0, 0, 48, 26], key: 'sky' },
        { rect: [8, 4, 8, 2], key: 'white' }, { rect: [6, 6, 12, 2], key: 'white' },
        { rect: [0, 17, 48, 9], key: 'leaf' }, { rect: [8, 15, 20, 2], key: 'leaf' },
        { rect: [0, 26, 48, 6], key: 'moss' }, { rect: [0, 26, 48, 1], key: 'ink' },
      ];
    default:
      // 日曜特番: 夜の舞台
      return [
        { rect: [0, 0, 48, 26], key: 'dusk' },
        { rect: [0, 0, 5, 26], key: 'red' }, { rect: [43, 0, 5, 26], key: 'red' },
        { rect: [0, 0, 48, 3], key: 'red' }, { rect: [0, 3, 48, 1], key: 'ink' },
        { rect: [0, 26, 48, 6], key: 'bark' }, { rect: [0, 26, 48, 1], key: 'ink' }, { rect: [0, 27, 48, 1], key: 'wood' },
      ];
  }
}

/**
 * 場面の層を作る。
 * @param sprites ドット絵の一覧（src/generated/art.ts の SPRITES）
 */
export function buildScene(spec: SceneSpec, sprites: Record<string, Sprite>): { w: number; h: number; layers: SceneLayer[] } {
  const S = (id: string): Sprite => {
    const s = sprites[id];
    if (!s) throw new Error(`ドット絵がありません: ${id}`);
    return s;
  };
  const layers: SceneLayer[] = background(spec.scene);

  if (spec.scene === 'bakery') layers.push({ sprite: S('kamado'), x: 31, y: 11 });
  if (spec.scene === 'road') layers.push({ sprite: S('ki'), x: 18, y: 6 });
  if (spec.scene === 'village') {
    layers.push({ sprite: S('ie'), x: 26, y: 8 });
    layers.push({ sprite: S('ki'), x: 15, y: 12 });
  }

  const hero = spec.resident ? S(spec.resident) : S('masakaeru');
  const heroY = spec.scene === 'pond' ? 10 : 11;
  layers.push({ sprite: hero, x: 4, y: heroY });
  if (spec.scene === 'bakery') layers.push({ rect: [18, 21, 9, 1], key: 'bark' });
  if (spec.scene === 'pond') {
    // つり竿と糸
    layers.push({ rect: [18, 6, 1, 12], key: 'bark' }, { rect: [19, 5, 10, 1], key: 'bark' }, { rect: [29, 5, 1, 9], key: 'white' });
  }

  if (spec.fuse) {
    layers.push({ sprite: S('fuseda'), x: 25, y: 6 });
    return { w: SCENE_W, h: SCENE_H, layers };
  }

  if (spec.icon) {
    const item = S(spec.icon);
    const iw = item.rows[0]?.length ?? 8;
    const ih = item.rows.length;
    const cx = 32;
    const groundY = spec.scene === 'pond' ? 15 : spec.scene === 'bakery' ? 22 : 26;
    const x = Math.round(cx - iw / 2);
    const y = groundY - ih;
    if (spec.scene === 'bakery') layers.push({ rect: [24, 20, 10, 2], key: 'bark' }, { rect: [24, 22, 10, 1], key: 'ink' });
    layers.push({ sprite: item, x, y, override: spec.burnt ? BURNT : undefined });
    switch (spec.fx) {
      case 'smoke':
        layers.push({ sprite: S('kemuri'), x: x, y: y - 8 }, { sprite: S('kemuri'), x: x + 5, y: y - 15 });
        break;
      case 'zzz':
        layers.push({ sprite: S('zzz'), x: x + iw - 2, y: y - 7 });
        break;
      case 'stars':
        layers.push({ sprite: S('hoshi1'), x: 5, y: heroY - 8 }, { sprite: S('hoshi1'), x: 13, y: heroY - 6 });
        break;
      case 'shine':
        layers.push(
          { rect: [x - 3, y + 1, 1, 3], key: 'yellow' }, { rect: [x - 4, y + 2, 3, 1], key: 'yellow' },
          { rect: [x + iw + 2, y - 2, 1, 3], key: 'white' }, { rect: [x + iw + 1, y - 1, 3, 1], key: 'white' },
        );
        break;
      case 'drip':
        layers.push({ rect: [x + 2, y + ih + 1, 1, 2], key: 'sky' }, { rect: [x + 6, y + ih + 2, 1, 2], key: 'sky' });
        break;
      default:
        break;
    }
  }
  return { w: SCENE_W, h: SCENE_H, layers };
}
