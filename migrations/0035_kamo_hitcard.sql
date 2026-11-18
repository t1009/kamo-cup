-- 的中カード（D167）: 今夜の予想レースを当てた人のシェアのカード。合言葉で開く（同じ夜・同じレースは1枚）
CREATE TABLE kamo_hitcard (
  code TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  race TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'ja',
  created_at TEXT NOT NULL,
  UNIQUE (player_id, date, race)
);
