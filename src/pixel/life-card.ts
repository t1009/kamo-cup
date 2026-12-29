/** 「競走ガモに生まれたら」（D430）の結果のカード（1200×630。X のリンクの絵と、保存する画像）。 */
import type { Life } from '../core/life.ts';
import type { Story } from '../core/lifestory.ts';
import { drawBird } from './bird.ts';
import { drawCells } from './life-scene.ts';
import { drawWordmark } from './logo.ts';
import { Raster } from './raster.ts';
import { drawRight, drawShadowed, fitScale } from './text-lay.ts';
import { drawText } from './text.ts';

export const LIFE_CARD_W = 1200;
export const LIFE_CARD_H = 630;
/** 右の列の、左のはしと幅。 */
const COLUMN_X = 440;
const COLUMN_W = LIFE_CARD_W - 32 - COLUMN_X;

/** 左の絵（夕方の池と、その後のカモ）。 */
function drawScene(r: Raster, look: number, happy: boolean): void {
  r.rect(32, 32, 380, 566, 'rose');
  r.rect(270, 80, 84, 84, 'yellow');
  r.rect(32, 330, 380, 110, 'sea');
  for (let k = 0; k < 9; k++) r.rect(50 + ((k * 97) % 326), 350 + ((k * 41) % 80), 36, 6, 'orange');
  r.rect(32, 440, 380, 158, 'moss');
  for (let k = 0; k < 12; k++) r.rect(48 + ((k * 83) % 340), 470 + ((k * 37) % 110), 14, 7, 'leaf');
  drawBird(r, { look, frame: happy ? 'joy' : 'smile' }, 78, 214, 18);
}

/** 結果のカードを描く。title は、カードの上の小さい題（「競走ガモに生まれたら」）。 */
export function renderLifeCard(life: Life, story: Story, title: string): Raster {
  const r = new Raster(LIFE_CARD_W, LIFE_CARD_H, 'night');
  const { career, round } = life;
  r.frame(12, 12, LIFE_CARD_W - 24, LIFE_CARD_H - 24, 8, 'cream');
  drawScene(r, career.look, story.wins > 0);
  // 何回目の一生かも書く（もう一度を何回も押して出した珍しさと、1回目の珍しさを、同じに見せない）
  drawText(r, round > 0 ? `${title}（${String(round + 1)}回目）` : title, COLUMN_X, 40, 'stone', 2);
  const name = `${career.name}は、`;
  drawText(r, name, COLUMN_X, 84, 'white', fitScale(name, COLUMN_W, [3, 2]));
  for (const [k, line] of [story.title[0], `${story.title[1]}一生`].entries())
    drawShadowed(r, line, COLUMN_X, 146 + k * 88, ['yellow', 'bark'], fitScale(line, COLUMN_W - 8, [5, 4, 3]));
  r.rect(COLUMN_X, 332, COLUMN_W, 84, 'yellow');
  drawText(r, `約${story.oneIn.toLocaleString('ja-JP')}羽に1羽`, COLUMN_X + 16, 342, 'ink', 4);
  drawRight(r, `${String(career.races.length)}戦${String(story.wins)}勝`, COLUMN_X + COLUMN_W - 16, 358, 'ink', 2);
  drawCells(r, career.races, { x: COLUMN_X, y: 432, width: 32, height: 40, perRow: 20 });
  drawText(r, 'その後', COLUMN_X, 494, 'sky', 2);
  drawText(r, story.after.join(''), COLUMN_X + 112, 494, 'white', 2);
  drawWordmark(r, 'KAMO CUP', COLUMN_X, 546, {
    scale: 2,
    top: 'yellow',
    bottom: 'orange',
    outline: 'ink',
    outlineWidth: 2,
    shadow: 'red',
    shadowOffset: 2,
    highlight: 'white',
    bold: true,
  });
  drawRight(r, '次は、自分で育てる　kamocup.app', COLUMN_X + COLUMN_W, 560, 'cream', 1);
  return r;
}
