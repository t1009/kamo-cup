/**
 * レースの絵の手助け（D237）。持ち主の「レース中に大差がついているときって、先頭が見えないんですが」「カモが同じ座標で重ならないようにしてほしい」。
 * 先頭が画面の右に外れたときの知らせ（何m 先か）と、同じところにいるカモを少しずらして描く量。どちらも絵だけで、レースの結果は変えない。
 */

/** 先頭が画面の右はしからこれだけ（画素）外に出たら、知らせる。 */
const AHEAD_EDGE = 4;
/** 1着と2着のゴールの差がこれより小さい（tick）と、写真判定の札を出す（動画のカモを探す道具 scripts/story-plan.ts も使う。D365）。 */
export const PHOTO_FINISH_TICKS = 0.6;

/**
 * 先頭が画面の右に外れていれば、先頭の添字と、自分のカモから何m 先か。外れていない・自分のカモがいない（見物）なら null。
 * @param ps カモの位置（m。出走表の添字の順）
 * @param me 自分のカモの添字（いなければ -1）
 * @param toScreenX 位置（m）を画面の x（画素）にする
 * @param w 画面の横の広さ（画素）
 */
export function leaderAhead(ps: readonly number[], me: number, toScreenX: (m: number) => number, w: number): { lead: number; meters: number } | null {
  if (me < 0 || ps.length === 0) return null;
  let lead = 0;
  for (let i = 1; i < ps.length; i++) if (ps[i]! > ps[lead]!) lead = i;
  if (lead === me || toScreenX(ps[lead]!) <= w + AHEAD_EDGE) return null;
  return { lead, meters: Math.round(ps[lead]! - ps[me]!) };
}

/** 重なっているとみなす横の近さ（画素）と、縦の近さ（画素）、いちばん大きくずらす量（画素）。 */
const OVERLAP = { dx: 10, dy: 3, shift: 3 } as const;

/**
 * 同じところにいるカモを、下（外）へ少しずらす量（画素。出走表の添字の順）。近いほど大きくずらす（はなれると、なめらかに戻る）。
 * 描く順（内から）に見て、先に描いたカモと重なるときだけずらす。
 */
export function overlapNudge(pts: readonly { x: number; y: number }[], drawOrder: readonly number[]): number[] {
  const out = pts.map(() => 0);
  const placed: number[] = [];
  for (const i of drawOrder) {
    let dy = 0;
    for (const j of placed) {
      const ax = Math.abs(pts[i]!.x - pts[j]!.x);
      const ay = Math.abs(pts[i]!.y + dy - (pts[j]!.y + out[j]!));
      if (ax < OVERLAP.dx && ay < OVERLAP.dy) dy += Math.round(OVERLAP.shift * (1 - ax / OVERLAP.dx));
    }
    out[i] = dy;
    placed.push(i);
  }
  return out;
}
