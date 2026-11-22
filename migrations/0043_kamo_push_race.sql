-- 毎時の予想レースの発走の通知（D261）: 同じレースで2回送らないため、送ったレースの番号を残す（毎晩の通知の sent_date は使わない）
ALTER TABLE kamo_push ADD COLUMN sent_race TEXT NOT NULL DEFAULT '';
