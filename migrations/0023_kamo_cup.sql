-- KAMO CUP: 毎晩21時の G1（D125）。人どうしだけ、レーティング順の組。必ずメインレースがある
-- その夜の出走表（その日はじめて開かれたときに決めて、1日変えない）。kind は cup（KAMO CUP）/ main（人が足りない夜の G1）/ final（だれも G1 にいない夜。みんなのカモ）
CREATE TABLE kamo_cup_night (
  date TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  -- 組ごとの枠順（[[player_id, ...], ...]。先頭がいちばん上の組、組の中は1枠から。人が足りない夜に足したカモは "#0" のように fill の番号）
  heats TEXT NOT NULL,
  -- 人が足りない夜に足したカモ（Entrant の配列。前の日までの G1 のカモと CPU）
  fill TEXT NOT NULL DEFAULT '[]',
  -- open（出走表が決まった）/ settling（21時のあと、走らせている）/ settled（走らせた）
  state TEXT NOT NULL,
  created_at TEXT NOT NULL,
  settled_at TEXT
);
-- 出走するカモの調教・エサ・作戦（20時50分まで。出さなければ「おまかせ」）
CREATE TABLE kamo_cup_prep (
  date TEXT NOT NULL,
  player_id TEXT NOT NULL,
  training TEXT NOT NULL,
  food TEXT NOT NULL,
  tactic TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (date, player_id)
);
-- 走らせた組（出走表・種・コース・天気・着順）。画面とサーバーは、これで同じレースを再現する
CREATE TABLE kamo_cup_heat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  heat INTEGER NOT NULL,
  kind TEXT NOT NULL,
  seed INTEGER NOT NULL,
  course TEXT NOT NULL,
  weather TEXT NOT NULL,
  -- 出走表（src/core/duckrace.ts の Entrant の配列）
  field TEXT NOT NULL,
  -- 出走表の順の player_id（人でない枠は null。画面には出さない）
  players TEXT NOT NULL,
  -- 着順（出走表の添字。先頭が1着）
  places TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (date, heat)
);
-- レーティング（KAMO CUP の組の着順で上下。画面には数字を出さない）
CREATE TABLE kamo_rating (
  player_id TEXT PRIMARY KEY,
  rating REAL NOT NULL,
  races INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);
