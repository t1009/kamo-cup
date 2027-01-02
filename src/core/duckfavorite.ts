/**
 * 今日の強敵（決まりの版20。D399。持ち主の「全部を強くするんじゃなくて、1羽〜2羽だけ強く」「過去にG1を勝ったカモを今日の本命に」）。
 * はじめは「今日の本命」と呼んでいた。一番人気にならないこともあり、オッズと食い違って見えたので、「強敵」と呼び、「本命」の札は一番人気のときだけにした（D407）。
 * G1 の出走表に、1羽か2羽だけ、はっきり強いカモがいる。前に G1 を勝ったみんなのカモが務め（サーバーが選ぶ。src/server/kamofavorite.ts）、足りない分は CPU のカモ。
 * duckrace.ts から読むので、ここからは読み込まない。
 */
import { SECTIONS, type Section } from './duckcourse.ts';
import { STAMINA_RULES, WONDER_RULES } from './duckrules.ts';

/** 昨日のカモの印（D466）: run は引退の記録の番号、level は最後にいたクラスの番号（未勝利戦 0・L 1・重賞 2・G1 3。そのクラスのレースにだけ出る）。 */
export interface YesterdayMark {
  run: number;
  level: number;
}

/** 出走表のカモにつく印。 */
export interface FieldMarks {
  /** リスナー参戦（D243）: 配信者の部屋に入ったリスナーのカモ（配信者から見て）。 */
  listener?: boolean;
  /** リスナー参戦（D243）: 入った部屋の配信者のカモ（リスナーから見て）。 */
  streamer?: boolean;
  /** 今日の強敵（D399）。 */
  favorite?: boolean;
  /** 自分が前に育てたカモ（強敵として帰ってきたとき。持ち主の名前は付けない）。 */
  own?: boolean;
  /** 昨日のカモ（D466。src/server/kamoyesterday.ts）: 自分が昨日いちばん上まで育てたカモ。 */
  yesterday?: YesterdayMark;
  /** のちの G1 級（D406。src/core/duckstar.ts）。走る前の画面には出さない。 */
  star?: boolean;
  /** このレースで、後ろのほうにいたら覚醒する（D418。src/core/duckwonder.ts）。走る前の出走表にはつけない。 */
  awake?: boolean;
  /** このレースで、必ず天気を楽しそうにする（D462。実況の言葉だけ）。 */
  glad?: boolean;
}

/** 印だけを取り出す（ついているものだけ）。 */
export const fieldMarks = (x: FieldMarks): FieldMarks => ({
  ...(x.listener ? { listener: true } : {}),
  ...(x.streamer ? { streamer: true } : {}),
  ...(x.favorite ? { favorite: true } : {}),
  ...(x.own ? { own: true } : {}),
  ...(x.yesterday ? { yesterday: x.yesterday } : {}),
});

/** 強敵の強さ: 陸・水・空の合計（G1 の CPU の平均は 23.75、版26からは 24.8、版29からは 27、版32からは 26.4。1区間の上限は 10）・スタミナの下限・その日の調子。 */
export const FAVORITE = { sum: 26, stamina: 9, cond: 0.1 };
/** 版26（D418）からの、G1 の強敵のその日の調子（覚醒・大化け・びっくり卵で勝ちやすくなる分だけ強く。KAMO DERBY の強い CPU は前のまま）。 */
const G1_COND_V26 = 0.2;
/** その決まりの版の、G1 の強敵のその日の調子。 */
export const favoriteCond = (rules: number): number => (rules >= WONDER_RULES ? G1_COND_V26 : FAVORITE.cond);
/** 版29（D428）からの、今日の強敵の合計（G1 の相手を強くした分だけ強く。KAMO DERBY の強い CPU と、L から上に出る、のちの G1 級 duckstar.ts も同じ）。 */
const FAVORITE_SUM_V29 = 28;
/** その決まりの版の、今日の強敵の陸・水・空の合計。 */
export const favoriteSum = (rules: number): number => (rules >= STAMINA_RULES ? FAVORITE_SUM_V29 : FAVORITE.sum);
/** 1区間の能力の上限。 */
const SECTION_MAX = 10;
/** 小数の計算の誤差とみなす差。 */
const ROUNDING = 1e-9;
/** 1日のミリ秒。 */
const DAY_MS = 86_400_000;

/** 1羽の日と2羽の日の、2日ぶんの強敵の数。 */
const SEATS_PER_PAIR = 3;
/** 日付の通し番号。 */
const dayNumber = (date: string): number => Date.parse(date) / DAY_MS;

