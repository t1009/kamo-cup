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
