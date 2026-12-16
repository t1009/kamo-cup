/**
 * 端末の保存（localStorage）に書く・消す（D342。main.ts などに同じ try の形が10か所あったのをまとめた）。
 * 保存できない端末（プライベートブラウズ・容量いっぱい・止めてある）でも遊べるように、失敗は捨てる。
 */

/** 端末に覚える（覚えられなくても、その場では遊べる）。 */
export function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 覚えられない端末では、その場かぎり */
  }
}

/** 端末から消す（消せなくても遊べる）。 */
export function forget(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* 消せない端末では、そのまま */
  }
}

/** 端末に覚えたものを読む（読めない端末・覚えていないときは null）。 */
export function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
