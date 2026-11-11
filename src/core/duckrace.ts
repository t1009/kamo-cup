/**
 * カモのレース（試作）。陸・水・空の3区間を6羽で走る。
 * - 結果は「出走メンバー＋乱数の種」だけで決まる（サーバーは種と出走表を記録し、走る様子は端末で再生する想定）。
 * - 能力は画面に出さない。実況のヒント・区間タイム・新聞の印・引退時の答え合わせから読む。
 * - 見た目（1000種類）は強さと関係しない。
 */

export type Section = 'run' | 'swim' | 'fly';
export const SECTIONS: readonly Section[] = ['run', 'swim', 'fly'];
export const SECTION_LABEL: Record<Section, string> = { run: '陸', swim: '水', fly: '空' };

export type Quirk = 'kuishinbo' | 'nebosuke' | 'oikomi' | 'maigo' | 'majime';
export const QUIRKS: readonly Quirk[] = ['kuishinbo', 'nebosuke', 'oikomi', 'maigo', 'majime'];
export const QUIRK_LABEL: Record<Quirk, string> = {
  kuishinbo: 'くいしんぼう（水でパンくずに寄り道する）',
  nebosuke: 'ねぼすけ（スタートで出遅れる）',
  oikomi: '追いこみ（空で後ろから伸びる）',
  maigo: 'まいご（空で迷うことがある）',
  majime: 'まじめ（ムラが少ない）',
};

/** 隠れた能力（画面には出さない）。適性は 1〜10。 */
export interface Ability {
  run: number;
  swim: number;
  fly: number;
  /** 最後の区間のばてにくさ（1〜10）。 */
  stamina: number;
  quirk: Quirk;
}

export interface Entrant {
  name: string;
  /** 枠番（1〜6）。 */
  lane: number;
  ability: Ability;
  /** その日の調子（-0.06〜+0.06）。 */
  cond: number;
  /** 見た目の番号（0〜999）。 */
  look: number;
  isPlayer?: boolean;
}

export interface RaceEvent {
  tick: number;
  who: 'kuma' | 'kitsune';
  text: string;
}

export interface RaceResult {
  /** 毎 tick の位置（record のときだけ）。[tick][出走表の順] */
  track: number[][];
  /** 着順（出走表の添字）。 */
  order: number[];
  /** ゴールした tick（小数）。 */
  finish: number[];
  /** 区間タイム（秒）。[出走表の順][陸, 水, 空] */
  splits: number[][];
  events: RaceEvent[];
  /** くせの出来事（絵で見せる）。from〜to は tick。 */
  effects: Array<{ i: number; kind: 'zzz' | 'pan' | 'maigo'; from: number; to: number }>;
}

/** 1区間の長さ。3区間で SECTION_LEN * 3。 */
export const SECTION_LEN = 100;
export const RACE_LEN = SECTION_LEN * 3;
/** 1秒あたりの tick 数（区間タイムの表示用）。 */
export const TICKS_PER_SEC = 16;

/** 乱数（mulberry32）。同じ種なら同じ並び。 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 文字列から種を作る（FNV-1a）。 */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function sectionAt(pos: number): Section {
  return pos < SECTION_LEN ? 'run' : pos < SECTION_LEN * 2 ? 'swim' : 'fly';
}

/**
 * 能力を作る。
 * @param level 0 = 未勝利戦の相手、1 = トーナメントの相手（強い）
 */
export function makeAbility(r: () => number, level: number, fixedSum?: number): Ability {
  const sum = fixedSum ?? 12 + level * 5 + Math.floor(r() * 4);
  const w = [r() + 0.2, r() + 0.2, r() + 0.2];
  const ws = w[0]! + w[1]! + w[2]!;
  const apt = w.map((x) => Math.max(1, Math.min(10, Math.round((x / ws) * sum))));
  return {
    run: apt[0]!,
    swim: apt[1]!,
    fly: apt[2]!,
    stamina: fixedSum ? 5 + Math.floor(r() * 2) : Math.max(1, Math.min(10, 3 + Math.floor(r() * 5) + Math.round(level * 2))),
    quirk: QUIRKS[Math.floor(r() * QUIRKS.length)]!,
  };
}

