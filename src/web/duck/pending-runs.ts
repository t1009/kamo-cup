/**
 * 送れなかった引退の記録の列（端末に覚える。R9。D387 で main.ts から分けた）。
 */
import { forget, recall, remember } from './store.ts';

/** 覚えておく記録の数（新しいものから）。 */
const PENDING_MAX = 5;
/** 端末に覚える場所の名前。 */
const PENDING_KEY = 'kamo_pending';

/** 送れなかった引退の記録（古い順。なければ空）。 */
export function pendingRuns(): unknown[] {
  try {
    const list = JSON.parse(recall(PENDING_KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.slice(-PENDING_MAX) : [];
  } catch {
    return [];
  }
}

/** 送れなかった引退の記録を端末に覚える（新しい5件まで。空なら消す）。 */
export function setPendingRuns(list: unknown[]): void {
  if (list.length === 0) forget(PENDING_KEY);
  else remember(PENDING_KEY, JSON.stringify(list.slice(-PENDING_MAX)));
}
