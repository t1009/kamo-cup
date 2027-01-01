/**
 * 引退のエンディング（D212）のテスト。持ち主の「エンディングがあっさりすぎる。もうちょっと演出を」。
 * 読み当ての問題ごとの〇×と、一生の思い出の行（デビュー・初勝利・昇級・G1・走った数）を確かめる。
 */
import { describe, expect, it } from 'vitest';
import { careerMemories, quizMarks } from '../src/core/duckending.ts';
import { newCareer, SECTIONS, type Career, type RaceRecord, type Stage } from '../src/core/duckrace.ts';
import { quizHits } from '../src/core/duckturn.ts';

/** その格の1戦（着差・出だしの区間の順位・名前の番号・覚えたわざ・直ったくせは、渡したときだけ）。 */
const rec = (stage: Stage, place: number, more: Partial<RaceRecord> = {}): RaceRecord => ({ stage, place, training: 'run', splits: [1, 1, 1], ...more });
/** 思い出の行の key の並び。 */
const keys = (races: RaceRecord[]) => careerMemories({ ...newCareer('2026-11-23', 'mem3'), races }).map((m) => m.key);

describe('エンディング', () => {
  it('読み当ての〇×は、当たった数（quizHits）と合う', () => {
    const c = newCareer('2026-11-23', 'end');
    const a = c.ability;
    const best = SECTIONS.reduce((x, s) => (a[s] > a[x] ? s : x), SECTIONS[0]!);
    const q = { section: best, weather: a.weather === 'ame' ? ('hare' as const) : ('ame' as const), trait: a.quirk };
    const m = quizMarks(c, q);
    expect(m).toEqual({ section: true, weather: false, trait: true });
    expect([m.section, m.weather, m.trait].filter(Boolean).length).toBe(quizHits(c, q));
  });

  it('思い出の行: デビュー・初勝利・昇級・G1・走った数', () => {
    const c: Career = {
      ...newCareer('2026-11-23', 'mem'),
      races: [rec('maiden', 3), rec('maiden', 1), rec('yosen', 1), rec('junkessho', 2), rec('kessho', 1)],
      peak: 3,
    };
    const ms = careerMemories(c).map((m) => m.key);
    expect(ms[0]).toBe('debut');
    expect(ms).toContain('firstWin');
    expect(ms).toContain('climb');
    expect(ms).toContain('g1win');
    expect(ms[ms.length - 1]).toBe('races');
    expect(careerMemories(c).find((m) => m.key === 'firstWin')?.n).toBe(2);
  });

  it('デビュー戦で勝ったら「デビュー戦で勝った」（初勝利の行は出さない）', () => {
    const c: Career = { ...newCareer('2026-11-23', 'mem2'), races: [rec('maiden', 1), rec('yosen', 4)] };
    const ms = careerMemories(c).map((m) => m.key);
    expect(ms[0]).toBe('debutWin');
    expect(ms).not.toContain('firstWin');
  });
});

