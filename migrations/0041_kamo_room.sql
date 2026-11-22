-- リスナー参戦（D243）: 配信者の部屋（合言葉6文字。1人1日に1つ）と、入ったリスナー。
-- 部屋のリスナーのカモは、配信者のレースの相手に先に出て、配信者のカモは、リスナーのレースに先に出る。
CREATE TABLE kamo_room (
  code TEXT PRIMARY KEY,
  host_player_id TEXT NOT NULL,
  -- 部屋の日（日本時間。その日だけ使える）
  date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (host_player_id, date)
);
-- 入ったリスナー（1人1日に1つの部屋。入り直すと、新しい部屋に置きかわる）
CREATE TABLE kamo_room_member (
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  code TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (player_id, date)
);
CREATE INDEX kamo_room_member_by_code ON kamo_room_member (code);
