/**
 * 引退したあとに出す「明日の卵」の欄（D387。次の日も来る理由）。
 * 引退したカモの子が次の日の卵から生まれる仕組み（血統。D128）は前からあり、親も自動で前回のカモになるのに、引退したときに伝えていなかった。
 */
import { addDay, emptyAlbum, streak } from '../../core/duckalbum.ts';
import { SECTION_LABEL, bestSection, type Career, type Section } from '../../core/duckrace.ts';
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';

/** 明日の卵の欄に出すもの。 */
interface Tomorrow {
  /** 引退したカモ（明日の卵の親）の名前。 */
  name: string;
  /** 親の、生まれつきいちばん得意な区間（子が受け継ぎやすい。サーバーが親の得意として残すものと同じ）。 */
  best: Section;
  /** 明日も走ったときの、連続の日数。 */
  nextStreak: number;
}

/**
 * 引退したカモから、明日の卵に出すものを決める。子の卵がもう届いているとき（前の日のカモ・開いたまま0時をまたいだ）は null。
 * @param now 画面の日付・遊んだ日の一覧・開いてから日が変わったか
 */
export function tomorrowOf(c: Career, now: { date: string; days: string[]; dayTurned: boolean }): Tomorrow | null {
  if (c.date !== now.date || now.dayTurned) return null;
  const days = addDay({ ...emptyAlbum(), days: now.days }, now.date).days;
  return { name: c.name, best: bestSection(c.egg), nextStreak: streak(days, now.date).count + 1 };
}

/** 「明日の0時、〇〇の子の卵が届きます」の欄。 */
export function tomorrowHtml(v: Tomorrow, pictures: { duckSvg: string; eggSvg: string }): string {
  return `<section class="frame tomorrow-egg" data-tomorrow><div class="tomorrow-pic">${pictures.duckSvg}${pictures.eggSvg}</div><div>
    <b class="dot">${tr('明日の0時、{name}の子の卵が届きます', { name: esc(v.name) })}</b>
    <div class="small">${tr('生まれつきの得意「{s}」を受け継ぎやすい卵です。今日分かったことが、明日の読みのヒントになります', { s: tr(SECTION_LABEL[v.best]) })}</div>
    <div class="small hit">${tr('明日も走ると、連続{n}日', { n: v.nextStreak })}</div></div></section>`;
}

/** 走っている途中でやめる人への「明日の卵が届く」の1行。 */
export function tomorrowLineHtml(name: string): string {
  return `<div class="small center tomorrow-line" data-tomorrow-line>${tr('ここでやめても、明日の0時に{name}の子の卵が届きます', { name: esc(name) })}</div>`;
}

/** 次の朝の卵の画面の、昨日のカモの1行と、読み当てへのボタン（読み当てがまだのあいだだけ）。 */
export function yesterdayHtml(name: string, races: number): string {
  return `<div class="small center" data-yesterday>${tr('昨日の{name}は{n}戦で引退しました', { name: esc(name), n: races })}
    <div class="btns one"><button class="btn dot" data-read-later>${tr('読み当てをして、引退カードを見る')}</button></div></div>`;
}
