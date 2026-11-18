-- プレイヤーの称号（D165）: 選んでいる称号と、知らせた称号（取った称号そのものは記録から毎回数える）
CREATE TABLE kamo_title (
  player_id TEXT PRIMARY KEY,
  pick TEXT,
  seen TEXT NOT NULL DEFAULT '[]'
);
