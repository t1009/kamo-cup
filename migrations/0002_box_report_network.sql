-- 通報を回線のまとまりで重複を除くため（レビュー指摘6）
ALTER TABLE box_report ADD COLUMN network_key TEXT NOT NULL DEFAULT '';
