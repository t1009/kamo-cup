-- 毎晩21時15分のファイナルレース（D130）。まだ未勝利の今週のカモだけが出る人どうしのレース。1着なら L をとばして重賞へ
-- 申し込み（20時50分まで。出し直すと置きかわる。やめると消す）。調教とエサ（未勝利戦なので作戦はない）
CREATE TABLE kamo_last_entry (
  date TEXT NOT NULL,
  player_id TEXT NOT NULL,
  training TEXT NOT NULL,
  food TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (date, player_id)
);
-- その夜の出走表（20時50分を過ぎて最初に開かれたときに決める）。組を走らせたものは kamo_cup_heat に kind = last、heat = 100 + 組の番号で残す
CREATE TABLE kamo_last_night (
  date TEXT PRIMARY KEY,
  -- 組ごとの枠順（[[player_id, ...], ...]。人が足りない枠は "#0" のように fill の番号）
  heats TEXT NOT NULL,
  -- 足したカモ（Entrant の配列。ほかの人の未勝利のカモと CPU）
  fill TEXT NOT NULL DEFAULT '[]',
  -- open / settling / settled（kamo_cup_night と同じ）
  state TEXT NOT NULL,
  created_at TEXT NOT NULL,
  settled_at TEXT
);
