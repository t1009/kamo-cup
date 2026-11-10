-- 方向転換（テレビ・ニュースの端っこ）のための追加（D035〜D048）

-- お題: ひな形の分類、出来事の説明、判定の決まりと材料
ALTER TABLE odai ADD COLUMN category TEXT;
ALTER TABLE odai ADD COLUMN event_label TEXT;
ALTER TABLE odai ADD COLUMN judge_rule TEXT;
ALTER TABLE odai ADD COLUMN source TEXT;
ALTER TABLE odai ADD COLUMN params TEXT;

-- 遊ぶ人: 出題ポイント、見届け（確定と同じ報告）の回数、お試し運用の招待
ALTER TABLE player ADD COLUMN author_points INTEGER NOT NULL DEFAULT 0;
ALTER TABLE player ADD COLUMN witness INTEGER NOT NULL DEFAULT 0;
ALTER TABLE player ADD COLUMN invited INTEGER NOT NULL DEFAULT 0;

-- お題箱: 票の上乗せを出したか、元にしたニュースの種
ALTER TABLE box ADD COLUMN vote_bonus INTEGER NOT NULL DEFAULT 0;
ALTER TABLE box ADD COLUMN news_id INTEGER;

-- 結果の報告（名札のある人だけ。1お題1人1回）
CREATE TABLE report (
  odai_id INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  option INTEGER NOT NULL,
  evidence TEXT NOT NULL,
  network_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (odai_id, player_id)
);

-- 出題ポイントの台帳（取り消しのため、1件ずつ残す）
CREATE TABLE author_point (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  box_id INTEGER NOT NULL,
  kind TEXT NOT NULL,          -- 'post' | 'votes' | 'adopt'
  points INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX author_point_player ON author_point(player_id, created_at);

-- 感想（運営だけが見る）
CREATE TABLE feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  choices TEXT NOT NULL,
  text TEXT NOT NULL,
  odai_id INTEGER,
  created_at TEXT NOT NULL
);

-- 数字を見るための記録（シェアのボタンなど。個人を特定する情報は入れない）
CREATE TABLE event_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  odai_id INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX event_log_kind ON event_log(kind, created_at);

-- ニュースの種（見出しとリンクだけ）
CREATE TABLE news_seed (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL,
  published_at TEXT,
  fetched_at TEXT NOT NULL,
  flag TEXT                    -- NULL | 'politics'（第一声・時間だけ）
);
CREATE INDEX news_seed_fetched ON news_seed(fetched_at);
