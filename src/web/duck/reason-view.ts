/**
 * 結果の画面の「着順のわけ」の枠（D392）: カモの力・今日の出来・作戦とペースの3行と、まとめの1行。はじめはまとめと次の一手だけを見せ、3行は「くわしく」にしまう（D400）。
 */
import { clockText, clockTotal } from '../../core/duckclock.ts';
import { paceReview } from '../../core/duckpace.ts';
import { MOTIVATION_LABEL, SECTION_LABEL, sectionOrder, TACTIC_LABEL, TRAINING_LABEL, type Course } from '../../core/duckrace.ts';
import type { FormPart, NextStep, PlaceReason, ReasonLevel, ReasonRank } from '../../core/duckreason.ts';
import { CAUSE, CHOICE, LESSONS, PLAN_TIPS, STRONG_HEAD, TIP, vary, varyLast } from '../../core/duckreasonwords.ts';
import { sideOf } from '../../core/duckside.ts';
import { esc, px } from '../ui.ts';
import { lang, t as tr } from './i18n.ts';
import { recall, remember } from './store.ts';
import { TACTIC_PLAIN } from './tactic-words.ts';

/** 作戦がペースに合ったかの言葉。 */
const TACTIC_WORD: Record<ReasonLevel, string> = { good: '合った', mid: 'ふつう', bad: '合わなかった' };

/** 1行: 名前・見立て（色つき）・説明。 */
const row = (key: string, name: string, level: ReasonLevel, verdict: string, note: string): string =>
  `<div class="why-row" data-why="${key}"><dt class="dot">${name}</dt><dd><b class="dot why-${level}">${verdict}</b><span class="small">${note}</span></dd></div>`;

/** 上から何番目か。 */
const rankWord = (x: ReasonRank): string => tr('{n}番目', { n: x.rank });

/** 次の一手の文（区間・調教の名前を入れる）。planned は、3枚の札の日か（D397）。 */
const stepText = (x: NextStep, planned: boolean, seed: number): string => {
  const text = vary((planned ? PLAN_TIPS[x.text] : undefined) ?? x.text, seed);
  return x.section ? tr(text, { s: tr(SECTION_LABEL[x.section]), t: tr(TRAINING_LABEL[x.section]), n: x.rank ?? '' }) : tr(text);
};

/** まとめの1行の文（言いかえを選び、区間・相手の名前・秒を入れる）。retired は、引退する日か（D460）。 */
function factText(r: Pick<PlaceReason, 'fact' | 'words' | 'seed'>, retired: boolean): string {
  const strong = r.fact.startsWith(STRONG_HEAD);
  const said = strong ? r.fact.slice(STRONG_HEAD.length) : r.fact;
  const text = retired ? varyLast(said, r.seed) : vary(said, r.seed);
  const { s, name = '', n = '' } = r.words;
  return `${strong ? tr(STRONG_HEAD) : ''}${tr(text, { s: s === undefined ? '' : tr(s), name: esc(name), n })}`;
}

/** 結果の画面の見せ方。place は「4着」。 */
interface ReasonView {
  place: string;
  /** 引退したカモには、次の一手を出さない（次の卵でも使えること（LESSONS）は出す。D450）。 */
  retired: boolean;
  /** 3枚の札の日か（D397）。 */
  planned?: boolean;
  /** 次で引退になりうるときの1行（なければ空）。 */
  risk?: string;
  /** G1 の1着に近づいたときの1行（なければ空。D454）。 */
  closer?: string;
}

/** どこを走ったかの言葉（出走前の「どこを走る？」の3つ）。 */
function ranText({ ran, forgot, fact }: PlaceReason): string {
  const place = { front: '前へ行った', back: '後ろから行った', middle: 'まんなかを走った' }[sideOf(ran)];
  // わけの1行で、もう忘れたことを言った日は、くり返さない
  return forgot && !FORGOT.some((x) => fact.includes(x)) ? tr('作戦を忘れて、{x}', { x: tr(place) }) : tr(place);
}
/** 作戦を忘れたことを言う、わけの1行。 */
const FORGOT = [CAUSE.forgot, CAUSE.forgotSuit];
/** 何も変えなくてよいときの一手（G1 の1着に近づいた日は、そのことだけを言う）。 */
const CALM: ReadonlySet<string> = new Set([TIP.accident, TIP.luck, TIP.keep, CHOICE.right, CHOICE.rightLuck, CHOICE.rightWeak]);

/**
 * 自分のタイムの1行（HTML。D414）。勝ったら2着との差、負けて上がったら1着との差も（ふつうの負けは、見出しに「1着まで あと」が出る）。
 * @param table 羽ごとの区間タイム（レースの時計の秒）
 * @param order 着順（table の番号）
 * @param me 自分の番号
 * @param up このレースで上のクラスへ上がったか
 */
export function timeHtml(table: readonly (readonly number[])[], order: readonly number[], me: number, up = false): string {
  const at = (index: number): number => clockTotal(table[index]!);
  const won = order[0] === me;
  const rival = order[won ? 1 : 0]!;
  const gap = Math.abs(at(rival) - at(me)).toFixed(1);
  const time = clockText(at(me));
  const text = time.includes(':') ? tr('タイム {t}', { t: time }) : tr('タイム {t}秒', { t: time });
  const behind = won ? tr('2着に {n}秒差', { n: gap }) : tr('1着と {n}秒差', { n: gap });
  const same = won ? tr('2着と同じタイム') : tr('1着と同じタイム');
  const diff = Number(gap) === 0 ? same : behind;
  const dot = lang === 'en' ? ' · ' : '　';
  const more = won || up ? `${dot}${diff}` : '';
  return `<div class="small time-line" data-time>${text}${more}</div>`;
}

