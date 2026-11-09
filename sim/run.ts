/**
 * 得点の仕組みの検証シミュレーション（フェーズ4）。
 *
 * 性格の違う仮想プレイヤーを走らせ、人数・設定ごとに次を確かめる。
 * - 点数の分布がつまらなくなっていないか（タイプごとの平均・ばらつき・上位に入る確率）
 * - ずるい戦い方（多数派に乗るだけ、少額で守る、締切直前の後出し、複数アカウント）で上位を取れないか
 * - 「〇人だけ」と言える結果が適度に出るか
 * - 少人数の対策（呼び水、NPC、ルーム）の効果
 *
 * 使い方: npm run sim  → docs/scoring-sim.md に結果の表を書き出す。
 */
import { writeFileSync } from 'node:fs';
import { settle, type PoolConfig, type Wager } from '../src/core/parimutuel.ts';
import { classifyResult, countStreakHolders, isLeastPopular, updateStreaks } from '../src/core/rarity.ts';
import { applySybilFilter, type WagerSignal } from '../src/core/sybil.ts';
import { createRng, gaussian, pickWeighted, randInt, type Rng } from '../src/core/rng.ts';

const K = 3;
const SEASON_DAYS = 28;
const FOG_START = 23 / 24;
const MAX_PROB = 0.65;
const MIN_PROB = 0.07;

type PlayerType = 'vibe' | 'majority' | 'random' | 'longshot' | 'observer' | 'timid' | 'sniper';

const TYPE_LABEL: Record<PlayerType, string> = {
  vibe: '雰囲気派（印象で選ぶ）',
  majority: '本命派（いちばん人気に乗る）',
  random: 'でたらめ派',
  longshot: '大穴派（いちばん不人気を狙う）',
  observer: '観察派（日誌で確率を読む）',
  timid: '小心者（本命に10個だけ）',
  sniper: '後出し派（霧の直前に観察＋オッズ）',
};

const MIX: Record<PlayerType, number> = {
  vibe: 0.4,
  majority: 0.15,
  random: 0.15,
  longshot: 0.1,
  observer: 0.1,
  timid: 0.05,
  sniper: 0.05,
};
const TYPES = Object.keys(MIX) as PlayerType[];

interface Player {
  id: string;
  type: PlayerType;
}

interface Scenario {
  name: string;
  n: number;
  seasons: number;
  cfg: PoolConfig;
  fog: boolean;
  npcBettors: number;
  /** 複数アカウント（3つの窓で3択すべてに賭ける人）を1人入れるか。 */
  sybil: 'none' | 'raw' | 'filtered';
  /** ルームの人数（0 ならルームを見ない）。 */
  roomSize: number;
  /** 1人がその日に参加する確率。 */
  playRate: number;
}

interface DayStats {
  humanCount: number;
  hitCount: number;
  multiplier: number;
  masaka: boolean;
  hitori: boolean;
  zenmetsu: boolean;
  calibrationError: number;
  humanNetTotal: number;
  roomSoloHit: boolean;
  roomAllMiss: boolean;
  sybilFakeTitle: boolean;
  fogSwing: number;
  /** 人気順（多い順）に並べた人間の割合。 */
  profile: number[];
  /** 当たった選択肢が、人間の人数でいちばん少なかったか（同数は除く）。 */
  leastPopularWon: boolean;
  /** 当てた人の割合。 */
  winShare: number;
  /** 3日・5日・7日以上連続で当てている人数。 */
  streak3: number;
  streak5: number;
  streak7: number;
  /** 今日当てた人のうち、連続的中が見出しになる（3日以上・持ち主10人以下）人数。 */
  streakBoasters: number;
}

/** 正規化 */
function normalize(xs: number[]): number[] {
  const s = xs.reduce((a, b) => a + b, 0);
  return xs.map((x) => x / s);
}

