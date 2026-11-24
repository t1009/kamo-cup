-- KAMO CUP: 運営（持ち主）の端末を数えから外す（D321）。端末の番号と、だれの端末かのメモだけ
CREATE TABLE kamo_staff (
  player_id TEXT PRIMARY KEY,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
