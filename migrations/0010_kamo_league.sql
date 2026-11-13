-- KAMO CUP: 仲間内リーグ（D084）
CREATE TABLE kamo_league (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner_player_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE kamo_league_member (
  code TEXT NOT NULL,
  player_id TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (code, player_id)
);
CREATE INDEX kamo_league_member_player ON kamo_league_member (player_id);
