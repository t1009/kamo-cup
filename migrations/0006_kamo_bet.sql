-- KAMO CUP: 今日の決勝の予想（1人1日1つ。締切の21時までは変えられる）
CREATE TABLE kamo_bet (
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  lane INTEGER NOT NULL,
  network_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, date)
);
CREATE INDEX kamo_bet_day ON kamo_bet (date, lane);
