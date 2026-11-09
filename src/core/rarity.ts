/**
 * 結果の珍しさ（ひとり当て・まさか当て・連続的中 など）と、上位〇% の計算。
 * シェアカードと結果画面の文言の元になる。基準の根拠は docs/scoring.md。
 */
import type { Settlement, WagerResult } from './parimutuel.ts';

/** 1人の結果の種類。 */
export type ResultKind = 'hitori' | 'masaka' | 'atari' | 'hazure' | 'zenmetsu';

/** まさか当てと呼ぶ、当てた人の割合の上限。 */
export const MASAKA_MAX_SHARE = 0.3;
/** ひとり当て・まさか当てと呼ぶのに必要な、数えられる参加者の最小人数。 */
export const MIN_PARTICIPANTS_FOR_TITLE = 10;
/** 連続的中をカードの見出しにする最小の日数。 */
export const MIN_STREAK_FOR_HEADLINE = 3;
/** 連続的中を見出しにするのは、同じ連続日数以上の人がこの人数以下のとき。 */
export const MAX_STREAK_HOLDERS_FOR_HEADLINE = 10;

/** 結果の種類の表示名。 */
export const RESULT_LABEL: Record<ResultKind, string> = {
  hitori: 'ひとり当て',
  masaka: 'まさか当て',
  atari: '的中',
  hazure: 'はずれ',
  zenmetsu: '全員はずれ',
};

/**
 * 当たった選択肢が「いちばん人気がなかった」かを返す。
 * 人数が最少の選択肢がほかにもある（同数）ときは false。
 */
export function isLeastPopular(optionCounts: readonly number[], option: number): boolean {
  const mine = optionCounts[option];
  if (mine === undefined) return false;
  return optionCounts.every((c, i) => i === option || c > mine);
}

/**
 * 1人の結果の種類を決める。
 *
 * - 外れ: 当てた人間が1人もいなければ「全員はずれ」、いれば「はずれ」。
 * - 当たり（参加者が MIN_PARTICIPANTS_FOR_TITLE 人以上のときだけ称号を付ける）:
 *   - 当てたのが自分1人 → ひとり当て
 *   - 当たった選択肢がいちばん不人気で、当てた割合が MASAKA_MAX_SHARE 以下 → まさか当て
 *   - それ以外 → 的中
 *
 * @param hit 自分が当たったか
 * @param hitCount 当たった人数（数えられる人間のみ）
 * @param humanCount 参加者数（数えられる人間のみ）
 * @param leastPopularWon 当たった選択肢がいちばん不人気だったか
 */
export function classifyResult(
  hit: boolean,
  hitCount: number,
  humanCount: number,
  leastPopularWon: boolean,
): ResultKind {
  if (!hit) return hitCount === 0 ? 'zenmetsu' : 'hazure';
  if (humanCount >= MIN_PARTICIPANTS_FOR_TITLE) {
    if (hitCount === 1) return 'hitori';
    if (leastPopularWon && hitCount / humanCount <= MASAKA_MAX_SHARE) return 'masaka';
  }
  return 'atari';
}

/**
 * 上位〇%（1〜100 の整数）を返す。自分より得点が高い人の数 + 1 を順位とし、参加者数で割って切り上げる。
 * 同点は同じ順位になる。数えられない札は母数にも入れない。
 * @param results その日の全員の結果
 * @param playerId 対象の人
 * @returns 上位〇%。対象が数えられない・見つからないときは null
 */
export function topPercent(results: readonly WagerResult[], playerId: string): number | null {
  const counted = results.filter((r) => r.countable);
  const me = counted.find((r) => r.playerId === playerId);
  if (!me || counted.length === 0) return null;
  const better = counted.filter((r) => r.net > me.net).length;
  return Math.max(1, Math.ceil(((better + 1) / counted.length) * 100));
}

/** 連続的中の情報（サーバーが過去の結果から数えて渡す）。 */
export interface StreakInfo {
  /** 自分の連続的中の日数（今日を含む）。 */
  days: number;
  /** 今日の参加者のうち、同じ日数以上連続で当てている人数（自分を含む）。 */
  holders: number;
}

