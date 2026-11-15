-- 一緒に見る部屋（D143）。配信者が今夜のレース（21時のメインレース・21時15分のファイナルレース）の部屋を作り、スタートを押すまで部屋の中では結果を見せない
CREATE TABLE kamo_watch (
  code TEXT PRIMARY KEY,
  host_player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  -- main（21時のメインレース）/ last（21時15分のファイナルレース）
  race TEXT NOT NULL,
  -- 配信の遅れに合わせて、見る人の画面を遅らせる秒数（0・5・10）
  delay INTEGER NOT NULL DEFAULT 0,
  started_at TEXT,
  created_at TEXT NOT NULL
);