/** 卵の能力の合計（日によって得意不得意の配分だけが変わる。当たり外れの日をつくりすぎない）。 */
export const EGG_SUM = 15;

/** 今日の卵（その日の全員に同じ能力）。 */
export function eggAbility(date: string): Ability {
  return makeAbility(rng(hashSeed(`egg:${date}`)), 0, EGG_SUM);
}

/**
 * レースを走らせる。
 * @param record 再生用に毎 tick の位置を残すか（大量に回すときは false）
 */
export function simulateRace(entrants: readonly Entrant[], seed: number, record = false): RaceResult {
  const r = rng(seed);
  const n = entrants.length;
  const pos = new Array<number>(n).fill(0);
  const finish = new Array<number>(n).fill(Infinity);
  const cross = entrants.map(() => [Infinity, Infinity, Infinity]);
  const stopUntil = new Array<number>(n).fill(-1);
  const slowUntil = new Array<number>(n).fill(-1);
  const slowRate = new Array<number>(n).fill(1);
  const events: RaceEvent[] = [];
  const effects: RaceResult['effects'] = [];
  const track: number[][] = [];
  const name = (i: number) => `${entrants[i]!.lane}番 ${entrants[i]!.name}`;
  const say = (tick: number, who: 'kuma' | 'kitsune', text: string) => events.push({ tick, who, text });
  const rankOf = () => {
    const idx = [...pos.keys()].sort((a, b) => pos[b]! - pos[a]!);
    const rank = new Array<number>(n);
    idx.forEach((i, k) => (rank[i] = k));
    return rank;
  };

  // スタートの出来事（ねぼすけ）
  entrants.forEach((e, i) => {
    if (e.ability.quirk === 'nebosuke' && r() < 0.5) {
      slowUntil[i] = 22;
      slowRate[i] = 0.4;
      effects.push({ i, kind: 'zzz', from: 0, to: 22 });
      say(3, 'kitsune', `${name(i)}、出遅れた！ まだ寝ぼけてる？`);
    }
  });
  say(0, 'kuma', '6羽そろって、よーい……スタート！');

  let leader = -1;
  let lastLeaderTalk = -99;
  const rankAtSection: number[][] = [rankOf()];
  const sectionDone = [false, false];
  for (let t = 0; t < 2000 && finish.some((f) => f === Infinity); t++) {
    if (record) track.push([...pos]);
    for (let i = 0; i < n; i++) {
      if (finish[i] !== Infinity) continue;
      const e = entrants[i]!;
      const a = e.ability;
      const sec = sectionAt(pos[i]!);
      let v = 1 + 0.09 * a[sec] + e.cond;
      if (sec === 'fly') v *= 0.88 + 0.025 * a.stamina;
      const noise = (r() - 0.5) * (a.quirk === 'majime' ? 0.18 : 0.36);
      v += noise;
      if (t < slowUntil[i]!) v *= slowRate[i]!;
      if (t < stopUntil[i]!) v = 0.15;
      if (sec === 'fly' && a.quirk === 'oikomi') {
        const rank = rankOf()[i]!;
        if (rank >= 2) v += 0.12;
      }
      const before = pos[i]!;
      pos[i] = before + Math.max(0.1, v);
      // 区間の境目
      for (let s = 0; s < 3; s++) {
        const line = SECTION_LEN * (s + 1);
        if (before < line && pos[i]! >= line) {
          const frac = t + (line - before) / (pos[i]! - before);
          cross[i]![s] = frac;
          if (s === 0 && a.quirk === 'kuishinbo' && r() < 0.45) {
            stopUntil[i] = t + 16;
            effects.push({ i, kind: 'pan', from: t, to: t + 16 });
            say(t, 'kitsune', `${name(i)}、パンくずに一直線！ くいしんぼうですね`);
          }
          if (s === 1 && a.quirk === 'maigo' && r() < 0.35) {
            slowUntil[i] = t + 15;
            slowRate[i] = 0.35;
            effects.push({ i, kind: 'maigo', from: t, to: t + 15 });
            say(t + 2, 'kitsune', `${name(i)}、空でくるくる……迷子になってる！`);
          }
          if (s === 2) finish[i] = frac;
        }
      }
    }
    // 先頭の入れ替わり
    const rank = rankOf();
    const lead = rank.indexOf(0);
    if (lead !== leader && t - lastLeaderTalk > 28 && t > 8) {
      say(t, 'kuma', `${name(lead)}が先頭に立った！`);
      lastLeaderTalk = t;
    }
    leader = lead;
    // 区間の切り替わり（先頭が境目を越えたとき）
    for (let s = 0; s < 2; s++) {
      if (!sectionDone[s] && pos[lead]! >= SECTION_LEN * (s + 1)) {
        sectionDone[s] = true;
        say(t, 'kuma', s === 0 ? '先頭が池に飛びこんだ！ ここから水の区間！' : '水から飛び立った！ 最後は空の区間！');
      }
    }
    // 区間の中で順位を大きく上げた・下げた（全員がその区間を抜けたときに一度だけ判定）
    for (let s = 0; s < 3; s++) {
      if (rankAtSection.length === s + 1 && cross.every((c) => c[s]! !== Infinity)) {
        const order = [...cross.keys()].sort((x, y) => cross[x]![s]! - cross[y]![s]!);
        const now = new Array<number>(n);
        order.forEach((i, k) => (now[i] = k));
        rankAtSection.push(now);
        const prev = rankAtSection[s]!;
        const sec = SECTIONS[s]!;
        for (let i = 0; i < n; i++) {
          const gain = prev[i]! - now[i]!;
          if (gain >= 2 && s < 2) say(t, 'kuma', `${name(i)}、${SECTION_LABEL[sec]}で${gain}羽抜いた！ ${SECTION_LABEL[sec]}が得意なのかも`);
          if (gain <= -2 && s < 2) say(t, 'kitsune', `${name(i)}、${SECTION_LABEL[sec]}でずるずる後退……`);
        }
      }
    }
  }
  if (record) track.push([...pos]);
  const order = [...finish.keys()].sort((a, b) => finish[a]! - finish[b]!);
  say(Math.ceil(finish[order[0]!]!), 'kuma', `${name(order[0]!)}、1着でゴール！`);
  const splits = cross.map((c) => [c[0]!, c[1]! - c[0]!, c[2]! - c[1]!].map((x) => Math.round((x / TICKS_PER_SEC) * 10) / 10));
  events.sort((a, b) => a.tick - b.tick);
  return { track, order, finish, splits, events, effects };
}

