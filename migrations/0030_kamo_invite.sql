-- シェアのリンクから来た人が遊んだら、シェアした人と来た人の両方に pt（D152。D104 のシェアのお礼を置きかえ）
-- 来た人（はじめて来た人だけ、1人1行）。status: land = 来ただけ / paid = 両方に pt / capped = 遊んだが、シェアした人の今日の上限 / same = シェアした人と同じ回線
CREATE TABLE kamo_invite (
  visitor_id TEXT PRIMARY KEY,
  sharer_id TEXT NOT NULL,
  -- どのリンクから（k:引退カードの番号 / c:挑戦状の文字）
  src TEXT NOT NULL,
  landed_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'land',
  played_at TEXT,
  -- 遊んだ日（日本時間）。シェアした人の1日の上限を数える
  played_date TEXT
);
CREATE INDEX kamo_invite_sharer ON kamo_invite (sharer_id, status, played_date);
-- 遊んだ人の回線（IP の頭の部分だけを塩つきでまとめた値）。シェアした人と来た人が同じ回線なら数えない
CREATE TABLE kamo_net (
  player_id TEXT NOT NULL,
  net TEXT NOT NULL,
  last_at TEXT NOT NULL,
  PRIMARY KEY (player_id, net)
);
