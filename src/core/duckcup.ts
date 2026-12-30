/**
 * 毎晩21時の KAMO CUP（D125。持ち主の「CPU 戦は G2 まで。21時に対人オンリーの G1 をレーティング順で」「毎日」「人数で0〜数回に」「メインレースが発生するように」）。
 * 画面とサーバーで同じものを使う: 組の分け方・レーティング・その夜のコースと天気・組の名前。
 * - 出る人数が CUP_MIN 以上なら、レーティングの高い順に CUP_MAX 羽までの組に、できるだけ同じ頭数で分ける（いちばん上の組が本戦）。
 *   どの組も10羽立て（D150）。人が足りない枠は、前の夜までの G1 の人のカモ → 名物のカモ → CPU で埋める（レーティングは人のあいだだけで動く）。
 * - 1〜(CUP_MIN-1) 人なら、人のカモに前の日までの G1 のカモ（足りなければ名物のカモ・CPU）を足した8羽の G1（メインレース。KAMO CUP の名はつかない）。
 * - 0 人なら、これまでの「みんなのカモ」のレース（dailyFinal）がメインレース。
 */
import { FIELD_SIZE } from './duckfield.ts';
import { duckNamesFor } from './ducknames.ts';
import { STARS, starByName, starEntrant } from './duckstars.ts';
import {
  COURSES,
  OPPONENT_LEVEL,
  SECTIONS,
  SECTION_LABEL,
  cpuTactic,
  legacyTactic,
  LEGACY_SIM_RULES,
  WEATHERS,
  careerV2,
  countsForRank,
  coursesFor,
  KAMO_CUP_RULES,
  rulesFor,
  hashSeed,
  makeAbility,
  rng,
  type Course,
  type Entrant,
  type RaceRecord,
  type Weather,
} from './duckrace.ts';
import { LOOK_COUNT } from './ducklooks.ts';
import { DERBY_CUP, DERBY_NAME } from './duckyoung.ts';

/** KAMO CUP を開く最低の人数（1組の最低の頭数でもある。「5羽中1着」くらいからが勝った手ごたえの出る線）。 */
export const CUP_MIN = 5;
/** KAMO CUP の1組の頭数（人は10羽まで。足りない枠は埋めて、いつも10羽立て。D150）。 */
export const CUP_MAX = 10;
/** 人が足りない夜のメインレース（G1）の頭数（重賞と同じ8羽。D150）。 */
export const MAIN_SIZE = FIELD_SIZE.kessho;
/**
 * 調教・エサ・作戦を決められる締切（日本時間）。発走は21時（kamo.ts の FINAL_CLOSE_HOUR_JST）。
 * 今日の卵（D147）では、この時刻に今夜の出走表を決める（それまでに G1 に上がったカモが出る）。予想はここから。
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

// ---------------------------------------------------------------- KAMO CUP（SG）（D215）

/** KAMO CUP（SG）の頭数（10羽そろうたびに開く。夜21時の組も10羽立て）。 */
export const SG_SIZE = CUP_MAX;
/** 10羽そろってから発走までの時間（分）。 */
export const SG_START_DELAY_MIN = 15;

/**
 * KAMO CUP（SG）に出られるか（D215。持ち主の「G1 を勝ったカモだけ」）。
 * G1（stage が kessho のレース）の1着があること: CPU の G1 の札・人が少ない夜の G1 メインレース・KAMO CUP の1着のどれでもよい。
 * G1 クラスのカモが G2・G3 の札を勝っても（記録の stage は g2・junkessho）出られない。
 */
export function sgQualified(c: { races: readonly Pick<RaceRecord, 'stage' | 'place'>[]; date?: string; eggNo?: number }): boolean {
  // 2026-11-22 から版23の日までは、その日の1羽目だけ（D221。版24の日からは何羽目でも。D413）
  if (c.date !== undefined && c.eggNo !== undefined && !countsForRank(c.date, c.eggNo)) return false;
  return c.races.some((r) => r.stage === 'kessho' && r.place === 1);
}

/** その日は21時の回（夜の KAMO CUP と夜の予想レース）がない日か（版3＝2026-11-23 から。D227。持ち主の「21時の回そのものをやめる」）。 */
export function nightless(date: string): boolean {
  return rulesFor(date) >= KAMO_CUP_RULES;
}

