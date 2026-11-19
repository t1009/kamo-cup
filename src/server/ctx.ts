/**
 * KAMO CUP のサーバーの共通の形（DB・言葉の表・時計・遊ぶ人の手がかり・画面に出せるエラー）。
 * HTTP には依存しない。Node（ローカル）と Cloudflare Workers（本番）の両方から使う。
 */
import type { Db } from './db.ts';

/** 言葉の表（content/words.json）。名前・呼び名の NG ワード。 */
export interface Words {
  ng: string[];
}

export interface GameCtx {
  db: Db;
  words: Words;
  now: () => number;
}

/** 遊ぶ人の手がかり（API 層で作る）。 */
export interface Who {
  playerId: string;
  deviceId: string;
  networkKey: string;
}

/** ゲームの規則に反したときのエラー（画面にそのまま出せる文）。 */
export class GameError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/**
 * 画面から届いた値（JSON の中身）を文字列にする。String() と同じ結果になるように、型ごとに分けて書く
 * （文字列・数・真偽値・null はそのまま、配列はカンマでつなぐ、それ以外のオブジェクトは [object Object]）。
 */
export function textOf(x: unknown): string {
  if (typeof x === 'string') return x;
  if (typeof x === 'number' || typeof x === 'boolean' || typeof x === 'bigint' || x === null || x === undefined) return String(x);
  if (Array.isArray(x)) return x.map((v: unknown) => (v === null || v === undefined ? '' : textOf(v))).join(',');
  return '[object Object]';
}
