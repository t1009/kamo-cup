-- ひとことを送る（D185）: 遊んだ人から運営への感想。名前や連絡先はとらない
CREATE TABLE kamo_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  screen TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX kamo_feedback_player_date ON kamo_feedback (player_id, date);
CREATE INDEX kamo_feedback_date ON kamo_feedback (date);
