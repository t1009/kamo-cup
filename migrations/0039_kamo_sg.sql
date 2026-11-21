-- KAMO CUP（SG）（D215）: G1 を勝ったカモだけが申し込める。組待ちの申し込みが10羽そろうたびに、10羽目の15分後に開く。毎晩21時は、そのときの組待ちの全員で必ず開く（足りない枠は埋める）。
-- 走らせた組は、これまでの夜の組と同じ kamo_cup_heat に残す（昼の組は kind = sg、heat = 30000 + kamo_sg の id。夜21時の組は kind = cup、heat = 0）。
-- 申し込み。1人が同じ日に何回でも申し込めるが、組待ち（wait）か組が決まった（seated）ものは1つだけ（サーバーで確かめる）
CREATE TABLE kamo_sg_entry (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  player_id TEXT NOT NULL,
  -- 申し込んだときの卵の番号（D213。引退させて次の卵を割ったら、組から外す）
  egg_no INTEGER NOT NULL,
  -- wait（組待ち）/ seated（組が決まった）/ done（走った）
  state TEXT NOT NULL,
  -- 決まった組（kamo_sg の id。夜21時の組は 0）。組待ちのあいだは null
  sg_id INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX kamo_sg_entry_by_date ON kamo_sg_entry (date, state);
CREATE INDEX kamo_sg_entry_by_player ON kamo_sg_entry (player_id, date);
-- 10羽そろったときに決めた昼の組（夜21時の組は、これまでどおり kamo_cup_night）
CREATE TABLE kamo_sg (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  -- 発走の時刻（ISO。10羽目の申し込みの15分後）
  start_at TEXT NOT NULL,
  -- 枠順の player_id の配列（1枠から）
  seats TEXT NOT NULL,
  -- open（組が決まった）/ settling（走らせている）/ settled（走らせた）
  state TEXT NOT NULL,
  created_at TEXT NOT NULL,
  settled_at TEXT
);
CREATE INDEX kamo_sg_by_date ON kamo_sg (date, state);
