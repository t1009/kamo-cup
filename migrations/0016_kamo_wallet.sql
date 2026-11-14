-- KAMO CUP: pt の帳面・pt 専用の飾り・つけている飾り（D103）。pt は帳面の合計。同じ種類・同じ番号の記帳は1回だけ
CREATE TABLE kamo_pt_log (
  player_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  amount INTEGER NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, kind, ref)
);
CREATE TABLE kamo_owned (
  player_id TEXT NOT NULL,
  item TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, item)
);
CREATE TABLE kamo_equip (
  player_id TEXT NOT NULL,
  slot TEXT NOT NULL,
  item TEXT NOT NULL,
  PRIMARY KEY (player_id, slot)
);
-- 引退したときにつけていた飾り（シェアの絵に描く）
ALTER TABLE kamo_run ADD COLUMN deco TEXT;
