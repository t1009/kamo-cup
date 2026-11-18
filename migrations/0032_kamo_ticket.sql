-- 今夜の予想レースの、pt で買う予想（D162）: 2連単とワイド。1つのレースに種類ごと1枚（組み合わせは締切まで変えられる）
CREATE TABLE kamo_ticket (
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  -- main（21時のメインレース）か last（21時15分のファイナルレース）
  race TEXT NOT NULL,
  -- exacta（2連単）か wide（ワイド）
  kind TEXT NOT NULL,
  a INTEGER NOT NULL,
  b INTEGER NOT NULL,
  network_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, date, race, kind)
);
CREATE INDEX kamo_ticket_day ON kamo_ticket (date, race, kind);
