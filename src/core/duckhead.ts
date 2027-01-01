/**
 * 引退の見出しの決まり（D423。持ち主の「G1の3着以上じゃないと着順出すべきじゃないよね。KAMOCUPもそうだけど」）。
 * G1・KAMO CUP・KAMO DERBY の着順を見出しに出すのは、3着以内だけ。4着以下なら、いちばん大きな勝ち、それもなければ「G1 出走」。
 * 見出しはサーバーと端末の記録に文字で残っているので、前の記録も、読むときにここを通す。
 */
import type { Stage } from './duckrace.ts';

/** 見出しに着順を出す、いちばん下の着順。 */
const HONOR_PLACE = 3;
/** 1勝もできずに引退したカモの見出し。 */
export const MAIDEN_HEAD = '未勝利のまま引退';
/** 着順の見出し（「G1 5着」）と、出走だけの見出し（「G1 出走」）。 */
const PLACED = /^(G1|KAMO CUP|KAMO DERBY) (\d+)着$/;
const RAN = / 出走$/;

/** 見出しに使う、1戦の記録（着順の帯と同じ形）。 */
export interface HeadRace {
  stage: Stage;
  place: number;
  cup?: number;
}

/** いちばん大きな勝ちの見出し（「G1 優勝」「G2 勝ち」「G3 勝ち」）。重賞を勝っていなければ null。KAMO CUP の勝ちは、別の見出しがあるので数えない。 */
export function bestWinHead(races: readonly HeadRace[]): string | null {
  const won = new Set(races.filter((race) => race.place === 1 && race.cup === undefined).map((race) => race.stage));
  if (won.has('kessho')) return 'G1 優勝';
  if (won.has('g2')) return 'G2 勝ち';
  return won.has('junkessho') ? 'G3 勝ち' : null;
}

/** 着順が4着以下の見出しを、いちばん大きな勝ちか「〇〇 出走」に直す。ほかの見出しはそのまま。 */
export function honorHead(head: string, races: readonly HeadRace[]): string {
  const placed = PLACED.exec(head);
  if (!placed || Number(placed[2]) <= HONOR_PLACE) return head;
  return bestWinHead(races) ?? `${placed[1]!} 出走`;
}

/** 引退カードとお別れの見出し（D459）: G1 を勝ったカモは、最後の大舞台で負けても（2着・3着でも）「G1 優勝」。端末のカードと、シェア先の絵で、同じものを使う。 */
export const crownHead = (head: string, races: readonly HeadRace[]): string => (bestWinHead(races) === 'G1 優勝' && !head.endsWith('優勝') ? 'G1 優勝' : head);

/** サーバーに残っている記録（見出しと、着順の帯の JSON）から、見せる見出しを作る。 */
export const storedHead = (run: { head: string; strip: string }): string => honorHead(run.head, JSON.parse(run.strip) as HeadRace[]);

/** シェアの文に入れる形（「重賞まで」→「重賞まで勝ち上がった」、「G1 2着」→「G1 で2着」、「G1 出走」→「G1 に出走」）。重賞の勝ちは、勝ったレースの名前が前にあるので空。 */
export function reachWords(head: string): string {
  if (head.endsWith('まで')) return `${head}勝ち上がった`;
  if (head.endsWith(' 勝ち')) return '';
  return head.replace(PLACED, '$1 で$2着').replace(RAN, ' に出走');
}

/** 引退カードの色と姿（優勝は金の札で喜ぶ・未勝利はしょんぼり・ほかはふつう）。見出しと食いちがわないように、見出しから決める。 */
export function headTone(head: string): 'win' | 'good' | 'bad' {
  if (head.endsWith('優勝')) return 'win';
  return head === MAIDEN_HEAD ? 'bad' : 'good';
}
