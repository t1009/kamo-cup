/**
 * 昨日のカモ（D466）の見せ方のテスト: 引退した日の「明日、待っている」・次の日の卵の画面・札・出走表の札・走ったあとの勝ち負け。
 */
import { describe, expect, it } from 'vitest';
import type { FieldMarks } from '../src/core/duckfavorite.ts';
import { newCareer, type Career, type Entrant, type RaceResult } from '../src/core/duckrace.ts';
import { rulesFrom } from '../src/core/duckrules.ts';
import { markTags, raceNews } from '../src/web/duck/favorite-view.ts';
import { tomorrowWaitHtml, yesterdaySlot, yesterdayWaitHtml, type Waiting, type WaitingView } from '../src/web/duck/tomorrow-view.ts';

/** 重賞までいったカモ。 */
const GOMA: Waiting = { id: 7, name: 'ゴマ丸', look: 3, level: 2, score: 210 };
const DAY = rulesFrom(36);
/** DAY の返事。 */
const seen = (yesterday: Waiting | null): WaitingView => ({ week: DAY, yesterday });
/** 引退したばかりの自分のカモ（重賞までいった）。 */
const MINE: Career = { ...newCareer(DAY, 'mine'), name: 'ゴマ丸', look: 3, stage: 'retired', peak: 2 };
/** カモの絵のかわり。 */
const picture = (look: number): string => `[絵${String(look)}]`;
/** タグを外した文。 */
const plain = (html: string): string => html.replaceAll(/<[^<>]+>/gu, '');

describe('待っていることを知らせる（D466）', () => {
  it('引退した日は、明日どのクラスで待っているかを言う', () => {
    expect(plain(tomorrowWaitHtml(MINE, null, picture))).toContain('明日の重賞で、ゴマ丸が待っている');
    expect(plain(tomorrowWaitHtml({ ...MINE, peak: 3 }, null, picture))).toContain('明日の G1 で、ゴマ丸が待っている');
  });

  it('同じ日に、もっと上まで行ったカモがいれば、待つのはそのカモ', () => {
    const better: Waiting = { id: 6, name: 'ターボ', look: 9, level: 3, score: 320 };
    const html = tomorrowWaitHtml(MINE, better, picture);
    expect(plain(html)).toContain('明日の G1 で、ターボが待っている');
    expect(html).toContain('[絵9]');
    expect(plain(tomorrowWaitHtml(MINE, { ...better, level: 1, score: 110 }, picture))).toContain('ゴマ丸が待っている');
  });

  it('次の日の卵の画面。いなければ何も出さない', () => {
    expect(plain(yesterdayWaitHtml(seen(GOMA), DAY, picture))).toContain('昨日のゴマ丸が、重賞で待っている');
    expect(yesterdayWaitHtml(seen(null), DAY, picture)).toBe('');
    expect(yesterdayWaitHtml(null, DAY, picture)).toBe('');
  });

  it('0時をまたいで、ほかの日の返事になっていれば、出さない（サーバーは、そのカモの日の昨日のカモを出すので）', () => {
    const late = { ...seen(GOMA), week: '2027-01-09' };
    expect(yesterdayWaitHtml(late, DAY, picture)).toBe('');
    expect(yesterdaySlot(late, { ...MINE, stage: 'junkessho' }, { grade: 'junkessho' })).toBe('');
  });

  it('名前の記号は、そのまま HTML にしない', () => {
    expect(yesterdayWaitHtml(seen({ ...GOMA, name: '<b>' }), DAY, picture)).toContain('&lt;b&gt;');
  });

  it('札には、そのクラスのレースのときだけ出す（G2 も重賞）。デビュー戦と、最後の大一番には出さない', () => {
    const racing: Career = { ...MINE, stage: 'junkessho' };
    expect(plain(yesterdaySlot(seen(GOMA), racing, { grade: 'junkessho' }))).toBe('昨日のゴマ丸が出る');
    expect(plain(yesterdaySlot(seen(GOMA), racing, { grade: 'g2' }))).toBe('昨日のゴマ丸が出る');
    expect(yesterdaySlot(seen(GOMA), racing, { grade: 'kessho' })).toBe('');
    expect(yesterdaySlot(seen(null), racing, { grade: 'g2' })).toBe('');
    expect(yesterdaySlot(seen({ ...GOMA, level: 3 }), racing, { grade: 'kessho', cup: 1 })).toBe('');
    expect(yesterdaySlot(seen({ ...GOMA, level: 0 }), { ...MINE, stage: 'maiden' }, {})).toBe('');
  });
});

