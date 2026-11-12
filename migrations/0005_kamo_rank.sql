-- KAMO CUP: 引退したときの順位（D069。あとから人が増えても、カードの数字は変えない）
ALTER TABLE kamo_run ADD COLUMN top_percent INTEGER;
-- 比べた数（本物の人数、またはゴーストの数）と、どちらと比べたか（real / ghost）
ALTER TABLE kamo_run ADD COLUMN trials INTEGER;
ALTER TABLE kamo_run ADD COLUMN rank_kind TEXT;
