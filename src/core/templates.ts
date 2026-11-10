/**
 * お題のひな形（content/templates.json）から1題を作る。解説の2人（本命派のクマ・大穴派のキツネ）の予想も決める。
 */
import type { SceneKind } from '../pixel/scenes.ts';

export interface TemplateParam {
  key: string;
  label: string;
  example: string;
}

export interface Template {
  id: string;
  category: string;
  scene: SceneKind;
  title: string;
  resultTitle: string;
  options: string[];
  prior: number[];
  judge: string;
  rule: string;
  params: TemplateParam[];
  personal: boolean;
  auto: boolean;
  closeRule: 'event' | 'prevNight';
}

/** 作ったお題の中身（DB に入れる前の形）。 */
export interface FilledOdai {
  templateId: string;
  category: string;
  scene: SceneKind;
  title: string;
  resultTitle: string;
  options: string[];
  judge: string;
  rule: string;
  params: Record<string, string>;
}

/** 文字列の {キー} を値で置き換える。 */
export function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k: string) => values[k] ?? `{${k}}`);
}

/** まだ埋まっていない {キー} を返す。 */
export function unfilled(text: string): string[] {
  return [...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]!);
}

/**
 * ひな形と値から1題を作る。
 * @param values params の値と、dateLabel（「11月12日」）など自動で入る値
 * @throws 値が足りない・答えが空・同じ答えがある
 */
export function fillTemplate(t: Template, values: Record<string, string>): FilledOdai {
  const v: Record<string, string> = {};
  for (const [k, val] of Object.entries(values)) v[k] = String(val).trim();
  for (const p of t.params) {
    if (!v[p.key]) throw new Error(`「${p.label}」を入れてください`);
    if (v[p.key]!.length > 60) throw new Error(`「${p.label}」は60文字までにしてください`);
  }
  const options = t.options.map((o) => fill(o, v));
  const out: FilledOdai = {
    templateId: t.id,
    category: t.category,
    scene: t.scene,
    title: fill(t.title, v),
    resultTitle: fill(t.resultTitle, v),
    options,
    judge: fill(t.judge, v),
    rule: fill(t.rule, v),
    params: v,
  };
  const left = [out.title, out.resultTitle, out.judge, out.rule, ...options].flatMap(unfilled);
  if (left.length) throw new Error(`埋まっていない項目があります: ${[...new Set(left)].join('、')}`);
  if (options.some((o) => !o)) throw new Error('答えが空です');
  if (new Set(options).size !== options.length) throw new Error('同じ答えがあります');
  return out;
}

/** 解説の2人の予想。 */
export interface DuoPick {
  who: 'kuma' | 'kitsune';
  option: number;
  comment: string;
}

/**
 * 解説の2人の予想を決める。傾向（過去の結果の数）があればそれで、なければ prior で。
 * 本命派のクマはいちばん多い答え、大穴派のキツネはいちばん少ない答え（同じときは前の方）。
 * @param counts これまでの答えごとの回数（なければ空配列）
 */
export function duoPicks(options: readonly string[], prior: readonly number[], counts: readonly number[]): DuoPick[] {
  const n = counts.reduce((a, b) => a + b, 0);
  const base = n > 0 ? counts : prior;
  let hi = 0;
  let lo = 0;
  base.forEach((x, i) => {
    if (x > (base[hi] ?? 0)) hi = i;
    if (x < (base[lo] ?? 0)) lo = i;
  });
  if (lo === hi) lo = (hi + options.length - 1) % options.length;
  const kuma = n > 0 ? `これまで${n}回中${counts[hi]}回がこれ。本命でいきます` : 'まずは定番から。本命でいきます';
  const kitsune = n > 0 ? `${n}回で${counts[lo]}回しか出ていない。そろそろ来る` : 'みんなが選ばないほうに賭けるのが筋';
  return [
    { who: 'kuma', option: hi, comment: kuma },
    { who: 'kitsune', option: lo, comment: kitsune },
  ];
}

/** ひな形の一覧を確かめる（content/templates.json を直したときの検査）。 */
export function validateTemplates(ts: readonly Template[], sceneKinds: readonly string[]): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const t of ts) {
    if (ids.has(t.id)) errs.push(`${t.id}: 重複`);
    ids.add(t.id);
    if (!sceneKinds.includes(t.scene)) errs.push(`${t.id}: 場面 ${t.scene} がない`);
    if (t.options.length < 2 || t.options.length > 4) errs.push(`${t.id}: 答えは2〜4個`);
    if (t.prior.length !== t.options.length) errs.push(`${t.id}: prior の数が答えと合わない`);
    const keys = new Set(t.params.map((p) => p.key));
    const auto = new Set(['dateLabel']);
    for (const k of [t.title, t.resultTitle, t.judge, t.rule, ...t.options].flatMap(unfilled)) {
      if (!keys.has(k) && !auto.has(k)) errs.push(`${t.id}: {${k}} が params にない`);
    }
    if (t.auto && t.params.length > 0) errs.push(`${t.id}: 自動で出すひな形に params があってはいけない`);
  }
  return errs;
}
