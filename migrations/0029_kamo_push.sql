-- 毎晩20時20分ごろの通知（D148）: ブラウザが発行した送り先（endpoint）だけを残す。通知の中身は送らない（Service Worker が文を出す）
CREATE TABLE kamo_push (
  endpoint TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'ja',
  created_at TEXT NOT NULL,
  -- 今夜送った日（日本時間の日付）。2回送らないため
  sent_date TEXT NOT NULL DEFAULT '',
  fails INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX kamo_push_player ON kamo_push (player_id);
CREATE INDEX kamo_push_sent ON kamo_push (sent_date);
