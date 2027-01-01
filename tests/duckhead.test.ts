/**
 * 引退の見出し（D423）のテスト。持ち主の「G1の3着以上じゃないと着順出すべきじゃないよね。KAMOCUPもそうだけど」。
 */
import { describe, expect, it } from 'vitest';
import { cardImagePath } from '../src/core/cardimage.ts';
import { bestWinHead, crownHead, headTone, honorHead, reachWords } from '../src/core/duckhead.ts';
import { toEnglish } from '../src/web/duck/trx.ts';
import { missingChars } from '../src/pixel/text.ts';

const maidenWin = { stage: 'maiden', place: 1 } as const;
const g3Win = { stage: 'junkessho', place: 1 } as const;
const g2Win = { stage: 'g2', place: 1 } as const;
const g1Win = { stage: 'kessho', place: 1 } as const;
const cupLoss = { stage: 'kessho', place: 7, cup: 0 } as const;

describe('引退の見出し', () => {
  it('G1・KAMO CUP・KAMO DERBY の着順は、3着以内だけ出す', () => {
    for (const race of ['G1', 'KAMO CUP', 'KAMO DERBY']) {
      expect(honorHead(`${race} 2着`, [g3Win])).toBe(`${race} 2着`);
      expect(honorHead(`${race} 3着`, [g3Win])).toBe(`${race} 3着`);
      expect(honorHead(`${race} 4着`, [])).toBe(`${race} 出走`);
      expect(honorHead(`${race} 10着`, [maidenWin])).toBe(`${race} 出走`);
    }
  });
  it('4着以下なら、いちばん大きな勝ちを見出しに', () => {
    expect(honorHead('G1 5着', [maidenWin, g3Win])).toBe('G3 勝ち');
    expect(honorHead('G1 5着', [g2Win, g3Win])).toBe('G2 勝ち');
    expect(honorHead('KAMO CUP 7着', [g3Win, g1Win, cupLoss])).toBe('G1 優勝');
    // 引退カードは、G1 を勝ったカモなら、最後の大舞台の2着より G1 の優勝（D459。端末のカードと、シェア先の絵で、言葉がちがっていた）
    expect(crownHead('KAMO CUP 2着', [g1Win, cupLoss])).toBe('G1 優勝');
    expect(crownHead('KAMO CUP 優勝', [g1Win])).toBe('KAMO CUP 優勝');
    expect(crownHead('G1 2着', [g3Win])).toBe('G1 2着');
  });
  it('ほかの見出しは変えない', () => {
    for (const head of ['未勝利のまま引退', '重賞まで', 'G2 勝ち', 'G1 優勝', 'KAMO CUP 優勝']) expect(honorHead(head, [g3Win])).toBe(head);
  });
  it('KAMO CUP の勝ちは、G1 の勝ちに数えない。重賞の勝ちがなければ null', () => {
    expect(bestWinHead([{ stage: 'kessho', place: 1, cup: 0 }])).toBeNull();
    expect(bestWinHead([maidenWin, { stage: 'yosen', place: 1 }, { stage: 'junkessho', place: 2 }])).toBeNull();
  });
  it('「〇〇 出走」は英語になり、カードの字で描ける', () => {
    expect(toEnglish('G1 出走')).toBe('Ran in the G1');
    expect(toEnglish('KAMO CUP 出走')).toBe('Ran in the KAMO CUP');
    expect(toEnglish('KAMO DERBY 出走')).toBe('Ran in the KAMO DERBY');
    expect(missingChars('KAMO DERBY 出走')).toEqual([]);
  });
  it('カードの色と姿は、見出しに合わせる（KAMO CUP の4着以下で「G1 優勝」になったカモも、金の札）', () => {
    expect(headTone(honorHead('KAMO CUP 7着', [g1Win, cupLoss]))).toBe('win');
    expect(headTone('KAMO CUP 優勝')).toBe('win');
    expect(headTone('KAMO CUP 2着')).toBe('good');
    expect(headTone('G3 勝ち')).toBe('good');
    expect(headTone('未勝利のまま引退')).toBe('bad');
  });
  it('カードの絵のアドレスには、絵の番号がつく', () => {
    expect(cardImagePath(12)).toMatch(/^\/og\/k\/12\.png\?v=\d+$/);
  });
  it('シェアの文では、文の終わりの形に', () => {
    expect(reachWords('重賞まで')).toBe('重賞まで勝ち上がった');
    expect(reachWords('G1 2着')).toBe('G1 で2着');
    expect(reachWords('G1 出走')).toBe('G1 に出走');
    expect(reachWords('KAMO CUP 3着')).toBe('KAMO CUP で3着');
    expect(reachWords('G3 勝ち')).toBe('');
    expect(reachWords('G1 優勝')).toBe('G1 優勝');
  });
});