/** その日の本当の確率（村の住人の行動の確率）を作る。上限65%、下限7%。 */
function trueProbs(rng: Rng): number[] {
  // ガンマ(2) の重み → ディリクレ(2,2,2)
  let p = normalize(Array.from({ length: K }, () => -Math.log(rng() || 1e-9) - Math.log(rng() || 1e-9)));
  for (let iter = 0; iter < 10; iter++) {
    const over = p.map((x) => Math.max(0, x - MAX_PROB));
    const extra = over.reduce((a, b) => a + b, 0);
    p = p.map((x) => Math.min(x, MAX_PROB));
    const room = p.map((x) => (x < MAX_PROB ? x : 0));
    const roomSum = room.reduce((a, b) => a + b, 0);
    p = p.map((x, i) => x + (roomSum > 0 ? (extra * (room[i] ?? 0)) / roomSum : 0));
    p = p.map((x) => Math.max(x, MIN_PROB));
    p = normalize(p);
  }
  return p;
}

/** みんなの印象（本当の確率を、その日の共通の思い込みでゆがめたもの）。 */
function crowdBelief(rng: Rng, p: number[]): number[] {
  return normalize(p.map((x) => x * Math.exp(0.6 * gaussian(rng))));
}

function argmax(xs: number[]): number {
  let best = 0;
  for (let i = 1; i < xs.length; i++) if ((xs[i] ?? -Infinity) > (xs[best] ?? -Infinity)) best = i;
  return best;
}
function argmin(xs: number[]): number {
  return argmax(xs.map((x) => -x));
}

/** 観察派の見積もり（本当の確率＋観察の誤差）。 */
function observe(rng: Rng, p: number[], noise: number): number[] {
  return normalize(p.map((x) => Math.max(0.01, x + noise * gaussian(rng))));
}

interface Decision {
  option: number;
  stake: number;
}

/**
 * 1人の賭けを決める。
 * @param visible オッズが見えるか（霧の前）
 * @param totals 今の選択肢ごとの山（呼び水込み）
 */
function decide(rng: Rng, type: PlayerType, p: number[], belief: number[], visible: boolean, totals: number[]): Decision {
  const myBelief = normalize(belief.map((b) => b * Math.exp(0.25 * gaussian(rng))));
  const piles = totals.slice();
  const anyBets = piles.some((t, i) => t !== piles[(i + 1) % K]);
  switch (type) {
    case 'vibe':
      return { option: pickWeighted(rng, myBelief), stake: randInt(rng, 3, 10) * 10 };
    case 'majority':
      return { option: visible && anyBets ? argmax(piles) : argmax(myBelief), stake: 100 };
    case 'random':
      return { option: randInt(rng, 0, K - 1), stake: randInt(rng, 1, 10) * 10 };
    case 'longshot':
      return { option: visible && anyBets ? argmin(piles) : argmin(myBelief), stake: 100 };
    case 'timid':
      return { option: argmax(myBelief), stake: 10 };
    case 'observer':
    case 'sniper': {
      const est = observe(rng, p, 0.08);
      let ev: number[];
      if (visible) {
        const all = piles.reduce((a, b) => a + b, 0) + 100;
        ev = est.map((q, i) => (q * all) / ((piles[i] ?? 0) + 100));
      } else {
        // 霧の中では、みんなの印象から最終の山を推し量る
        ev = est.map((q, i) => q / Math.max(0.05, belief[i] ?? 0.33));
      }
      const best = argmax(ev);
      return { option: best, stake: (ev[best] ?? 0) > 1.2 ? 100 : 50 };
    }
  }
}

function makePlayers(rng: Rng, n: number): Player[] {
  const weights = TYPES.map((t) => MIX[t]);
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, type: TYPES[pickWeighted(rng, weights)]! }));
}

interface TypeAgg {
  dailyNets: number[];
  seasonTotals: number[];
  topCount: number;
  seasonsPresent: number;
  firstCount: number;
}

