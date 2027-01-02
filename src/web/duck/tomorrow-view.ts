/**
 * 引退したカモが残した卵の欄（D387・D408）に出す連続の日数と、次の朝の「昨日のカモ」の1行。
 * 昨日のカモが、今日の相手に出ること（D466。どのカモかは src/server/kamoyesterday.ts が決める）の知らせ。
 */
import { addDay, emptyAlbum, streak } from '../../core/duckalbum.ts';
import { careerScore, classIndex, type Career, type RaceOption } from '../../core/duckrace.ts';
import { isDebutRace } from '../../core/duckyoung.ts';
import { esc } from '../ui.ts';
import { lang, t as tr } from './i18n.ts';
import { shownName } from './name-en.ts';

/** 次の日に待っているカモ（src/server/kamoyesterday.ts の WaitingDuck）。 */
export interface Waiting {
  /** 引退の記録の番号。 */
  id: number;
  name: string;
  look: number;
  /** 最後にいたクラスの番号（未勝利戦 0・L 1・重賞 2・G1 3）。 */
  level: number;
  /** 現役生活の点（同じ日のカモと比べる）。 */
  score: number;
}
/** シーズンの返事のうち、昨日のカモのところ（前の版のサーバーは返さない）。 */
export interface WaitingView {
  /** どの日の返事か（今日の卵の日付）。 */
  week: string;
  /** 昨日のカモ（今日の相手に出る。いない・もうこえたなら null）。 */
  yesterday?: Waiting | null;
  /** 今日引退したカモのうち、明日の相手に出るもの。 */
  todayBest?: Waiting | null;
}

/** クラスの番号ごとの、レースの呼び方（前後の文とつなぐ空きもふくむ）。 */
const RACES_JA = ['未勝利戦', ' L ', '重賞', ' G1 '];
const RACES_EN = ['a maiden race', 'an L race', 'a graded race', 'a G1'];
/** そのクラスのレースの呼び方。 */
export const raceOf = (level: number): string => (lang === 'en' ? RACES_EN : RACES_JA)[level] ?? '';
/** カモの絵（見た目の番号と倍率から）。 */
type Picture = (look: number, scale: number) => string;
/** 待っているカモの絵の倍率。 */
const WAIT_SCALE = 2;
/** 待っているカモの欄。 */
const waitBox = (duck: Waiting, picture: Picture, head: string, text: string): string =>
  `<section class="frame tomorrow-egg" data-wait="${String(duck.id)}"><div class="tomorrow-pic">${picture(duck.look, WAIT_SCALE)}</div><div><b class="dot">${head}</b><div class="small">${text}</div></div></section>`;

/** 引退した日の「明日の重賞で、〇〇が待っている」。今日のほかのカモ（best）が上まで行っていれば、待つのはそのカモ。 */
export function tomorrowWaitHtml(c: Career, best: Waiting | null | undefined, picture: Picture): string {
  const mine: Waiting = { id: 0, name: c.name, look: c.look, level: c.peak ?? 0, score: careerScore(c) };
  const duck = best && best.score > mine.score ? best : mine;
  const head = tr('明日の{race}で、{name}が待っている', { race: raceOf(duck.level), name: esc(shownName(duck.name)) });
  return waitBox(duck, picture, head, tr('次に育てるカモで、こえてみよう'));
}

/** その日 date の返事にいる、昨日のカモ（0時をまたいで、ほかの日の返事になっていれば、いない）。 */
const yesterdayOf = (view: WaitingView | null, date: string): Waiting | null => (view?.week === date ? (view.yesterday ?? null) : null);

/** date の卵の画面の「昨日の〇〇が、重賞で待っている」（いなければ空）。 */
export function yesterdayWaitHtml(view: WaitingView | null, date: string, picture: Picture): string {
  const duck = yesterdayOf(view, date);
  if (!duck) return '';
  return waitBox(
    duck,
    picture,
    tr('昨日の{name}が、{race}で待っている', { race: raceOf(duck.level), name: esc(shownName(duck.name)) }),
    tr('今日のカモで、勝てるか'),
  );
}

/** 札の「昨日の〇〇が出る」（ほかのクラスのレース・みんな初出走のデビュー戦・最後の大一番には出ないので空）。 */
export function yesterdaySlot(view: WaitingView | null, c: Career, race: Pick<RaceOption, 'grade' | 'cup'>): string {
  const duck = yesterdayOf(view, c.date);
  const stage = race.grade ?? c.stage;
  if (!duck || race.cup !== undefined || classIndex(stage) !== duck.level || isDebutRace(c.date, stage, c.races.length)) return '';
  return `<span class="pc-fav" data-yesterday-duck>${tr('昨日の{name}が出る', { name: esc(shownName(duck.name)) })}</span>`;
}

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
