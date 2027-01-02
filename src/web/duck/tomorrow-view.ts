/**
 * 引退したカモが残した卵の欄（D387・D408）に出す連続の日数と、次の朝の「昨日のカモ」の1行。
 */
import { addDay, emptyAlbum, streak } from '../../core/duckalbum.ts';
import type { Career } from '../../core/duckrace.ts';
import { esc } from '../ui.ts';
import { t as tr } from './i18n.ts';

/**
 * 明日も走ったときの、連続の日数。卵がもう巣に届いているとき（前の日のカモ・開いたまま0時をまたいだ）は null。
 * @param now 画面の日付・遊んだ日の一覧・開いてから日が変わったか
 */
export function tomorrowStreak(c: Career, now: { date: string; days: string[]; dayTurned: boolean }): number | null {
  if (c.date !== now.date || now.dayTurned) return null;
  const days = addDay({ ...emptyAlbum(), days: now.days }, now.date).days;
  return streak(days, now.date).count + 1;
}

/** 次の朝の卵の画面の、昨日のカモの1行と、読み当てへのボタン（読み当てがまだのあいだだけ）。 */
export function yesterdayHtml(name: string, races: number): string {
  return `<div class="small center" data-yesterday>${tr('昨日の{name}は{n}戦で引退しました', { name: esc(name), n: races })}
    <div class="btns one"><button class="btn dot" data-read-later>${tr('読み当てをして、引退カードを見る')}</button></div></div>`;
}
