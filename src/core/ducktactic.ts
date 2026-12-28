/**
 * 作戦（D234）の名前・説明と、その日に選べる作戦、作戦を忘れたときの性格の寄り（duckrace.ts が長くなったので分けた。D375）。
 */
import type { Quirk } from './duckquirk.ts';

/** 作戦（トーナメントで選ぶ）。カモの持久力と性格で、合う作戦が変わる。大逃げ・逃げ・追い込みは決まりの版3から（D234）。 */
export type Tactic = 'oonige' | 'nige' | 'senko' | 'jizai' | 'sashi' | 'oikomi';
/** 版2までの作戦（前の記録の並びのまま）。 */
export const TACTICS: readonly Tactic[] = ['senko', 'sashi', 'jizai'];
/** すべての作戦（前に行く順）。 */
export const ALL_TACTICS: readonly Tactic[] = ['oonige', 'nige', 'senko', 'jizai', 'sashi', 'oikomi'];
/** 前に行く作戦（ペースを速くする。D234）。 */
export const FRONT_TACTICS: readonly Tactic[] = ['oonige', 'nige', 'senko'];
/** 作戦を6つにした決まりの版（D234）。 */
export const SIX_TACTICS_RULES = 3;
export const TACTIC_LABEL: Record<Tactic, string> = { oonige: '大逃げ', nige: '逃げ', senko: '先行', jizai: '自在', sashi: '差し', oikomi: '追い込み' };
export const TACTIC_NOTE: Record<Tactic, string> = {
  oonige: 'はじめから全力で大きく離す。だれも追ってこなければ残るが、競られると最後に大きくばてる',
  nige: '先頭に立って逃げる。前に行くカモが多いと競り合って、最後にばてる',
  senko: '前半に飛ばして押し切る。ほかに先行が多いと競り合って、最後にばてる',
  sashi: '前半は控えて、最後に伸びる。先行が多いレースほど届く',
  oikomi: '最後方で待って、最後の直線で一気に伸びる。前に行くカモが多いほど届き、少ないと届かない',
  jizai: '流れに任せる（得も損もない）',
};

/** その日の決まりの版で選べる作戦（D234。版3から6つ）。 */
export function tacticsFor(rules: number): readonly Tactic[] {
  return rules >= SIX_TACTICS_RULES ? ALL_TACTICS : TACTICS;
}

/** 後ろで控える作戦か（差し・追い込み）。 */
export const isCloser = (t: Tactic | undefined): boolean => t === 'sashi' || t === 'oikomi';
/** 前に行く作戦か（D234）。 */
export const isFront = (t: Tactic | undefined): boolean => t !== undefined && FRONT_TACTICS.includes(t);

/**
 * CPU の作戦の選ばれやすさ（版4から）。作戦を忘れたカモの作戦の重みのもとにも使う（D375）。
 *
 * 版4（D274。持ち主の「追い込みが有利なようにみえる」）: 前に行く作戦を全体の約23%に下げる（版3は約29%で、前に行くカモが2羽以上のレースが6割。
 * 差し・追い込みが正解のレースばかりになっていた）。前に行くカモが0〜1羽のレース（逃げ・先行が勝ちやすい）が、G1 で約半分になる。
 */
export const CPU_TACTIC_WEIGHT_V4: Record<Tactic, number> = { oonige: 1, nige: 2, senko: 2, jizai: 6, sashi: 6, oikomi: 5 };

/**
 * 性格ごとに、作戦を忘れたときに寄る作戦と足す重み（D375。性格の走り方に合わせる。選ぶのは自在・差し・追い込みのうち決めた作戦でないものなので、
 * もとの重み CPU_TACTIC_WEIGHT_V4 の合計は 11〜17。それに 2〜4 を、性格2つの分まで足す）。
 */
const QUIRK_TACTIC_LEAN: Partial<Record<Quirk, Partial<Record<Tactic, number>>>> = {
  // 先頭だと速い・目立ちたい・抜かれると火がつく・群れの中だと速い: 流れに乗って前のほうへ（自在）
  ochoshi: { jizai: 4 },
  medachi: { jizai: 4 },
  makezugirai: { jizai: 4 },
  sabishigari: { jizai: 4 },
  // 最後に伸びる・出遅れる・前に出たがらない・追いこみ: 後ろから
  nonbiri: { oikomi: 4, sashi: 2 },
  nebosuke: { oikomi: 2, sashi: 2 },
  kowagari: { sashi: 4 },
  oikomi: { oikomi: 4, sashi: 2 },
};

/**
 * 版11（D375。持ち主の「作戦通りじゃない場合、自在に固定するのではなくて、性格に偏るようにしてください」）: 作戦を忘れたカモが走る作戦を、くじ x（0〜1）で選ぶ。
 * 決めた作戦にはもどらず、前に行く作戦（大逃げ・逃げ・先行）にもならない（自在・差し・追い込みから選ぶ）。重みは、CPU の作戦の重み ＋ 2つの性格の寄り。
 * 前に行く作戦も選べるようにすると、出走表に見えるより前に行くカモが増えてペースが上がり、前に行く作戦の勝ちが大きく下がった（逃げ 0.90 → 0.73 倍。D375）。
 */
export function forgotTactic(a: { quirk?: Quirk; quirk2?: Quirk }, plan: Tactic, x: number): Tactic {
  const options = ALL_TACTICS.filter((t) => t !== plan && !isFront(t));
  const weight = options.map((t) => [a.quirk, a.quirk2].reduce((sum, q) => sum + (q ? (QUIRK_TACTIC_LEAN[q]?.[t] ?? 0) : 0), CPU_TACTIC_WEIGHT_V4[t]));
  let k = x * weight.reduce((sum, w) => sum + w, 0);
  for (const [j, t] of options.entries()) {
    k -= weight[j]!;
    if (k < 0) return t;
  }
  return options.at(-1)!;
}
