/**
 * パリミュチュエル方式の得点計算（まさか村の中心のしくみ）。
 *
 * - 全員の賭け札（どんぐり）を1つの山にまとめ、当たった選択肢に賭けた人で、賭けた量に応じて分け合う。
 * - 運営（マサカエル）は各選択肢に「呼び水」を置ける。呼び水を配当の山に含めるかは設定で切り替える。
 * - 運営の手数料は取らない。
 *
 * ここの関数は副作用のない純粋関数にしておき、サーバー・ブラウザ・シミュレーションで同じものを使う。
 */

/** 賭けた主体の種類。NPC（村の住人パネラー）は「〇人だけ」の人数に含めない。 */
export type BettorKind = 'human' | 'npc';

/** 1枚の賭け札。 */
export interface Wager {
  /** 賭けた人（またはNPC）のID。 */
  playerId: string;
  /** 選んだ選択肢の番号（0 始まり）。 */
  option: number;
  /** 賭けたどんぐりの数。 */
  stake: number;
  /** 人間か NPC か。 */
  kind: BettorKind;
  /**
   * 「〇人だけ」の人数・順位に数えるか。
   * 複数アカウントの疑いがある賭けは false にする（配当は受け取れる）。
   * 省略時は human なら true、npc なら false。
   */
  countable?: boolean;
}

/** 1つのお題の山の設定。 */
export interface PoolConfig {
  /** 選択肢の数（2〜4）。 */
  optionCount: number;
  /** 運営が各選択肢に置く呼び水のどんぐり。 */
  seedPerOption: number;
  /** 呼び水を配当の山に含めるか。 */
  seedPaysOut: boolean;
  /**
   * NPC の賭けを配当の山に含めるか。
   * false のとき、NPC の札は表示（パネラーの予想）だけで、オッズにも配当にも影響しない。
   */
  npcInPool: boolean;
}

/** 現在の標準設定。根拠は docs/scoring.md。 */
export const DEFAULT_POOL_CONFIG: PoolConfig = {
  optionCount: 3,
  seedPerOption: 100,
  seedPaysOut: true,
  npcInPool: false,
};

/** 1日に配るどんぐりの数。 */
export const DAILY_ACORNS = 100;
/** 1枚の札の最小・最大の賭け数。 */
export const MIN_STAKE = 10;
export const MAX_STAKE = DAILY_ACORNS;
/** 表示するオッズの上限（∞ の代わり）。 */
export const ODDS_DISPLAY_CAP = 999;

/** 賭け札がオッズ・配当の山に入るかを返す。 */
function inPool(cfg: PoolConfig, w: Wager): boolean {
  return w.kind === 'human' || cfg.npcInPool;
}

/** 賭け札が「〇人」に数えられるかを返す。 */
export function isCountable(w: Wager): boolean {
  if (w.kind !== 'human') return false;
  return w.countable ?? true;
}

/**
 * 選択肢ごとの山の大きさ（呼び水を含む）を返す。
 * @param cfg 山の設定
 * @param wagers 賭け札
 * @returns 選択肢ごとのどんぐりの合計
 */
export function optionTotals(cfg: PoolConfig, wagers: readonly Wager[]): number[] {
  const totals = new Array<number>(cfg.optionCount).fill(cfg.seedPerOption);
  for (const w of wagers) {
    if (!inPool(cfg, w)) continue;
    assertOption(cfg, w.option);
    totals[w.option] = (totals[w.option] ?? 0) + w.stake;
  }
  return totals;
}

/**
 * 表示用のオッズ（当たったら賭けた量の何倍が返ってくるか）を返す。
 * 呼び水を配当に含めない設定でも、表示は呼び水込みで計算する（少人数でオッズが極端にならないように）。
 * @returns 選択肢ごとの倍率。山が空の選択肢は ODDS_DISPLAY_CAP。
 */
export function displayOdds(cfg: PoolConfig, wagers: readonly Wager[]): number[] {
  const totals = optionTotals(cfg, wagers);
  const all = sum(totals);
  return totals.map((t) => (t <= 0 ? ODDS_DISPLAY_CAP : Math.min(ODDS_DISPLAY_CAP, all / t)));
}

/**
 * 選択肢ごとの「賭けた人の割合」（人間・数えられる人のみ）を返す。0〜1。
 */
export function humanShares(cfg: PoolConfig, wagers: readonly Wager[]): number[] {
  const counts = new Array<number>(cfg.optionCount).fill(0);
  let n = 0;
  for (const w of wagers) {
    if (!isCountable(w)) continue;
    counts[w.option] = (counts[w.option] ?? 0) + 1;
    n += 1;
  }
  return counts.map((c) => (n === 0 ? 0 : c / n));
}