/** その日が KAMO CUP（SG）の決まりか（決まりの版2の日。版1の日は、G1 のカモがみな出る夜の KAMO CUP のまま。版3からはない）。 */
export function sgDay(date: string): boolean {
  // 版3（D227）からは、KAMO CUP は出走権をとったカモの最後の1戦（待たずに走る。レジェンドのカモで埋める）
  return careerV2({ date, eggNo: 0 }) && rulesFor(date) < KAMO_CUP_RULES;
}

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
  const sorted = seats.toSorted((a, b) => b.rating - a.rating || b.prize - a.prize || (a.playerId < b.playerId ? -1 : 1));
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
  if (heat === DERBY_CUP) return `${DERBY_NAME} 優勝`;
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
export function fillNote(owner: string | undefined, name = ''): string {
  if (!owner) return starByName(name)?.note ?? '';
  return 'ほかの人のカモ（前の夜まで）';
}

// ---------------------------------------------------------------- 毎時の予想レース（D217）

/**
 * 毎時の予想レース（D217。持ち主の「pt の予想は21時の回だけ。どうにかなりませんか」）。
 * 毎時0分（日本時間）に、最近の強い人のカモ（ゴースト）と名物のカモの10羽で走る。だれでも1レースに1羽、無料で予想できる。
 * 21時は夜の KAMO CUP があるので、毎時のレースはない。出走表・コース・天気は、日付と時（と候補のカモ）だけで決まる。
 */

/** 毎時の予想レースの頭数（羽）。 */
export const HOURLY_SIZE = CUP_MAX;
/** 毎時の予想レースに入れる人のカモ（ゴースト）の上限（羽）。残りの枠は名物のカモ（足りなければ CPU）。 */
export const HOURLY_HUMAN_MAX = 7;
/** 毎時の予想レースがない時（日本時間の21時。夜の KAMO CUP の発走。kamo.ts の FINAL_CLOSE_HOUR_JST と同じ）。 */
export const HOURLY_SKIP_HOUR = 21;
/** 1日の時の数（0〜23時）。 */
const HOURS_PER_DAY = 24;
/** 毎時の予想レースの的中の払い戻しのもと（pt。払い戻しは これ × 締切のときの倍率）。1日に23回あるので、夜の100pt より小さく（仮）。 */
export const HOURLY_PICK_PT = 20;
/** KAMO CUP（夜21時・昼の SG）の予想の的中の払い戻しのもと（pt。払い戻しは これ × 締切のときの倍率）。 */
export const CUP_PICK_PT = 100;
/** 毎時のレースの CPU のカモの調子の乱数の真ん中（0〜1 の乱数から引く）。 */
const HOURLY_CPU_COND_CENTER = 0.5;
/** 毎時のレースの CPU のカモの調子のぶれの幅（-0.05〜+0.05 になる）。 */
const HOURLY_CPU_COND_RANGE = 0.1;
/** 毎時のレースの乱数の種に混ぜる数（人のカモの並び・名物のカモの並び・CPU・枠順を別の乱数にする）。 */
const HOURLY_SALT = { ghosts: 0x1b873593, stars: 0x5bd1e995, cpu: 0x27d4eb2f, lanes: 0x68e31da4 } as const;

/**
 * その時に毎時の予想レースがあるか（0〜23時。版2までの日は、夜の KAMO CUP のある21時のほか）。
 * @param date その日（版3＝2026-11-23 からは21時の回がないので、21時にもある。D227）。なければ前のまま21時はない
 */
export function isHourlySlot(hour: number, date?: string): boolean {
  const nightless = date !== undefined && rulesFor(date) >= KAMO_CUP_RULES;
  return Number.isInteger(hour) && hour >= 0 && hour < HOURS_PER_DAY && (nightless || hour !== HOURLY_SKIP_HOUR);
}

/**
 * SG の予想レース（D268。持ち主の「SGの予想レースも作ってください」）: 毎日この時の毎時の予想レースは、
 * G1 を勝ったカモ（KAMO CUP の出走権をとったカモ）の記録だけが走る回。足りない枠は名物のカモ。当たりのもとは SG_PICK_PT。
 */
/** SG の予想レースの時（日本時間。昼・夕方・夜）。 */
const SG_HOUR = { noon: 12, evening: 18, night: 21 } as const;
export const SG_PICK_HOURS: readonly number[] = [SG_HOUR.noon, SG_HOUR.evening, SG_HOUR.night];
/** SG の予想レースを始めた日（前の日の回の払い戻しは前のまま）。 */
export const SG_PICK_FROM = '2026-11-23';
/** SG の予想レースの的中の払い戻しのもと（pt。ふつうの回の HOURLY_PICK_PT より大きく）。 */
export const SG_PICK_PT = 50;