function runScenario(sc: Scenario, seed: string) {
  const rng = createRng(seed);
  const typeAgg = new Map<PlayerType | 'sybilBest', TypeAgg>();
  const agg = (t: PlayerType | 'sybilBest'): TypeAgg => {
    let a = typeAgg.get(t);
    if (!a) {
      a = { dailyNets: [], seasonTotals: [], topCount: 0, seasonsPresent: 0, firstCount: 0 };
      typeAgg.set(t, a);
    }
    return a;
  };
  const days: DayStats[] = [];

  for (let season = 0; season < sc.seasons; season++) {
    const players = makePlayers(rng, sc.n);
    const sybilIds = sc.sybil === 'none' ? [] : ['s0', 's1', 's2'];
    const seasonTotal = new Map<string, number>();
    const room = players.slice(0, sc.roomSize).map((p) => p.id);
    let streaks = new Map<string, number>();

    for (let day = 0; day < SEASON_DAYS; day++) {
      const p = trueProbs(rng);
      const belief = crowdBelief(rng, p);
      const outcome = pickWeighted(rng, p);

      // 到着順（0〜1 の時刻）。後出し派は霧の直前に来る。
      type Arrival = { id: string; type: PlayerType | 'sybil'; t: number; sybilOption?: number };
      const arrivals: Arrival[] = players.filter(() => rng() < sc.playRate).map((pl) => ({
        id: pl.id,
        type: pl.type,
        t: pl.type === 'sniper' ? (sc.fog ? FOG_START - 0.001 : 0.999) : rng(),
      }));
      sybilIds.forEach((id, i) => arrivals.push({ id, type: 'sybil', t: rng(), sybilOption: i }));
      arrivals.sort((a, b) => a.t - b.t);

      const totals = new Array<number>(K).fill(sc.cfg.seedPerOption);
      const wagers: Wager[] = [];
      const signals: WagerSignal[] = [];
      let fogTotals: number[] | null = null;

      // NPC（村の住人パネラー）は最初に賭ける
      for (let j = 0; j < sc.npcBettors; j++) {
        const est = observe(rng, p, 0.15);
        const opt = pickWeighted(rng, est);
        wagers.push({ playerId: `npc${j}`, option: opt, stake: 50, kind: 'npc' });
        if (sc.cfg.npcInPool) totals[opt] = (totals[opt] ?? 0) + 50;
      }

      for (const a of arrivals) {
        const visible = !sc.fog || a.t < FOG_START;
        if (!visible && fogTotals === null) fogTotals = totals.slice();
        let d: Decision;
        if (a.type === 'sybil') d = { option: a.sybilOption ?? 0, stake: 100 };
        else d = decide(rng, a.type, p, belief, visible, totals);
        wagers.push({ playerId: a.id, option: d.option, stake: d.stake, kind: 'human' });
        signals.push({
          playerId: a.id,
          deviceId: `dev-${a.id}`,
          networkKey: a.type === 'sybil' ? 'net-sybil' : `net-${a.id}`,
        });
        totals[d.option] = (totals[d.option] ?? 0) + d.stake;
      }

      const finalWagers = sc.sybil === 'filtered' ? applySybilFilter(wagers, signals) : wagers;
      const s = settle(sc.cfg, finalWagers, outcome);

      // 当日の統計
      const finalTotals = totals;
      const all = finalTotals.reduce((x, y) => x + y, 0);
      const implied = finalTotals.map((t) => t / all);
      const calibrationError = implied.reduce((acc, q, i) => acc + Math.abs(q - (p[i] ?? 0)), 0) / K;
      const fogSwing = fogTotals
        ? Math.abs(
            (fogTotals.reduce((x, y) => x + y, 0) / (fogTotals[outcome] ?? 1)) -
              all / (finalTotals[outcome] ?? 1),
          )
        : 0;
      const share = s.humanCount > 0 ? s.hitCount / s.humanCount : 0;
      const roomResults = s.results.filter((r) => room.includes(r.playerId));
      const roomHits = roomResults.filter((r) => r.hit).length;
      const sybilHit = s.results.find((r) => sybilIds.includes(r.playerId) && r.hit);
      const sybilFakeTitle =
        !!sybilHit &&
        sybilHit.countable &&
        ['hitori', 'masaka'].includes(
          classifyResult(true, s.hitCount, s.humanCount, isLeastPopular(s.optionCounts, outcome)),
        );

      const counts = new Array<number>(K).fill(0);
      for (const r of s.results) if (r.countable) counts[r.option] = (counts[r.option] ?? 0) + 1;
      const minCount = Math.min(...counts);
      const leastPopularWon =
        (counts[outcome] ?? 0) === minCount && counts.filter((c) => c === minCount).length === 1;
      const profile = counts
        .map((c) => (s.humanCount > 0 ? c / s.humanCount : 0))
        .sort((a, b) => b - a);

      streaks = updateStreaks(streaks, s.results);
      let streakBoasters = 0;
      for (const r of s.results) {
        if (!r.countable || !r.hit) continue;
        const d = streaks.get(r.playerId) ?? 0;
        if (d >= 3 && countStreakHolders(streaks, d) <= 10) streakBoasters += 1;
      }

      days.push({
        streak3: countStreakHolders(streaks, 3),
        streak5: countStreakHolders(streaks, 5),
        streak7: countStreakHolders(streaks, 7),
        streakBoasters,
        profile,
        leastPopularWon,
        winShare: share,
        humanCount: s.humanCount,
        hitCount: s.hitCount,
        multiplier: s.multiplier,
        masaka: s.humanCount >= 10 && s.hitCount > 1 && leastPopularWon && share <= 0.3,
        hitori: s.humanCount >= 10 && s.hitCount === 1,
        zenmetsu: s.hitCount === 0,
        calibrationError,
        humanNetTotal: s.results.filter((r) => r.kind === 'human').reduce((x, r) => x + r.net, 0),
        roomSoloHit: sc.roomSize > 0 && roomHits === 1,
        roomAllMiss: sc.roomSize > 0 && roomHits === 0,
        sybilFakeTitle,
        fogSwing,
      });

      for (const r of s.results) {
        if (r.kind !== 'human') continue;
        seasonTotal.set(r.playerId, (seasonTotal.get(r.playerId) ?? 0) + r.net);
        const pl = players.find((x) => x.id === r.playerId);
        if (pl) agg(pl.type).dailyNets.push(r.net);
      }
    }

    // 季節の順位（複数アカウントは filtered のとき順位から外す）
    const ranked = [...seasonTotal.entries()]
      .filter(([id]) => !(sc.sybil === 'filtered' && sybilIds.includes(id)))
      .sort((a, b) => b[1] - a[1]);
    const topN = Math.max(1, Math.round(ranked.length * 0.1));
    const topIds = new Set(ranked.slice(0, topN).map(([id]) => id));
    const firstId = ranked[0]?.[0];
    const presentTypes = new Set<PlayerType>();
    for (const pl of players) {
      const a = agg(pl.type);
      a.seasonTotals.push(seasonTotal.get(pl.id) ?? 0);
      if (topIds.has(pl.id)) a.topCount += 1;
      if (firstId === pl.id) a.firstCount += 1;
      presentTypes.add(pl.type);
    }
    for (const t of presentTypes) agg(t).seasonsPresent += 1;
    if (sybilIds.length > 0) {
      const best = Math.max(...sybilIds.map((id) => seasonTotal.get(id) ?? 0));
      const a = agg('sybilBest');
      a.seasonTotals.push(best);
      a.seasonsPresent += 1;
      const bestId = sybilIds.find((id) => (seasonTotal.get(id) ?? 0) === best);
      if (sc.sybil === 'raw' && bestId) {
        const rankedRaw = [...seasonTotal.entries()].sort((x, y) => y[1] - x[1]);
        const topRaw = new Set(rankedRaw.slice(0, Math.max(1, Math.round(rankedRaw.length * 0.1))).map(([id]) => id));
        if (topRaw.has(bestId)) a.topCount += 1;
      }
    }
  }

  return { typeAgg, days };
}

