-- ベータの席（D184）: 先着の決まった数の人だけが今日の卵を走れる。seat はとった順の番号
CREATE TABLE kamo_beta (
  player_id TEXT PRIMARY KEY,
  network_key TEXT NOT NULL,
  seat INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX kamo_beta_network ON kamo_beta (network_key);
