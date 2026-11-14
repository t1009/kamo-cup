-- KAMO CUP: 仲間だけのいっせいレースの部屋（D111。疑似ユーザーの声 第2回の候補②）
-- code があれば仲間の部屋（招待リンクで入る。主がスタートする。30人まで、6羽ずつの組に分けて、同じコースと天気のタイムで全体の順位）
-- host は部屋を作った人、prep_ms は手順を選ぶ時間。同じ部屋の次のレースは、同じ code の新しい行
ALTER TABLE kamo_live ADD COLUMN code TEXT;
ALTER TABLE kamo_live ADD COLUMN host TEXT;
ALTER TABLE kamo_live ADD COLUMN prep_ms INTEGER;
CREATE INDEX kamo_live_code ON kamo_live (code, id);
