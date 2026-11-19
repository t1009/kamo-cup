/**
 * 毎晩21時の KAMO CUP（D125。持ち主の「CPU 戦は G2 まで。21時に対人オンリーの G1 をレーティング順で」「毎日」「人数で0〜数回に」「メインレースが発生するように」）。
 * 画面とサーバーで同じものを使う: 組の分け方・レーティング・その夜のコースと天気・組の名前。
 * - 出る人数が CUP_MIN 以上なら、レーティングの高い順に CUP_MAX 羽までの組に、できるだけ同じ頭数で分ける（いちばん上の組が本戦）。
 *   どの組も10羽立て（D150）。人が足りない枠は、前の夜までの G1 の人のカモ → 名物のカモ → CPU で埋める（レーティングは人のあいだだけで動く）。
 * - 1〜(CUP_MIN-1) 人なら、人のカモに前の日までの G1 のカモ（足りなければ名物のカモ・CPU）を足した8羽の G1（メインレース。KAMO CUP の名はつかない）。
 * - 0 人なら、これまでの「みんなのカモ」のレース（dailyFinal）がメインレース。
 */
import { starByName } from './duckstars.ts';
import {
  COURSES,
  FIELD_SIZE,
  LAST_RACE_TITLE,
  SECTIONS,
  SECTION_LABEL,
  WEATHERS,
  hashSeed,
  rng,
  type Course,
  type RaceRecord,
  type Weather,
} from './duckrace.ts';

/** KAMO CUP を開く最低の人数（1組の最低の頭数でもある。「5羽中1着」くらいからが勝った手ごたえの出る線）。 */
export const CUP_MIN = 5;
/** KAMO CUP の1組の頭数（人は10羽まで。足りない枠は埋めて、いつも10羽立て。D150）。 */
export const CUP_MAX = 10;
/** 人が足りない夜のメインレース（G1）とおかわりの組の頭数（重賞と同じ8羽。D150）。 */
export const MAIN_SIZE = FIELD_SIZE.kessho;
/**
 * 調教・エサ・作戦を決められる締切（日本時間）。発走は21時（kamo.ts の FINAL_CLOSE_HOUR_JST）。
 * 今日の卵（D147）では、この時刻に今夜の出走表を決める（それまでに G1 に上がったカモが出る）。予想はここから。ファイナルレース・おかわりの組の申し込みも同じ締切。
 */
export const CUP_PREP_CLOSE = { hour: 20, minute: 30 } as const;
/** レーティングのはじめの値と、1レースで動く大きさ。 */
export const RATING_START = 1000;
export const RATING_K = 32;
/** メインレース（人が足りない夜の G1）の記録のレース名の番号（RaceRecord.title。raceTitle で「メインレース」になる）。 */
export const MAIN_TITLE = -1;
/** イロレーティングの期待勝率の式の底と、差の目盛り（レーティングがこれだけ上だと、勝つ見こみが底の倍になる）。 */
const ELO_BASE = 10;
const ELO_SCALE = 400;
/** レーティングを小数1けたに丸める倍率。 */
const RATING_ROUND = 10;

/** その夜の種類: KAMO CUP（組あり）・メインレース（人の G1）・みんなのカモ（だれも G1 にいない）。 */
export type NightKind = 'cup' | 'main' | 'final';

/** 出走するカモの席（並べ替えに使う）。 */
export interface CupSeat {
  playerId: string;
  rating: number;
  /** 今週の賞金（レーティングが同じときの順）。 */
  prize: number;
}

/**
 * その夜の組を決める。
 * @returns 種類と、組ごとのプレイヤー（いちばん上の組が先頭）
 */
