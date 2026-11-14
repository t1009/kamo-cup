-- KAMO CUP: 引退したときの画面の言語（D097。シェアの絵と着地ページを、その言語で出す）
ALTER TABLE kamo_run ADD COLUMN lang TEXT NOT NULL DEFAULT 'ja';
