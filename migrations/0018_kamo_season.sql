-- KAMO CUP: 1週間7戦のシーズン（D106）。1戦ごとに手順を残す（別の端末でも続きから）。1日1戦の枠と、遊んだ日
CREATE TABLE kamo_season (
  player_id TEXT NOT NULL,
  -- その週の月曜（日本時間）
  week TEXT NOT NULL,
  name TEXT NOT NULL,
  -- 走った手順（JSON。TurnChoice の並び）
  turns TEXT NOT NULL,
  -- 今のクラス（retired ならシーズン終わり）・走った数・賞金・点（週の順位の並べ用）
  stage TEXT NOT NULL,
  races INTEGER NOT NULL,
  prize INTEGER NOT NULL,
  score REAL NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (player_id, week)
);
CREATE INDEX kamo_season_week ON kamo_season (week, score);
-- 1日1戦の枠（slot は月曜を0とする曜日。how は free / catchup（休んだ日を広告で）/ advance（明日の分を広告で前倒し））
CREATE TABLE kamo_slot (
  player_id TEXT NOT NULL,
  week TEXT NOT NULL,
  slot INTEGER NOT NULL,
  how TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, week, slot)
);
-- 遊んだ日（連続日数）
CREATE TABLE kamo_day (
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  PRIMARY KEY (player_id, date)
);
