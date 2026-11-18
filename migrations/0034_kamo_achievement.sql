-- 実績（D166。D165 の称号を、Steam の実績解除のように）: 解除した日（はじめて数えたとき）。全体の解除率もここから数える
CREATE TABLE kamo_achievement (
  player_id TEXT NOT NULL,
  id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL,
  PRIMARY KEY (player_id, id)
);
CREATE INDEX kamo_achievement_id ON kamo_achievement (id);
