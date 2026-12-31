/**
 * 出走前の見かけ（表情と仕草。D164）。その日の調子（Entrant.cond）が、それとなく分かる（性格でずれる・半分しか出ない）。
 * 見かけそのものはレースの速さを変えない（見えている手がかりだけ。中身は調子）。
 * パドックの気配の札（D157）は D207 で外した。
 */
import { hasTrait, rng, statOf, type Entrant } from './duckrace.ts';

/** 出走前の顔（D164）。smile にっこり・plain ふつう・droopy 半目・sad しょんぼり。 */
export type Face = 'smile' | 'plain' | 'droopy' | 'sad';
/** 仕草の印（kira キラッ・ase 汗・yawn あくび・stomp 足ぶみ）。 */
export type Tell = 'kira' | 'ase' | 'yawn' | 'stomp';

/** 出走前の見かけ（表情と仕草）。 */
export interface Demeanor {
  face: Face;
  tell: Tell | null;
  /** 見かけの言葉。 */
  words: string;
}

/** 枠ごとに見かけのぶれの種を散らす掛け数と、前のパドックの気配のぶれと別の乱数にするために混ぜる値（変えると見かけが変わるので、そのまま）。 */
const FACE_LANE_MIX = 0x85ebca6b;
const FACE_SALT = 0x27d4eb2f;
/** 性格・気質が顔に出る見こみ（0〜1）と、ほかのカモが顔に出る見こみ（show）・やる気のあるときキラッとする見こみ（kira）。 */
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
 * 速さは変えない（中身は調子）。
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
