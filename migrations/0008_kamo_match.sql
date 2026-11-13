-- KAMO CUP: 自動マッチング（D078）
-- ほかの人のカモの記録（引退した手順を再現したとき、1レースごとに、その人のカモを1行ずつ残す）
CREATE TABLE kamo_ghost (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  stage TEXT NOT NULL,
  owner_player_id TEXT NOT NULL,
  -- {name, look, ability, cond, tactic, owner}（src/core/duckrace.ts の Rival）
  rival TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX kamo_ghost_stage ON kamo_ghost (stage, date, id);
-- 1レースの相手（一度決めたら変えない。引き直して弱い相手を探せないように）
CREATE TABLE kamo_match (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  egg_no INTEGER NOT NULL,
  race_no INTEGER NOT NULL,
  stage TEXT NOT NULL,
  -- Rival の配列
  rivals TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (player_id, date, egg_no, race_no)
);
