-- 前の企画（お題の予想ゲーム）の最初のテーブル。KAMO CUP では使わず、0017 で消す（D105）

CREATE TABLE odai (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,                 -- 'village' | 'special'
  date TEXT NOT NULL UNIQUE,          -- 締切日（日本時間 YYYY-MM-DD）
  title TEXT NOT NULL,
  result_title TEXT NOT NULL,
  options TEXT NOT NULL,              -- JSON [{label, icon, ...}]
  resident TEXT,
  template TEXT,
  scene TEXT,
  hint TEXT NOT NULL,                 -- JSON 公開してよい手がかり {pop}
  npc_picks TEXT NOT NULL,            -- JSON 住人パネラーの予想
  author_name TEXT,                   -- 日曜特番の出題者
  judge_method TEXT,
  box_id INTEGER,
  publish_at TEXT NOT NULL,
  fog_at TEXT NOT NULL,
  close_at TEXT NOT NULL,
  status TEXT NOT NULL,               -- 'scheduled' | 'open' | 'judging' | 'settled'
  commit_hash TEXT,
  seed TEXT,                          -- 発表まで秘密
  outcome INTEGER,                    -- 発表まで秘密
  secret TEXT,                        -- 発表まで秘密: JSON {weather, moods, probs, outcomes, diary}
  judge_note TEXT,
  settled_at TEXT
);
CREATE INDEX odai_status ON odai(status, close_at);

CREATE TABLE player (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  name TEXT,
  nameplate_at TEXT,
  days_played INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE bet (
  odai_id INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  option INTEGER NOT NULL,
  stake INTEGER NOT NULL,
  reason TEXT,
  device_id TEXT NOT NULL,
  network_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  countable INTEGER,
  payout INTEGER,
  net INTEGER,
  kind TEXT,
  streak INTEGER,
  PRIMARY KEY (odai_id, player_id)
);

CREATE TABLE odai_result (
  odai_id INTEGER PRIMARY KEY,
  option_counts TEXT NOT NULL,
  final_odds TEXT NOT NULL,
  human_count INTEGER NOT NULL,
  hit_count INTEGER NOT NULL,
  multiplier REAL NOT NULL,
  streak_holders TEXT NOT NULL
);

CREATE TABLE season_score (
  season INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  days INTEGER NOT NULL DEFAULT 0,
  hits INTEGER NOT NULL DEFAULT 0,
  masaka INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (season, player_id)
);

CREATE TABLE diary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  odai_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  resident TEXT NOT NULL,
  text TEXT NOT NULL
);
CREATE INDEX diary_day ON diary(day);

CREATE TABLE room (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner TEXT NOT NULL,
  created_at TEXT NOT NULL,
  max_members INTEGER NOT NULL DEFAULT 10
);
CREATE TABLE room_member (
  code TEXT NOT NULL,
  player_id TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (code, player_id)
);

CREATE TABLE box (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author TEXT NOT NULL,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL,
  options TEXT NOT NULL,
  judge_method TEXT NOT NULL,
  result_at TEXT NOT NULL,
  genre TEXT NOT NULL,
  status TEXT NOT NULL,               -- 'visible' | 'rejected' | 'hidden' | 'adopted'
  reject_reason TEXT,
  reports INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  adopted_odai INTEGER
);
CREATE TABLE box_vote (
  box_id INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  network_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (box_id, player_id)
);
CREATE TABLE box_report (
  box_id INTEGER NOT NULL,
  player_id TEXT NOT NULL,
  PRIMARY KEY (box_id, player_id)
);