export function planNight(seats: readonly CupSeat[]): { kind: NightKind; heats: string[][] } {
  const n = seats.length;
  if (n === 0) return { kind: 'final', heats: [] };
  const sorted = [...seats].sort((a, b) => b.rating - a.rating || b.prize - a.prize || (a.playerId < b.playerId ? -1 : 1));
  if (n < CUP_MIN) return { kind: 'main', heats: [sorted.map((s) => s.playerId)] };
  const k = Math.ceil(n / CUP_MAX);
  const base = Math.floor(n / k);
  const extra = n % k;
  const heats: string[][] = [];
  let at = 0;
  for (let h = 0; h < k; h++) {
    const size = base + (h < extra ? 1 : 0);
    heats.push(sorted.slice(at, at + size).map((s) => s.playerId));
    at += size;
  }
  return { kind: 'cup', heats };
}

/** 組の名前（本戦・2組・3組…。メインレースは「メインレース」）。 */
export function heatName(kind: NightKind, heat: number): string {
  if (kind !== 'cup') return 'メインレース';
  return heat === 0 ? '本戦' : `${heat + 1}組`;
}

/** 優勝の見出し（引退カード・今週の画面）。heat はその組の番号（0 が本戦）。 */
export function cupWinHead(heat: number): string {
  return heat === 0 ? 'KAMO CUP 優勝' : `KAMO CUP ${heat + 1}組 優勝`;
}

/**
 * 多人数のイロレーティング。どの2羽の組み合わせも「上の着順が勝ち」として、期待との差の平均だけ動かす。
 * @param ratings 出走したカモのレーティング（出走表の順）
 * @param order 着順（出走表の添字。先頭が1着）
 * @returns 新しいレーティング（出走表の順。小数1けたに丸める）
 */
export function eloUpdate(ratings: readonly number[], order: readonly number[]): number[] {
  const n = ratings.length;
  if (n < 2) return [...ratings];
  const place = new Map(order.map((i, k) => [i, k]));
  return ratings.map((r, i) => {
    let delta = 0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const expected = 1 / (1 + ELO_BASE ** ((ratings[j]! - r) / ELO_SCALE));
      const won = (place.get(i) ?? n) < (place.get(j) ?? n) ? 1 : 0;
      delta += won - expected;
    }
    return Math.round((r + (RATING_K * delta) / (n - 1)) * RATING_ROUND) / RATING_ROUND;
  });
}

/** その夜の KAMO CUP のコースと天気（日付だけで決まる。全部の組で同じ）。 */
export function cupOption(date: string): { course: Course; weather: Weather } {
  const r = rng(hashSeed(`cup:${date}`));
  return { course: COURSES[Math.floor(r() * COURSES.length)]!, weather: WEATHERS[Math.floor(r() * WEATHERS.length)]! };
}

/** 調教・エサ・作戦の締切の時刻（ミリ秒）。 */
export function cupPrepCloseAt(date: string): number {
  const hh = String(CUP_PREP_CLOSE.hour).padStart(2, '0');
  const mm = String(CUP_PREP_CLOSE.minute).padStart(2, '0');
  return Date.parse(`${date}T${hh}:${mm}:00+09:00`);
}

// ---------------------------------------------------------------- 毎晩21時15分のファイナルレース（D130）
/*
 * 持ち主の「G1 だけじゃなくて、高知の最終レースのようなファイナルレースがあってもいい」。
 * その夜のしめに、まだ未勝利の今週のカモだけが出る人どうしのレース（出るかは自分で決める。出ると、その日の1戦がファイナルレース）。
 * 1着なら L をとばして重賞へ（一発逆転）。負けたら、いつもの未勝利戦の負けと同じ。
 */

/** ファイナルレースの1組の頭数（未勝利戦と同じ。人が足りなければ、ほかの人の未勝利のカモと CPU で埋める）。 */
export const LAST_SIZE = 6;
/** ファイナルレースの発走（日本時間）。出走の申し込みと調教・エサは KAMO CUP と同じ 20時30分（CUP_PREP_CLOSE）まで。 */
export const LAST_START = { hour: 21, minute: 15 } as const;
/** ファイナルレースの記録のレース名の番号（RaceRecord.title。raceTitle で「ファイナルレース」になる。advance で、1着なら重賞へ）。 */
export const LAST_TITLE = LAST_RACE_TITLE;
/**
 * 人が足りない組を埋める CPU の強さ（makeAbility の level）。未勝利戦の CPU（0.72）とほぼ同じ。作戦は未勝利戦なので自在。
 * 1羽だけで出ても、人が6羽そろった組と同じくらいの勝ちにくさ（6分の1前後）になるようにした（scripts/duck-final-race.ts。作戦を自在にそろえて測り直して、0.72 で 17.4%、0.75 で 15.2%、0.9 で 10.1%）。
 */
