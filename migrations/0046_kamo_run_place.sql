-- 引退したときの、本物のプレイヤーの中での着と人数（D342。30人に届かない日も、3人からは「〇人中 △位」をカードに出す）
ALTER TABLE kamo_run ADD COLUMN rank_place INTEGER;
ALTER TABLE kamo_run ADD COLUMN rank_total INTEGER;
