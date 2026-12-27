/**
 * 絵のすぐ下の1行の実況（D419）のテスト。持ち主の「ちょっと字幕が邪魔だなあ」「下の実況履歴要るんですか？そうなると」。
 * 履歴の欄（D332）をやめて1行だけにしたので、読めるだけ長く出し、絵と合わない行は出さない。
 */
import { describe, expect, it } from 'vitest';
import { captionHtml, shotHtml } from '../src/web/duck/caption.ts';
import { talkItem } from '../src/web/duck/talk-line.ts';
import { nextTalk, pushTalk, TALK_GAP_MS, type TalkQueue } from '../src/web/duck/talkqueue.ts';

/** ゴールの前の実況の1行（自分のカモの行にするかは mine で）。 */
const event = { tick: 40, who: 'kitsune' as const, text: '石につまずいて、ころん！', i: 2 };

describe('1行の実況', () => {
  it('1行を1.3秒以上は出しておく', () => {
    expect(TALK_GAP_MS).toBeGreaterThanOrEqual(1300);
  });

  it('自分のカモのハプニングは、待っている行を捨てて、すぐ出す（絵と合わせる）', () => {
    const waiting: TalkQueue = { wait: [{ html: 'old', key: false, at: 0 }], lastAt: 0 };
    const item = talkItem({ ...event, hap: 'trip' }, { mine: true, quiet: false, goal: false });
    expect(nextTalk(pushTalk(waiting, item, 10), 10).show?.html).toContain('ころん');
  });

  it('ほかのカモのハプニングと、自分のカモのふつうの行は、順番を待つ', () => {
    expect(talkItem({ ...event, hap: 'trip' }, { mine: false, quiet: false, goal: false }).first).toBe(false);
    expect(talkItem(event, { mine: true, quiet: false, goal: false }).first).toBe(false);
  });

  it('ゴールの行は、捨てずにすぐ出す', () => {
    const goal = talkItem({ ...event, i: undefined }, { mine: false, quiet: false, goal: true });
    expect([goal.key, goal.first]).toEqual([true, true]);
  });

  it('ゴールの行が出たあとは、ほかのカモのひとことで消さない', () => {
    const goal = talkItem({ ...event, i: undefined }, { mine: false, quiet: false, goal: true });
    const chat = talkItem(event, { mine: false, quiet: false, goal: false });
    const shown = nextTalk(pushTalk({ wait: [], lastAt: -Infinity }, goal, 0), 0).q;
    expect(nextTalk(pushTalk(shown, chat, 10), 9000 + TALK_GAP_MS).show).toBeNull();
    expect(nextTalk(pushTalk(shown, chat, 9000), 9000).show).toBeNull();
  });

  it('帯は、読み上げにも伝わる（role="log"）', () => {
    expect(captionHtml()).toMatch(/data-caption[^>]*role="log"/);
  });

  it('寄ったカモの札は、先頭と1着だけ。自分のカモに寄ったときは出さない（▼で分かる）', () => {
    const duck = { lane: 3, name: 'モナカ' };
    expect(shotHtml({ i: 0, kind: 'lead' }, duck)).toMatch(/先頭.*モナカ/s);
    expect(shotHtml({ i: 0, kind: 'winner' }, duck)).toMatch(/1着.*モナカ/s);
    expect(shotHtml({ i: 0, kind: 'mine' }, duck)).toBe('');
    expect(shotHtml({ i: 0, kind: 'start' }, duck)).toBe('');
    expect(shotHtml(null, duck)).toBe('');
  });

  it('カモの名前は、HTML として読まれない', () => {
    expect(shotHtml({ i: 0, kind: 'lead' }, { lane: 1, name: '<b>x' })).not.toContain('<b>x');
  });
});
