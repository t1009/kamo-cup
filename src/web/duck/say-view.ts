/**
 * 出走前の、カモのひとこと（D456）。前のレースの結果で変わる。前は、やる気だけで決まり、4戦目からの8割で「いまなら、勝てる！」のままだった。
 * 隠れている答えや、勝てるかどうかは言わない。
 */
import { clockGap } from '../../core/duckclock.ts';
import type { Memo } from '../../core/duckmemo.ts';
import { reachesG1 } from '../../core/duckgrades.ts';
import { rulesOf, SECTIONS, type Career, type Section } from '../../core/duckrace.ts';
import { tailRunBy } from '../../core/streak.ts';

/** 前のレースで分けた、カモのひとこと（日本語。同じことが続く日は、順に使う）。 */
export const LINES = {
  /** 上のクラスに上がった。 */
  up: ['上のクラスだ！ わくわくする', '相手が強そう。燃えてきた！'],
  /** 勝った（クラスは同じ）。 */
  won: ['この調子で、もう1つ！', '勝つのって、気持ちいい！'],
  /** 2着。 */
  close: ['くやしい！ あと少しだった', 'こんどは、前でゴールしたい'],
  /** 大きく負けた。 */
  beaten: ['まだ、あきらめないよ', '顔を洗って、出直しだ！'],
  /** 勝てない日が続いている。 */
  dry: ['いっしょに、1つ勝とう', 'そろそろ、勝ちたいな', 'きょうは、いい風だ'],
  /** とくに何もなかった。 */
  usual: ['いつでも、いけるよ', '走りたいな！'],
} as const satisfies Record<string, readonly string[]>;
/** いちばん得意な区間が読めたときの、カモのひとこと。 */
const BEST_SURE: Record<Section, string> = { run: '陸なら、まかせて！', swim: '水なら、まかせて！', fly: '空なら、まかせて！' };

/** 「大きく負けた」と言う、いちばん上の着順。 */
const BEATEN_FROM = 6;
/** 2着でも、これより大きく離されていたら「あと少し」とは言わない（1着との差。レースの時計の秒）。 */
const CLOSE_SEC = 1.5;
/** 「勝てない日が続いている」と言う、続けて負けた数。 */
const DRY_RACES = 4;

/** 前のレースで、いまのクラスに上がったか。G1 のクラスは、2着で上がる日（G2）も、上がったあとに勝つ日もあるので、上がる着順をその前にとっていないかを見る。 */
function hasRisen(c: Career): boolean {
  const last = c.races.at(-1)!;
  if (c.stage !== 'kessho') return last.place === 1;
  return !c.races.slice(0, -1).some((r) => r.stage === 'kessho' || reachesG1(rulesOf(c), 0, r.stage, r.place)) && last.stage !== 'kessho';
}

/** 前のレースが、どれにあたるか。 */
function kindOf(c: Career): keyof typeof LINES {
  const { races } = c;
  const last = races.at(-1)!;
  if (hasRisen(c)) return 'up';
  if (last.place === 1) return 'won';
  if (tailRunBy(races, (r) => r.place > 1) >= DRY_RACES) return 'dry';
  if (last.place === 2) return (clockGap(last) ?? 0) <= CLOSE_SEC ? 'close' : 'usual';
  return last.place >= BEATEN_FROM ? 'beaten' : 'usual';
}

/** 出走前の、カモのひとこと（日本語）。 */
export function sayText(c: Career, memo: Memo): string {
  if (c.races.length === 0) return 'はじめてのレース！';
  const kind = kindOf(c);
  // 手がかりが少ないうちの◎は、当たらないので言わない（D453）
  const best = kind === 'usual' ? SECTIONS.find((s) => memo.sections[s].grade === '◎' && memo.sections[s].sure) : undefined;
  const lines = LINES[kind];
  return best ? BEST_SURE[best] : lines[c.races.length % lines.length]!;
}
