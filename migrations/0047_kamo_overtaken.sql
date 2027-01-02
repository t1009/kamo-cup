-- 昨日のカモ（D466）: 自分の次のカモが、このカモに先着した時刻（まだなら NULL）。1度こえたカモは、もう相手に出ない
ALTER TABLE kamo_run ADD COLUMN overtaken_at TEXT;