export const LAST_FILL_LEVEL = 0.73;

/** ファイナルレースの発走の時刻（ミリ秒）。 */
export function lastStartAt(date: string): number {
  const hh = String(LAST_START.hour).padStart(2, '0');
  const mm = String(LAST_START.minute).padStart(2, '0');
  return Date.parse(`${date}T${hh}:${mm}:00+09:00`);
}

/** その夜のファイナルレースのコースと天気（日付だけで決まる。全部の組で同じ。KAMO CUP とは別に引く）。 */
export function lastOption(date: string): { course: Course; weather: Weather } {
  const r = rng(hashSeed(`last:${date}`));
  return { course: COURSES[Math.floor(r() * COURSES.length)]!, weather: WEATHERS[Math.floor(r() * WEATHERS.length)]! };
}

/**
 * ファイナルレースの組を決める。申し込んだ人を日付の種で混ぜ、LAST_SIZE 羽までの組に、できるだけ同じ頭数で分ける
 * （未勝利どうしなので、レーティングでは分けない。どの組も1着なら重賞へ）。
 * @returns 組ごとのプレイヤー（いちばん上の組が先頭）
 */
export function planLast(date: string, players: readonly string[]): string[][] {
  const list = [...players].sort();
  const r = rng(hashSeed(`lastplan:${date}`));
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  if (!list.length) return [];
  const k = Math.ceil(list.length / LAST_SIZE);
  const base = Math.floor(list.length / k);
  const extra = list.length % k;
  const heats: string[][] = [];
  let at = 0;
  for (let h = 0; h < k; h++) {
    const size = base + (h < extra ? 1 : 0);
    heats.push(list.slice(at, at + size));
    at += size;
  }
  return heats;
}

/** ファイナルレースの組の名前（1組だけなら「ファイナルレース」、組があれば「ファイナルレース 2組」）。 */
export function lastHeatName(heat: number, heats: number): string {
  return heats <= 1 ? 'ファイナルレース' : `ファイナルレース ${heat + 1}組`;
}

// ---------------------------------------------------------------- 出走表の短評（D141）

/**
 * 出走表の短評（予想の材料。持ち主が疑似ユーザーの声 第3回の候補1を選んだ）。人のカモは前走の着順と、前走でいちばん速かった区間。
 * 例「前走 3着・水の区間1番」。前走の記録がなければ空。
 * 前走の区間の順位は、走った人の画面にも出ている結果なので、隠れた能力の答えにはならない。
 */
export function formNote(races: readonly Pick<RaceRecord, 'place' | 'clues'>[]): string {
  const last = races[races.length - 1];
  if (!last) return '';
  const ranks = last.clues?.sectionRanks ?? [];
  let best = -1;
  ranks.forEach((r, i) => {
    if (r > 0 && (best < 0 || r < ranks[best]!)) best = i;
  });
  return best < 0 ? `前走 ${last.place}着` : `前走 ${last.place}着・${SECTION_LABEL[SECTIONS[best]!]}の区間${ranks[best]}番`;
}

/** 人が足りない組を埋めたカモの短評（持ち主がいれば、ほかの人のカモ。名物のカモなら、その紹介。D144）。 */
export function fillNote(owner: string | undefined, last: boolean, name = ''): string {
  if (!owner) return starByName(name)?.note ?? '';
  return last ? 'ほかの人の未勝利のカモ' : 'ほかの人のカモ（前の夜まで）';
}