/** 結果カード・結果画面に出す要約。 */
export interface ResultSummary {
  kind: ResultKind;
  label: string;
  hitCount: number;
  humanCount: number;
  /** 「当てたのは 312人中 9人」のような一文。 */
  headline: string;
  /** カードでいちばん大きく出す一文（ひとり当て、連続的中など、いちばん珍しいもの）。 */
  boast: string;
  topPercent: number | null;
  streak: StreakInfo | null;
}

/**
 * 1人分の結果の要約を作る。
 *
 * 複数アカウントの疑いで数えられない人には、本人に気づかれないよう「自分も数えた場合」の人数を見せる。
 * ただし称号（ひとり当て・まさか当て）と上位〇%、連続的中の見出しは付けない。
 *
 * @param s お題の精算結果
 * @param playerId 対象の人
 * @param streak 連続的中の情報（あれば）
 */
export function summarize(s: Settlement, playerId: string, streak: StreakInfo | null = null): ResultSummary | null {
  const mine = s.results.find((r) => r.playerId === playerId);
  if (!mine) return null;

  let hitCount = s.hitCount;
  let humanCount = s.humanCount;
  let kind: ResultKind;
  if (mine.countable) {
    kind = classifyResult(mine.hit, hitCount, humanCount, isLeastPopular(s.optionCounts, s.winningOption));
  } else {
    humanCount += 1;
    if (mine.hit) hitCount += 1;
    kind = mine.hit ? 'atari' : hitCount === 0 ? 'zenmetsu' : 'hazure';
  }

  const headline = hitCount === 0 ? `${humanCount}人 全員はずれ` : `当てたのは ${humanCount}人中 ${hitCount}人`;
  const top = mine.countable ? topPercent(s.results, playerId) : null;
  const usableStreak = mine.countable && mine.hit ? streak : null;

  let boast: string;
  if (kind === 'hitori') {
    boast = `${humanCount}人中 ただひとり当てた`;
  } else if (
    usableStreak &&
    usableStreak.days >= MIN_STREAK_FOR_HEADLINE &&
    usableStreak.holders <= MAX_STREAK_HOLDERS_FOR_HEADLINE
  ) {
    boast = `${usableStreak.days}日連続で当てているのは ${humanCount}人中 ${usableStreak.holders}人だけ`;
  } else if (kind === 'masaka') {
    boast = `いちばん人気のない答えを当てた ${humanCount}人中 ${hitCount}人`;
  } else if (kind === 'atari') {
    boast = top !== null ? `当てた 上位${top}%` : '当てた';
  } else if (kind === 'zenmetsu') {
    boast = `${humanCount}人 全員そろってはずれ`;
  } else {
    const myShare = s.optionCounts[mine.option] ?? 0;
    boast = `${humanCount}人中 ${mine.countable ? myShare : myShare + 1}人と一緒に散った`;
  }

  return { kind, label: RESULT_LABEL[kind], hitCount, humanCount, headline, boast, topPercent: top, streak: usableStreak };
}

/**
 * 参加者ごとの連続的中の日数を、新しい日の結果で更新する。
 * 参加しなかった日は連続が途切れる（毎日来る理由になる）。
 *
 * @param prev 前日までの連続日数（playerId → 日数）
 * @param todayResults 今日の結果（数えられる人のみ使う）
 * @returns 今日の時点の連続日数
 */
export function updateStreaks(prev: ReadonlyMap<string, number>, todayResults: readonly WagerResult[]): Map<string, number> {
  const next = new Map<string, number>();
  for (const r of todayResults) {
    if (!r.countable) continue;
    next.set(r.playerId, r.hit ? (prev.get(r.playerId) ?? 0) + 1 : 0);
  }
  return next;
}

/**
 * 今日の時点で、指定の日数以上連続で当てている人数を数える。
 */
export function countStreakHolders(streaks: ReadonlyMap<string, number>, minDays: number): number {
  let n = 0;
  for (const d of streaks.values()) if (d >= minDays) n += 1;
  return n;
}
