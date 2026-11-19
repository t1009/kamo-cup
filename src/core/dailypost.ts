/**
 * 毎日の投稿の下書き（P2・D180）。公式アカウントが毎朝1本貼る文を、サーバーの数字から作る（自動では投稿しない。運営は見て貼るだけ）。
 * 載せるのは、だれにでも同じこと（今週のイベント・今日のコースの状態・今夜21時の KAMO CUP）と、前の日の数字（遊んだ人・まぼろしのカモ・予想レースで当てた人）。
 * 卵の予告は人ごとにちがう（D122）ので載せない。今夜の天気も画面で前もって見せていないので載せない（ネタばれと、ずるの元になる）。
 */
import { GOING_LABEL, type Going } from './duckrace.ts';

/** 前の日の数字（まだだれも遊んでいない日は null）。 */
export interface DailyYesterday {
  date: string;
  /** 引退まで遊んだ人の数（その日の卵。おかわりは数えない）。 */
  players: number;
  /** まぼろしのカモ（上位1%）になった数。 */
  mabo: number;
  /** その夜の予想レースの名前（「KAMO CUP 本戦」など）と、予想した人・当てた人の数、1着のカモの名前。走っていなければ null。 */
  race: { name: string; bets: number; hits: number; winner: string | null } | null;
}

/** 下書きの元になる数字。 */
export interface DailyPostData {
  /** 今日（日本時間の YYYY-MM-DD）。 */
  date: string;
  event: { name: string; note: string };
  going: Going;
  yesterday: DailyYesterday | null;
  /** 遊ぶ入口の URL。 */
  url: string;
}

/** 「11月20日」の形にする。 */
export function mdLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
}

/** この人数より少ないと「だけ」と言わない（人）。 */
const ONLY_MIN_BETS = 5;

/**
 * 当てた人の言い方（的中カードと同じ考え方。D169）。人が少ないときは「だけ」と言わない。
 * @returns 予想した人がいなければ null
 */
export function hitsLine(bets: number, hits: number): string | null {
  if (bets <= 0) return null;
  if (hits === 0) return `予想した${bets}人、だれも当てられず`;
  if (hits >= bets) return `予想した${bets}人がみんな的中`;
  if (bets < ONLY_MIN_BETS) return `予想した${bets}人のうち、当てたのは${hits}人`;
  return `予想した${bets}人のうち、当てたのは${hits}人だけ`;
}

/** X の1投稿の上限（重みの合計）。 */
export const X_LIMIT = 280;

/** URL 1つの重さ（長さによらない）。 */
const X_URL_WEIGHT = 23;

/** 重さ1で数える文字の範囲（コードポイントの両端をふくむ。twitter-text の重みより）。 */
const X_LIGHT_RANGES: readonly { lo: number; hi: number }[] = [
  { lo: 0x0000, hi: 0x10ff },
  { lo: 0x2000, hi: 0x200d },
  { lo: 0x2010, hi: 0x201f },
  { lo: 0x2032, hi: 0x2037 },
];

/**
 * X の数え方での文の重さ（日本語などの全角は1字2、英数字や記号の多くは1、URL は長さによらず23）。
 * X の決まり（twitter-text の重み）の主な範囲だけをまねる。
 */
export function xWeight(s: string): number {
  let w = 0;
  for (const part of s.split(/(https?:\/\/\S+)/)) {
    if (/^https?:\/\//.test(part)) {
      w += X_URL_WEIGHT;
      continue;
    }
    for (const ch of part) {
      const c = ch.codePointAt(0)!;
      const light = X_LIGHT_RANGES.some(({ lo, hi }) => c >= lo && c <= hi);
      w += light ? 1 : 2;
    }
  }
  return w;
}

/**
 * 投稿の文（X に1本で貼れる長さ。xWeight で 280 以内）。上から、日付・今日のこと・前の日の数字・呼びかけ・タグ・URL。
 * 長すぎたら、前の日の数字の細かいところから削る（まぼろしのカモ → 昨夜の1着 → 当てた人の順）。
 */
export function dailyPostText(d: DailyPostData): string {
  const head = `【KAMO CUP ${mdLabel(d.date)}】`;
  const today = `今日の卵が届きました。今週は「${d.event.name}」、コースは${GOING_LABEL[d.going]}。今夜21時は KAMO CUP。`;
  const y = d.yesterday;
  const race = y?.race;
  const winner = race?.winner ? `昨夜の${race.name}は ${race.winner} が1着。` : '';
  const hl = race ? hitsLine(race.bets, race.hits) : null;
  const hits = hl ? `${hl}。` : '';
  const mabo = y && y.mabo > 0 ? `まぼろしのカモ（上位1%）は${y.mabo}羽。` : '';
  const ask = 'あなたのカモは何%？';
  /** 前の日の行を、渡したものだけで組み立てた文。 */
  const build = (ys: string[]) => [head, today, ys.filter(Boolean).join(''), ask, '#KAMOCUP', d.url].filter(Boolean).join('\n');
  const tries = [[winner, hits, mabo], [winner, hits], [hits], []];
  for (const t of tries) {
    const s = build(t);
    if (xWeight(s) <= X_LIMIT) return s;
  }
  return build([]);
}
