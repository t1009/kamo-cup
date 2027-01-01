/**
 * 読み当ての手がかり（D461）: 一生のレースの記録から、画面に出たものだけを数える。長く走ったカモほど、数がそろう。
 * 前の手がかり（最近3戦の区間の順位・天気ごとの平均の着順。D460）は、すなおに読んでも3問とも当たるのが29%で、何戦育てても変わらなかった。この数え方だと71%（8戦まで47%・14戦から77%）。
 */
import { happyDays, traitCounts, type Clues } from './duckmemo.ts';
import { SECTIONS, type Quirk, type Section, type Weather } from './duckrace.ts';

/** 一生の手がかり。 */
export interface LifeClues {
  /** 区間ごとの、いい走りをした日の数（練習の手ごたえが◎だったか、その区間でいちばん速かった）。 */
  shone: Record<Section, number>;
  /** 天気ごとの、走った数と、走りながら楽しそうだった数。 */
  weather: Record<Weather, { runs: number; happy: number }>;
  /** 見えた性格と、見えた回数（よく見えた順）。 */
  traits: { trait: Quirk; count: number }[];
}

/** その日、その区間でいい走りをしたか（順位は、結果の表のタイムでつけたもの。古い記録にはないので、前の順位で）。 */
const hasShone = (day: Clues, section: Section): boolean =>
  (day.feel?.section === section && day.feel.mark === '◎') || (day.tableRanks ?? day.sectionRanks)?.[SECTIONS.indexOf(section)] === 1;

/** 一生のレースの記録から、読み当ての手がかりを数える。 */
export function lifeClues(races: readonly { clues?: Clues }[]): LifeClues {
  const days = races.flatMap(({ clues }) => (clues ? [clues] : []));
  const shoneOn = (section: Section): number => days.filter((day) => hasShone(day, section)).length;
  const under = (weather: Weather): { runs: number; happy: number } => ({
    runs: days.filter((day) => day.weather === weather).length,
    happy: happyDays(days, weather),
  });
  return {
    shone: { run: shoneOn('run'), swim: shoneOn('swim'), fly: shoneOn('fly') },
    weather: { hare: under('hare'), ame: under('ame'), kaze: under('kaze') },
    traits: traitCounts(days),
  };
}
