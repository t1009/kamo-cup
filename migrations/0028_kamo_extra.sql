-- おかわりの組（D145）: G1 に上がったおかわりのカモが、今夜21時の G1 に出る（今週の卵の KAMO CUP とは別の組）
-- 申し込み（20時50分まで。1人1晩1羽）。サーバーが手順から再現するので、手順もいっしょに残す
CREATE TABLE kamo_extra_entry (
  date TEXT NOT NULL,
  player_id TEXT NOT NULL,
  egg_no INTEGER NOT NULL,
  name TEXT NOT NULL,
  turns TEXT NOT NULL,
  training TEXT NOT NULL,
  food TEXT NOT NULL,
  tactic TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (date, player_id)
);
-- その夜の組（20時50分を過ぎて最初に開かれたときに決める）。走らせた組は kamo_cup_heat に kind = extra、heat = 20000 + 組
CREATE TABLE kamo_extra_night (
  date TEXT PRIMARY KEY,
  heats TEXT NOT NULL,
  fill TEXT NOT NULL DEFAULT '[]',
  state TEXT NOT NULL,
  created_at TEXT NOT NULL,
  settled_at TEXT
);