describe('思い出の行を、そのカモだけの場面に（D286。持ち主の「このカードの書き方が単調」）', () => {
  it('連敗のあとの初勝利は、負けた数を持つ', () => {
    const m = careerMemories({ ...newCareer('2026-11-23', 'mem4'), races: [rec('maiden', 4), rec('maiden', 5), rec('maiden', 3), rec('maiden', 1)] });
    expect(m.find((x) => x.key === 'firstWin')).toMatchObject({ n: 4, losses: 3 });
  });

  it('上のクラスへ2つ以上上がったら、1行にまとめる（いちばん上のクラスと、その戦目）', () => {
    const m = careerMemories({
      ...newCareer('2026-11-23', 'mem5'),
      races: [rec('maiden', 1), rec('yosen', 3), rec('yosen', 1), rec('junkessho', 1), rec('junkessho', 3), rec('junkessho', 1), rec('kessho', 5)],
    });
    expect(m.filter((x) => x.key === 'reach' || x.key === 'climb').length).toBe(1);
    expect(m.find((x) => x.key === 'climb')).toMatchObject({ n: 6, labels: ['L', '重賞', 'G1'] });
    // 1つだけなら、前のとおり
    expect(keys([rec('maiden', 5), rec('maiden', 5), rec('maiden', 1), rec('yosen', 4)])).toContain('reach');
  });

  it('見せ場: 大差の勝ち・くちばし差の勝ち・出だしでおくれての差し切り・くちばし差の2着・連勝・わざ・くせが直った', () => {
    // はじめての勝ちは、勝ち方までその行で言うので、2つめの勝ちで見る（D459）
    expect(keys([rec('maiden', 1), rec('maiden', 1, { margin: 0.8 })])).toContain('bigWin');
    expect(keys([rec('maiden', 1), rec('maiden', 1, { margin: 0.01 })])).toContain('photoWin');
    expect(keys([rec('maiden', 1), rec('maiden', 1, { margin: 0.3, firstRank: 5 })])).toContain('comeback');
    expect(keys([rec('maiden', 2, { margin: 0.01 })])).toContain('photoLoss');
    // 写真判定（0.3 tick）より開いていれば、くちばし差とは言わない（画面の時計で 0.2秒から。D460）
    expect(keys([rec('maiden', 1), rec('maiden', 1, { margin: 0.06 })])).not.toContain('photoWin');
    expect(keys([rec('maiden', 2, { margin: 0.06 })])).not.toContain('photoLoss');
    expect(keys([rec('maiden', 5), rec('maiden', 1, { margin: 0.3 }), rec('yosen', 1, { margin: 0.3 }), rec('yosen', 1, { margin: 0.3 })])).toContain('streak');
    expect(keys([rec('maiden', 3, { learned: ['dash'] })])).toContain('waza');
    expect(keys([rec('maiden', 3, { cured: ['deokure'] })])).toContain('cured');
  });

  it('見せ場は2つまで。G1 の勝ちは見せ場より先。いちばん下は、走った数と勝った数', () => {
    const races = [
      rec('maiden', 1, { margin: 0.9 }),
      rec('yosen', 1, { margin: 0.05 }),
      rec('junkessho', 2, { margin: 0.03, learned: ['dash'] }),
      rec('kessho', 1, { margin: 0.4, firstRank: 6, cured: ['deokure'] }),
    ];
    const m = careerMemories({ ...newCareer('2026-11-23', 'mem6'), races });
    const shine = ['bigWin', 'photoWin', 'comeback', 'photoLoss', 'streak', 'waza', 'cured'];
    // G1 の勝ちは、勝ち方までその行で言うので、見せ場は、ほかの勝ちから1つだけ（D459）
    expect(m.filter((x) => shine.includes(x.key)).length).toBe(1);
    expect(m.map((x) => x.key)).toContain('g1win');
    expect(m.at(-1)).toMatchObject({ key: 'races', n: 4, wins: 3 });
  });

  it('G1 を勝てなかったカモは、いちばん惜しかった G1 を、最後のほうで言う（D454）', () => {
    const races = [
      rec('maiden', 1, { margin: 0.05 }),
      rec('yosen', 1, { margin: 0.9 }),
      rec('kessho', 7, { margin: 0.2, title: 1 }),
      rec('kessho', 5, { margin: 0.1, title: 2 }),
      rec('g2', 6, { margin: 0.5 }),
    ];
    const m = careerMemories({ ...newCareer('2026-11-23', 'mem8'), races });
    expect(m.at(-2)).toMatchObject({ key: 'g1close', n: 4, place: 5, title: 2, margin: 0.1 });
    // 行の数は増やさない（見せ場は1つに減らす）
    expect(m.filter((x) => ['bigWin', 'photoWin', 'streak'].includes(x.key))).toHaveLength(1);
    expect(keys([rec('maiden', 1), rec('kessho', 1, { margin: 0.1 }), rec('kessho', 5, { margin: 0.1 })])).not.toContain('g1close');
    expect(keys([rec('maiden', 1), rec('kessho', 5)])).not.toContain('g1close');
  });

  it('惜しかった G1 を、くちばし差の2着の行と、2回言わない（D454）', () => {
    const said = keys([rec('maiden', 1), rec('kessho', 2, { margin: 0.01 }), rec('kessho', 4, { margin: 0.3 })]);
    expect(said).toContain('photoLoss');
    expect(said).not.toContain('g1close');
    // 見せ場が多くて、くちばし差の行が選ばれない日も、惜しかった G1 は残る
    const busy = [rec('maiden', 1), rec('yosen', 1, { margin: 2 }), rec('junkessho', 1, { margin: 2, firstRank: 9 }), rec('kessho', 2, { margin: 0.01 })];
    expect(keys(busy).filter((k) => k === 'photoLoss' || k === 'g1close')).toHaveLength(1);
  });

  it('大きく離された G1 は、惜しかったとは言わず、見せ場を減らさない（D454）', () => {
    const won = [rec('maiden', 1), rec('yosen', 1, { margin: 2 }), rec('junkessho', 1, { margin: 0.01 })];
    expect(keys([...won, rec('kessho', 8, { margin: 1.2 })])).not.toContain('g1close');
    expect(keys([...won, rec('kessho', 4, { margin: 0.2 })])).toContain('g1close');
  });
  it('くちばし差の2着が2回あっても、1行だけ言う（D454）', () => {
    const said = keys([rec('maiden', 1), rec('kessho', 2, { margin: 0.015 }), rec('kessho', 2, { margin: 0.01 })]);
    expect(said.filter((k) => k === 'photoLoss')).toHaveLength(1);
  });

  it('覚醒したレースを、見せ場のいちばん先に選ぶ。同じ勝ちを「差し切った」と2回言わない（D457）', () => {
    const awake = rec('g2', 1, { margin: 0.6, firstRank: 6, title: 3, awake: true });
    const races = [rec('maiden', 1), rec('yosen', 1, { margin: 2 }), awake, rec('kessho', 5, { margin: 0.1 })];
    const said = careerMemories({ ...newCareer('2026-11-23', 'mem9'), races });
    expect(said.find((x) => x.key === 'awake')).toMatchObject({ n: 3, stage: 'g2', title: 3, place: 1 });
    expect(said.map((x) => x.key)).toContain('g1close');
    expect(keys(races.slice(0, 3))).not.toContain('comeback');
    // 覚醒したレースが大差の勝ちでも、別のレースの大差は残る
    expect(careerMemories({ ...newCareer('2026-11-23', 'mem9'), races: races.slice(0, 3) }).find((x) => x.key === 'bigWin')).toMatchObject({ n: 2 });
    // 覚醒しても勝てなかった日は、着順も持たせる（言い方を変える）
    expect(careerMemories({ ...newCareer('2026-11-23', 'mem9'), races: [rec('maiden', 1), rec('yosen', 3, { awake: true })] })).toContainEqual(
      expect.objectContaining({ key: 'awake', place: 3 }),
    );
  });
  it('見せ場には、何戦目か（とレース名の番号）を持たせる', () => {
    const m = careerMemories({ ...newCareer('2026-11-23', 'mem7'), races: [rec('maiden', 1), rec('yosen', 1, { margin: 1.2, title: 7 })] });
    expect(m.find((x) => x.key === 'bigWin')).toMatchObject({ n: 2, stage: 'yosen', title: 7, margin: 1.2 });
  });
});
