/**
 * KAMO CUP の「カモ図鑑」と連続日数（毎日戻る理由）。
 * 出会ったカモ（出走表で一緒に走ったカモ）と育てたカモの見た目を集める。見た目の番号は ducklooks.ts。
 * 試作では端末に保存する（保存と読み込みは画面の側。ここは中身の計算だけ）。
 */

import { honorHead } from './duckhead.ts';
import { isBornLook } from './ducklooks.ts';

/** 育てたカモの記録（引退したとき）。 */
export interface AlbumEntry {
  date: string;
  eggNo: number;
  look: number;
  name: string;
  /** 見出し（「決勝 2着」）。 */
  head: string;
  topPercent: number;
  title: string;
  /** 戦績（「3-1-2-1」）。 */
  strip: string;
  /** 引退の記録の番号（サーバーに残ったとき。/k/番号 でカードをひらける。D119）。 */
  id?: number;
}

export interface Album {
  /** 今日の卵（1つ目）を遊んだ日。 */
  days: string[];
  raised: AlbumEntry[];
  /** 出会った見た目の番号（育てたものも含む）。 */
  seen: number[];
}

/** まだ何も記録していない、空のアルバムを返す。 */
export function emptyAlbum(): Album {
  return { days: [], raised: [], seen: [] };
}

/** 文字列か（保存してあった中身を読むときの確かめ）。 */
const isStr = (x: unknown): x is string => typeof x === 'string';
/** ふつうの数か（NaN・無限大は外す）。 */
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** 保存してあった中身を確かめて読む（壊れていたら、読めた分だけ）。 */
export function parseAlbum(raw: unknown): Album {
  const a = emptyAlbum();
  if (!raw || typeof raw !== 'object') return a;
  const o = raw as Record<string, unknown>;
  if (Array.isArray(o.days)) a.days = o.days.filter(isStr).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (Array.isArray(o.seen)) a.seen = [...new Set(o.seen.filter(isNum).map(Math.floor).filter(isBornLook))];
  if (Array.isArray(o.raised)) {
    for (const e of o.raised) {
      if (!e || typeof e !== 'object') continue;
      const r = e as Record<string, unknown>;
      if (isStr(r.date) && isNum(r.eggNo) && isNum(r.look) && isStr(r.name) && isStr(r.head) && isNum(r.topPercent) && isStr(r.title) && isStr(r.strip)) {
        a.raised.push({
          date: r.date,
          eggNo: r.eggNo,
          look: r.look,
          name: r.name,
          // 端末の記録には、どのクラスの着順かが残っていないので、「G1 5着」は「G1 出走」になる。サーバーの記録とあわせると、勝ちの見出しになる（D423）
          head: honorHead(r.head, []),
          topPercent: r.topPercent,
          title: r.title,
          strip: r.strip,
          ...(isNum(r.id) ? { id: r.id } : {}),
        });
      }
    }
  }
  return a;
}

/** 出会った見た目を足す。新しく増えた番号も返す。 */
export function addSeen(a: Album, looks: number[]): { album: Album; fresh: number[] } {
  const have = new Set(a.seen);
  const fresh = [...new Set(looks)].filter((l) => !have.has(l));
  return { album: { ...a, seen: [...a.seen, ...fresh] }, fresh };
}

/** 引退したカモを足す（同じ卵を2回足さない）。遊んだ日は addDay で数える（シーズンは1日1戦。D106）。 */
export function addRaised(a: Album, e: AlbumEntry): Album {
  if (a.raised.some((x) => x.date === e.date && x.eggNo === e.eggNo)) return a;
  return { days: a.days, raised: [...a.raised, e], seen: a.seen.includes(e.look) ? a.seen : [...a.seen, e.look] };
}

/** 遊んだ日を足す（シーズンの1戦を走った日・おかわりを引退させた日）。 */
export function addDay(a: Album, d: string): Album {
  return a.days.includes(d) ? a : { ...a, days: [...a.days, d].sort() };
}

/** YYYY-MM-DD の文字数。 */
const DATE_LEN = 10;

/** 日付を1日ずらす（YYYY-MM-DD）。 */
function shift(d: string, n: number): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, DATE_LEN);
}

/**
 * 連続日数。今日遊んでいれば今日まで、まだなら昨日までの連続を数える（今日遊べば続く）。
 * @returns count と、今日はもう遊んだか
 */
export function streak(days: string[], today: string): { count: number; playedToday: boolean } {
  const set = new Set(days);
  const playedToday = set.has(today);
  let d = playedToday ? today : shift(today, -1);
  let count = 0;
  while (set.has(d)) {
    count++;
    d = shift(d, -1);
  }
  return { count, playedToday };
}

/** 端末の図鑑に、サーバーの図鑑をあわせる（日・育てたカモ・出会ったカモのどれも、重ならずに足す。同じカモの見出しは、サーバーのもの）。 */
export function mergeAlbum(local: Album, server: Album): Album {
  const raised = [...local.raised];
  for (const e of server.raised) {
    const at = raised.findIndex((x) => x.date === e.date && x.eggNo === e.eggNo);
    if (at < 0) raised.push(e);
    // 見出しはサーバーのものに（D423）。端末の記録に番号がなければ、サーバーの番号をつける（カードをひらけるように）
    else raised[at] = { ...e, ...raised[at]!, head: e.head };
  }
  raised.sort((x, y) => (x.date === y.date ? x.eggNo - y.eggNo : x.date < y.date ? -1 : 1));
  return { days: [...new Set([...local.days, ...server.days])].sort(), raised, seen: [...new Set([...local.seen, ...server.seen])] };
}