const ABILITY = { run: 5, swim: 5, fly: 5, stamina: 5 } as Entrant['ability'];
/** 出走表のカモ。 */
const duck = (name: string, marks: FieldMarks = {}): Entrant => ({ name, lane: 1, look: 0, cond: 0, ability: ABILITY, ...marks });
/** 自分（0番）・昨日のカモ・いつもの相手。 */
const FIELD = [duck('ユズ丸'), duck('ゴマ丸', { own: true, yesterday: { run: 7, level: 2 } }), duck('ターボ')];
/** 順番 order で、times 秒でゴールしたレース。 */
const result = (order: number[], times: number[]): RaceResult => ({ order, table: times.map((sec) => [sec, 0, 0]) }) as unknown as RaceResult;
/** まだ重賞のクラスにいる。 */
const STAYS = { stage: 'junkessho', after: 'junkessho' } as const;

describe('走ったあとの、昨日のカモとの勝ち負け（D466）', () => {
  it('出走表に「昨日のカモ」の札', () => {
    expect(markTags(FIELD[1]!)).toContain('昨日のカモ');
    expect(markTags(FIELD[2]!)).toBe('');
  });

  it('先着したら大きく言う', () => {
    const news = raceNews(FIELD, result([0, 1, 2], [50, 50.1, 52]), 0, STAYS);
    expect(plain(news.top)).toBe('昨日の ゴマ丸 をこえた！');
    expect(news.won).toBe(true);
  });

  it('とどかなければ、あと何秒かと、また出てくることを言う', () => {
    const news = raceNews(FIELD, result([1, 2, 0], [50.9, 50, 50.2]), 0, STAYS);
    expect(plain(news.top)).toContain('昨日の ゴマ丸 まで、あと 0.9秒');
    expect(plain(news.top)).toContain('次の重賞にも、また出てくる');
    expect(news.won).toBe(false);
  });

  it('時計で同じタイムなら「あと 0.0秒」と言わない。上のクラスへ進んだら「また出てくる」と言わない', () => {
    const news = raceNews(FIELD, result([1, 0, 2], [50, 50, 52]), 0, { stage: 'junkessho', after: 'kessho' });
    expect(plain(news.top)).toBe('昨日の ゴマ丸 と、同じタイムだった');
  });

  it('引退したレースでは、先着したときだけ言う', () => {
    const retired = { stage: 'junkessho', after: 'retired' } as const;
    expect(raceNews(FIELD, result([1, 0, 2], [51, 50, 52]), 0, retired).top).toBe('');
    expect(raceNews(FIELD, result([0, 1, 2], [50, 51, 52]), 0, retired).top).toContain('をこえた');
    const strong = [duck('ユズ丸'), duck('アオ介', { favorite: true })];
    expect(raceNews(strong, result([1, 0], [51, 50]), 0, retired).html).toBe('');
    expect(raceNews(strong, result([1, 0], [51, 50]), 0, STAYS).html).toContain('とどかなかった');
  });

  it('昨日のカモが今日の強敵でも、同じことを2回言わない', () => {
    const both = [duck('ユズ丸'), duck('ゴマ丸', { own: true, yesterday: { run: 7, level: 2 }, favorite: true })];
    const news = raceNews(both, result([0, 1], [50, 51]), 0, { stage: 'kessho', after: 'kessho' });
    expect(news.html).toBe('');
    expect(news.top).toContain('をこえた');
  });

  it('いないレースでは、何も言わない', () => {
    expect(raceNews([duck('ユズ丸'), duck('ターボ')], result([0, 1], [50, 51]), 0, STAYS)).toEqual({ top: '', html: '', won: false });
  });
});
