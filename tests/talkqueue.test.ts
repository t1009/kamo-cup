/**
 * 実況の出し方（D330。持ち主の「実況の発言が流れすぎてる」。辛口レビュー第5回の「実況が絵と食い違う」）のテスト。
 * これまでは、実況が出るたびにすぐ上に足していたので、1秒に何行も流れ、読む前に消え、遅れて読むと絵とずれていた。
 * - 1行出したら、次は TALK_GAP_MS あける
 * - 待っているうちに古くなった、大事でない行（ほかのカモのひとことなど）は捨てる（絵とずれるので）
 * - 自分のカモの行・ハプニングは捨てない
 * - 待ちは TALK_WAIT_MAX 行まで（あふれたら、大事でない古い行から捨てる）
 */
import { describe, expect, it } from 'vitest';
import { TALK_GAP_MS, TALK_STALE_MS, TALK_WAIT_MAX, eventSfx, nextTalk, pushTalk, type TalkQueue } from '../src/web/duck/talkqueue.ts';

/** 空の待ち。 */
const empty = (): TalkQueue => ({ wait: [], lastAt: -Infinity });

describe('実況の出し方（D330）', () => {
  it('続けて来ても、1行ずつ TALK_GAP_MS あけて出す', () => {
    let q = empty();
    q = pushTalk(q, { html: 'a', key: true }, 0);
    q = pushTalk(q, { html: 'b', key: true }, 100);
    const s1 = nextTalk(q, 100);
    expect(s1.show?.html).toBe('a');
    const s2 = nextTalk(s1.q, 100 + TALK_GAP_MS - 1);
    expect(s2.show).toBeNull();
    const s3 = nextTalk(s2.q, 100 + TALK_GAP_MS);
    expect(s3.show?.html).toBe('b');
  });

  it('待っているうちに古くなった、大事でない行は捨てる。大事な行（自分のカモ・ハプニング）は捨てない', () => {
    let q = empty();
    q = pushTalk(q, { html: 'first', key: false }, 0);
    q = nextTalk(q, 0).q;
    q = pushTalk(q, { html: 'old-chat', key: false }, 10);
    q = pushTalk(q, { html: 'mine', key: true }, 20);
    const s = nextTalk(q, 10 + TALK_STALE_MS + 1);
    expect(s.show?.html).toBe('mine');
    expect(s.q.wait).toHaveLength(0);
  });

  it('待ちは TALK_WAIT_MAX 行まで。あふれたら大事でない古い行から捨てる', () => {
    let q = empty();
    q = pushTalk(q, { html: 'shown', key: false }, 0);
    q = nextTalk(q, 0).q;
    q = pushTalk(q, { html: 'mine', key: true }, 1);
    for (let k = 0; k < TALK_WAIT_MAX + 2; k++) q = pushTalk(q, { html: `chat${k}`, key: false }, 2 + k);
    expect(q.wait).toHaveLength(TALK_WAIT_MAX);
    expect(q.wait[0]!.html).toBe('mine');
    expect(q.wait.at(-1)!.html).toBe(`chat${TALK_WAIT_MAX + 1}`);
  });

  it('待ちがなければ何も出さない', () => {
    expect(nextTalk(empty(), 1000).show).toBeNull();
  });
});

describe('転んだ音（D376。持ち主の「コケたときの効果音がずれている」）', () => {
  it('自分のカモが転んだ実況が来たら、待ちに入れずにその場で鳴らす音を返す（前は実況の行が出るときに鳴らし、待ちの分だけ転んだ絵より遅れていた）', () => {
    expect(eventSfx({ hap: 'trip' }, true)).toBe('trip');
  });

  it('ほかのカモが転んだときと、転んだ以外の実況は、その場では鳴らさない（実況の行が出るときの音だけ）', () => {
    expect(eventSfx({ hap: 'trip' }, false)).toBeNull();
    expect(eventSfx({ hap: 'pan' }, true)).toBeNull();
    expect(eventSfx({}, true)).toBeNull();
  });

  it('その場で鳴らした行は、欄に出すときの文字送りの音を鳴らさない印（quiet）を持ったまま出る（ずっこけの音に文字送りの音が重ならない）', () => {
    const q = pushTalk(empty(), { html: 'trip-line', key: true, quiet: true }, 0);
    expect(nextTalk(q, 0).show).toEqual({ html: 'trip-line', key: true, quiet: true });
    expect(nextTalk(pushTalk(empty(), { html: 'line', key: true }, 0), 0).show).toEqual({ html: 'line', key: true });
  });
});
