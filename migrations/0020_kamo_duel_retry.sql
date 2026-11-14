-- KAMO CUP: 挑戦状は、負けたら手順を変えて3回まで挑める（疑似ユーザーの声 第2回。D108）。tries は挑んだ回数（記録は最後の1回）
ALTER TABLE kamo_duel_try ADD COLUMN tries INTEGER NOT NULL DEFAULT 1;
