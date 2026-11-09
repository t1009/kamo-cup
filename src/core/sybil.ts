/**
 * 複数アカウントの疑いがある賭け札を「〇人だけ」の人数・順位から外す処理。
 *
 * 考え方（docs/concept.md 9章、docs/decisions.md D006）:
 * - 同じ端末ID、または同じ「回線のまとまり＋ブラウザの特徴」から、同じお題の別の選択肢に賭けた札は、
 *   全選択肢を押さえて珍しさを偽造している疑いがある。そのまとまりの札をすべて数えない。
 * - 携帯回線では無関係な人が同じIPを共有するので、IPだけではまとめない（ブラウザの特徴と組み合わせる）。
 * - 札そのものは有効で、配当も受け取れる。本人には外したことを見せない。
 */
import type { Wager } from './parimutuel.ts';

/** 複数アカウント判定に使う、札ごとの手がかり。 */
export interface WagerSignal {
  playerId: string;
  /** ブラウザに保存したランダムな端末ID。 */
  deviceId: string;
  /** IP の範囲（IPv4 は /24、IPv6 は /64）とブラウザの特徴（UA・画面・言語・時間帯）を合わせたハッシュ。 */
  networkKey: string;
}

/**
 * 疑わしい札の playerId の集合を返す。
 * 同じ deviceId、または同じ networkKey を持つ札をまとめ（つながっているものは1つのまとまりにする）、
 * まとまりの中で2つ以上の選択肢に賭けていれば、そのまとまり全員を疑わしいとする。
 *
 * @param wagers そのお題の札（人間の札のみを見る）
 * @param signals 札ごとの手がかり
 */
export function findSuspiciousPlayers(wagers: readonly Wager[], signals: readonly WagerSignal[]): Set<string> {
  const optionOf = new Map<string, number>();
  for (const w of wagers) if (w.kind === 'human') optionOf.set(w.playerId, w.option);

  // Union-Find でまとまりを作る。
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r) ?? r;
    let c = x;
    while (parent.get(c) !== r) {
      const next = parent.get(c) ?? r;
      parent.set(c, r);
      c = next;
    }
    return r;
  };
  const union = (a: string, b: string): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  const byKey = new Map<string, string>();
  for (const s of signals) {
    if (!optionOf.has(s.playerId)) continue;
    if (!parent.has(s.playerId)) parent.set(s.playerId, s.playerId);
    for (const key of [`d:${s.deviceId}`, `n:${s.networkKey}`]) {
      const first = byKey.get(key);
      if (first === undefined) byKey.set(key, s.playerId);
      else union(first, s.playerId);
    }
  }

  const groupOptions = new Map<string, Set<number>>();
  for (const id of parent.keys()) {
    const root = find(id);
    const opts = groupOptions.get(root) ?? new Set<number>();
    const opt = optionOf.get(id);
    if (opt !== undefined) opts.add(opt);
    groupOptions.set(root, opts);
  }

  const suspicious = new Set<string>();
  for (const id of parent.keys()) {
    if ((groupOptions.get(find(id))?.size ?? 0) >= 2) suspicious.add(id);
  }
  return suspicious;
}

/**
 * 疑わしい札に countable: false を付けた新しい配列を返す。
 */
export function applySybilFilter(wagers: readonly Wager[], signals: readonly WagerSignal[]): Wager[] {
  const sus = findSuspiciousPlayers(wagers, signals);
  return wagers.map((w) => (w.kind === 'human' && sus.has(w.playerId) ? { ...w, countable: false } : w));
}
