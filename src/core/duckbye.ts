/**
 * お別れの、思い出の場面のならび（D460。辛口レビューの「別れが箇条書きだ」）。
 * 一生の思い出の行（duckending.ts）を、1つずつ、その日の景色で見せるための、場面の種類・何戦目の話か・天気・いちばんの勝ちか。絵は src/pixel/bye-stage.ts、画面は src/web/duck/ending-view.ts。
 */
import { brightest, careerMemories, type Memory } from './duckending.ts';
import type { Career } from './duckrace.ts';

/** 景色: デビュー・勝ち・頂点・惜しい負け・ほかの負け・最後の大舞台・育っていくころ・夕日の道。 */
export type ByeView = 'debut' | 'won' | 'crown' | 'close' | 'lost' | 'cup' | 'grow' | 'leave';

/** 思い出の1つの場面。n は、何戦目の話か（そこまでの戦績のマスを出す）。 */
export interface ByeScene {
  memory: Memory;
  n: number;
  view: ByeView;
  isRainy: boolean;
  isPeak: boolean;
}

/** 行の種類ごとの景色（着順で変わるものは viewOf で決める）。 */
const VIEWS: Record<Memory['key'], ByeView> = {
  debut: 'debut',
  debutWin: 'won',
  firstWin: 'won',
  reach: 'grow',
  climb: 'grow',
  awake: 'close',
  comeback: 'won',
  bigWin: 'won',
  photoWin: 'won',
  streak: 'won',
  photoLoss: 'close',
  waza: 'grow',
  cured: 'grow',
  g1close: 'close',
  gradedClose: 'close',
  g1tries: 'lost',
  g1win: 'crown',
  final: 'close',
  bestWin: 'won',
  notYet: 'grow',
  races: 'leave',
};

/** 惜しい負けの景色（すぐ前に、勝ったカモがいる）にする、いちばん下の着順。 */
const CLOSE_PLACE = 3;
/** その行の景色。 */
function viewOf({ key, place, cup }: Memory): ByeView {
  if (key === 'final' && cup !== undefined) return place === 1 ? 'crown' : 'cup';
  if (key === 'final' && (place ?? 0) > CLOSE_PLACE) return 'lost';
  return key === 'awake' && place === 1 ? 'won' : VIEWS[key];
}

/** お別れの場面を、出す順に。 */
export function byeScenes(c: Career): ByeScene[] {
  const best = brightest(c);
  let n = 1;
  return careerMemories(c).map((memory): ByeScene => {
    const isStart = memory.key === 'debut' || memory.key === 'debutWin';
    // 何戦目の話でもない行（「いちばん強くなるのは、まだこれから」など）は、前の場面のつづき
    n = Math.max(n, isStart ? 1 : (memory.n ?? n));
    const isPeak = memory.key === best?.key && n === best.n;
    return { memory, n, view: viewOf(memory), isRainy: memory.key !== 'races' && c.races[n - 1]?.weather === 'ame', isPeak };
  });
}
