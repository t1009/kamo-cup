-- KAMO CUP: 図鑑（出会ったカモの見た目。サーバーが再現したレースの出走表から入れる）
CREATE TABLE kamo_seen (
  player_id TEXT NOT NULL,
  look INTEGER NOT NULL,
  PRIMARY KEY (player_id, look)
);
-- 端末の引き継ぎ（24時間有効・1回だけ使えるコード）
CREATE TABLE kamo_transfer (
  code TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
