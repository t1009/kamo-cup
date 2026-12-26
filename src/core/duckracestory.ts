/**
 * レースで起きたこと（D400）: 区間のタイムから、先頭から抜かれた・追い上げた・どの区間で離された・わずかな差だった、を見つける。
 * 着順のわけ（duckreason.ts）が、カモの力と調子のほかに、この中からも選ぶ。
 */
import { SECTIONS, type Course, type Section } from './duckcourse.ts';
import { STORY } from './duckreasonwords.ts';
import { SECTION_LABEL } from './duckrace.ts';

/** 文と、{ } に入れる言葉（s は区間・name は勝ったカモ・n は秒）。 */
export interface Story {
  text: string;
  words: { s?: string; name?: string; n?: string };
}

/** 最後の区間で、順位がこれだけ動いたら「追い上げた」「落とした」と言う。 */
const RANK_MOVE = 2;
/** 「あと〇秒」と言う、勝ったカモとの差の上限（秒）。 */
const CLOSE_SEC = 0.3;
/** これより小さい差は「あと0.0秒」になるので、秒を言わない（秒）。 */
const TIE_SEC = 0.05;
/** 「離された」と言う、1つの区間の差の下限（秒）。 */
const GAP_SEC = 0.5;

/** 負けたレースで起きたこと（勝ったとき・区間が1つだけのとき・同じ区間が2回あるコースでは空）。names は出走表の順の名前。 */
export function raceStories(
  { table, order }: { table: readonly (readonly number[])[]; order: readonly number[] },
  me: number,
  course: { segments: readonly Pick<Course['segments'][number], 'kind'>[] },
  names: readonly string[],
): Story[] {
  const kinds = course.segments.map((g) => g.kind);
  const winner = order[0]!;
  const last = kinds.at(-1);
  if (winner === me || last === undefined || kinds.length < 2 || new Set(kinds).size < kinds.length) return [];
  const time = (i: number, s: Section): number => table[i]?.[SECTIONS.indexOf(s)] ?? 0;
  const total = (i: number): number => kinds.reduce((sum, s) => sum + time(i, s), 0);
  const before = (i: number): number => total(i) - time(i, last);
  const place = order.indexOf(me) + 1;
  const rankBefore = 1 + order.filter((i) => before(i) < before(me)).length;
  const s = SECTION_LABEL[last];
  const name = names[winner] ?? '';
  const out: Story[] = [];
  if (rankBefore === 1) out.push({ text: STORY.led, words: { s } });
  else if (place - rankBefore >= RANK_MOVE) out.push({ text: STORY.dropped, words: { s } });
  if (rankBefore - place >= RANK_MOVE) out.push({ text: STORY.chased, words: { s } });
  const behind = total(me) - total(winner);
  if (behind < TIE_SEC) out.push({ text: STORY.tie, words: { name } });
  else if (behind <= CLOSE_SEC) out.push({ text: STORY.close, words: { name, n: behind.toFixed(1) } });
  const lost = (x: Section): number => time(me, x) - time(winner, x);
  const worst = kinds.toSorted((a, b) => lost(b) - lost(a))[0]!;
  if (lost(worst) >= GAP_SEC) out.push({ text: STORY.gap, words: { s: SECTION_LABEL[worst], name, n: lost(worst).toFixed(1) } });
  return out;
}