// ---------------------------------------------------------------- 新聞の印と、決勝の賭け

/**
 * 新聞の印（◎○▲△）。能力の合計に、記者の読み違い（乱れ）を足して順位を付ける。くせは知らない。
 */
export function newspaperMarks(entrants: readonly Entrant[], seed: number): string[] {
  const r = rng(seed);
  const score = entrants.map((e) => e.ability.run + e.ability.swim + e.ability.fly + e.ability.stamina * 0.4 + (r() - 0.5) * 6);
  const idx = [...score.keys()].sort((a, b) => score[b]! - score[a]!);
  const marks = new Array<string>(entrants.length).fill('');
  ['◎', '○', '▲', '△'].forEach((m, k) => (marks[idx[k]!] = m));
  return marks;
}

/** 呼び水（運営が各カモに置く pt）。 */
export const FINAL_SEED = 100;

/**
 * 見物人の賭け（試作では仮の300人。本番は実際の参加者）。印の重い馬ほど人気になる。
 * @returns カモごとの賭けた pt と人数
 */
export function crowdBets(marks: readonly string[], seed: number, people = 300): { stakes: number[]; counts: number[] } {
  const r = rng(seed);
  const weight = marks.map((m) => ({ '◎': 40, '○': 24, '▲': 14, '△': 9 })[m] ?? 4);
  const stakes = new Array<number>(marks.length).fill(0);
  const counts = new Array<number>(marks.length).fill(0);
  for (let p = 0; p < people; p++) {
    const w = weight.map((x) => x * (0.5 + r()));
    const total = w.reduce((a, b) => a + b, 0);
    let x = r() * total;
    let pick = 0;
    while (x > w[pick]! && pick < w.length - 1) x -= w[pick++]!;
    stakes[pick]! += 10 * (1 + Math.floor(r() * 10));
    counts[pick]! += 1;
  }
  return { stakes, counts };
}

