-- KAMO CUP: 引退したカモの記録（サーバーが手順を再現して決めたもの。D068）
CREATE TABLE kamo_run (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  network_key TEXT NOT NULL,
  date TEXT NOT NULL,
  egg_no INTEGER NOT NULL,
  name TEXT NOT NULL,
  look INTEGER NOT NULL,
  -- 同じ卵の中で比べる点（careerScore）
  score REAL NOT NULL,
  -- 見出し（「決勝 2着」）と、終わり方（mishori / haitai / kanso）
  head TEXT NOT NULL,
  end_reason TEXT NOT NULL,
  -- 戦績 [{"stage":"maiden","place":3}, ...]
  strip TEXT NOT NULL,
  read_hits INTEGER NOT NULL,
  beat INTEGER NOT NULL,
  prize INTEGER NOT NULL,
  -- 再現に使った手順（あとで確かめ直せるように）
  turns TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (player_id, date, egg_no)
);
CREATE INDEX kamo_run_day ON kamo_run (date, egg_no, score);
