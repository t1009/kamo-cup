/**
 * パドック（D157）: 出走前のカモの気配（毛づや・足取り・入れ込み）。その日の調子（Entrant.cond）が、それとなく分かる。
 * 気配は調子に「ぶれ」を足して決めるので、好気配でも調子がふつうのことがあり、そのぎゃくもある（読む楽しみと、本命が負ける理由）。
 * 入れ込みは、気の強いカモ（気性 +1 以上）が、調子の悪い日に出やすい。ぶれは種と枠で決まる（同じレースなら、だれが見ても同じ気配）。
 * 気配そのものはレースの速さを変えない（見えている手がかりだけ。中身は調子）。
 * 出走前の見かけ（表情と仕草。D164）も、ここで決める（性格でずれる・半分しか出ない）。
 */
import { hasTrait, rng, statOf, type Entrant } from './duckrace.ts';

/** 気配（-1 さえない・0 ふつう・1 いい）。 */
export interface PaddockSign {
  coat: -1 | 0 | 1;
  gait: -1 | 0 | 1;
  /** 入れ込んでいる。 */
  nerves: boolean;
  /** まとめ（1 好気配・0 ふつう・-1 いまひとつ）。 */
  grade: -1 | 0 | 1;
}

/** 調子に足すぶれの幅（調子は CPU で ±0.05、自分のカモは調教・エサで -0.03〜+0.12 ほど）。 */
const NOISE = 0.03;
/** これより上なら「いい」、下なら「さえない」。 */
const GOOD = 0.025;
const POOR = -0.025;
/** 調子にぶれを足した値がこれより下だと、気の強いカモは入れ込む。 */
const NERVES_LINE = -0.01;
/** 枠ごとに気配のぶれの種を散らす掛け数。 */
const SIGN_LANE_MIX = 0x9e3779b1;

/** そのレースのそのカモの気配。 */
export function paddockSign(e: Entrant, seed: number): PaddockSign {
  const r = rng((seed ^ Math.imul(e.lane + 1, SIGN_LANE_MIX)) >>> 0);
  const level = (x: number): -1 | 0 | 1 => (x > GOOD ? 1 : x < POOR ? -1 : 0);
  const coat = level(e.cond + (r() * 2 - 1) * NOISE);
  const gait = level(e.cond + (r() * 2 - 1) * NOISE);
  const nerves = statOf(e.ability, 'temper') >= 1 && e.cond + (r() * 2 - 1) * NOISE < NERVES_LINE;
  const sum = coat + gait - (nerves ? 1 : 0);
  // 好気配は、毛づやも足取りもいいときだけ（目立つ札なので、出すぎないように。5羽に1羽ほど）
  return { coat, gait, nerves, grade: sum >= 2 ? 1 : sum <= -1 ? -1 : 0 };
}

/** 気配の言葉（パドックの欄に出す）。 */
export function paddockWords(s: PaddockSign): string[] {
  const out: string[] = [];
  out.push(s.coat > 0 ? '毛づやがいい' : s.coat < 0 ? '毛づやがさえない' : '毛づやはふつう');
  out.push(s.gait > 0 ? '足取りが軽い' : s.gait < 0 ? '足取りが重い' : '足取りはふつう');
  out.push(s.nerves ? '入れ込んでいる' : s.grade > 0 ? '落ち着いている' : '');
  return out.filter(Boolean);
}

/** 出走表に出す札（好気配・入れ込み・気配いまひとつ。ふつうなら null）。 */
export function paddockTag(s: PaddockSign): { text: string; tone: 'good' | 'bad' } | null {
  if (s.nerves) return { text: '入れ込み', tone: 'bad' };
  if (s.grade > 0) return { text: '好気配', tone: 'good' };
  if (s.grade < 0) return { text: '気配いまひとつ', tone: 'bad' };
  return null;
}

/** 出走前の顔（D164）。smile にっこり・plain ふつう・droopy 半目・sad しょんぼり。 */
export type Face = 'smile' | 'plain' | 'droopy' | 'sad';
/** 仕草の印（kira キラッ・ase 汗・yawn あくび・stomp 足ぶみ）。 */
export type Tell = 'kira' | 'ase' | 'yawn' | 'stomp';

/** 出走前の見かけ（表情と仕草）。 */
export interface Demeanor {
  face: Face;
  tell: Tell | null;
  /** パドックの欄に出す言葉。 */
  words: string;
}

/** 枠ごとに見かけのぶれの種を散らす掛け数と、気配のぶれと別の乱数にするために混ぜる値。 */
const FACE_LANE_MIX = 0x85ebca6b;
const FACE_SALT = 0x27d4eb2f;
/** 性格・気質が顔に出る見こみ（0〜1）と、ほかのカモが顔に出る見こみ（show）・好調のときキラッとする見こみ（kira）。 */
const FACE_CHANCE = { ochoshi: 0.85, temper: 0.6, nebosuke: 0.5, sabishigari: 0.7, show: 0.5, kira: 0.5 } as const;
/** さびしがりがしょんぼりする頭数（これ以下。羽）。 */
const SABISHIGARI_SIZE = 6;
/** 見かけを決めるとき調子に足すぶれの幅。 */
const FACE_NOISE = 0.04;
/** ぶれを足した調子がこれより上ならにこにこ、マイナスのこれより下ならさえない顔。 */
const FACE_LINE = 0.03;

/**
 * 出走前の見かけ（D164）。表情は「見かけ」で、本当の調子とはずれる（わかりやすすぎないように）。
 * - 性格でずれる: まじめは顔に出ない・お調子者はいつもにこにこ・気の強いカモは調子によらず足ぶみ・ねぼすけはよくあくび・さびしがりは頭数が少ないとしょんぼり
 * - それ以外は、半分のレースだけ顔に出る。出るときも、調子にぶれ（±0.04）を足して決める（調子がよくてもさえない顔のことがある）
 * パドックの気配（paddockSign）とは別のぶれ。どちらも速さは変えない（中身は調子）。
 * @param size 出走表の頭数
 * @returns 顔に出ないときは null
 */
export function demeanor(e: Entrant, seed: number, size: number): Demeanor | null {
  const r = rng(((seed ^ Math.imul(e.lane + 1, FACE_LANE_MIX)) >>> 0) ^ FACE_SALT);
  const a = e.ability;
  if (hasTrait(a, 'majime')) return null;
  if (hasTrait(a, 'ochoshi') && r() < FACE_CHANCE.ochoshi) return { face: 'smile', tell: null, words: 'にこにこしている' };
  if (statOf(a, 'temper') >= 1 && r() < FACE_CHANCE.temper) return { face: 'plain', tell: 'stomp', words: '足ぶみしている' };
  if (hasTrait(a, 'nebosuke') && r() < FACE_CHANCE.nebosuke) return { face: 'droopy', tell: 'yawn', words: 'あくびをした' };
  if (hasTrait(a, 'sabishigari') && size <= SABISHIGARI_SIZE && r() < FACE_CHANCE.sabishigari) return { face: 'sad', tell: null, words: 'しょんぼりしている' };
  if (r() >= FACE_CHANCE.show) return null;
  const s = e.cond + (r() * 2 - 1) * FACE_NOISE;
  if (s > FACE_LINE)
    return r() < FACE_CHANCE.kira ? { face: 'smile', tell: 'kira', words: 'キラッとしている' } : { face: 'smile', tell: null, words: 'にこにこしている' };
  if (s < -FACE_LINE)
    return statOf(a, 'temper') >= 1 ? { face: 'droopy', tell: 'ase', words: '汗をかいている' } : { face: 'droopy', tell: null, words: 'だるそう' };
  return null;
}
