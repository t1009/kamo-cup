-- KAMO CUP: ヒントを出さずに育てたカモ（D091。引退カードの「自力読み」の印）
ALTER TABLE kamo_run ADD COLUMN nohint INTEGER NOT NULL DEFAULT 0;
