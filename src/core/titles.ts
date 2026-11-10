/**
 * 二つ名（通算の成績で付く呼び名）。季節の成績から決める。
 * 上から順に見て、最初に当てはまったものを付ける。
 */

export interface SeasonStats {
  days: number;
  hits: number;
  masaka: number;
  total: number;
  bestStreak: number;
}

export interface TitleRule {
  title: string;
  /** 説明（遊び方の画面に出す）。 */
  how: string;
  test: (s: SeasonStats) => boolean;
}

export const TITLE_RULES: TitleRule[] = [
  { title: '伝説の大穴師', how: 'まさか当てを5回以上', test: (s) => s.masaka >= 5 },
  { title: '連勝の人', how: '5回以上続けて的中', test: (s) => s.bestStreak >= 5 },
  { title: '大穴師', how: 'まさか当てを2回以上', test: (s) => s.masaka >= 2 },
  { title: '本命党', how: '7題以上遊んで的中率6割以上', test: (s) => s.days >= 7 && s.hits / s.days >= 0.6 },
  { title: '皆勤の人', how: 'この季節に20題以上遊ぶ', test: (s) => s.days >= 20 },
  { title: '高視聴率', how: 'この季節に5題以上遊んで得点500以上', test: (s) => s.days >= 5 && s.total >= 500 },
  { title: '深夜の常連', how: 'この季節に7題以上遊ぶ', test: (s) => s.days >= 7 },
  { title: '見習い予想家', how: 'はじめて遊んだ人', test: () => true },
];

/** 二つ名を決める。 */
export function titleFor(s: SeasonStats): string {
  return TITLE_RULES.find((r) => r.test(s))?.title ?? '見習い予想家';
}
