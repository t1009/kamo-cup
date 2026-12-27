/**
 * 実況の出し方（D330。持ち主の「実況の発言が流れすぎてる」。辛口レビュー第5回の「実況が絵と食い違う」）。
 * 実況が出るたびにすぐ足すと、1秒に何行も流れて読めず、遅れて読むと絵とずれる。そこで、
 * 1行出したら TALK_GAP_MS あけ、待っているうちに古くなった大事でない行は捨てる（自分のカモの行・ハプニングは捨てない）。
 * 時刻はミリ秒（画面の時計。レースの速さとは別）。
 * D419: 履歴の欄（D332）をやめて1行だけにしたので、1行を長く出し、絵と合わなくなった行は早めに捨てる。
 * D376: 実況が来たとき（絵と同じ tick）に、待ちに入れずその場で鳴らす音（eventSfx）もここで決める。
 */
import type { Happening } from '../../core/duckrace.ts';

/** 1行出したあと、次の行まであける時間（ミリ秒）。 */
export const TALK_GAP_MS = 1300;
/** 大事でない行を、待たせてよい時間（ミリ秒。これより古いと絵とずれるので捨てる）。 */
export const TALK_STALE_MS = 1500;
/** 待たせておく行の数の上限。 */
export const TALK_WAIT_MAX = 2;

/** 実況の1行（key は大事な行: スタート・自分のカモの行・ハプニング。quiet は、その場で音を鳴らしたので、欄に出すときの文字送りの音を鳴らさない行、first は待っている行を捨てて先に出す行＝覚醒・自分のカモのハプニング・ゴール。D418・D419）。 */
export interface TalkItem {
  html: string;
  key: boolean;
  quiet?: boolean;
  first?: boolean;
  /** 1着のゴールの行（出したあとは、もう行をかえない。D419）。 */
  goal?: boolean;
}

/** 待っている行（来た時刻つき）と、最後に出した時刻。 */
export interface TalkQueue {
  wait: (TalkItem & { at: number })[];
  lastAt: number;
  /** ゴールの行を入れた（このあとの行は出さない）。 */
  over?: boolean;
}

/** 実況の1行を待ちに入れる（あふれたら、大事でない古い行から捨てる。大事な行だけなら古い行から）。 */
export function pushTalk(q: TalkQueue, item: TalkItem, now: number): TalkQueue {
  if (q.over) return q;
  if (item.first) return { wait: [{ ...item, at: now }], lastAt: -Infinity, ...(item.goal ? { over: true } : {}) };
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
  return { show: { html: head!.html, key: head!.key, ...(head!.quiet ? { quiet: true } : {}) }, q: { ...q, wait: rest, lastAt: now } };
}

/**
 * 実況が来たとき（レースの絵と同じ tick）に、待ちに入れずその場で鳴らす音。自分のカモが転んだときの「ずっこけ」の音（D198）だけ。
 * D376（持ち主の「コケたときの効果音がずれている」）: 前は実況の行が出るときに鳴らしていたので、待ちの分（TALK_GAP_MS ずつ）だけ転んだ絵より遅れていた。
 */
export function eventSfx(event: { hap?: Happening }, mine: boolean): 'trip' | null {
  return event.hap === 'trip' && mine ? 'trip' : null;
}
