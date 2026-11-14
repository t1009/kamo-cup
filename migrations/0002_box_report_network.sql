-- 前の企画の表の追加（KAMO CUP では使わず、0017 で消す）
ALTER TABLE box_report ADD COLUMN network_key TEXT NOT NULL DEFAULT '';