/** 精算の結果（1枚の札ごと）。 */
export interface WagerResult {
  playerId: string;
  option: number;
  stake: number;
  kind: BettorKind;
  countable: boolean;
  hit: boolean;
  /** 返ってきたどんぐり（外れは 0）。 */
  payout: number;
  /** その日の得点 = payout - stake。 */
  net: number;
}

/** 1つのお題の精算結果。 */
export interface Settlement {
  winningOption: number;
  /** 当たった札1どんぐりあたりの倍率（当たりがいなければ 0）。 */
  multiplier: number;
  /** 数えられる人間の参加者数。 */
  humanCount: number;
  /** 数えられる人間のうち当たった人数。 */
  hitCount: number;
  /** NPC の参加数と当たった数（表示用、人数には含めない）。 */
  npcCount: number;
  npcHitCount: number;
  /** 最終オッズ（表示用）。 */
  finalOdds: number[];
  /** 選択肢ごとの、数えられる人間の人数。 */
  optionCounts: number[];
  results: WagerResult[];
}

/**
 * 結果が出たお題を精算する。
 *
 * 当たり1どんぐりあたりの倍率 = 配当の山 ÷ 当たった選択肢の山。
 * - seedPaysOut が true のとき、配当の山にも当たりの山にも呼び水を含める。運営の当たり分は消える。
 * - false のとき、呼び水は表示用で、配当は参加者の札だけで計算する。
 * 返すどんぐりは切り捨ての整数。当たった人の配当は賭けた量を下回らない（倍率は必ず 1 以上）。
 *
 * @param cfg 山の設定
 * @param wagers 賭け札
 * @param winningOption 当たった選択肢
 */
export function settle(cfg: PoolConfig, wagers: readonly Wager[], winningOption: number): Settlement {
  assertOption(cfg, winningOption);
  for (const w of wagers) {
    assertOption(cfg, w.option);
    if (!Number.isFinite(w.stake) || w.stake <= 0) throw new Error(`stake が不正です: ${w.stake}`);
  }

  const pooled = wagers.filter((w) => inPool(cfg, w));
  const seed = cfg.seedPaysOut ? cfg.seedPerOption : 0;
  const pool = sum(pooled.map((w) => w.stake)) + seed * cfg.optionCount;
  const winPool = sum(pooled.filter((w) => w.option === winningOption).map((w) => w.stake)) + seed;
  const multiplier = winPool > 0 ? pool / winPool : 0;

  let humanCount = 0;
  let hitCount = 0;
  let npcCount = 0;
  let npcHitCount = 0;
  const optionCounts = new Array<number>(cfg.optionCount).fill(0);
  const results: WagerResult[] = wagers.map((w) => {
    const hit = w.option === winningOption;
    const counted = isCountable(w);
    const paid = inPool(cfg, w);
    if (counted) {
      humanCount += 1;
      optionCounts[w.option] = (optionCounts[w.option] ?? 0) + 1;
      if (hit) hitCount += 1;
    }
    if (w.kind === 'npc') {
      npcCount += 1;
      if (hit) npcHitCount += 1;
    }
    // 山に入らない NPC の札は、勝っても負けても得点 0 の「予想だけ」の札として扱う。
    const payout = !paid ? 0 : hit ? Math.floor(w.stake * multiplier) : 0;
    const net = !paid ? 0 : payout - w.stake;
    return { playerId: w.playerId, option: w.option, stake: w.stake, kind: w.kind, countable: counted, hit, payout, net };
  });

  return {
    winningOption,
    multiplier: pooled.some((w) => w.option === winningOption) ? multiplier : 0,
    humanCount,
    hitCount,
    npcCount,
    npcHitCount,
    finalOdds: displayOdds(cfg, wagers),
    optionCounts,
    results,
  };
}

/**
 * 賭け数が規則に合っているかを確かめる。
 * @returns 問題なければ null、問題があれば理由
 */
export function validateStake(stake: number): string | null {
  if (!Number.isInteger(stake)) return '賭けるどんぐりは整数にしてください';
  if (stake < MIN_STAKE) return `どんぐりは${MIN_STAKE}個以上賭けてください`;
  if (stake > MAX_STAKE) return `どんぐりは${MAX_STAKE}個までです`;
  if (stake % 10 !== 0) return 'どんぐりは10個単位で賭けてください';
  return null;
}

function assertOption(cfg: PoolConfig, option: number): void {
  if (!Number.isInteger(option) || option < 0 || option >= cfg.optionCount) {
    throw new Error(`選択肢の番号が不正です: ${option}`);
  }
}

function sum(xs: readonly number[]): number {
  let s = 0;
  for (const x of xs) s += x;
  return s;
}
