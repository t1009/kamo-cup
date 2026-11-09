import { spriteToSvg, spriteRects, spriteSize, sceneToSvg, silhouette } from '../pixel/svg.ts';
import { PALETTES, SPRITES } from './art.ts';
(globalThis as any).ART = { PALETTES, SPRITES, spriteToSvg, spriteRects, spriteSize, sceneToSvg, silhouette };
