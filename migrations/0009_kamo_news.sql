-- KAMO CUP: 留守のあいだの成績と、宿敵（D082）
-- ほかの人のレースで、自分のカモ（ゴースト）が走った結果
CREATE TABLE kamo_ghost_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  ghost_name TEXT NOT NULL,
  place INTEGER NOT NULL,
  -- そのレースを走った人（呼び名）と、その人の着順
  racer_player_id TEXT NOT NULL,
  racer_place INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX kamo_ghost_log_owner ON kamo_ghost_log (owner_player_id, id);
-- 人どうしの勝ち負け（自分のレースでも、ゴーストとしてでも）
CREATE TABLE kamo_versus (
  player_id TEXT NOT NULL,
  other_id TEXT NOT NULL,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  last_at TEXT NOT NULL,
  PRIMARY KEY (player_id, other_id)
);
