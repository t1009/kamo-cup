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
export const TALK_GAP_MS = 1100;
/** 1行出したあと、順位を見て言う行・自分のカモのゴールの行が出るまでにあける時間（ミリ秒。先頭に立った1秒あとに「先頭へ！」と言っていた。D459）。 */
export const TALK_TURN_GAP_MS = 700;
/** 大事でない行を、待たせてよい時間（ミリ秒。これより古いと絵とずれるので捨てる。行はコアで間をあけて置いてあるので、待つのは2倍で見るときくらい。D460）。 */
export const TALK_STALE_MS = 600;
/** 大事な行を、待たせてよい時間（ミリ秒。自分のカモの行でも、これより遅れると絵と食いちがう。D459・D460）。 */
export const TALK_KEY_STALE_MS = 1200;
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
  /** 直線で、そのときの順位を見て言う行（待っている行を捨てて、次に出す。いま出ている行は、読めるだけ残す。D459）。 */
  turn?: boolean;
  /** 自分のカモのゴールの行（1着のゴールの行のあとにだけは出す。D459）。 */
  own?: boolean;
  /** その行が先頭だと言っているカモ（出走表の添字）。出すときに先頭が替わっていたら、出さない（D459）。 */
  lead?: number;
}

/** 待っている行（来た時刻つき）と、最後に出した時刻。 */
export interface TalkQueue {
  wait: (TalkItem & { at: number })[];
  lastAt: number;
  /** ゴールの行を入れた（このあとの行は出さない）。 */
  over?: boolean;
  /** いま出ている行は、すぐ出した行か（自分のカモのハプニングなど。次の行まで、ふつうの間をあける。D459）。 */
  held?: boolean;
}

/** 実況の1行を待ちに入れる（あふれたら、大事でない古い行から捨てる。大事な行だけなら古い行から）。 */
export function pushTalk(q: TalkQueue, item: TalkItem, now: number): TalkQueue {
  if (q.over && !item.own) return q;
  // 僅差の2着では、1着のゴールの行がまだ待っている。それは捨てない（だれが勝ったかを言わなくなる）
  if (item.turn ?? item.own) return { ...q, wait: [...q.wait.filter((w) => w.goal), { ...item, at: now }] };
  if (item.first) return { wait: [{ ...item, at: now }], lastAt: -Infinity, ...(item.goal ? { over: true } : {}) };
  const wait = [...q.wait, { ...item, at: now }];
  while (wait.length > TALK_WAIT_MAX) {
    const k = wait.findIndex((w) => !w.key);
    wait.splice(k >= 0 ? k : 0, 1);
  }
  return { ...q, wait };
}

/** いま出す行（なければ null）と、そのあとの待ち。古くなった大事でない行と、いまの先頭 front と食いちがう行は、ここで捨てる。 */
export function nextTalk(q: TalkQueue, now: number, front?: number): { show: TalkItem | null; q: TalkQueue } {
  const fresh = (w: TalkQueue['wait'][number]): boolean => w.own === true || now - w.at <= (w.key ? TALK_KEY_STALE_MS : TALK_STALE_MS);
  const wait = q.wait.filter((w) => fresh(w) && (w.lead === undefined || front === undefined || w.lead === front));
  const quick = wait[0]?.own ?? (wait[0]?.turn && !q.held);
  const gap = quick ? TALK_TURN_GAP_MS : TALK_GAP_MS;
  if (!wait.length || now - q.lastAt < gap) return { show: null, q: { ...q, wait } };
  const [head, ...rest] = wait;
  return {
    show: { html: head!.html, key: head!.key, ...(head!.quiet ? { quiet: true } : {}) },
    q: { ...q, wait: rest, lastAt: now, held: head!.first === true },
  };
}

/**
 * 実況が来たとき（レースの絵と同じ tick）に、待ちに入れずその場で鳴らす音。自分のカモが転んだときの「ずっこけ」の音（D198）だけ。
 * D376（持ち主の「コケたときの効果音がずれている」）: 前は実況の行が出るときに鳴らしていたので、待ちの分（TALK_GAP_MS ずつ）だけ転んだ絵より遅れていた。
 */
export function eventSfx(event: { hap?: Happening }, mine: boolean): 'trip' | null {
  return event.hap === 'trip' && mine ? 'trip' : null;
}
