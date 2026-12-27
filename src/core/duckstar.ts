/**
 * のちの G1 級（決まりの版23。D406。持ち主の「低いクラスにも、ごくまれに、のちに G1 を勝つカモが出る」）。
 * CPU の枠1つごとに、現実の競走の割合で、のちに G1 を勝つ器のカモが入る。走る前は知らせず（戦績とオッズから気づける）、走ったあとに明かす。
 *
 * 確率のもと（日本の中央の競走。1年あたり。数えられないものは見積もり）:
 * - デビューするのは、登録 5,300〜5,500 の9割ほどで約 4,800。そのうち G1 を勝つのは約 13（2・3歳の G1 を勝つのが年 7 ほど＋4歳から勝つ分）→ 約 370 に1つ
 * - 未勝利戦（2戦目から）: デビュー戦で負けた 27% が、あと 1.5 戦ほど走る → 約5回 ÷ 出走のべ 16,000
 * - L: G1 を勝つ前に平均 0.7 回ほど走る → 約9回 ÷ のべ 1,800
 * - 重賞: G1 を勝つ前に平均 1.4 回ほど走る → 約18回 ÷ のべ 1,480
 *
 * 強さは今日の強敵と同じ（favoriteForm）。未勝利戦までは、持久力がまだ育っていない（YOUNG_STAMINA）。版29から強敵が強くなった分（D428）も、L から上だけ。
 * デビュー戦を勝つ割合を現実に合わせた: 2・3歳の G1 を勝った 78 のうち 57（73%）がデビュー戦を勝ち、72（92%）が2着まで。
 * この強さでは、ほかの相手が CPU のとき、1羽目の卵で 70%・92%、2羽目からの卵で 76%・92%（1羽目は、はじめの数戦の調子の引き分 beginnerEase が、この CPU からも引かれる）。L では 59%、重賞では 43% 勝つ。
 */
import { favoriteForm, type FieldMarks } from './duckfavorite.ts';
import { rng } from './duckrng.ts';

/** CPU の1枠が、のちの G1 級になる確率（デビュー戦・2戦目からの未勝利戦・L・G3・G2）。G1 には出ない（今日の強敵がいる）。 */
export const STAR_CHANCE = { debut: 0.0027, maiden: 0.0003, yosen: 0.005, junkessho: 0.012, g2: 0.012 } as const;
/** レースの種類。 */
export type StarRace = keyof typeof STAR_CHANCE;

/** デビュー戦と未勝利戦の、持久力の下限（上のクラスでは、今日の強敵と同じ）。 */
const YOUNG_STAMINA = 7;
/** 2戦目からの戦績に、1つだけ負け（デビュー戦の2着）がある割合（デビュー戦を勝てなかった 27%）。 */
const LOST_DEBUT = 0.27;
/** どの枠に入るかを決める乱数の種に混ぜる数（ほかの乱数の並びは変えない）。 */
const STAR_SALT = 0x2c1b3c6d;

/** 近走に出す数（duckrace.ts の RECENT_RUNS と同じ）。 */
const RECENT_SHOWN = 3;

/** 出走表のカモのうち、ここで使うもの。 */
interface Seat extends FieldMarks {
  isPlayer?: boolean;
  owner?: string;
  ability: Parameters<typeof favoriteForm>[0];
  record?: { runs: number; wins: number; recent?: number[] };
}

/** そのレースの種類（G1 には出ないので null）。raced は自分がそこまでに走った数。 */
function starRace(grade: string, raced: number): StarRace | null {
  if (grade === 'maiden') return raced === 0 ? 'debut' : 'maiden';
  return grade in STAR_CHANCE ? (grade as StarRace) : null;
}

/** ほとんど負けていない戦績（勝ちの数はクラスのまま、負けは多くてもデビュー戦の2着だけ）。 */
function starRecord<R extends NonNullable<Seat['record']>>(record: R, race: StarRace, roll: number): R {
  if (race === 'debut') return record;
  const lost = record.wins === 0 || roll < LOST_DEBUT;
  const recent = [...Array.from({ length: record.wins }, () => 1), ...(lost ? [2] : [])].slice(0, RECENT_SHOWN);
  return { ...record, runs: record.wins + (lost ? 1 : 0), recent };
}

/** CPU の枠を1つずつ引いて、当たった枠を、のちの G1 級にする（人のカモと自分のカモの枠は、引くだけで変えない）。sum は、L から上での陸・水・空の合計（なければ版28までの強敵の値）。 */
export function withStars<T extends Seat>(field: T[], grade: string, raced: number, seed: number, sum?: number): T[] {
  const race = starRace(grade, raced);
  if (!race) return field;
  const r = rng(seed ^ STAR_SALT);
  return field.map((x) => {
    const [hit, roll] = [r() < STAR_CHANCE[race], r()];
    if (!hit || x.isPlayer || x.owner || x.own) return x;
    const record = x.record ? { record: starRecord(x.record, race, roll) } : {};
    return { ...x, ability: grade === 'maiden' ? favoriteForm(x.ability, YOUNG_STAMINA) : favoriteForm(x.ability, undefined, sum), ...record, star: true };
  });
}
