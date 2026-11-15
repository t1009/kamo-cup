-- ファイナルレースの予想（D131）。1人1夜1つ。出走表が決まる20時50分から、発走の21時15分まで。予想するのは1組（ファイナルレースが1組だけならその組）
CREATE TABLE kamo_last_bet (
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  lane INTEGER NOT NULL,
  network_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, date)
);
CREATE INDEX kamo_last_bet_day ON kamo_last_bet (date, lane);
