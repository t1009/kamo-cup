-- 厩舎の引退したカモで対戦（D154）: 引退したときのカモ（Career の JSON）を残し、挑戦状と部屋の人に、どのカモで走るか（記録の番号）を残す
ALTER TABLE kamo_run ADD COLUMN duck TEXT;
ALTER TABLE kamo_duel ADD COLUMN run_id INTEGER;
ALTER TABLE kamo_live_member ADD COLUMN run_id INTEGER;
