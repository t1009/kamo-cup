/**
 * 引退のわけ（D459 の8周目）。結果の画面と、お別れの場面に出す。
 * duckrace.ts の retireNote に、最後の大舞台を走ったカモのわけと、「挑んだ負けは数えない」（版35。D458）の説明を足す。
 * 辛口レビューの「着順の列では3回続いているのに、なぜそこで引退しなかったのか。例外があるなら書け」。
 */
import { isForgiven } from './duckdare.ts';
import { finalName, retireNote, type Career } from './duckrace.ts';

/** わけの文の、続きの負けで引退したときの決まった言い方。 */
const STREAK_NOTE = /^(\d)着以下が\d回続いたので/;

/** 最後の続きの負け（from 着以下）の中に、数えなかった負けがあるか（数え方を知らないと、着順の列と合わないように見える）。 */
function looksLonger(c: Career, from: number): boolean {
  const streak = c.races.slice(c.races.findLastIndex((race) => race.place < from) + 1);
  return streak.some((race) => isForgiven(c, race, from));
}

/** 最後の1戦で優勝して終わったか（endReason の kanso は「G1 を勝ったことのあるカモの引退」なので、最後の1戦で負けた日も入っている）。 */
export function crownedNow(c: Career): boolean {
  const last = c.races.at(-1);
  return c.endReason === 'kanso' && last?.stage === 'kessho' && last.place === 1;
}

/** 引退のわけ（上から順に出す行。自分で決めた引退など、わけのないときは空）。 */
export function retireReasons(c: Career): string[] {
  const cup = c.races.at(-1)?.cup;
  if (cup !== undefined) return [`${finalName(cup)} を走ったので、これで引退です`];
  const note = retireNote(c);
  if (!note) return [];
  const from = STREAK_NOTE.exec(note)?.[1];
  return from !== undefined && looksLonger(c, Number(from)) ? [note, '格上や G1 に挑んだ負けは、続きに数えていません'] : [note];
}
