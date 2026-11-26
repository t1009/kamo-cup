/**
 * 実況の出し方（D330。持ち主の「実況の発言が流れすぎてる」。辛口レビュー第5回の「実況が絵と食い違う」）。
 * 実況が出るたびにすぐ足すと、1秒に何行も流れて読めず、遅れて読むと絵とずれる。そこで、
 * 1行出したら TALK_GAP_MS あけ、待っているうちに古くなった大事でない行は捨てる（自分のカモの行・ハプニングは捨てない）。
 * 時刻はミリ秒（画面の時計。レースの速さとは別）。
 * D332: 出した行は欄に残り、さかのぼって読めるようになったので、間を少しつめ、捨てるのも控えめにした。
 */

/** 1行出したあと、次の行まであける時間（ミリ秒）。 */
export const TALK_GAP_MS = 800;
/** 大事でない行を、待たせてよい時間（ミリ秒。これより古いと絵とずれるので捨てる）。 */
export const TALK_STALE_MS = 2400;
/** 待たせておく行の数の上限。 */
export const TALK_WAIT_MAX = 4;

/** 実況の1行（key は大事な行: スタート・自分のカモの行・ハプニング。trip は自分のカモが転んだ行で、出すときの音が変わる）。 */
export interface TalkItem {
  html: string;
  key: boolean;
  trip?: boolean;
}

/** 待っている行（来た時刻つき）と、最後に出した時刻。 */
export interface TalkQueue {
  wait: (TalkItem & { at: number })[];
  lastAt: number;
}

/** 実況の1行を待ちに入れる（あふれたら、大事でない古い行から捨てる。大事な行だけなら古い行から）。 */
export function pushTalk(q: TalkQueue, item: TalkItem, now: number): TalkQueue {
  const wait = [...q.wait, { ...item, at: now }];
  while (wait.length > TALK_WAIT_MAX) {
    const k = wait.findIndex((w) => !w.key);
    wait.splice(k >= 0 ? k : 0, 1);
  }
  return { ...q, wait };
}

/** いま出す行（なければ null）と、そのあとの待ち。古くなった大事でない行は、ここで捨てる。 */
export function nextTalk(q: TalkQueue, now: number): { show: TalkItem | null; q: TalkQueue } {
  const wait = q.wait.filter((w) => w.key || now - w.at <= TALK_STALE_MS);
  if (!wait.length || now - q.lastAt < TALK_GAP_MS) return { show: null, q: { ...q, wait } };
  const [head, ...rest] = wait;
  return { show: { html: head!.html, key: head!.key, ...(head!.trip ? { trip: true } : {}) }, q: { wait: rest, lastAt: now } };
}
