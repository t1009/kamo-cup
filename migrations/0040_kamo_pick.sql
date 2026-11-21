-- 予想をどこでも（D217）: 毎時の予想レースと、昼の KAMO CUP（SG）の予想。夜21時の予想は、これまでどおり kamo_bet。
-- 毎時の予想レースの出走表（その時のレースがはじめて開かれたときに決めて、変えない。21時はない）
CREATE TABLE kamo_hourly (
  -- レースの番号（'h:2026-11-23:14'）
  race TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  hour INTEGER NOT NULL,
  -- 発走の時刻（ISO。日本時間のその時の0分）
  start_at TEXT NOT NULL,
  -- 出走表（src/core/duckrace.ts の Entrant の配列。枠は1〜10）
  field TEXT NOT NULL,
  -- 出走表の順の player_id（人のカモの持ち主。名物のカモ・CPU は null。画面には出さない）
  players TEXT NOT NULL,
  course TEXT NOT NULL,
  weather TEXT NOT NULL,
  created_at TEXT NOT NULL
);
-- 予想（1人1レースに1つ。発走までは出し直すと置きかわる）。race は毎時のレース 'h:日付:時' か、昼の KAMO CUP（SG）'sg:kamo_sg の id'
CREATE TABLE kamo_pick (
  player_id TEXT NOT NULL,
  race TEXT NOT NULL,
  lane INTEGER NOT NULL,
  network_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, race)
);
CREATE INDEX kamo_pick_by_race ON kamo_pick (race, lane);
