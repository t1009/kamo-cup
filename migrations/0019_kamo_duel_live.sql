-- KAMO CUP: 人と人の対戦（D107）。挑戦状と、いっせいレース。シーズンの戦績と順位には入らない
-- 挑戦状（code は6文字。entrant は挑戦した人のカモに、選んだ手順を足した1羽。手順を選ぶ前は NULL）
CREATE TABLE kamo_duel (
  code TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  week TEXT NOT NULL,
  name TEXT NOT NULL,
  look INTEGER NOT NULL,
  stage TEXT NOT NULL,
  seed INTEGER NOT NULL,
  entrant TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX kamo_duel_owner ON kamo_duel (player_id, created_at);
-- 挑戦状に挑んだ記録（1人1回。place は挑んだ人、owner_place は挑戦した人の着順）
CREATE TABLE kamo_duel_try (
  code TEXT NOT NULL,
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  place INTEGER NOT NULL,
  owner_place INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (code, player_id)
);
-- いっせいレースの部屋（status: lobby 人を待つ / prep 手順を選ぶ / done 走った / solo 相手が来なかった。時刻はミリ秒）
CREATE TABLE kamo_live (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  status TEXT NOT NULL,
  seed INTEGER NOT NULL,
  lock_at INTEGER NOT NULL,
  prep_until INTEGER,
  field TEXT,
  result TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX kamo_live_status ON kamo_live (status, lock_at);
-- 部屋に入った人（entrant は、選んだ手順を足した1羽。選ぶ前は、何も選ばなかったときの1羽）
CREATE TABLE kamo_live_member (
  live_id INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  network_key TEXT NOT NULL,
  stage TEXT NOT NULL,
  entrant TEXT NOT NULL,
  ready INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (live_id, player_id)
);
CREATE INDEX kamo_live_member_player ON kamo_live_member (player_id, joined_at);
