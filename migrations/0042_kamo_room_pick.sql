-- みんなで予想（D244）: 部屋のリスナーが、配信者のカモの次のレースの着を予想する（無料）。
-- 予想（1人1レースに1つ。締め切りまでは出し直すと置きかわる）。choice は 'win'（勝つ）・'top3'（2〜3着）・'out'（4着以下）
CREATE TABLE kamo_room_pick (
  player_id TEXT NOT NULL,
  code TEXT NOT NULL,
  egg_no INTEGER NOT NULL,
  race_no INTEGER NOT NULL,
  choice TEXT NOT NULL,
  network_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, code, egg_no, race_no)
);
CREATE INDEX kamo_room_pick_by_race ON kamo_room_pick (code, egg_no, race_no);
-- 配信者のレースの結果（配信者が走ったときに残す。予想の締め切りと精算に使う）
CREATE TABLE kamo_room_result (
  code TEXT NOT NULL,
  egg_no INTEGER NOT NULL,
  race_no INTEGER NOT NULL,
  place INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (code, egg_no, race_no)
);
