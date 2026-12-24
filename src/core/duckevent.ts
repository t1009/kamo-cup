/**
 * KAMO CUP の「今週のイベント」と「明日の卵の予告」。
 * イベントは週（月曜はじまり・日本時間）ごとに自動で入れ替わり、運営の手間はいらない。中身はレースの天気・コースの出やすさだけを変える
 * （強さ・順位の決まりは変えない）。画面とサーバーは同じこの計算を使うので、レースの再現はそろう。
 */
import type { Weather } from './duckrace.ts';
import { CLASS_COURSES_RULES, rulesFor } from './duckrules.ts';

export interface WeekEvent {
  id: string;
  name: string;
  note: string;
  /** この天気が出やすい。 */
  weather?: Weather;
  /** このコース（の id）が出やすい。 */
  courses?: string[];
}

/** イベントの順番（上から1週ずつ回る）。足すときは末尾に。 */
export const EVENTS: readonly WeekEvent[] = [
  { id: 'ame', name: '雨の週', note: '雨のレースが多い週。雨が得意なカモの出番', weather: 'ame' },
  { id: 'sora', name: '空まつり', note: '屋上から飛び立つコースが多い週', courses: ['okujo'] },
  { id: 'kaze', name: '風の週', note: '風のレースが多い週。突風に気をつけて', weather: 'kaze' },
  { id: 'mizu', name: '水あそび週間', note: '用水路と川下りのコースが多い週', courses: ['yosui', 'kawa'] },
  { id: 'hare', name: '晴れの週', note: '晴れのレースが多い週。ねぼすけは要注意', weather: 'hare' },
  { id: 'saka', name: '坂の町ウィーク', note: '坂の町コースが多い週。陸が得意なカモの出番', courses: ['saka'] },
];

/** 版14（2区間のコース。D390）の日の、コースを寄せる週の文とコース（前のコースがなくなるので、始まりの区間で寄せる）。 */
const EVENTS_V14: Readonly<Record<string, Partial<WeekEvent>>> = {
  sora: { note: '空から始まるコースが多い週', courses: ['watari', 'umibe'] },
  mizu: { note: '水から始まるコースが多い週', courses: ['hasuda', 'mizuumi'] },
  saka: { name: '陸じまんウィーク', note: '陸から始まるコースが多い週。陸が得意なカモの出番', courses: ['kawabe', 'oka'] },
};

/** 1週の日数。 */
const DAYS_PER_WEEK = 7;
/** 日曜を0とする曜日を、月曜を0にずらすために足す数。 */
const MONDAY_SHIFT = DAYS_PER_WEEK - 1;
/** 1日のミリ秒。 */
const DAY_MS = 86_400_000;
/** YYYY-MM-DD の文字数。 */
const DATE_LEN = 10;

/** 日付（YYYY-MM-DD）から、その週の月曜の日付。 */
export function weekStart(date: string): string {
  const t = new Date(`${date}T00:00:00Z`);
  const dow = (t.getUTCDay() + MONDAY_SHIFT) % DAYS_PER_WEEK; // 月曜が0
  t.setUTCDate(t.getUTCDate() - dow);
  return t.toISOString().slice(0, DATE_LEN);
}

/** その日のイベント（週ごと）。 */
export function weekEvent(date: string): WeekEvent {
  const weeks = Math.floor((Date.parse(`${weekStart(date)}T00:00:00Z`) - Date.parse('2026-11-09T00:00:00Z')) / (DAYS_PER_WEEK * DAY_MS));
  const n = EVENTS.length;
  const event = EVENTS[((weeks % n) + n) % n]!;
  return rulesFor(date) >= CLASS_COURSES_RULES ? { ...event, ...EVENTS_V14[event.id] } : event;
}

/** 次の日の日付。 */
export function nextDate(date: string): string {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, DATE_LEN);
}