/** その日・その時の毎時の予想レースが SG の回か（D268）。 */
export function isSgPickSlot(date: string, hour: number): boolean {
  return date >= SG_PICK_FROM && SG_PICK_HOURS.includes(hour);
}

/** 毎時の予想レースの番号から、的中の払い戻しのもと（pt）。SG の回は SG_PICK_PT、ほかは HOURLY_PICK_PT（D268）。 */
export function pickBaseOf(race: string): number {
  const m = /^h:(\d{4}-\d{2}-\d{2}):(\d{2})$/.exec(race);
  return m && isSgPickSlot(m[1]!, Number(m[2])) ? SG_PICK_PT : HOURLY_PICK_PT;
}

/** 倍率を 0.1 倍の整数にするための数（払い戻しの計算で、小数の誤差をなくす）。 */
const PAYOUT_TENTHS = 10;

/**
 * 的中の払い戻し（pt。もと × 倍率を切り捨て。D275）。倍率は 0.1 倍きざみなので、10倍した整数で計算する（50 × 2.3 が 114.999… になり、1pt 少なく出ていた）。
 * サーバーの払い戻し・予想の画面の「もらえる pt」・結果の文の3か所で同じものを使う。
 */
export function pickPayout(base: number, odds: number): number {
  return Math.floor((base * Math.round(odds * PAYOUT_TENTHS)) / PAYOUT_TENTHS);
}

/** 毎時の予想レースの番号（「h:2026-11-23:14」）。予想の帳面と pt の記帳の番号に使う。 */
export function hourlyKey(date: string, hour: number): string {
  return `h:${date}:${String(hour).padStart(2, '0')}`;
}

/** 毎時の予想レースの種（日付と時だけで決まる。出走表の並び・コース・天気に使う。結果の種は別に、サーバーの秘密の塩から）。 */
function hourlySeed(date: string, hour: number): number {
  return hashSeed(hourlyKey(date, hour));
}

/** 毎時の予想レースのコースと天気（日付と時だけで決まる。その日のレース表に出るコースから）。 */
export function hourlyOption(date: string, hour: number): { course: Course; weather: Weather } {
  const r = rng(hourlySeed(date, hour));
  const pool = coursesFor(date);
  return { course: pool[Math.floor(r() * pool.length)]!, weather: WEATHERS[Math.floor(r() * WEATHERS.length)]! };
}

/** 種で並びを混ぜた写しを返す（もとの配列は変えない）。 */
function shuffled<T>(xs: readonly T[], seed: number): T[] {
  const out = [...xs];
  const r = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * 毎時の予想レースの出走表（10羽。枠は1〜10）。同じ日付・同じ時・同じ候補なら、いつも同じ。
 * @param ghosts 候補の人のカモ（最近の G1・G2 のゴースト。見た目は持ち主のかぶりもののまま）。時ごとに混ぜて、持ち主ごとに1羽、7羽まで
 */
export function hourlyField(date: string, hour: number, ghosts: readonly Entrant[]): Entrant[] {
  const seed = hourlySeed(date, hour);
  const out: Entrant[] = [];
  const owners = new Set<string>();
  for (const g of shuffled(ghosts, seed ^ HOURLY_SALT.ghosts)) {
    if (out.length >= HOURLY_HUMAN_MAX) break;
    const owner = g.owner ?? '';
    if (owners.has(owner)) continue;
    owners.add(owner);
    out.push({ ...g, isPlayer: false, ...(g.tactic ? { tactic: legacyTactic(g.tactic) } : {}) });
  }
  for (const st of shuffled(STARS, seed ^ HOURLY_SALT.stars)) if (out.length < HOURLY_SIZE) out.push(starEntrant(st));
  const r = rng(seed ^ HOURLY_SALT.cpu);
  const used = new Set(out.map((e) => e.name));
  while (out.length < HOURLY_SIZE) {
    const names = duckNamesFor(date);
    let nm = names[Math.floor(r() * names.length)]!;
    while (used.has(nm)) nm = names[Math.floor(r() * names.length)]!;
    used.add(nm);
    out.push({
      name: nm,
      lane: 0,
      ability: makeAbility(r, OPPONENT_LEVEL.kessho),
      cond: (r() - HOURLY_CPU_COND_CENTER) * HOURLY_CPU_COND_RANGE,
      look: Math.floor(r() * LOOK_COUNT),
      // 毎時の予想レースは版1の計算で走るので、作戦は前の3つ（D245）
      tactic: cpuTactic(LEGACY_SIM_RULES, r()),
    });
  }
  return shuffled(out, seed ^ HOURLY_SALT.lanes).map((e, i) => ({ ...e, lane: i + 1 }));
}