/** その日の強敵の数（1羽の日と2羽の日がかわるがわる）。 */
export const favoriteCount = (date: string): 1 | 2 => (dayNumber(date) % 2 === 0 ? 1 : 2);

/** G1 を勝ったカモ champions 羽（古い順）のうち、その日の強敵を務める番号。前の日までに務めた数だけ進めるので、かたよらず順番に回る。 */
export function favoriteSeats(date: string, champions: number): number[] {
  const day = dayNumber(date);
  const served = Math.floor(day / 2) * SEATS_PER_PAIR + (day % 2);
  return Array.from({ length: Math.min(favoriteCount(date), champions) }, (_, k) => (served + k) % champions);
}

/** どのレースの席か: g1 は G1（最後の大一番はふくまない）、level はクラスの番号（最後の大一番（KAMO DERBY・KAMO CUP）は null）。 */
export interface SeatKind {
  g1: boolean;
  level: number | null;
}

/**
 * 相手（強敵が先頭）のうち、席に入る並び。強敵が入るのは G1 だけで、そのときは同じカモの前の記録を外す。KAMO CUP などでは強敵を外し、前の記録は残す。
 * 昨日のカモ（D466）が入るのは、そのカモのクラスのレースだけ（相手は札を選ぶ前に1度だけ決まり、選びなおすとクラスが変わるので、ここで見る）。最後の大一番には入らない。
 */
export function seatRivals<T extends FieldMarks & { name: string; owner: string }>(rivals: readonly T[], { g1, level }: SeatKind): T[] {
  const here = rivals.filter((x) => !x.yesterday || x.favorite === true || x.yesterday.level === level);
  if (!g1) return here.filter((x) => !x.favorite);
  const favorites = here.filter((x) => x.favorite);
  return here.filter((x) => x.favorite === true || x.yesterday !== undefined || !favorites.some((f) => f.owner === x.owner && f.name === x.name));
}

/** 陸・水・空の3つの能力。 */
type Sections = Record<Section, number>;
/** 3つの合計。 */
export const total = (a: Sections): number => a.run + a.swim + a.fly;

/** 得意と苦手の形を残したまま（どの区間にも同じだけ足して）、強敵の強さにした能力。上限をこえる分は、ほかの区間へ。もう強ければそのまま。stamina は持久力の下限、sum は3つの合計。 */
export function favoriteForm<T extends Sections & { stamina: number }>(ability: T, stamina: number = FAVORITE.stamina, sum: number = FAVORITE.sum): T {
  const out = { ...ability, stamina: Math.max(ability.stamina, stamina) };
  // 上限にとどいた区間を外して、残りを配りなおす（毎回どれかが上限にとどくか、合計がそろって終わる）
  let open = SECTIONS.filter((s) => out[s] < SECTION_MAX);
  while (open.length > 0 && sum - total(out) > ROUNDING) {
    const each = (sum - total(out)) / open.length;
    for (const s of open) (out as Sections)[s] = Math.min(SECTION_MAX, out[s] + each);
    open = open.filter((s) => out[s] < SECTION_MAX);
  }
  return out;
}

/** 出走表のカモのうち、強敵を決めるのに使うもの。 */
interface Runner extends FieldMarks {
  isPlayer?: boolean;
  owner?: string;
  lane: number;
}

/**
 * 強敵が count 羽にたりなければ、CPU のカモの強いほうから、強敵にする。
 * @param strengthen そのカモを、強敵の強さに作りなおす（戦績も、強さに合わせる）
 */
export function fillFavorites<T extends Runner & { ability: Sections }>(field: readonly T[], count: number, strengthen: (x: T) => T): T[] {
  const missing = count - field.filter((x) => x.favorite).length;
  const cpus = field.filter((x) => !x.isPlayer && !x.owner && !x.own && !x.favorite).toSorted((a, b) => total(b.ability) - total(a.ability));
  const chosen = new Set(cpus.slice(0, Math.max(0, missing)));
  return field.map((x) => (chosen.has(x) ? { ...strengthen(x), favorite: true } : x));
}

/** 先着した昨日のカモの、引退の記録の番号（D466。いなければ・とどかなければ undefined）。behind は、自分よりあとにゴールしたカモ。 */
export const passedYesterday = (behind: readonly FieldMarks[]): number | undefined => behind.find((x) => x.yesterday)?.yesterday?.run;