/** パリミュチュエルの倍率（呼び水込み・配当に含む）。 */
export function parimutuelOdds(stakes: readonly number[]): number[] {
  const pool = stakes.reduce((a, b) => a + b, 0) + FINAL_SEED * stakes.length;
  return stakes.map((s) => Math.max(1, Math.round((pool / (s + FINAL_SEED)) * 10) / 10));
}

// ---------------------------------------------------------------- 現役生活（未勝利戦 → トーナメント → 引退）

export type Stage = 'maiden' | 'yosen' | 'junkessho' | 'kessho' | 'retired';
export const STAGE_LABEL: Record<Stage, string> = { maiden: '未勝利戦', yosen: 'トーナメント予選', junkessho: '準決勝', kessho: '決勝', retired: '引退' };
export const MAIDEN_LIMIT = 5;
/** 1羽が1日に走れる数（試作では表示だけ）。 */
export const RACES_PER_DAY = 3;

export type Training = 'run' | 'swim' | 'fly' | 'rest';
export const TRAINING_LABEL: Record<Training, string> = { run: '走りこみ', swim: '泳ぎこみ', fly: '飛びこみ', rest: 'ひと休み' };

export interface RaceRecord {
  stage: Stage;
  place: number;
  training: Training;
  splits: number[];
}

export interface Career {
  date: string;
  name: string;
  look: number;
  ability: Ability;
  stage: Stage;
  races: RaceRecord[];
  prize: number;
  /** 引退の理由。 */
  endReason: 'mishori' | 'haitai' | 'kanso' | null;
}

const DUCK_NAMES = ['ガー子', 'ポチャ丸', 'ヨチヨチ', 'ペタ', 'ミズキ', 'ソラマメ', 'ハネ太', 'ドンブラ', 'スイ', 'ピョコ', 'モフ', 'クワ蔵',
  'アオバ', 'ユラリ', 'パタパタ', 'ツン', 'ボテ', 'キララ', 'ノッシ', 'ガァ兵衛', 'チャプ', 'ミナモ', 'フワ', 'ドテ'];

/** 見た目の番号（その人とその日で1つに決まる。引き直しはできない）。 */
export function lookFor(playerKey: string, date: string): number {
  return hashSeed(`look:${playerKey}:${date}`) % 1000;
}

/** 新しい現役生活（今日の卵がかえる）。 */
export function newCareer(date: string, playerKey: string): Career {
  return {
    date, name: DUCK_NAMES[hashSeed(`name:${playerKey}:${date}`) % DUCK_NAMES.length]!, look: lookFor(playerKey, date),
    ability: eggAbility(date), stage: 'maiden', races: [], prize: 0, endReason: null,
  };
}

/** 調教の当日の効果（そのレースだけ能力が1上がる。ひと休みは調子が上がる）。 */
export function train(a: Ability, t: Training): Ability {
  if (t === 'rest') return { ...a };
  return { ...a, [t]: Math.min(10, a[t] + 1) };
}

/** 調教で育つ分（ずっと残る。0.5 ずつ）。 */
export function grow(a: Ability, t: Training): Ability {
  if (t === 'rest') return { ...a };
  return { ...a, [t]: Math.min(10, a[t] + 0.5) };
}

/** 段階ごとの相手の強さ（makeAbility の level）。 */
export const OPPONENT_LEVEL: Record<Exclude<Stage, 'retired'>, number> = { maiden: 0.55, yosen: 0.7, junkessho: 0.85, kessho: 0.95 };

/**
 * 次のレースの出走表（自分のカモ＋CPU のカモ5羽）。本番では、同じ時刻にエントリーした人のカモで埋め、足りない分だけ CPU にする。
 * @returns 出走表と、レースの種
 */
export function nextField(c: Career, playerKey: string, training: Training): { field: Entrant[]; seed: number } {
  const no = c.races.length;
  const seed = hashSeed(`race:${playerKey}:${c.date}:${no}`);
  const r = rng(seed);
  const level = OPPONENT_LEVEL[c.stage === 'retired' ? 'kessho' : c.stage];
  const playerLane = 1 + Math.floor(r() * 6);
  const used = new Set<string>([c.name]);
  const field: Entrant[] = [];
  for (let lane = 1; lane <= 6; lane++) {
    if (lane === playerLane) {
      field.push({ name: c.name, lane, ability: train(c.ability, training), cond: training === 'rest' ? 0.06 : (r() - 0.5) * 0.06, look: c.look, isPlayer: true });
      continue;
    }
    let nm = DUCK_NAMES[Math.floor(r() * DUCK_NAMES.length)]!;
    while (used.has(nm)) nm = DUCK_NAMES[Math.floor(r() * DUCK_NAMES.length)]!;
    used.add(nm);
    field.push({ name: nm, lane, ability: makeAbility(r, level), cond: (r() - 0.5) * 0.1, look: Math.floor(r() * 1000) });
  }
  return { field, seed };
}

