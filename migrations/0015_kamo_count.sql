-- KAMO CUP: どこでやめているかを日ごとに数える（D099）。人数だけを残し、1人1日1回を見分ける記録は3日で消す
CREATE TABLE kamo_count (
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (date, name)
);
CREATE TABLE kamo_count_seen (
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  player_id TEXT NOT NULL,
  PRIMARY KEY (date, name, player_id)
);