// ---------- 集計と表 ----------

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}
function sd(xs: number[]): number {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}
function quantile(xs: number[], q: number): number {
  if (!xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0;
}
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const f1 = (x: number) => x.toFixed(1);

function typeTable(res: ReturnType<typeof runScenario>, sc: Scenario): string {
  const n = sc.n;
  const topLabel = n < 10 ? '1位になる率' : '上位10%に入る率';
  const lines = [
    `| タイプ | 1日の平均得点 | 1日の得点のばらつき(標準偏差) | 季節(28日)の平均合計 | ${topLabel} | 全体に占める割合 |`,
    '|---|---|---|---|---|---|',
  ];
  const keys: Array<PlayerType | 'sybilBest'> = [...TYPES, 'sybilBest'];
  for (const t of keys) {
    const a = res.typeAgg.get(t);
    if (!a || a.seasonTotals.length === 0) continue;
    const label = t === 'sybilBest' ? '複数アカウント（3つのうち最良）' : TYPE_LABEL[t];
    const rate =
      t === 'sybilBest'
        ? a.topCount / Math.max(1, a.seasonsPresent)
        : n < 10
          ? a.firstCount / a.seasonTotals.length
          : a.topCount / a.seasonTotals.length;
    const shareOfPop = t === 'sybilBest' ? '-' : pct(MIX[t]);
    lines.push(
      `| ${label} | ${t === 'sybilBest' ? '-' : f1(mean(a.dailyNets))} | ${t === 'sybilBest' ? '-' : f1(sd(a.dailyNets))} | ${f1(mean(a.seasonTotals))} | ${pct(rate)} | ${shareOfPop} |`,
    );
  }
  return lines.join('\n');
}

function dayRow(sc: Scenario, res: ReturnType<typeof runScenario>): string {
  const d = res.days;
  const mults = d.filter((x) => x.multiplier > 0).map((x) => x.multiplier);
  return `| ${sc.name} | ${sc.n} | ${pct(mean(d.map((x) => (x.zenmetsu ? 1 : 0))))} | ${pct(mean(d.map((x) => (x.masaka ? 1 : 0))))} | ${pct(mean(d.map((x) => (x.hitori ? 1 : 0))))} | ${f1(quantile(mults, 0.5))} | ${f1(quantile(mults, 0.9))} | ${f1(Math.max(0, ...mults))} | ${(mean(d.map((x) => x.calibrationError)) * 100).toFixed(1)} | ${f1(mean(d.map((x) => x.humanNetTotal / Math.max(1, x.humanCount))))} |`;
}
const DAY_HEADER =
  '| 設定 | 人数 | 全員はずれの日 | まさか当ての日 | ひとり当ての日 | 倍率の中央値 | 倍率の上位10% | 倍率の最大 | オッズのずれ(pt) | 1人1日あたりの増減 |\n|---|---|---|---|---|---|---|---|---|---|';

// ---------- シナリオ ----------

const base: PoolConfig = { optionCount: K, seedPerOption: 0, seedPaysOut: true, npcInPool: false };
const seasonsFor = (n: number) => (n <= 10 ? 600 : n <= 30 ? 300 : n <= 100 ? 120 : 20);
const mk = (name: string, n: number, over: Partial<Scenario> = {}, cfg: Partial<PoolConfig> = {}): Scenario => ({
  name,
  n,
  seasons: seasonsFor(n),
  cfg: { ...base, ...cfg },
  fog: true,
  npcBettors: 0,
  sybil: 'none',
  roomSize: 0,
  playRate: 1,
  ...over,
});

const SIZES = [5, 10, 30, 100, 1000];
const out: string[] = [];
const started = Date.now();
out.push('# 得点シミュレーションの出力（自動生成）');
out.push('');
out.push(`生成: npm run sim（${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" })}）。解釈は [scoring.md](scoring.md) を参照。`);
out.push('');
out.push(
  `前提: 3択、1季節28日、霧は締切の1/24前から。本当の確率は上限${Math.round(MAX_PROB * 100)}%・下限${Math.round(MIN_PROB * 100)}%。` +
    `プレイヤーの構成は ${TYPES.map((t) => `${TYPE_LABEL[t]} ${pct(MIX[t])}`).join('、')}。`,
);
out.push('');

// 1. 呼び水の比較（人数ごと）
out.push('## 1. 人数と呼び水の比較');
out.push('');
out.push('「オッズのずれ」は、締切時の山の割合と本当の確率の差の平均（ポイント）。「1人1日あたりの増減」が正なら、呼び水の分だけ参加者全体が得をしている。');
out.push('');
out.push(DAY_HEADER);
const seedVariants: Array<[string, Partial<PoolConfig>, Partial<Scenario>]> = [
  ['呼び水なし', { seedPerOption: 0 }, {}],
  ['呼び水30（配当に含む）', { seedPerOption: 30 }, {}],
  ['呼び水100（配当に含む）', { seedPerOption: 100 }, {}],
  ['呼び水100（表示のみ）', { seedPerOption: 100, seedPaysOut: false }, {}],
  ['NPC 5人が山に入る', { seedPerOption: 0, npcInPool: true }, { npcBettors: 5 }],
];
const typeTables: string[] = [];
for (const n of SIZES) {
  for (const [label, cfg, over] of seedVariants) {
    const sc = mk(label, n, over, cfg);
    const res = runScenario(sc, `seed-${label}-${n}`);
    out.push(dayRow(sc, res));
    if (label === '呼び水100（配当に含む）') {
      typeTables.push(`### ${n}人（呼び水100・配当に含む）\n\n${typeTable(res, sc)}\n`);
    }
  }
}
out.push('');

// 1b. 「まさか当て」の基準の比較
out.push('## 1b. 人気の割れ方と「まさか当て」の基準の比較（呼び水100）');
out.push('');
out.push('人気の割れ方は、選択肢を人数の多い順に並べたときの平均の割合。CLAUDE.md の事前の仮定は 55% / 30% / 15%。');
out.push('');
out.push('| 人数 | 人気の割れ方 | 当てた割合≦15% | ≦20% | ≦25% | いちばん不人気が当たった | いちばん不人気が当たり、かつ≦25% | そのときの当てた割合（中央値） |');
out.push('|---|---|---|---|---|---|---|---|');
for (const n of SIZES) {
  const sc = mk('基準比較', n, {}, { seedPerOption: 100 });
  const res = runScenario(sc, `threshold-${n}`);
  const d = res.days.filter((x) => x.humanCount >= 10 && x.hitCount > 0);
  const all = res.days;
  const prof = [0, 1, 2].map((i) => mean(all.map((x) => x.profile[i] ?? 0)));
  const rate = (f: (x: DayStats) => boolean) => pct(d.filter(f).length / Math.max(1, all.length));
  const lp = d.filter((x) => x.leastPopularWon);
  out.push(
    `| ${n} | ${prof.map((x) => pct(x)).join(' / ')} | ${rate((x) => x.winShare <= 0.15)} | ${rate((x) => x.winShare <= 0.2)} | ${rate((x) => x.winShare <= 0.25)} | ${rate((x) => x.leastPopularWon)} | ${rate((x) => x.leastPopularWon && x.winShare <= 0.25)} | ${pct(quantile(lp.map((x) => x.winShare), 0.5))} |`,
  );
}
out.push('');

out.push('## 2. タイプごとの成績');
out.push('');
out.push(typeTables.join('\n'));

// 3. 霧の効果
out.push('## 3. 霧の効果（後出し派）');
out.push('');
for (const fog of [true, false]) {
  const sc = mk(fog ? '霧あり' : '霧なし', 100, { fog }, { seedPerOption: 100 });
  const res = runScenario(sc, `fog-${fog}`);
  out.push(`### 100人・${sc.name}\n\n${typeTable(res, sc)}\n`);
}

// 4. 複数アカウント
out.push('## 4. 複数アカウント（3つの窓で3択すべてに100ずつ賭ける人が1人いる）');
out.push('');
out.push('| 人数 | 除外の処理 | 偽の「まさか当て・ひとり当て」が出た日 | 3つのうち最良のアカウントが上位10%に入った季節 |');
out.push('|---|---|---|---|');
for (const n of [30, 100]) {
  for (const sybil of ['raw', 'filtered'] as const) {
    const sc = mk(sybil, n, { sybil }, { seedPerOption: 100 });
    const res = runScenario(sc, `sybil-${n}-${sybil}`);
    const a = res.typeAgg.get('sybilBest');
    out.push(
      `| ${n} | ${sybil === 'raw' ? 'なし' : 'あり'} | ${pct(mean(res.days.map((x) => (x.sybilFakeTitle ? 1 : 0))))} | ${sybil === 'raw' ? pct((a?.topCount ?? 0) / Math.max(1, a?.seasonsPresent ?? 1)) : '順位に載らない'} |`,
    );
  }
}
out.push('');

// 5. ルーム
out.push('## 5. 仲間内ルーム（全体1,000人のうち、5人の部屋を見る）');
out.push('');
{
  const sc = mk('ルーム', 1000, { roomSize: 5 }, { seedPerOption: 100 });
  const res = runScenario(sc, 'room');
  out.push('| 指標 | 値 |');
  out.push('|---|---|');
  out.push(`| 部屋の中で当てたのが1人だけの日（「この部屋で私だけ」） | ${pct(mean(res.days.map((x) => (x.roomSoloHit ? 1 : 0))))} |`);
  out.push(`| 部屋の全員がはずれた日 | ${pct(mean(res.days.map((x) => (x.roomAllMiss ? 1 : 0))))} |`);
  out.push(`| 全体で「まさか当て」が出た日 | ${pct(mean(res.days.map((x) => (x.masaka ? 1 : 0))))} |`);
}
out.push('');

// 6. 連続的中の珍しさ
out.push('## 6. 連続的中の珍しさ（呼び水100）');
out.push('');
out.push('毎日の参加率を変えて、連続的中の持ち主の人数を見る。休んだ日は連続が途切れる。8日目以降の平均。');
out.push('');
out.push('| 人数 | 参加率 | 3日以上連続の人 | 5日以上 | 7日以上 | 連続的中が見出しになる人（1日あたり） | そういう人が1人以上いる日 |');
out.push('|---|---|---|---|---|---|---|');
for (const n of [30, 100, 1000]) {
  for (const playRate of [1, 0.7]) {
    const sc = mk('連続', n, { playRate }, { seedPerOption: 100 });
    const res = runScenario(sc, `streak-${n}-${playRate}`);
    const d = res.days.filter((_, i) => i % SEASON_DAYS >= 7);
    out.push(
      `| ${n} | ${pct(playRate)} | ${f1(mean(d.map((x) => x.streak3)))} | ${f1(mean(d.map((x) => x.streak5)))} | ${f1(mean(d.map((x) => x.streak7)))} | ${f1(mean(d.map((x) => x.streakBoasters)))} | ${pct(mean(d.map((x) => (x.streakBoasters > 0 ? 1 : 0))))} |`,
    );
  }
}
out.push('');
out.push(`（計算時間 ${((Date.now() - started) / 1000).toFixed(1)} 秒）`);

writeFileSync(new URL('../docs/scoring-sim.md', import.meta.url), out.join('\n') + '\n', 'utf8');
process.stdout.write('docs/scoring-sim.md を書き出しました\n');
