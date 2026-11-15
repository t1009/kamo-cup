-- KAMO CUP: 血統（D128）。引退したカモの生まれつきの得意（親になったとき子に受け継ぐ）と代、親
ALTER TABLE kamo_run ADD COLUMN best TEXT;
ALTER TABLE kamo_run ADD COLUMN weather TEXT;
ALTER TABLE kamo_run ADD COLUMN gen INTEGER NOT NULL DEFAULT 1;
ALTER TABLE kamo_run ADD COLUMN sire INTEGER;
ALTER TABLE kamo_run ADD COLUMN dam INTEGER;
-- 今週の卵の親（卵を割る前に選ぶ。1戦目を走るまでは選び直せる）。sire は父（オス）、dam は母（メス）の kamo_run の id
CREATE TABLE kamo_lineage (
  player_id TEXT NOT NULL,
  week TEXT NOT NULL,
  sire INTEGER,
  dam INTEGER,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, week)
);
