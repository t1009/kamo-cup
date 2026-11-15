-- KAMO CUP: Google・LINE でログイン（D120）。提供元の番号（sub）とプレイヤーを結ぶ。名前・メールは残さない
CREATE TABLE kamo_account (
  provider TEXT NOT NULL,
  sub TEXT NOT NULL,
  player_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (provider, sub)
);
CREATE INDEX kamo_account_player ON kamo_account (player_id);
