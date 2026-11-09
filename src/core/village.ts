/**
 * まさか村の1日を決める（村の天気・住人の気分・お題・結果・日誌・住人パネラーの予想）。
 *
 * 種（seed）が同じなら、いつ誰が計算しても同じ結果になる（コミット・リビールで検証できる）。
 * 住人とひな形のデータは content/village.json にある。
 */
import { createRng, gaussian, pickWeighted, type Rng } from './rng.ts';

export type Weather = 'sunny' | 'cloudy' | 'rain';

export interface OptionDef {
  label: string;
  icon: string;
  burnt?: boolean;
  fx?: string | null;
  diary: string;
  reveal: string;
}

export interface RuleDef {
  if: { weather?: Weather; weekday?: number[]; mood?: string; prev?: number };
  mul: number[];
}

export interface TemplateDef {
  id: string;
  resident: string;
  title: string;
  resultTitle: string;
  scene: string;
  options: OptionDef[];
  base: number[];
  rules: RuleDef[];
}

export interface ResidentDef {
  name: string;
  job: string;
  sprite: string;
  intro: string;
  panel: string[];
}

export interface VillageData {
  residents: Record<string, ResidentDef>;
  moods: { keys: string[]; weights: number[]; diary: Record<string, string> };
  weather: { pops: number[]; weights: number[]; labels: Record<Weather, string> };
  templates: TemplateDef[];
}

/** 確率の上限と下限（docs/scoring.md）。 */
export const MAX_PROB = 0.65;
export const MIN_PROB = 0.07;
/** 同じ住人を主役にしない日数。 */
export const RESIDENT_COOLDOWN_DAYS = 2;

/** 1日を決めるための入力。 */
export interface DayInput {
  odaiId: number;
  /** 出来事が起きる日（日本時間の YYYY-MM-DD）。締切日と同じ。 */
  date: string;
  weekday: number;
  seed: string;
  /** ひな形ごとの、前回の結果（日誌の続きのため）。 */
  prev: Record<string, number>;
  /** 直近の日の主役（新しい順）。 */
  recentResidents: string[];
}

export interface NpcPick {
  resident: string;
  option: number;
  comment: string;
}

export interface DiaryLine {
  resident: string;
  templateId: string;
  outcome: number;
  text: string;
}

/** 1日の結果。 */
export interface DayPlan {
  template: TemplateDef;
  /** 予報の降水確率（出題時に公開）。 */
  pop: number;
  /** 実際の天気（発表まで秘密）。 */
  weather: Weather;
  moods: Record<string, string>;
  /** 主役のお題の各選択肢の確率（発表まで秘密）。 */
  probs: number[];
  outcome: number;
  /** その日の全ひな形の結果（日誌と、次の日の prev に使う）。 */
  outcomes: Record<string, number>;
  diary: DiaryLine[];
  npcPicks: NpcPick[];
}

/**
 * ひな形の各選択肢の確率を計算する（上限65%・下限7%）。
 */
export function optionProbs(t: TemplateDef, ctx: { weather: Weather; weekday: number; mood: string; prev?: number }): number[] {
  let w = t.base.slice();
  for (const r of t.rules) {
    const c = r.if;
    if (c.weather !== undefined && c.weather !== ctx.weather) continue;
    if (c.weekday !== undefined && !c.weekday.includes(ctx.weekday)) continue;
    if (c.mood !== undefined && c.mood !== ctx.mood) continue;
    if (c.prev !== undefined && c.prev !== ctx.prev) continue;
    w = w.map((x, i) => x * (r.mul[i] ?? 1));
  }
  return clampProbs(normalize(w));
}

/** 確率を上限・下限に収める（あふれた分は、ほかの選択肢に比例して配る）。 */
export function clampProbs(p: number[]): number[] {
  let q = p.slice();
  for (let iter = 0; iter < 20; iter++) {
    let changed = false;
    const over = q.reduce((s, x) => s + Math.max(0, x - MAX_PROB), 0);
    if (over > 1e-12) {
      changed = true;
      const free = q.map((x) => (x < MAX_PROB ? x : 0));
      const fs = free.reduce((a, b) => a + b, 0);
      q = q.map((x, i) => (x >= MAX_PROB ? MAX_PROB : x + (fs > 0 ? (over * (free[i] ?? 0)) / fs : 0)));
    }
    const under = q.reduce((s, x) => s + Math.max(0, MIN_PROB - x), 0);
    if (under > 1e-12) {
      changed = true;
      const rich = q.map((x) => (x > MIN_PROB ? x - MIN_PROB : 0));
      const rs = rich.reduce((a, b) => a + b, 0);
      q = q.map((x, i) => (x <= MIN_PROB ? MIN_PROB : x - (rs > 0 ? (under * (rich[i] ?? 0)) / rs : 0)));
    }
    if (!changed) break;
  }
  return normalize(q);
}

