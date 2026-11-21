/**
 * 引退のエンディング（D212）の中身。持ち主の「エンディングがあっさりすぎる。もうちょっと演出を」。
 * 読み当ての問題ごとの〇×と、一生の思い出の行（デビュー・初勝利・昇級・G1・走った数）。画面の演出は src/web/duck/main.ts。
 */
import { CLASS_LABEL, CLASS_ORDER, SECTIONS, classIndex, type Career } from './duckrace.ts';
import type { QuizAnswer } from './duckturn.ts';

/** 読み当ての問題ごとの当たり外れ（quizHits と同じ決まり。いちばん得意な区間が同点なら、どれでも当たり）。 */
export function quizMarks(c: Career, q: QuizAnswer): { section: boolean; weather: boolean; trait: boolean } {
  const a = c.ability;
  const top = Math.max(...SECTIONS.map((x) => a[x]));
  return { section: a[q.section] === top, weather: q.weather === a.weather, trait: q.trait === a.quirk || q.trait === a.quirk2 };
}

/** 思い出の1行（key で文を決める。n は何戦目・何着、label はクラスの名前）。 */
export interface Memory {
  key: 'debut' | 'debutWin' | 'firstWin' | 'reach' | 'g1win' | 'races';
  n?: number;
  label?: string;
}

/** 一生の思い出の行（上から順に、ふりかえる順）。 */
export function careerMemories(c: Career): Memory[] {
  const out: Memory[] = [];
  const first = c.races[0];
  if (!first) return out;
  out.push(first.place === 1 ? { key: 'debutWin' } : { key: 'debut', n: first.place });
  const firstWin = c.races.findIndex((r) => r.place === 1);
  if (firstWin > 0) out.push({ key: 'firstWin', n: firstWin + 1 });
  // 上のクラスで走りはじめた戦目（L・重賞・G1）
  for (let level = 1; level < CLASS_ORDER.length; level++) {
    const k = c.races.findIndex((r) => classIndex(r.stage) >= level);
    if (k > 0) out.push({ key: 'reach', n: k + 1, label: CLASS_LABEL[CLASS_ORDER[level]!] });
  }
  if (c.races.some((r) => r.stage === 'kessho' && r.place === 1)) out.push({ key: 'g1win' });
  out.push({ key: 'races', n: c.races.length });
  return out;
}
