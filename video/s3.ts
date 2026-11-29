/**
 * 説明のショート S3「毎時0分の予想レース」（約17秒。docs/sample/video-plan.pdf の S3。D347）の台本。
 * 毎時の予想レースで、だれも予想していないカモを選び、0分に発走 → ゴール → 「当てたのは1人だけ」。
 * 材料は scripts/remotion-rec.ts の録画（s3。1着になるカモは、同じ塩のサーバーで先に走らせて知っている。ほかの人の予想は撮る前に入れる）。
 */
import type { Short } from './kit.ts';

/** 予想して1着になるカモの枠（字幕と、録画の道具 scripts/remotion-rec.ts の下見の条件の1か所。上のほうの枠で、押すところと出走表の頭がいっしょに見える）。 */
export const S3_WINNER_LANE = 3;

/** S3 の台本（字幕は2行まで。1行10字ほど）。 */
export const S3: Short = {
  id: 's3',
  top: 0,
  end: '遊び方の全部は\n関連動画で',
  scenes: [
    { id: 'list', caption: '毎時0分は\n予想レース（無料）', mark: 'list', plus: 0.3, sec: 3, crop: { x: 0, y: 100, w: 360, h: 300 }, zoom: 1 },
    {
      id: 'pick',
      caption: '当てた人が少ないほど\nもらえる pt が多い',
      mark: 'row',
      plus: 0,
      sec: 3,
      crop: { x: 0, y: 95, w: 360, h: 200 },
      zoom: 1,
      se: [{ file: 'select', at: 1.4 }],
    },
    { id: 'countdown', caption: '0分に発走', mark: 'countdown', plus: 0.5, sec: 2.5, crop: { x: 0, y: 100, w: 360, h: 140 }, zoom: 1 },
    {
      id: 'race',
      caption: `${String(S3_WINNER_LANE)}番、来い！`,
      mark: 'goal',
      plus: -2.5,
      sec: 3,
      crop: { x: 0, y: 100, w: 360, h: 330 },
      zoom: 1,
      se: [{ file: 'finish', at: 2.5 }],
    },
    {
      id: 'result',
      caption: '当てたのは\n1人だけ！',
      mark: 'result',
      plus: 0.3,
      sec: 2.5,
      crop: { x: 0, y: 100, w: 360, h: 160 },
      zoom: 1,
      freeze: true,
      se: [{ file: 'reward', at: 0 }],
    },
  ],
};