/** 着順を受けて、次の段階へ進める。 */
export function advance(c: Career, rec: RaceRecord): Career {
  const races = [...c.races, rec];
  let { stage, prize, endReason } = c;
  if (stage === 'maiden') {
    if (rec.place === 1) {
      stage = 'yosen';
      prize += 100;
    } else if (races.length >= MAIDEN_LIMIT) {
      stage = 'retired';
      endReason = 'mishori';
    }
  } else if (stage === 'yosen' || stage === 'junkessho') {
    if (rec.place <= 2) {
      prize += stage === 'yosen' ? 150 : 250;
      stage = stage === 'yosen' ? 'junkessho' : 'kessho';
    } else {
      stage = 'retired';
      endReason = 'haitai';
    }
  } else if (stage === 'kessho') {
    prize += [1000, 400, 200, 100, 100, 100][rec.place - 1] ?? 100;
    stage = 'retired';
    endReason = 'kanso';
  }
  return { ...c, races, stage, prize, endReason, ability: grow(c.ability, rec.training) };
}

/** 現役生活の点（珍しさの比べ用）。どこまで勝ち上がったか＋着順。 */
export function careerScore(c: Career): number {
  const reached = { maiden: 0, yosen: 1, junkessho: 2, kessho: 3, retired: 0 };
  let stageIdx = 0;
  for (const r of c.races) stageIdx = Math.max(stageIdx, reached[r.stage]);
  const last = c.races[c.races.length - 1];
  const finalBonus = last && last.stage === 'kessho' ? 7 - last.place : 0;
  const maidenRuns = c.races.filter((r) => r.stage === 'maiden').length;
  const maidenWon = c.races.some((r) => r.stage === 'maiden' && r.place === 1);
  const avgPlace = c.races.reduce((a, r) => a + r.place, 0) / Math.max(1, c.races.length);
  return stageIdx * 100 + finalBonus * 10 + (maidenWon ? 6 - maidenRuns : 0) * 2 + (6 - avgPlace);
}

/**
 * 同じ卵から生まれた別のカモたち（育て方はでたらめ）の現役生活を回し、自分が上位何%かを出す。
 * 本番では、その日に同じ卵を育てた全員と比べる。
 */
export function rarityAmong(c: Career, trials = 1500): { topPercent: number; trials: number } {
  const mine = careerScore(c);
  let better = 0;
  const choices: Training[] = ['run', 'swim', 'fly', 'rest'];
  for (let k = 0; k < trials; k++) {
    const key = `ghost-${k}`;
    let g = newCareer(c.date, key);
    const r = rng(hashSeed(`ghost:${c.date}:${k}`));
    while (g.stage !== 'retired') {
      const t = choices[Math.floor(r() * 4)]!;
      const { field, seed } = nextField(g, key, t);
      const res = simulateRace(field, seed);
      const me = field.findIndex((e) => e.isPlayer);
      const place = res.order.indexOf(me) + 1;
      g = advance(g, { stage: g.stage, place, training: t, splits: res.splits[me]! });
    }
    if (careerScore(g) > mine) better++;
  }
  return { topPercent: Math.max(1, Math.ceil(((better + 1) / (trials + 1)) * 100)), trials };
}

/** 引退カードの珍しさに応じた pt。 */
export function rarityPoints(topPercent: number): number {
  return topPercent <= 1 ? 300 : topPercent <= 5 ? 150 : topPercent <= 20 ? 60 : 20;
}

/** 見た目の番号を部品に分ける（体の色・頭の模様・かぶりもの）。 */
export function lookParts(look: number): { body: number; head: number; hat: number } {
  return { body: look % 10, head: Math.floor(look / 10) % 10, hat: Math.floor(look / 100) % 10 };
}