function normalize(xs: number[]): number[] {
  const s = xs.reduce((a, b) => a + b, 0);
  return xs.map((x) => x / s);
}

/**
 * 1日を決める。
 * 乱数を引く順番を変えると過去の結果が再現できなくなるので、順番を変えないこと。
 */
export function planDay(data: VillageData, input: DayInput): DayPlan {
  const rng = createRng(`${input.seed}:${input.odaiId}`);

  // 1. 天気（予報 → 実際）
  const pop = data.weather.pops[pickWeighted(rng, data.weather.weights)] ?? 30;
  const weather: Weather = rng() < pop / 100 ? 'rain' : rng() < 0.65 ? 'sunny' : 'cloudy';

  // 2. 住人の気分（隠れた変数）
  const residentIds = Object.keys(data.residents).sort();
  const moods: Record<string, string> = {};
  for (const id of residentIds) moods[id] = data.moods.keys[pickWeighted(rng, data.moods.weights)] ?? 'futsuu';

  // 3. 全ひな形の結果（日誌と主役のお題）
  const outcomes: Record<string, number> = {};
  const probsById: Record<string, number[]> = {};
  for (const t of data.templates) {
    const p = optionProbs(t, { weather, weekday: input.weekday, mood: moods[t.resident] ?? 'futsuu', prev: input.prev[t.id] });
    probsById[t.id] = p;
    outcomes[t.id] = pickWeighted(rng, p);
  }

  // 4. 主役のお題を選ぶ（直近の主役は避ける）
  const recent = new Set(input.recentResidents.slice(0, RESIDENT_COOLDOWN_DAYS));
  let candidates = data.templates.filter((t) => !recent.has(t.resident));
  if (candidates.length === 0) candidates = data.templates;
  const template = candidates[Math.floor(rng() * candidates.length)] ?? data.templates[0]!;
  const probs = probsById[template.id]!;
  const outcome = outcomes[template.id]!;

  // 5. 日誌（主役のお題も含め、全ひな形の出来事と、ときどき気分）
  const diary: DiaryLine[] = data.templates.map((t) => ({
    resident: t.resident,
    templateId: t.id,
    outcome: outcomes[t.id]!,
    text: t.options[outcomes[t.id]!]!.diary,
  }));
  for (const id of residentIds) {
    const line = data.moods.diary[moods[id] ?? ''];
    if (line && rng() < 0.5) {
      diary.push({ resident: id, templateId: '', outcome: -1, text: line.replace('{name}', data.residents[id]!.name) });
    }
  }

  // 6. 住人パネラーの予想（主役以外から2人。本当の確率に大きな誤差を足して選ぶ）
  const panelists = residentIds.filter((id) => id !== template.resident);
  const npcPicks: NpcPick[] = [];
  for (let k = 0; k < 2 && panelists.length > 0; k++) {
    const idx = Math.floor(rng() * panelists.length);
    const id = panelists.splice(idx, 1)[0]!;
    const guess = probs.map((x) => Math.max(0.01, x + 0.18 * gaussian(rng)));
    const option = guess.indexOf(Math.max(...guess));
    const r = data.residents[id]!;
    const comment = (r.panel[Math.floor(rng() * r.panel.length)] ?? '{option}').replace('{option}', template.options[option]!.label);
    npcPicks.push({ resident: id, option, comment });
  }

  return { template, pop, weather, moods, probs, outcome, outcomes, diary, npcPicks };
}

/** データの形を確かめる（content/village.json を直したときの検査）。 */
export function validateVillage(data: VillageData, knownSprites: readonly string[]): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const t of data.templates) {
    if (ids.has(t.id)) errs.push(`ひな形 ${t.id} が重複しています`);
    ids.add(t.id);
    if (!data.residents[t.resident]) errs.push(`${t.id}: 住人 ${t.resident} がいません`);
    if (t.options.length < 2 || t.options.length > 4) errs.push(`${t.id}: 選択肢は2〜4個にしてください`);
    if (t.base.length !== t.options.length) errs.push(`${t.id}: base の数が選択肢と合いません`);
    for (const r of t.rules) if (r.mul.length !== t.options.length) errs.push(`${t.id}: rules の mul の数が選択肢と合いません`);
    for (const o of t.options) if (!knownSprites.includes(o.icon)) errs.push(`${t.id}: 絵 ${o.icon} がありません`);
  }
  for (const [id, r] of Object.entries(data.residents)) {
    if (!knownSprites.includes(r.sprite)) errs.push(`住人 ${id}: 絵 ${r.sprite} がありません`);
  }
  return errs;
}

/** 乱数のテスト用に公開。 */
export type { Rng };
