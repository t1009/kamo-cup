-- KAMO CUP: 1日に何羽でも（D213）。今日のカモが引退したら、同じ行を次の卵（egg_no を1つ進める）に置きかえる。
-- 行は今までどおり1人1日1行（player_id, week）。0 はその日の1羽目の卵（親を受け継ぐ）。引退した卵の記録は kamo_run（egg_no つき）に残る
ALTER TABLE kamo_season ADD COLUMN egg_no INTEGER NOT NULL DEFAULT 0;
