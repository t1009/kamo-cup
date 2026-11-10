/**
 * お題箱の投稿の自動ふるい分け（docs/concept.md 10章、docs/odai-guide.md）。
 * 禁止カテゴリ・NGワード・重複・判定できない・結果が出るまで長すぎる、を落とす。
 */

export interface BoxInput {
  title: string;
  options: string[];
  judgeMethod: string;
  /** 結果が出る日時（ISO）。 */
  resultAt: string;
  genre: string;
}

export interface WordLists {
  banned: Record<string, string[] | string>;
  ng: string[];
  selfReport: string[];
  genres: string[];
  /** 人が入るお題を見分ける語（人のお題は運営だけが出す。D044）。 */
  personWords?: string[];
}

/** 結果が出るまでの上限（日）。 */
export const MAX_RESULT_DAYS = 8;
/** 重複とみなす、2文字ずつの重なりの割合。 */
export const DUPLICATE_SIMILARITY = 0.6;

export type FilterResult = { ok: true } | { ok: false; reason: string };

/** 比べやすいように、空白や記号を取り、全角英数を半角にする。 */
export function normalizeText(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s、。，．,.!！?？「」『』（）()・…ー〜~\-]/g, '');
}

/** 2文字ずつの組の重なり（Jaccard 係数）。 */
export function bigramSimilarity(a: string, b: string): number {
  const grams = (s: string) => {
    const t = normalizeText(s);
    const set = new Set<string>();
    for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2));
    return set;
  };
  const A = grams(a);
  const B = grams(b);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}

/**
 * 投稿をふるいにかける。
 * @param input 投稿
 * @param existingTitles すでにあるお題（お題箱と過去のお題）
 * @param words ことばの一覧（content/words.json）
 * @param nowMs 今の時刻
 */
export function screenBox(input: BoxInput, existingTitles: readonly string[], words: WordLists, nowMs: number): FilterResult {
  const title = input.title.trim();
  const options = input.options.map((o) => o.trim()).filter((o) => o.length > 0);
  const judge = input.judgeMethod.trim();

  if (title.length < 8 || title.length > 60) return { ok: false, reason: 'お題は8〜60文字にしてください' };
  if (options.length < 2 || options.length > 4) return { ok: false, reason: '選択肢は2〜4個にしてください' };
  if (options.some((o) => o.length > 16)) return { ok: false, reason: '選択肢は16文字までにしてください' };
  if (new Set(options.map(normalizeText)).size !== options.length) return { ok: false, reason: '同じ選択肢が入っています' };
  if (!words.genres.includes(input.genre)) return { ok: false, reason: 'ジャンルを選んでください' };

  // 判定できないお題
  if (judge.length < 10) return { ok: false, reason: '判定方法を、何を見て決めるか分かるように書いてください（10文字以上）' };
  const all = [title, judge, ...options].join(' ');
  const allNorm = normalizeText(all);
  if (words.selfReport.some((w) => all.includes(w))) {
    return { ok: false, reason: '本人の自己申告で決まるお題は受け付けていません' };
  }

  // 結果が出る日時
  const resultMs = Date.parse(input.resultAt);
  if (!Number.isFinite(resultMs)) return { ok: false, reason: '結果が出る日時を入れてください' };
  if (resultMs < nowMs) return { ok: false, reason: '結果が出る日時が過去になっています' };
  if (resultMs - nowMs > MAX_RESULT_DAYS * 24 * 3600 * 1000) {
    return { ok: false, reason: `結果が出るまで${MAX_RESULT_DAYS}日を超えるお題は受け付けていません` };
  }

  // 禁止カテゴリ・NGワード
  for (const [cat, list] of Object.entries(words.banned)) {
    if (!Array.isArray(list)) continue;
    if (list.some((w) => allNorm.includes(normalizeText(w)))) return { ok: false, reason: `「${cat}」に関わるお題は扱っていません` };
  }
  if (words.ng.some((w) => allNorm.includes(normalizeText(w)))) return { ok: false, reason: '使えないことばが入っています' };

  // 人が入るお題（運営だけが出す）
  if ((words.personWords ?? []).some((w) => all.includes(w))) {
    return { ok: false, reason: '人が入るお題は、運営だけが出しています（人の名前や「〇〇さん」「選手」などを使わずに書いてください）' };
  }

  // 重複
  for (const t of existingTitles) {
    if (bigramSimilarity(t, title) >= DUPLICATE_SIMILARITY) return { ok: false, reason: '似たお題がすでにあります' };
  }
  return { ok: true };
}
