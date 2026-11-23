-- ためておくゴーストの点（D285）: 1戦ごとに、同じ卵をでたらめに育てたゴーストを少しずつ走らせ、点（careerScore）を順に残す。引退の順位は、これと比べる
CREATE TABLE kamo_ghost_pool (
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  egg_no INTEGER NOT NULL,
  -- k 番目のゴーストの点の並び（JSON の数の配列）
  scores TEXT NOT NULL,
  PRIMARY KEY (player_id, date, egg_no)
);
