/**
 * 今夜の予想レースの、pt で買う予想（D162）: 2連単（1着と2着を順番どおり）とワイド（選んだ2羽がどちらも3着以内）。
 * 1枚 TICKET_PRICE pt。倍率はパリミュチュエル（組み合わせごとに呼び水 TICKET_SEED を置き、払い戻しは集まった pt の TICKET_RETURN）。
 * 当てにくいほど高配当。ワイドは当たりの組み合わせが3つあるので、集まった pt を3つで分ける。
 * 画面とサーバーは同じこの計算を使う（倍率は、締切のときの人数から決まる）。
 */

export type TicketKind = 'exacta' | 'wide';
export const TICKET_KINDS: readonly TicketKind[] = ['exacta', 'wide'];
export const TICKET_LABEL: Record<TicketKind, string> = { exacta: '2連単', wide: 'ワイド' };
export const TICKET_NOTE: Record<TicketKind, string> = { exacta: '1着と2着を、順番どおりに当てる', wide: '選んだ2羽が、どちらも3着以内' };
/** 1枚の値段（pt）。 */
export const TICKET_PRICE = 100;
/** 組み合わせごとの呼び水（pt。人が少なくても倍率が極端にならないように）。 */
export const TICKET_SEED = 100;
/** 払い戻しの割合（残りは使われて消える。pt の使い道）。 */
export const TICKET_RETURN = 0.8;
/** ワイドで当たりになる着順の数（3着以内）。当たりの組み合わせも同じ3つ。 */
const WIDE_PLACES = 3;
/** 倍率のいちばん低い値。 */
const ODDS_MIN = 1.1;
/** 倍率を小数1けたに丸める倍率。 */
const ODDS_ROUND = 10;

/** 組み合わせの名前（2連単は「1着-2着」、ワイドは小さい番号から）。 */
export function comboKey(kind: TicketKind, a: number, b: number): string {
  return kind === 'exacta' ? `${a}-${b}` : `${Math.min(a, b)}-${Math.max(a, b)}`;
}

/** n 羽立ての組み合わせの数。 */
export const comboCount = (kind: TicketKind, n: number): number => (kind === 'exacta' ? n * (n - 1) : (n * (n - 1)) / 2);

/**
 * その組み合わせの倍率。
 * @param counts 組み合わせごとの買った人数（comboKey → 人数）
 * @param n 頭数
 */
export function ticketOdds(kind: TicketKind, counts: Readonly<Record<string, number>>, n: number, key: string): number {
  const sold = Object.values(counts).reduce((a, b) => a + b, 0) * TICKET_PRICE;
  const pool = (sold + TICKET_SEED * comboCount(kind, n)) * TICKET_RETURN;
  const winners = kind === 'exacta' ? 1 : WIDE_PLACES;
  const mine = (counts[key] ?? 0) * TICKET_PRICE + TICKET_SEED;
  return Math.max(ODDS_MIN, Math.round((pool / winners / mine) * ODDS_ROUND) / ODDS_ROUND);
}

/** 当たったか（top3 は1〜3着の枠）。 */
export function ticketHits(kind: TicketKind, top3: readonly number[], a: number, b: number): boolean {
  if (kind === 'exacta') return top3[0] === a && top3[1] === b;
  const t = top3.slice(0, WIDE_PLACES);
  return a !== b && t.includes(a) && t.includes(b);
}