/** はじめに見せる枠（HTML）: わけの1行と、次の一手だけ（D400）。 */
export function placeSummaryHtml(r: PlaceReason, view: ReasonView): string {
  const { closer = '' } = view;
  const said = r.tip && (!view.retired || LESSONS.has(r.tip.text)) && !(closer && CALM.has(r.tip.text));
  const tip = r.tip && said ? `<div class="why-tip" data-why-tip>${stepText(r.tip, view.planned ?? false, r.seed)}</div>` : '';
  const risk = view.risk ? `<div class="why-risk" data-next-risk>${view.risk}</div>` : '';
  const near = closer ? `<div class="why-tip" data-closer>${closer}</div>` : '';
  const ran = r.sided && !r.debut ? `<span class="small muted why-ran" data-ran>${ranText(r)}</span>` : '';
  return `<section class="frame why" data-reason><h2>${tr('{p}のわけ', { p: view.place })}${ran}</h2><div data-why-sum>${factText(r, view.retired)}${near}${tip}${risk}</div></section>`;
}

/** 今日の出来のもとの名前（やる気は、段の名前も入れる）。 */
const PART_NAME: Record<FormPart, string> = {
  mood: 'やる気（{m}）',
  food: 'エサ',
  tired: '練習の疲れ',
  weather: '得意な天気',
  polish: 'G1 の仕上げ',
  luck: '運',
  light: '体の軽さ',
  practice: 'はかどった練習',
  fire: '燃える気持ち',
  bake: '大化け',
};

/** 今日の出来の中身（「よかった：やる気（満々）　悪かった：運」。D418）。 */
function partsText({ parts, motivation }: Pick<PlaceReason, 'parts' | 'motivation'>): string {
  const join = (list: readonly FormPart[]): string =>
    list.map((x) => tr(PART_NAME[x], { m: tr(MOTIVATION_LABEL[motivation]) })).join(lang === 'en' ? ', ' : '・');
  const said = [
    parts.good.length > 0 ? tr('よかった：{x}', { x: join(parts.good) }) : '',
    parts.bad.length > 0 ? tr('悪かった：{x}', { x: join(parts.bad) }) : '',
  ];
  return said.filter(Boolean).join('<br>') || tr('とくに変わったことはなし');
}

/** 走ったところが性格に合ったか（版31。D435）。まんなかを走った日は言わない。 */
const SUIT_TEXT = { 1: '性格に合う走りだった', 0: '前でも後ろでも走れる性格', '-1': '性格に合わない走りだった' } as const;

/** スタミナの行の説明: 育ててつく決まりの卵と、前の決まりの卵（D428）。 */
const STAMINA_NOTE = { grows: '終わりまで速さを保つ力。「きたえる」か、格上や G1 に挑むとつく', fixed: '終わりまで速さを保つ力' } as const;

/** 「くわしく」の中の4つの行（HTML）: カモの力・スタミナ・今日の出来・作戦とペース。 */
export function placeRowsHtml(r: PlaceReason, course: Course): string {
  const stop = lang === 'en' ? '. ' : '。';
  const sections = sectionOrder(course)
    .map((s) => tr(SECTION_LABEL[s]))
    .join(lang === 'en' ? ' + ' : '・');
  const tactic = [
    tr('{t}（{w}）で走った', { t: tr(TACTIC_LABEL[r.ran]), w: tr(TACTIC_PLAIN[r.ran]) }),
    tr(paceReview(r.pace, r.hold)),
    r.suits !== undefined && tr(SUIT_TEXT[r.suits]),
    r.stamina && tr(r.stamina),
  ];
  return `<div class="why"><div class="small muted">${tr('{n}羽の中で', { n: r.size })}</div>
    <dl>${row('power', tr('カモの力'), r.power.level, rankWord(r.power), tr('このコース（{s}）での速さ', { s: sections }))}
    ${row('stamina', tr('スタミナ'), r.staminaRank.level, rankWord(r.staminaRank), tr(STAMINA_NOTE[r.staminaGrows ? 'grows' : 'fixed']))}
    ${row('form', tr('今日の出来'), r.form.level, rankWord(r.form), partsText(r))}
    ${row('tactic', tr('作戦とペース'), r.tactic, tr(TACTIC_WORD[r.tactic]), tactic.filter(Boolean).join(stop))}</dl></div>`;
}

/** ふりかえり（HTML。読みメモにたまる手がかり）。lines は、画面の言葉にした行。 */
export function reviewHtml(lines: readonly string[]): string {
  const items = lines.map((x) => `<div class="small">・${x}</div>`).join('');
  return `<div class="review"><h2>${px('kuma', 2)}${tr('ふりかえり')} <span class="small muted">${tr('→ 読みメモへ')}</span></h2>${items || tr('<div class="small">目立った区間はなし。別のコースや天気も試そう</div>')}</div>`;
}

/** 結果の画面の「くわしく」（HTML）。body は、着順のわけの3行のあとに並べるもの。一度ひらいた人には、次からもひらいて出す。 */
export function moreHtml(body: string): string {
  return `<details class="frame result-more" data-more ${recall(MORE_KEY) === '1' ? 'open' : ''}><summary class="dot">${tr('くわしく見る（力・スタミナ・出来・作戦・ふりかえり）')}</summary>${body}</details>`;
}
/** 「くわしく」をひらいておくかを覚える、端末の名前。 */
const MORE_KEY = 'kamo_result_more';
/** 「くわしく」を、ひらいた・とじたのとおりに覚える。 */
export function bindMore(box: ParentNode): void {
  const more = box.querySelector<HTMLDetailsElement>('[data-more]');
  more?.addEventListener('toggle', () => {
    remember(MORE_KEY, more.open ? '1' : '0');
  });
}
